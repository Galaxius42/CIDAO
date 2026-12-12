/**
 * Valide tous les packs de `content/packs` (schémas + références croisées + cartes Tiled)
 * et les packs d'art de `content/art` (registre, fichiers, licences, personnages requis).
 *   pnpm content:validate
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { artPackSchema, ContentValidationError, licenseIssues, loadPack, resolveArtAsset, type ArtPack, type ContentPack } from '@elementa/core';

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
      const file = path.join(dir, map.file);
      if (!existsSync(path.join(dir, map.tileset))) issues.push(`tileset manquant : ${map.tileset}`);
      if (map.tilesetNormal && !existsSync(path.join(dir, map.tilesetNormal))) issues.push(`carte de normales manquante : ${map.tilesetNormal}`);
      if (!existsSync(file)) {
        issues.push(`carte manquante : ${map.file}`);
        continue;
      }
      const tmj = JSON.parse(readFileSync(file, 'utf8')) as { layers: { name: string; objects?: { name: string }[] }[]; tilesets: { name: string }[] };
      if (!tmj.tilesets.some((t) => t.name === map.tilesetName)) issues.push(`${map.file} : tileset « ${map.tilesetName} » absent`);
      for (const layer of ['Ground', 'Walls', 'Decor', 'Above', 'Spawns'])
        if (!tmj.layers.some((l) => l.name === layer)) issues.push(`${map.file} : calque « ${layer} » absent`);
      const spawns = new Set(tmj.layers.find((l) => l.name === 'Spawns')?.objects?.map((o) => o.name));
      if (pack.manifest.start.map === map.id && !spawns.has(pack.manifest.start.spawn)) issues.push(`spawn joueur « ${pack.manifest.start.spawn} » absent`);
      for (const npc of pack.npcs.filter((n) => n.map === map.id))
        if (!spawns.has(npc.spawn)) issues.push(`PNJ ${npc.id} : spawn « ${npc.spawn} » absent de ${map.file}`);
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
const characters = new Set(['player', ...loaded.flatMap((p) => p.npcs.map((n) => n.sprite))]);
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
    type Layer = { name: string; type: string; layers?: Layer[]; objects?: { name: string }[] };
    const flat = (ls: Layer[]): Layer[] => ls.flatMap((l) => (l.type === 'group' ? flat(l.layers ?? []) : [l]));
    const layers = flat((JSON.parse(readFileSync(file, 'utf8')) as { layers: Layer[] }).layers);
    const spawns = new Set(layers.filter((l) => l.name === 'Entities' || l.name === 'Spawns').flatMap((l) => l.objects?.map((o) => o.name) ?? []));
    for (const pack of loaded) {
      if (pack.manifest.start.map === mapId && !spawns.has(pack.manifest.start.spawn)) issues.push(`${f} : spawn joueur « ${pack.manifest.start.spawn} » absent`);
      for (const npc of pack.npcs.filter((n) => n.map === mapId)) if (!spawns.has(npc.spawn)) issues.push(`${f} : spawn « ${npc.spawn} » (PNJ ${npc.id}) absent`);
    }
    if (!layers.some((l) => l.name === 'Collisions')) issues.push(`${f} : calque « Collisions » absent`);
  }
  for (const c of characters) if (!resolveArtAsset(artPacks, id, c)) issues.push(`personnage « ${c} » introuvable (ni dans le pack, ni dans ses replis)`);
  issues.push(...licenseIssues(pack, !isIgnored(path.join(dir, 'artpack.json'))));
  if (issues.length) {
    failed = true;
    console.error(`✘ art/${id}\n  - ${issues.join('\n  - ')}`);
  } else console.log(`✔ art/${id} v${pack.version} — ${pack.assets.length} ressources, tuiles ${pack.tileSize} px${pack.fallback ? `, repli ${pack.fallback}` : ''}`);
}
process.exit(failed ? 1 : 0);
