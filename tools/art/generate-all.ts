/**
 * Génère toutes les ressources graphiques du vertical slice.
 *   pnpm art:generate
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTileDefs, renderTileset, renderTilesetNormals, COLUMNS, TILE } from './tileset';
import { humanSheet, robotSheet, LOOKS, CLASSMATE_LOOKS, FRAME_W, FRAME_H } from './characters';
import { normalMap } from './painter';
import { characterTemplate, tileIndexMarkdown, tilesetGuide } from './kit';
import { electron, neutron, pixel, proton, questMarker, softDot, sparkle, talkBubble } from './fx';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PACK = path.join(ROOT, 'content/packs/academie-elementa/tilesets');
const ASSETS = path.join(ROOT, 'apps/game/public/assets');
const KIT = path.join(ROOT, 'docs/art-kit');

const defs = buildTileDefs();
const tileset = renderTileset(defs);
tileset.save(path.join(PACK, 'academie.png'));
// Carte de normales du tileset : même disposition, suffixe _n (relief pour l'éclairage dynamique).
renderTilesetNormals(defs, tileset).save(path.join(PACK, 'academie_n.png'));
const indexOf = new Map(defs.map((d, i) => [d.name, i]));
const index = Object.fromEntries(
  defs.map((d, i) => [
    d.name,
    {
      index: i,
      collides: !!d.collides,
      ...(d.animation ? { animation: d.animation.frames.map((f) => ({ index: indexOf.get(f)!, duration: d.animation!.ms })) } : {}),
    },
  ]),
);
writeFileSync(
  path.join(PACK, 'academie.tiles.json'),
  JSON.stringify({ tileWidth: TILE, tileHeight: TILE, columns: COLUMNS, count: defs.length, tiles: index }, null, 2) + '\n',
);

const sheets: [string, ReturnType<typeof robotSheet>][] = [
  ...Object.entries(LOOKS).map(([key, look]) => [key, humanSheet(look)] as [string, ReturnType<typeof robotSheet>]),
  ['npc-becher', robotSheet()],
  ...CLASSMATE_LOOKS.map((look, i) => [`classmate-${i}`, humanSheet(look)] as [string, ReturnType<typeof robotSheet>]),
];
for (const [key, sheet] of sheets) {
  sheet.save(path.join(ASSETS, 'sprites', `${key}.png`));
  normalMap(sheet, FRAME_W, FRAME_H, 0.9).save(path.join(ASSETS, 'sprites', `${key}_n.png`));
}

// Kit artiste (docs/art-kit) : planches agrandies et annotées + index des tuiles.
tilesetGuide(tileset, TILE, COLUMNS, defs.length).save(path.join(KIT, 'tileset-guide.png'));
characterTemplate(sheets[0]![1], FRAME_W, FRAME_H).save(path.join(KIT, 'character-template.png'));
writeFileSync(path.join(KIT, 'tiles-index.md'), tileIndexMarkdown(defs, COLUMNS));

softDot(32).save(path.join(ASSETS, 'fx', 'soft-dot.png'));
softDot(128).save(path.join(ASSETS, 'fx', 'glow.png'));
sparkle().save(path.join(ASSETS, 'fx', 'sparkle.png'));
pixel().save(path.join(ASSETS, 'fx', 'pixel.png'));
proton().save(path.join(ASSETS, 'fx', 'proton.png'));
neutron().save(path.join(ASSETS, 'fx', 'neutron.png'));
electron().save(path.join(ASSETS, 'fx', 'electron.png'));
questMarker().save(path.join(ASSETS, 'fx', 'quest-marker.png'));
talkBubble().save(path.join(ASSETS, 'fx', 'talk-bubble.png'));

console.log(`✔ ${defs.length} tuiles (+ normal map), ${sheets.length} personnages (+ normal maps), 9 textures FX, kit artiste générés.`);
