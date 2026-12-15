/**
 * Compose les feuilles de personnages du pack d'art « lpc » à partir des calques dessinés par les
 * artistes du Universal LPC Spritesheet Character Generator (corps, tête, cheveux, vêtements…).
 *
 * Aucun pixel n'est dessiné ici : l'outil superpose les calques (ordre zPos du générateur),
 * applique les palettes officielles du générateur (recoloriage) et rassemble les crédits.
 *
 *   pnpm art:lpc                       # clone partiel (sparse, sans historique) dans .cache/
 *   ELEMENTA_ULPC_DIR=/chemin pnpm art:lpc
 *
 * Sorties : content/art/lpc/characters/<id>.png (+ <id>-portrait.png) et credits-characters.json.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'content/art/lpc/characters');
const REPO = 'https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator';
const SRC = process.env.ELEMENTA_ULPC_DIR ?? path.join(ROOT, '.cache/art-sources/ulpc');

const FRAME = 64;
/** Nombre de frames par ligne pour chaque animation LPC (lignes : haut, gauche, bas, droite). */
const ANIM_COLS: Record<string, number> = { walk: 9, idle: 2, emote: 3, sit: 3 };

interface Recipe {
  body: string;
  skin: string;
  layers: [string, string?][];
}
const config = JSON.parse(readFileSync(path.join(ROOT, 'tools/assets/lpc-characters.json'), 'utf8')) as {
  animations: string[];
  characters: Record<string, Recipe>;
};

/* ---------------------------- source (clone partiel) ---------------------------- */

function git(args: string[], cwd = SRC) {
  return execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, GIT_LFS_SKIP_SMUDGE: '1' } }).toString();
}

if (!existsSync(path.join(SRC, '.git')) && !existsSync(path.join(SRC, 'sheet_definitions'))) {
  mkdirSync(path.dirname(SRC), { recursive: true });
  console.log(`Clone partiel de ${REPO} → ${SRC}`);
  execFileSync('git', ['clone', '--depth', '1', '--filter=blob:none', '--no-checkout', REPO, SRC], { stdio: 'inherit' });
}
const isGit = existsSync(path.join(SRC, '.git'));

/** Récupère à la demande les fichiers absents (clone sans blobs). */
function ensure(rel: string[]) {
  const missing = rel.filter((r) => !existsSync(path.join(SRC, r)));
  if (!missing.length || !isGit) return;
  const tracked = new Set(git(['ls-tree', '-r', '--name-only', 'HEAD', '--', ...new Set(missing.map((m) => path.dirname(m)))]).split('\n'));
  const wanted = missing.filter((m) => tracked.has(m));
  for (let i = 0; i < wanted.length; i += 80) git(['checkout', 'HEAD', '--', ...wanted.slice(i, i + 80)]);
}

const readJson = <T>(rel: string): T => {
  ensure([rel]);
  return JSON.parse(readFileSync(path.join(SRC, rel), 'utf8')) as T;
};

/* --------------------------------- images --------------------------------- */

const load = (rel: string): PNG | null => {
  const file = path.join(SRC, rel);
  return existsSync(file) ? PNG.sync.read(readFileSync(file)) : null;
};

function blank(w: number, h: number): PNG {
  return new PNG({ width: w, height: h });
}

/** Superpose `src` (zone sx,sy,w,h) sur `dst` en (dx,dy), alpha « over ». */
function over(dst: PNG, src: PNG, sx: number, sy: number, w: number, h: number, dx: number, dy: number) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (sx + x >= src.width || sy + y >= src.height) continue;
      const si = ((sy + y) * src.width + sx + x) * 4;
      const a = src.data[si + 3]! / 255;
      if (a === 0) continue;
      const di = ((dy + y) * dst.width + dx + x) * 4;
      const da = dst.data[di + 3]! / 255;
      const oa = a + da * (1 - a);
      for (let k = 0; k < 3; k++) dst.data[di + k] = Math.round((src.data[si + k]! * a + dst.data[di + k]! * da * (1 - a)) / oa);
      dst.data[di + 3] = Math.round(oa * 255);
    }
}

const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];

/** Recoloriage par palette (même principe que le générateur : correspondance à ±1 par canal). */
function recolor(img: PNG, from: string[], to: string[]): PNG {
  const pairs = from.map((f, i) => [hexRgb(f), hexRgb(to[i] ?? to[to.length - 1]!)] as const);
  const out = blank(img.width, img.height);
  img.data.copy(out.data);
  for (let i = 0; i < out.data.length; i += 4) {
    if (out.data[i + 3] === 0) continue;
    for (const [a, b] of pairs)
      if (Math.abs(out.data[i]! - a[0]) <= 1 && Math.abs(out.data[i + 1]! - a[1]) <= 1 && Math.abs(out.data[i + 2]! - a[2]) <= 1) {
        out.data[i] = b[0];
        out.data[i + 1] = b[1];
        out.data[i + 2] = b[2];
        break;
      }
  }
  return out;
}

/* ------------------------------- définitions ------------------------------- */

