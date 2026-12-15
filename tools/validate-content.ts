/**
 * Valide tous les packs de `content/packs` (schémas + références croisées + cartes Tiled)
 * et les packs d'art de `content/art` (registre, fichiers, licences, personnages requis).
 *   pnpm content:validate
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { artPackSchema, ContentValidationError, licenseIssues, findLayer, loadPack, mapContentIssues, resolveArtAsset, type ArtPack, type ContentPack, type TiledMap } from '@elementa/core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACKS = path.join(ROOT, 'content/packs');
let failed = false;
const loaded: ContentPack[] = [];

for (const id of readdirSync(PACKS)) {
  const dir = path.join(PACKS, id);
  try {
    const pack = await loadPack(async (rel) => JSON.parse(readFileSync(path.join(dir, rel), 'utf8')));
    const issues: string[] = [];
    for (const map of pack.manifest.maps) {
      // Carte propre à un pack d'art (pas de version classique) : vérifiée avec les packs d'art.
      if (!map.file || !map.tileset || !map.tilesetName) continue;
      const file = path.join(dir, map.file);
      if (!existsSync(path.join(dir, map.tileset))) issues.push(`tileset manquant : ${map.tileset}`);
      if (map.tilesetNormal && !existsSync(path.join(dir, map.tilesetNormal))) issues.push(`carte de normales manquante : ${map.tilesetNormal}`);
      if (!existsSync(file)) {
        issues.push(`carte manquante : ${map.file}`);
        continue;
      }
      const tmj = JSON.parse(readFileSync(file, 'utf8')) as TiledMap;
      if (!tmj.tilesets.some((t) => t.name === map.tilesetName)) issues.push(`${map.file} : tileset « ${map.tilesetName} » absent`);
      for (const layer of ['Ground', 'Walls', 'Decor', 'Above', 'Spawns'])
        if (!tmj.layers.some((l) => l.name === layer)) issues.push(`${map.file} : calque « ${layer} » absent`);
      issues.push(...mapContentIssues(pack, map.id, tmj, map.file));
    }
    if (issues.length) throw new ContentValidationError(issues);
    loaded.push(pack);
    console.log(`✔ ${id} v${pack.manifest.version} — ${pack.npcs.length} PNJ, ${Object.keys(pack.dialogues).length} dialogues, ${Object.keys(pack.quests).length} quête(s), ${Object.keys(pack.minigames).length} mini-jeu(x), ${pack.emotes.length} réaction(s)`);
  } catch (e) {
    failed = true;
    console.error(`✘ ${id}\n${e instanceof Error ? e.message : String(e)}`);
  }
}

/* Packs d'art : chaque ressource déclarée existe, les licences permettent la publication des
   packs suivis par Git, et chaque personnage du contenu se résout (directement ou par repli). */
const ART = path.join(ROOT, 'content/art');
const artPacks = new Map<string, ArtPack>();
const artDirs = new Map<string, string>();
for (const id of existsSync(ART) ? readdirSync(ART) : []) {
  const file = path.join(ART, id, 'artpack.json');
  if (!existsSync(file)) continue;
  try {
    const pack = artPackSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
    artPacks.set(pack.id, pack);
    artDirs.set(pack.id, path.join(ART, id));
  } catch (e) {
    failed = true;
    console.error(`✘ art/${id}\n${e instanceof Error ? e.message : String(e)}`);
  }
}
const isIgnored = (file: string) => {
  try {
    execFileSync('git', ['check-ignore', '-q', file], { cwd: ROOT });
    return true;
  } catch {
    return false;
  }
};
/** Fichier d'un pack ; un chemin qui sort de content/ vise les ressources publiques du jeu (art classique). */
const artFile = (dir: string, f: string) => {
  const abs = path.resolve(dir, f);
  return abs.startsWith(path.join(ROOT, 'content') + path.sep) ? abs : path.join(ROOT, 'apps/game/public', path.relative(ROOT, abs));
};
const pack_maps = (artId: string) => Object.keys(artPacks.get(artId)?.maps ?? {});
/** Une carte est jouable avec un pack d'art si elle a une version classique ou une version propre à ce pack. */
const playable = (artId: string, mapId: string) =>
  loaded.some((p) => p.manifest.maps.some((m) => m.id === mapId && !!m.file)) || pack_maps(artId).includes(mapId);
/** Personnages requis par un pack d'art : le joueur et les PNJ des cartes jouables avec ce pack. */
const charactersFor = (artId: string) =>
  new Set(['player', ...loaded.flatMap((p) => p.npcs.filter((n) => playable(artId, n.map)).map((n) => n.sprite))]);
for (const [id, pack] of artPacks) {
  const dir = artDirs.get(id)!;
  const issues: string[] = [];
  for (const a of pack.assets) {
    for (const f of [a.file, a.normalMap, a.category === 'character' ? a.portrait?.file : undefined])
      if (f && !existsSync(artFile(dir, f))) issues.push(`${a.id} : fichier manquant ${f}`);
  }
  for (const [mapId, f] of Object.entries(pack.maps)) {
    const file = path.join(dir, f);
    if (!existsSync(file)) {
      issues.push(`carte ${mapId} manquante : ${f}`);
      continue;
    }
    const tmj = JSON.parse(readFileSync(file, 'utf8')) as TiledMap;
    for (const pack of loaded) issues.push(...mapContentIssues(pack, mapId, tmj, f));
    if (!findLayer(tmj, 'Collisions')) issues.push(`${f} : calque « Collisions » absent`);
  }
  for (const pack of loaded)
    for (const m of pack.manifest.maps) if (!m.file && m.art === id && !pack_maps(id).includes(m.id)) issues.push(`carte « ${m.id} » du pack ${pack.manifest.id} absente du pack d’art`);
  for (const c of charactersFor(id)) if (!resolveArtAsset(artPacks, id, c)) issues.push(`personnage « ${c} » introuvable (ni dans le pack, ni dans ses replis)`);
  issues.push(...licenseIssues(pack, !isIgnored(path.join(dir, 'artpack.json'))));
  if (issues.length) {
    failed = true;
    console.error(`✘ art/${id}\n  - ${issues.join('\n  - ')}`);
  } else console.log(`✔ art/${id} v${pack.version} — ${pack.assets.length} ressources, tuiles ${pack.tileSize} px${pack.fallback ? `, repli ${pack.fallback}` : ''}`);
}
// Tenues : la feuille doit exister dans au moins un pack d'art (repli en jeu : tenue de départ).
for (const pack of loaded)
  for (const c of Object.values(pack.cosmetics))
    if (![...artPacks.keys()].some((id) => resolveArtAsset(artPacks, id, c.sprite))) {
      failed = true;
      console.error(`✘ ${pack.manifest.id} › tenue « ${c.id} » : personnage « ${c.sprite} » absent des packs d’art`);
    }
process.exit(failed ? 1 : 0);
