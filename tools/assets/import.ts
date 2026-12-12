/**
 * Import de ressources graphiques externes (packs achetés ou téléchargés) dans un pack d'art.
 *
 *   pnpm assets:import <archive.zip | dossier | fichier.png …> --pack vendor-limezu \
 *     --title "Modern Interiors" --license commercial --author LimeZu --url https://limezu.itch.io/moderninteriors \
 *     [--tile 16|32|48] [--fallback lpc] [--dry-run]
 *
 * Sans chemin, traite tout ce qui est déposé dans `assets-inbox/` (exclu de Git).
 *
 * Ce que fait l'outil :
 *  1. extrait les archives ZIP (dans un dossier temporaire isolé) ;
 *  2. classe chaque fichier : tileset, feuille de personnage, portrait, objet isolé, normal map,
 *     export Aseprite (JSON + PNG), atlas JSON (TexturePacker/Phaser), carte ou tileset Tiled ;
 *  3. copie les fichiers retenus dans `content/art/<pack>/` (arborescence d'origine conservée) ;
 *  4. écrit `manifest.json` (inventaire : type deviné, dimensions, empreinte SHA-256, origine) ;
 *  5. crée ou complète `artpack.json` : tilesets et objets isolés sont déclarés automatiquement,
 *     les personnages restent « à associer » (cadres et animations varient d'un artiste à l'autre) ;
 *  6. met à jour le registre des licences `content/art/licenses.json` ;
 *  7. vérifie qu'un pack non redistribuable (licence commerciale) est bien ignoré par Git.
 *
 * Aucune image n'est générée ni redessinée : l'outil range, inventorie et déclare.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ART_LICENSES, artPackSchema, isRedistributable, licenseIssues, type ArtLicense, type ArtPack, type ArtSource } from '@elementa/core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const INBOX = path.join(ROOT, 'assets-inbox');
const ART = path.join(ROOT, 'content/art');
const REGISTRY = path.join(ART, 'licenses.json');

/* ------------------------------------------------------------------ */
/* Arguments                                                           */
/* ------------------------------------------------------------------ */

interface Options {
  inputs: string[];
  pack: string;
  title: string;
  license: ArtLicense;
  authors: string[];
  urls: string[];
  tile: 16 | 32 | 48 | null;
  fallback: string;
  dryRun: boolean;
}

function parseArgs(argv: string[]): Options {
  const o: Options = { inputs: [], pack: '', title: '', license: 'commercial', authors: [], urls: [], tile: null, fallback: 'lpc', dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    const next = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`valeur manquante après ${a}`);
      return v;
    };
    if (a === '--pack') o.pack = next();
    else if (a === '--title') o.title = next();
    else if (a === '--license') o.license = next() as ArtLicense;
    else if (a === '--author') o.authors.push(next());
    else if (a === '--url') o.urls.push(next());
    else if (a === '--tile') o.tile = Number(next()) as 16 | 32 | 48;
    else if (a === '--fallback') o.fallback = next();
    else if (a === '--dry-run') o.dryRun = true;
    else if (a === '--help' || a === '-h') {
      console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
      process.exit(0);
    } else o.inputs.push(path.resolve(a));
  }
  if (!o.inputs.length) {
    if (!existsSync(INBOX)) throw new Error('aucun fichier indiqué et dossier assets-inbox/ absent');
    o.inputs = readdirSync(INBOX)
      .filter((f) => !f.startsWith('.') && f !== 'README.md')
      .map((f) => path.join(INBOX, f));
  }
  if (!o.inputs.length) throw new Error('assets-inbox/ est vide : déposez-y les archives des packs');
  if (!o.pack) o.pack = `vendor-${slug(path.basename(o.inputs[0]!, path.extname(o.inputs[0]!)))}`;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(o.pack)) throw new Error(`--pack « ${o.pack} » : identifiant kebab-case attendu`);
  if (!ART_LICENSES.includes(o.license)) throw new Error(`--license inconnue : ${o.license} (attendu : ${ART_LICENSES.join(', ')})`);
  if (o.license === 'commercial' && !o.pack.startsWith('vendor-')) throw new Error('un pack sous licence commerciale doit s’appeler vendor-… (dossier exclu de Git)');
  if (o.tile && ![16, 32, 48].includes(o.tile)) throw new Error('--tile : 16, 32 ou 48');
  if (!o.title) o.title = o.pack;
  if (!o.authors.length) o.authors.push('à compléter');
  return o;
}

const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'pack';

/* ------------------------------------------------------------------ */
/* Collecte et classement                                              */
/* ------------------------------------------------------------------ */