interface SheetDef {
  name: string;
  match_body_color?: boolean;
  variants?: string[];
  recolors?: { material?: string; color_1?: { material: string } };
  credits?: { file: string; authors: string[]; licenses: string[]; urls: string[]; notes?: string }[];
  [layer: `layer_${number}`]: Record<string, string | number> | undefined;
}

const palettes = new Map<string, { base: string; colors: Record<string, string[]> }>();
function palette(material: string) {
  if (!palettes.has(material)) {
    const meta = readJson<{ base: string }>(`palette_definitions/${material}/meta_${material}.json`);
    palettes.set(material, { base: meta.base, colors: readJson<Record<string, string[]>>(`palette_definitions/${material}/${material}_ulpc.json`) });
  }
  return palettes.get(material)!;
}

interface Layer {
  z: number;
  image: (anim: string) => PNG | null;
  def: SheetDef;
  dir: string;
}

function layersOf(defPath: string, color: string | undefined, recipe: Recipe): Layer[] {
  const def = readJson<SheetDef>(`sheet_definitions/${defPath}`);
  const out: Layer[] = [];
  for (let n = 1; n < 10; n++) {
    const L = def[`layer_${n}`];
    if (!L) break;
    const dir = L[recipe.body] as string | undefined;
    if (!dir) throw new Error(`${defPath} : pas de calque pour le corps « ${recipe.body} »`);
    const material = def.recolors?.material ?? def.recolors?.color_1?.material;
    const variant = def.variants ? (color ?? def.variants[0]!).replace(/ /g, '_') : null;
    out.push({
      z: Number(L.zPos),
      def,
      dir,
      image: (anim) => {
        const rel = variant ? `spritesheets/${dir}${anim}/${variant}.png` : `spritesheets/${dir}${anim}.png`;
        ensure([rel]);
        const img = load(rel);
        if (!img || !material || variant) return img;
        const p = palette(material);
        const target = def.match_body_color || material === 'body' ? recipe.skin : color;
        if (!target || target === p.base) return img;
        if (!p.colors[target]) throw new Error(`${defPath} : couleur « ${target} » absente de la palette ${material}`);
        return recolor(img, p.colors[p.base]!, p.colors[target]!);
      },
    });
  }
  return out;
}

/* -------------------------------- composition ------------------------------- */

mkdirSync(OUT, { recursive: true });
const credits: Record<string, { authors: string[]; licenses: string[]; urls: string[]; notes?: string; files: string[] }> = {};
const animRows = config.animations;
const width = FRAME * Math.max(...animRows.map((a) => ANIM_COLS[a]!));
const height = FRAME * 4 * animRows.length;

for (const [id, recipe] of Object.entries(config.characters)) {
  const layers = [
    ...layersOf('body/body.json', undefined, recipe),
    ...recipe.layers.flatMap(([def, color]) => layersOf(def, color, recipe)),
  ].sort((a, b) => a.z - b.z);
  const sheet = blank(width, height);
  animRows.forEach((anim, ai) => {
    const cols = ANIM_COLS[anim]!;
    for (const layer of layers) {
      let img = layer.image(anim);
      // Calque sans cette animation (ex. blouse) : on réutilise la pose de repos de la marche.
      if (!img) {
        const walk = layer.image('walk');
        if (!walk) continue;
        img = blank(cols * FRAME, 4 * FRAME);
        for (let r = 0; r < 4; r++) for (let c = 0; c < cols; c++) over(img, walk, 0, r * FRAME, FRAME, FRAME, c * FRAME, r * FRAME);
      }
      over(sheet, img, 0, 0, cols * FRAME, 4 * FRAME, 0, ai * 4 * FRAME);
    }
  });
  writeFileSync(path.join(OUT, `${id}.png`), PNG.sync.write(sheet));

  // Portrait : tête de face (pose de repos), 32×32.
  const portrait = blank(32, 32);
  over(portrait, sheet, 16, animRows.indexOf('idle') * 4 * FRAME + 2 * FRAME + 8, 32, 32, 0, 0);
  writeFileSync(path.join(OUT, `${id}-portrait.png`), PNG.sync.write(portrait));

  for (const layer of layers)
    for (const c of layer.def.credits ?? []) {
      if (!layer.dir.startsWith(c.file.replace(/\/?$/, '/')) && !layer.dir.startsWith(c.file)) continue;
      const key = c.file;
      credits[key] ??= { authors: c.authors, licenses: c.licenses, urls: c.urls, notes: c.notes, files: [] };
      if (!credits[key].files.includes(id)) credits[key].files.push(id);
    }
  console.log(`✔ ${id} (${layers.length} calques)`);
}

writeFileSync(path.join(OUT, '..', 'credits-characters.json'), JSON.stringify({ generator: REPO, revision: isGit ? git(['rev-parse', 'HEAD']).trim() : 'inconnue', frame: FRAME, rows: animRows, layers: credits }, null, 2) + '\n');
console.log(`Feuilles ${width}×${height} (frames ${FRAME}×${FRAME}) → ${path.relative(ROOT, OUT)}`);
