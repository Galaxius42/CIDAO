/**
 * Génère toutes les ressources graphiques du vertical slice.
 *   pnpm art:generate
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTileDefs, renderTileset, COLUMNS, TILE } from './tileset';
import { humanSheet, robotSheet, LOOKS } from './characters';
import { electron, neutron, pixel, proton, questMarker, softDot, sparkle, talkBubble } from './fx';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PACK = path.join(ROOT, 'content/packs/academie-elementa/tilesets');
const ASSETS = path.join(ROOT, 'apps/game/public/assets');

const defs = buildTileDefs();
renderTileset(defs).save(path.join(PACK, 'academie.png'));
const index = Object.fromEntries(defs.map((d, i) => [d.name, { index: i, collides: !!d.collides }]));
writeFileSync(
  path.join(PACK, 'academie.tiles.json'),
  JSON.stringify({ tileWidth: TILE, tileHeight: TILE, columns: COLUMNS, count: defs.length, tiles: index }, null, 2) + '\n',
);

for (const [key, look] of Object.entries(LOOKS)) humanSheet(look).save(path.join(ASSETS, 'sprites', `${key}.png`));
robotSheet().save(path.join(ASSETS, 'sprites', 'npc-becher.png'));

softDot(32).save(path.join(ASSETS, 'fx', 'soft-dot.png'));
softDot(128).save(path.join(ASSETS, 'fx', 'glow.png'));
sparkle().save(path.join(ASSETS, 'fx', 'sparkle.png'));
pixel().save(path.join(ASSETS, 'fx', 'pixel.png'));
proton().save(path.join(ASSETS, 'fx', 'proton.png'));
neutron().save(path.join(ASSETS, 'fx', 'neutron.png'));
electron().save(path.join(ASSETS, 'fx', 'electron.png'));
questMarker().save(path.join(ASSETS, 'fx', 'quest-marker.png'));
talkBubble().save(path.join(ASSETS, 'fx', 'talk-bubble.png'));

console.log(`✔ ${defs.length} tuiles, ${Object.keys(LOOKS).length + 1} personnages, 9 textures FX générés.`);
