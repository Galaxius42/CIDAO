/**
 * Valide tous les packs de `content/packs` (schémas + références croisées + cartes Tiled).
 *   pnpm content:validate
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ContentValidationError, loadPack } from '@elementa/core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACKS = path.join(ROOT, 'content/packs');
let failed = false;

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
    console.log(`✔ ${id} v${pack.manifest.version} — ${pack.npcs.length} PNJ, ${Object.keys(pack.dialogues).length} dialogues, ${Object.keys(pack.quests).length} quête(s), ${Object.keys(pack.minigames).length} mini-jeu(x), ${pack.emotes.length} réaction(s)`);
  } catch (e) {
    failed = true;
    console.error(`✘ ${id}\n${e instanceof Error ? e.message : String(e)}`);
  }
}
process.exit(failed ? 1 : 0);