type Kind = 'tileset' | 'character' | 'portrait' | 'prop' | 'normal-map' | 'ui' | 'aseprite' | 'atlas' | 'tiled-map' | 'tiled-tileset' | 'aseprite-source' | 'license' | 'ignored';

interface Entry {
  /** Chemin relatif dans le pack (arborescence d'origine). */
  rel: string;
  abs: string;
  kind: Kind;
  width?: number;
  height?: number;
  sha256: string;
  origin: string;
  note?: string;
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    if (d.name.startsWith('.') || d.name === '__MACOSX') return [];
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p) : [p];
  });
}

/** Dimensions d'un PNG lues dans l'en-tête IHDR (pas de décodage). */
function pngSize(file: string): { width: number; height: number } | null {
  const b = readFileSync(file);
  if (b.length < 24 || b.toString('ascii', 1, 4) !== 'PNG') return null;
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

function readJson(file: string): Record<string, unknown> | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Fichiers PNG décrits par un JSON voisin (atlas, export Aseprite) : ne pas les reclasser. */
function describedImages(files: string[]): Map<string, Kind> {
  const out = new Map<string, Kind>();
  for (const f of files.filter((x) => x.endsWith('.json'))) {
    const j = readJson(f);
    const meta = j?.meta as { app?: string; image?: string } | undefined;
    if (meta?.image) out.set(path.resolve(path.dirname(f), meta.image), /aseprite/i.test(meta.app ?? '') ? 'aseprite' : 'atlas');
  }
  return out;
}

function classify(file: string, described: Map<string, Kind>, tile: number | null): { kind: Kind; note?: string } {
  const ext = path.extname(file).toLowerCase();
  const name = path.basename(file).toLowerCase();
  const dir = path.dirname(file).toLowerCase();
  const hint = `${dir}/${name}`;
  if (/^(licen[cs]e|readme|credits?|terms)/.test(name) || ext === '.txt' || ext === '.md' || ext === '.pdf') return { kind: 'license' };
  if (ext === '.aseprite' || ext === '.ase') return { kind: 'aseprite-source', note: 'exporter depuis Aseprite en PNG + JSON (Fichier › Exporter la feuille)' };
  if (ext === '.tmj' || ext === '.tmx') return { kind: 'tiled-map' };
  if (ext === '.tsj' || ext === '.tsx') return { kind: 'tiled-tileset' };
  if (ext === '.json') {
    const j = readJson(file);
    if (!j) return { kind: 'ignored', note: 'JSON illisible' };
    if ('tiledversion' in j && 'layers' in j) return { kind: 'tiled-map' };
    if ('tiledversion' in j && 'tilewidth' in j) return { kind: 'tiled-tileset' };
    const meta = j.meta as { app?: string } | undefined;
    if (meta && 'frames' in j) return { kind: /aseprite/i.test(meta.app ?? '') ? 'aseprite' : 'atlas' };
    return { kind: 'ignored', note: 'JSON non reconnu' };
  }
  if (ext !== '.png') return { kind: 'ignored', note: `format ${ext || 'inconnu'} non pris en charge (PNG attendu)` };
  const pre = described.get(path.resolve(file));
  if (pre) return { kind: pre };
  const size = pngSize(file);
  if (!size) return { kind: 'ignored', note: 'PNG invalide' };
  if (/(_n|_normal|-normal|normalmap)\.png$/.test(name) || /normal/.test(dir)) return { kind: 'normal-map' };
  if (/portrait|face|avatar|bust/.test(hint)) return { kind: 'portrait' };
  if (/\bui\b|gui|interface|button|icon|font|cursor/.test(hint)) return { kind: 'ui' };
  if (/character|chara|actor|npc|player|sprite.?sheet|walk|idle|run|body|hair|outfit|accessor/.test(hint)) return { kind: 'character' };
  if (/tile|terrain|floor|wall|room.?builder|autotile|ground/.test(hint)) return { kind: 'tileset' };
  // Grande image aux dimensions multiples de la taille de tuile : probablement un tileset.
  const t = tile ?? 16;
  if (size.width >= t * 8 && size.width % t === 0 && size.height % t === 0) return { kind: 'tileset' };
  return { kind: 'prop' };
}

function gather(o: Options, work: string): Entry[] {
  const entries: Entry[] = [];
  for (const input of o.inputs) {
    if (!existsSync(input)) throw new Error(`introuvable : ${input}`);
    let root: string;
    let files: string[];
    if (statSync(input).isDirectory()) {
      root = input;
      files = walk(input);
    } else if (input.toLowerCase().endsWith('.zip')) {
      root = path.join(work, slug(path.basename(input, '.zip')));
      mkdirSync(root, { recursive: true });
      // -n : jamais d'écrasement ; les chemins sortant de la destination (../) sont refusés par unzip.
      execFileSync('unzip', ['-q', '-n', input, '-d', root], { stdio: 'inherit' });
      // Archives imbriquées (fréquent chez les artistes : un ZIP par taille de tuile).
      for (const inner of walk(root).filter((f) => f.toLowerCase().endsWith('.zip'))) {
        const dest = inner.slice(0, -4);
        mkdirSync(dest, { recursive: true });
        execFileSync('unzip', ['-q', '-n', inner, '-d', dest], { stdio: 'inherit' });
        rmSync(inner);
      }
      files = walk(root);
    } else {
      root = path.dirname(input);
      files = [input];
    }
    const described = describedImages(files);
    for (const f of files) {
      const { kind, note } = classify(f, described, o.tile);
      const size = f.toLowerCase().endsWith('.png') ? pngSize(f) : null;
      entries.push({
        rel: path.relative(root, f).split(path.sep).map(slugKeepExt).join('/'),
        abs: f,
        kind,
        ...(size ? size : {}),
        sha256: createHash('sha256').update(readFileSync(f)).digest('hex'),
        origin: `${path.basename(input)}:${path.relative(root, f)}`,
        ...(note ? { note } : {}),
      });
    }
  }
  return entries;
}

/** Noms de fichiers sûrs pour le web (espaces, accents) en gardant l'extension. */
function slugKeepExt(part: string): string {
  const ext = path.extname(part);
  return slug(ext ? part.slice(0, -ext.length) : part) + ext.toLowerCase();
}

/* ------------------------------------------------------------------ */
/* Écriture du pack                                                    */
/* ------------------------------------------------------------------ */

function guessTile(entries: Entry[]): 16 | 32 | 48 {
  const votes = { 16: 0, 32: 0, 48: 0 };
  for (const e of entries) {
    const m = /(?:^|[^0-9])(16|32|48)(?:x\1)?(?:[^0-9]|$)/.exec(e.rel);
    if (m) votes[Number(m[1]) as 16 | 32 | 48]++;
  }
  const best = (Object.entries(votes) as [string, number][]).sort((a, b) => b[1] - a[1])[0]!;
  return best[1] > 0 ? (Number(best[0]) as 16 | 32 | 48) : 16;
}

function assetId(rel: string): string {
  return slug(rel.replace(/\.[a-z]+$/, '').replace(/\//g, '-')).slice(0, 80);
}

function buildPack(o: Options, entries: Entry[], previous: ArtPack | null, tile: 16 | 32 | 48): ArtPack {
  const source: ArtSource = {
    id: slug(o.title),
    title: o.title,
    authors: o.authors,
    licenses: [o.license],
    urls: o.urls,
    redistributable: o.license !== 'commercial',
    credits: entries.find((e) => e.kind === 'license')?.rel,
  };
  const sources = [...(previous?.sources ?? []).filter((s) => s.id !== source.id), source];
  const assets = [...(previous?.assets ?? [])];
  const has = new Set(assets.map((a) => a.id));
  const normals = new Map(entries.filter((e) => e.kind === 'normal-map').map((e) => [e.rel.replace(/(_n|_normal|-normal)\.png$/, '.png'), e.rel]));
  for (const e of entries) {
    const id = assetId(e.rel);
    if (has.has(id)) continue;
    const normalMap = normals.get(e.rel);
    if (e.kind === 'tileset') {
      assets.push({ id, category: 'tileset', source: source.id, file: e.rel, tileWidth: tile, tileHeight: tile, ...(normalMap ? { normalMap } : {}) });
      has.add(id);
    } else if (e.kind === 'prop' && e.width && e.height) {
      assets.push({
        id,
        category: 'prop',
        source: source.id,
        file: e.rel,
        fps: 6,
        anchor: { x: e.width / 2, y: e.height },
        collision: { x: 2, y: Math.max(0, e.height - Math.min(tile, e.height)), w: Math.max(1, e.width - 4), h: Math.min(tile, e.height) },
        sortOffset: 0,
        layer: 'object',
        occludes: e.height > tile * 1.25,
        ...(normalMap ? { normalMap } : {}),
      });
      has.add(id);
    } else if (e.kind === 'portrait' || e.kind === 'ui') {
      assets.push({ id, category: e.kind, source: source.id, file: e.rel });
      has.add(id);
    }
  }
  return artPackSchema.parse({
    id: o.pack,
    title: previous?.title ?? o.title,
    version: previous ? bumpMinor(previous.version) : '0.1.0',
    tileSize: previous?.tileSize ?? tile,
    fallback: previous?.fallback ?? (o.fallback === o.pack ? undefined : o.fallback),
    maps: previous?.maps ?? {},
    sources,
    assets,
  });
}

const bumpMinor = (v: string) => {
  const [a, b] = v.split('.').map(Number);
  return `${a}.${(b ?? 0) + 1}.0`;
};

interface RegistryEntry {
  pack: string;
  source: string;
  title: string;
  authors: string[];
  licenses: ArtLicense[];
  urls: string[];
  redistributable: boolean;
  /** Le dossier du pack est-il publié dans le dépôt ? */
  committed: boolean;
  files: number;
  importedAt: string;
}

function updateRegistry(pack: ArtPack, files: number, committed: boolean) {
  const reg: RegistryEntry[] = existsSync(REGISTRY) ? (JSON.parse(readFileSync(REGISTRY, 'utf8')) as RegistryEntry[]) : [];
  for (const s of pack.sources) {
    const entry: RegistryEntry = {
      pack: pack.id,
      source: s.id,
      title: s.title,
      authors: s.authors,
      licenses: s.licenses,
      urls: s.urls,
      redistributable: isRedistributable(s),
      committed,
      files,
      importedAt: new Date().toISOString().slice(0, 10),
    };
    const i = reg.findIndex((r) => r.pack === pack.id && r.source === s.id);
    if (i >= 0) reg[i] = entry;
    else reg.push(entry);
  }
  writeFileSync(REGISTRY, JSON.stringify(reg, null, 2) + '\n');
}

function gitIgnored(dir: string): boolean {
  try {
    execFileSync('git', ['check-ignore', '-q', path.join(dir, 'artpack.json')], { cwd: ROOT });
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */

function main() {
  const o = parseArgs(process.argv.slice(2));
  const work = mkdtempSync(path.join(tmpdir(), 'elementa-import-'));
  try {
    const entries = gather(o, work);
    const tile = o.tile ?? guessTile(entries);
    const dest = path.join(ART, o.pack);
    const ignored = gitIgnored(dest);
    if (o.license === 'commercial' && !ignored) throw new Error(`${path.relative(ROOT, dest)} n'est pas exclu de Git : refus d'importer un pack commercial dans le dépôt public`);

    const counts = new Map<Kind, number>();
    for (const e of entries) counts.set(e.kind, (counts.get(e.kind) ?? 0) + 1);
    console.log(`Pack ${o.pack} — tuiles de ${tile} px — licence ${o.license}${ignored ? ' — dossier exclu de Git' : ' — dossier PUBLIÉ dans le dépôt'}`);
    for (const [k, n] of [...counts].sort()) console.log(`  ${k.padEnd(16)} ${n}`);
    const notes = entries.filter((e) => e.note);
    for (const e of notes.slice(0, 20)) console.log(`  ! ${e.origin} : ${e.note}`);
    if (notes.length > 20) console.log(`  ! … ${notes.length - 20} autres remarques dans manifest.json`);
    if (o.dryRun) return;

    const kept = entries.filter((e) => e.kind !== 'ignored');
    for (const e of kept) {
      const to = path.join(dest, e.rel);
      mkdirSync(path.dirname(to), { recursive: true });
      copyFileSync(e.abs, to);
    }
    const previous = existsSync(path.join(dest, 'artpack.json')) ? artPackSchema.parse(JSON.parse(readFileSync(path.join(dest, 'artpack.json'), 'utf8'))) : null;
    const pack = buildPack(o, kept, previous, tile);
    const issues = licenseIssues(pack, !ignored);
    if (issues.length) throw new Error(issues.join('\n'));
    writeFileSync(path.join(dest, 'artpack.json'), JSON.stringify(pack, null, 2) + '\n');
    const manifest = {
      pack: o.pack,
      tileSize: tile,
      importedAt: new Date().toISOString(),
      toMap: kept.filter((e) => e.kind === 'character' || e.kind === 'aseprite' || e.kind === 'atlas').map((e) => e.rel),
      files: entries.map(({ abs: _abs, ...rest }) => rest),
    };
    writeFileSync(path.join(dest, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    updateRegistry(pack, kept.length, !ignored);
    console.log(`✔ ${kept.length} fichiers → ${path.relative(ROOT, dest)} ; ${pack.assets.length} ressources déclarées dans artpack.json`);
    if (manifest.toMap.length) console.log(`  ${manifest.toMap.length} feuilles de personnages/atlas à associer aux identifiants métier (voir docs/asset-pipeline.md)`);
    console.log(`  Essai dans le jeu : http://localhost:5173/?art=${o.pack}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

try {
  main();
} catch (e) {
  console.error(`✖ ${(e as Error).message}`);
  process.exit(1);
}
