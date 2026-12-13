/**
 * Extrait de « LPC Revised » (art d'artistes, OGA-BY 3.0) le tileset intérieur et le mobilier
 * du pack d'art « lpc ». Aucun pixel n'est dessiné : l'outil copie des tuiles et découpe des
 * objets dans les planches d'origine (seule l'ombre de pied de mur est un dégradé calculé).
 *
 *   pnpm art:lpc                         # clone partiel dans .cache/ si besoin
 *   ELEMENTA_LPCR_DIR=/chemin pnpm art:lpc
 *
 * Sorties (content/art/lpc/) : tilesets/interior.png + interior.tiles.json, props/<id>.png,
 * props.json (ancre, collision, lumière, crédits) et artpack.json (registre complet du pack).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { artPackSchema } from '@elementa/core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'content/art/lpc');
const REPO = 'https://github.com/justgook/LPC-rework';
const SRC = process.env.ELEMENTA_LPCR_DIR ?? path.join(ROOT, '.cache/art-sources/lpc-revised');
const T = 32;

if (!existsSync(path.join(SRC, '.git')) && !existsSync(path.join(SRC, 'Structure'))) {
  mkdirSync(path.dirname(SRC), { recursive: true });
  console.log(`Clone partiel de ${REPO} → ${SRC}`);
  execFileSync('git', ['clone', '--depth', '1', '--filter=blob:none', '--no-checkout', REPO, SRC], { stdio: 'inherit' });
}
const isGit = existsSync(path.join(SRC, '.git'));
const revision = isGit ? execFileSync('git', ['rev-parse', 'HEAD'], { cwd: SRC }).toString().trim() : 'inconnue';

const cache = new Map<string, PNG>();
function sheet(rel: string): PNG {
  if (!cache.has(rel)) {
    const file = path.join(SRC, rel);
    if (!existsSync(file) && isGit) execFileSync('git', ['checkout', 'HEAD', '--', rel], { cwd: SRC, stdio: 'ignore' });
    cache.set(rel, PNG.sync.read(readFileSync(file)));
  }
  return cache.get(rel)!;
}

function blank(w: number, h: number) {
  return new PNG({ width: w, height: h });
}

function copy(dst: PNG, src: PNG, sx: number, sy: number, w: number, h: number, dx: number, dy: number, blend = false) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (sx + x < 0 || sy + y < 0 || sx + x >= src.width || sy + y >= src.height) continue;
      if (dx + x < 0 || dy + y < 0 || dx + x >= dst.width || dy + y >= dst.height) continue;
      const si = ((sy + y) * src.width + sx + x) * 4;
      const di = ((dy + y) * dst.width + dx + x) * 4;
      const a = src.data[si + 3]! / 255;
      if (!blend || dst.data[di + 3] === 0) {
        if (blend && a === 0) continue;
        src.data.copy(dst.data, di, si, si + 4);
        continue;
      }
      if (a === 0) continue;
      const da = dst.data[di + 3]! / 255;
      const oa = a + da * (1 - a);
      for (let k = 0; k < 3; k++) dst.data[di + k] = Math.round((src.data[si + k]! * a + dst.data[di + k]! * da * (1 - a)) / oa);
      dst.data[di + 3] = Math.round(oa * 255);
    }
}

/* ================================ Tileset ================================ */

const W = 'Structure/Walls/Painted Walls.png';
const BORDER = 'Structure/Wall Borders/Plain Edged Border.png';
const tiles: { name: string; collides?: boolean; draw: (dst: PNG, x: number, y: number) => void }[] = [{ name: 'empty', draw: () => {} }];
const tile = (name: string, rel: string, sx: number, sy: number, collides = false) =>
  tiles.push({ name, collides, draw: (d, x, y) => copy(d, sheet(rel), sx, sy, T, T, x, y) });

// Sols (une tuile = un motif raccordable)
const floors: Record<string, [string, number, number][]> = {
  'floor-hall': [['Structure/Floor/Tile C.png', 0, 0], ['Structure/Floor/Tile C.png', 32, 0], ['Structure/Floor/Tile C.png', 0, 32], ['Structure/Floor/Tile C.png', 32, 32]],
  'floor-library': [['Structure/Floor/Wood Floor A.png', 32, 0], ['Structure/Floor/Wood Floor A.png', 32, 32], ['Structure/Floor/Wood Floor A.png', 32, 64]],
  'floor-lab': [['Structure/Floor/Tile A.png', 32, 0]],
  'floor-corridor': [['Structure/Floor/Herringbone A.png', 0, 0]],
};
for (const [name, list] of Object.entries(floors)) list.forEach(([rel, sx, sy], i) => tile(`${name}-${i}`, rel, sx, sy));

// Façades de murs (3 tuiles de haut) : colonnes gauche / milieu / droite, couleur = case de « Painted Walls ».
const paints: Record<string, [number, number]> = { hall: [2, 0], library: [12, 0], lab: [8, 0], corridor: [3, 0] };
for (const [room, [c, r]] of Object.entries(paints))
  for (const [col, cx] of [['l', 0], ['m', 1], ['r', 2]] as const)
    for (let row = 0; row < 3; row++) tile(`wall-${room}-${col}${row}`, W, c * 96 + cx * T, r * 128 + row * T, true);

// Lambris (bas de façade) : bois sombre (bibliothèque), blanc (hall)
for (const [name, sy] of [['wainscot-dark', 0], ['wainscot-white', 32]] as const)
  for (const [col, sx] of [['l', 0], ['m', 32], ['r', 64]] as const) tile(`${name}-${col}`, 'Structure/Walls/Half-Wall Paneling A.png', sx, sy, true);

// Fenêtre (verre clair) : arc, vitrage, appui
const WIN = 'Structure/Windows/Stone Windows A.png';
tile('window-0', WIN, 32, 0, true);
tile('window-1', WIN, 32, 32, true);
tile('window-2', WIN, 32, 96, true);

// Dessus de murs (« ceiling ») : bordure claire autour d'un vide sombre, choisie selon les voisins.
// Cases du bloc « Plain Edged Border » : bloc 3×3 (x 1..3, y 0..2), colonne (x 0), ligne (y 3), isolé (0,3).
for (const [name, [cx, cy]] of Object.entries({
  'top-tl': [1, 0], 'top-t': [2, 0], 'top-tr': [3, 0], 'top-l': [1, 1], 'top-c': [2, 1], 'top-r': [3, 1], 'top-bl': [1, 2], 'top-b': [2, 2], 'top-br': [3, 2],
  'top-vt': [0, 0], 'top-vm': [0, 1], 'top-vb': [0, 2], 'top-hl': [1, 3], 'top-hm': [2, 3], 'top-hr': [3, 3], 'top-o': [0, 3],
} as Record<string, [number, number]>))
  tiles.push({
    name,
    collides: true,
    draw: (d, x, y) => {
      // Fond sombre (vide au-dessus des murs) puis la bordure d'origine par-dessus.
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) d.data.set([16, 27, 35, 255], ((y + j) * d.width + x + i) * 4);
      copy(d, sheet(BORDER), cx * T, cy * T, T, T, x, y, true);
    },
  });

// Ombre portée au pied des murs : dégradé calculé (ombre = génération procédurale autorisée).
const shadow = (name: string, fn: (i: number, j: number) => number) =>
  tiles.push({
    name,
    draw: (d, x, y) => {
      for (let j = 0; j < T; j++)
        for (let i = 0; i < T; i++) {
          const a = Math.round(255 * fn(i, j));
          if (a > 0) d.data.set([10, 16, 24, a], ((y + j) * d.width + x + i) * 4);
        }
    },
  });
shadow('shadow-top', (_i, j) => 0.42 * Math.max(0, 1 - j / 22) ** 1.6);
shadow('shadow-left', (i) => 0.3 * Math.max(0, 1 - i / 14) ** 1.6);
shadow('shadow-right', (i) => 0.3 * Math.max(0, 1 - (T - 1 - i) / 14) ** 1.6);
shadow('shadow-corner', (i, j) => Math.max(0.42 * Math.max(0, 1 - j / 22) ** 1.6, 0.3 * Math.max(0, 1 - i / 14) ** 1.6));

const COLS = 8;
const tileset = blank(COLS * T, Math.ceil(tiles.length / COLS) * T);
tiles.forEach((t, i) => t.draw(tileset, (i % COLS) * T, Math.floor(i / COLS) * T));
mkdirSync(path.join(OUT, 'tilesets'), { recursive: true });
writeFileSync(path.join(OUT, 'tilesets/interior.png'), PNG.sync.write(tileset));
writeFileSync(
  path.join(OUT, 'tilesets/interior.tiles.json'),
  JSON.stringify({ tileWidth: T, tileHeight: T, columns: COLS, count: tiles.length, tiles: Object.fromEntries(tiles.map((t, i) => [t.name, { index: i, collides: !!t.collides }])) }, null, 2) + '\n',
);

/* ================================ Mobilier ================================ */

interface Part {
  sheet: string;
  x: number;
  y: number;
  w: number;
  h: number;
  dx?: number;
  dy?: number;
}
interface PropSpec {
  parts: Part[];
  /** Emprise au sol (px, relative au coin haut-gauche de l'objet détouré). `true` = bande basse auto. */
  collision?: { x: number; y: number; w: number; h: number } | 'base' | 'full';
  layer?: 'floor' | 'object' | 'wall';
  light?: { color: string; radius: number; intensity?: number; offset?: { x: number; y: number }; flicker?: boolean };
  occludes?: boolean;
  description: string;
}
const F = 'Objects/Furniture/';
const S = 'Objects/Small Items/';
const WI = 'Objects/Wall Items/';
const p = (sheetRel: string, x: number, y: number, w: number, h: number, dx = 0, dy = 0): Part => ({ sheet: sheetRel, x, y, w, h, dx, dy });

const PROPS: Record<string, PropSpec> = {
  // Bibliothèque
  'bookshelf-a': { parts: [p(`${F}Cabinet.png`, 64, 96, 32, 96)], collision: 'base', description: 'Bibliothèque haute garnie' },
  'bookshelf-b': { parts: [p(`${F}Cabinet.png`, 96, 96, 32, 96)], collision: 'base', description: 'Bibliothèque haute garnie (variante)' },
  'bookshelf-c': { parts: [p(`${F}Cabinet.png`, 128, 96, 32, 96)], collision: 'base', description: 'Bibliothèque haute garnie (variante)' },
  'reading-table': { parts: [p(`${F}Desk, Office.png`, 131, 80, 58, 35)], collision: 'base', description: 'Table de lecture en bois' },
  'armchair': { parts: [p(`${F}Seating/Sofa Set, Casual A.png`, 12, 17, 40, 38)], collision: 'base', description: 'Fauteuil' },
  'rug-vine': { parts: [p(`${F}Rugs/Swirling Vine Rug.png`, 0, 0, 160, 64)], layer: 'floor', occludes: false, description: 'Tapis à volutes' },
  'rug-diamond': { parts: [p(`${F}Rugs/Diamond Rug, tiling.png`, 0, 0, 96, 96)], layer: 'floor', occludes: false, description: 'Tapis à losanges' },
  'floor-lamp': { parts: [p(`${F}Lighting, Floor.png`, 0, 64, 33, 52)], collision: { x: 4, y: 44, w: 12, h: 6 }, light: { color: '#ffc98a', radius: 110, intensity: 0.8, offset: { x: 10, y: -44 } }, description: 'Lampadaire liseuse' },
  'table-lamp': { parts: [p(`${S}Lighting, Table.png`, 4, 0, 24, 31)], occludes: false, light: { color: '#ffcf87', radius: 80, intensity: 0.6, offset: { x: 0, y: -20 } }, description: 'Lampe de table' },
  'grandfather-clock': { parts: [p(`${F}Clock, Grandfather.png`, 7, 22, 18, 71)], collision: 'base', description: 'Horloge comtoise' },
  // Hall
  'sofa': { parts: [p(`${F}Seating/Sofa Set, Casual A.png`, 129, 65, 62, 31)], collision: 'full', description: 'Canapé (vu de dos)' },
  'sofa-front': { parts: [p(`${F}Seating/Sofa Set, Casual A.png`, 129, 0, 62, 63)], collision: 'base', description: 'Canapé avec accoudoirs' },
  'planter-tree': { parts: [p(`${F}Planter.png`, 64, 0, 32, 84)], collision: 'base', description: 'Plante en pot (arbuste)' },
  'planter-palm': { parts: [p(`${F}Planter.png`, 128, 40, 32, 44)], collision: 'base', description: 'Plante en pot (palmier)' },
  'planter-box': { parts: [p(`${F}Planter.png`, 0, 30, 64, 54)], collision: 'base', description: 'Jardinière fleurie' },
  'water-cooler': { parts: [p(`${F}Water Cooler.png`, 8, 9, 18, 53)], collision: 'base', description: 'Fontaine à eau' },
  'vending-machine': { parts: [p(`${F}Vending Machine.png`, 16, 0, 80, 64)], collision: 'base', light: { color: '#bfe6ff', radius: 70, intensity: 0.5, offset: { x: 0, y: -30 } }, description: 'Distributeurs' },
  'wall-sconce': { parts: [p(`${WI}Lighting, Wall.png`, 0, 43, 64, 19)], layer: 'wall', occludes: false, light: { color: '#ffd9a0', radius: 130, intensity: 0.55, offset: { x: 0, y: -6 } }, description: 'Applique murale double' },
  'painting-landscape': { parts: [p(`${WI}Paintings, Landscape.png`, 7, 69, 81, 25)], layer: 'wall', occludes: false, description: 'Tableau (paysage)' },
  'painting-abstract': { parts: [p(`${WI}Paintings, Abstract.png`, 141, 1, 39, 30)], layer: 'wall', occludes: false, description: 'Tableau abstrait' },
  'bin': { parts: [p(`${F}Bin.png`, 39, 3, 18, 28)], collision: 'base', description: 'Corbeille' },
  // Laboratoire
  'lab-bench': { parts: [p(`${F}Countertop.png`, 96, 138, 96, 48)], collision: 'base', description: 'Paillasse' },
  'lab-bench-sink': { parts: [p(`${F}Countertop.png`, 96, 138, 96, 48), p(`${F}Sink, Countertop.png`, 3, 0, 30, 29, 8, -6), p(`${F}Sink, Countertop.png`, 33, 0, 31, 29, 56, -6)], collision: 'base', description: 'Paillasse avec éviers' },
  'glass-cabinet': { parts: [p(`${F}Cabinet.png`, 0, 192, 32, 96)], collision: 'base', description: 'Armoire vitrée' },
  'glassware-cabinet': { parts: [p(`${F}Cabinet.png`, 96, 192, 32, 96)], collision: 'base', description: 'Vaisselier (verrerie)' },
  'workbench': { parts: [p(`${F}Table, Workshop.png`, 64, 0, 64, 58)], collision: 'base', description: 'Table de travail' },
  'desk-lamp': { parts: [p(`${S}Lighting, Table.png`, 202, 32, 17, 23)], occludes: false, light: { color: '#eaf6ff', radius: 80, intensity: 0.9, offset: { x: 0, y: -16 } }, description: 'Lampe d’atelier articulée' },
  'laptop': { parts: [p(`${S}Laptop.png`, 38, 6, 19, 22)], occludes: false, light: { color: '#7cc8ff', radius: 40, intensity: 0.6, offset: { x: 0, y: -12 } }, description: 'Ordinateur portable allumé' },
  'fridge': { parts: [p(`${F}Fridge.png`, 32, 0, 32, 64)], collision: 'base', description: 'Réfrigérateur à réactifs' },
  'copy-machine': { parts: [p(`${F}Copy Machine.png`, 5, 18, 53, 45)], collision: 'base', description: 'Photocopieur' },
  'office-desk': { parts: [p(`${F}Desk, Office.png`, 3, 80, 58, 35)], collision: 'base', description: 'Bureau' },
  'office-chair': { parts: [p(`${F}Seating/Chair, Office.png`, 4, 3, 24, 29)], occludes: false, description: 'Chaise de bureau' },
  'papers': { parts: [p(`${S}Loose Paper.png`, 72, 67, 15, 19)], occludes: false, description: 'Pile de copies' },
  'boxes': { parts: [p(`${S}Boxes.png`, 34, 4, 28, 22)], collision: 'base', description: 'Cartons' },
  'coffee-maker': { parts: [p(`${S}Coffee Maker.png`, 8, 2, 15, 30)], collision: 'base', description: 'Machine à café' },
};

/** Détoure (supprime les marges transparentes). */
function trim(img: PNG): { img: PNG; ox: number; oy: number } {
  let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++)
      if (img.data[(y * img.width + x) * 4 + 3]! > 0) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  const out = blank(x1 - x0 + 1, y1 - y0 + 1);
  copy(out, img, x0, y0, out.width, out.height, 0, 0);
  return { img: out, ox: x0, oy: y0 };
}

mkdirSync(path.join(OUT, 'props'), { recursive: true });
const propMeta: Record<string, unknown> = {};
const credits = new Map<string, string>();
for (const [id, spec] of Object.entries(PROPS)) {
  const minX = Math.min(...spec.parts.map((q) => q.dx ?? 0));
  const minY = Math.min(...spec.parts.map((q) => q.dy ?? 0));
  const w = Math.max(...spec.parts.map((q) => (q.dx ?? 0) - minX + q.w));
  const h = Math.max(...spec.parts.map((q) => (q.dy ?? 0) - minY + q.h));
  const canvas = blank(w, h);
  for (const q of spec.parts) {
    copy(canvas, sheet(q.sheet), q.x, q.y, q.w, q.h, (q.dx ?? 0) - minX, (q.dy ?? 0) - minY, true);
    credits.set(path.dirname(q.sheet), path.join(path.dirname(q.sheet), 'Credits.txt'));
  }
  const { img } = trim(canvas);
  writeFileSync(path.join(OUT, 'props', `${id}.png`), PNG.sync.write(img));
  const base = { x: 2, y: Math.max(0, img.height - Math.min(18, Math.round(img.height * 0.4))), w: img.width - 4, h: Math.min(18, Math.round(img.height * 0.4)) - 2 };
  const collision = spec.collision === 'base' ? base : spec.collision === 'full' ? { x: 0, y: 0, w: img.width, h: img.height } : spec.collision;
  propMeta[id] = {
    file: `props/${id}.png`,
    width: img.width,
    height: img.height,
    description: spec.description,
    layer: spec.layer ?? 'object',
    occludes: spec.occludes ?? (spec.layer ?? 'object') === 'object',
    ...(collision && (spec.layer ?? 'object') === 'object' ? { collision } : {}),
    ...(spec.light ? { light: { intensity: 1, offset: { x: 0, y: 0 }, flicker: false, ...spec.light } } : {}),
    sources: spec.parts.map((q) => q.sheet),
  };
}
writeFileSync(path.join(OUT, 'props.json'), JSON.stringify(propMeta, null, 2) + '\n');
// Porte animée (Lanea Zimmerman, Eliza Wyatt) : frames 3 → 0 de la planche = fermée → ouverte vers l'intérieur.
// Chaque frame est recadrée sur 40×80 px autour du battant (charnière à gauche).
const DOOR_SHEET = 'Structure/Doors/32x64px Doors/15 Panel Door A.png';
const DOOR = { w: 40, h: 80, sx: 24, sy: 20 };
const door = blank(DOOR.w * 4, DOOR.h);
[3, 2, 1, 0].forEach((col, k) => copy(door, sheet(DOOR_SHEET), col * 64 + DOOR.sx, DOOR.sy, DOOR.w, DOOR.h, k * DOOR.w, 0));
writeFileSync(path.join(OUT, 'props', 'door-panel.png'), PNG.sync.write(door));
credits.set('Structure/Doors', 'Structure/Doors/Credits.txt');


// Crédits détaillés (copie des fiches « Credits.txt » des dossiers utilisés)
for (const rel of ['Structure/Walls', 'Structure/Floor', 'Structure/Windows', 'Structure/Wall Borders']) credits.set(rel, `${rel}/Credits.txt`);
let creditText = `# Crédits — ressources « LPC Revised » utilisées par le pack d'art lpc\n\nSource : ${REPO} (révision ${revision}).\nLicence : OGA-BY 3.0 (https://static.opengameart.org/OGA-BY-3.0.txt) — usage libre, y compris commercial, avec attribution.\nLes fichiers de content/art/lpc/tilesets et content/art/lpc/props sont des découpes et assemblages de ces planches.\n`;
for (const [dir, rel] of [...credits.entries()].sort()) {
  const file = path.join(SRC, rel);
  if (!existsSync(file) && isGit) execFileSync('git', ['checkout', 'HEAD', '--', rel], { cwd: SRC, stdio: 'ignore' });
  if (existsSync(file)) creditText += `\n## ${dir}\n\n${readFileSync(file, 'utf8').trim()}\n`;
}
writeFileSync(path.join(OUT, 'CREDITS-lpc-revised.md'), creditText);

/* ============================ Registre du pack ============================ */

const chars = JSON.parse(readFileSync(path.join(OUT, 'credits-characters.json'), 'utf8')) as { rows: string[]; layers: Record<string, { authors: string[] }> };
const CHAR_IDS = ['player', 'npc-ionis', 'npc-leo', 'npc-kelvin', ...Array.from({ length: 6 }, (_, i) => `classmate-${i}`)];
const DIRS = ['up', 'left', 'down', 'right'] as const;
const ANIM_COLS: Record<string, number> = { walk: 9, idle: 2, emote: 3, sit: 3 };
const animations: Record<string, { frames: number[]; fps: number; repeat: number }> = {};
chars.rows.forEach((anim, ai) =>
  DIRS.forEach((dir, di) => {
    const row = ai * 4 + di;
    const n = ANIM_COLS[anim]!;
    const frames = anim === 'walk' ? Array.from({ length: 8 }, (_, k) => row * 9 + 1 + k) : Array.from({ length: n }, (_, k) => row * 9 + k);
    animations[`${anim}-${dir}`] = { frames, fps: anim === 'walk' ? 11 : anim === 'idle' ? 2 : 6, repeat: anim === 'emote' ? 0 : -1 };
    if (anim === 'walk') animations[`stand-${dir}`] = { frames: [row * 9], fps: 1, repeat: 0 };
  }),
);
const authors = (list: string[]) => [...new Set(list)].slice(0, 40);

const pack = artPackSchema.parse({
  id: 'lpc',
  title: 'ELEMENTA × LPC (Art Benchmark)',
  version: '0.1.0',
  tileSize: 32,
  fallback: 'classic',
  maps: { academie: 'maps/academie.tmj', reserve: 'maps/reserve.tmj' },
  sources: [
    {
      id: 'ulpc',
      title: 'Universal LPC Spritesheet Character Generator',
      authors: authors(Object.values(chars.layers).flatMap((l) => l.authors)),
      licenses: ['CC-BY-SA-3.0', 'GPL-3.0', 'OGA-BY-3.0'],
      urls: ['https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator'],
      credits: 'credits-characters.json',
      notes: 'Personnages composés par tools/assets/lpc-characters.ts à partir des calques d’origine (aucun pixel redessiné).',
    },
    {
      id: 'lpc-revised',
      title: 'LPC Revised (Eliza Wyatt et contributeurs)',
      authors: ['Eliza Wyatt (DeathsDarling)', 'Lanea Zimmerman (Sharm)', 'Stephen Challener (Redshrike)', 'BlueCarrot16', 'BenCreating', 'Durrani', 'YuriNikolai', 'Craftpix.net 2D Game Assets', 'Salvador Oblea Jr. (joblea)'],
      licenses: ['OGA-BY-3.0'],
      urls: [REPO, 'https://opengameart.org/users/deaths-darling'],
      credits: 'CREDITS-lpc-revised.md',
    },
    { id: 'elementa', title: 'ELEMENTA (moteur)', authors: ['Équipe ELEMENTA'], licenses: ['project-original'], notes: 'Ombres calculées (dégradés) et repli temporaire du robot Bécher.' },
  ],
  assets: [
    { id: 'interior', category: 'tileset', source: 'lpc-revised', file: 'tilesets/interior.png', tileWidth: T, tileHeight: T },
    ...CHAR_IDS.map((id) => ({
      id,
      category: 'character',
      source: 'ulpc',
      file: `characters/${id}.png`,
      frame: { width: 64, height: 64 },
      anchor: { x: 32, y: 60 },
      visibleHeight: 46,
      body: { x: -9, y: -8, w: 18, h: 9 },
      animations,
      portrait: { file: `characters/${id}-portrait.png` },
    })),
    {
      // Aucun robot dans l'écosystème LPC : repli sur la feuille classique agrandie ×2 (à remplacer).
      id: 'npc-becher',
      category: 'character',
      source: 'elementa',
      file: '../../../assets/sprites/npc-becher.png',
      frame: { width: 16, height: 24 },
      anchor: { x: 8, y: 22.5 },
      visibleHeight: 22,
      body: { x: -6, y: -4, w: 12, h: 5 },
      scale: 2,
      animations: Object.fromEntries(['down', 'left', 'right', 'up'].flatMap((dir, r) => [[`walk-${dir}`, { frames: [0, 1, 2, 3].map((k) => r * 4 + k), fps: 5, repeat: -1 }], [`stand-${dir}`, { frames: [r * 4], fps: 1, repeat: 0 }]])),
    },
    ...Object.entries(propMeta).map(([id, m]) => {
      const meta = m as { file: string; width: number; height: number; description: string; layer: 'floor' | 'object' | 'wall'; occludes: boolean; collision?: object; light?: object };
      return {
        id,
        category: 'prop',
        source: 'lpc-revised',
        file: meta.file,
        description: meta.description,
        anchor: { x: Math.round(meta.width / 2), y: meta.height },
        layer: meta.layer,
        occludes: meta.occludes,
        ...(meta.collision ? { collision: meta.collision } : {}),
        ...(meta.light ? { light: meta.light } : {}),
      };
    }),
    {
      // Porte des objets interactifs : frame 0 fermée, 1-3 ouverture (le moteur la joue à l'ouverture).
      id: 'door-panel',
      category: 'prop',
      source: 'lpc-revised',
      file: 'props/door-panel.png',
      description: 'Porte à panneaux animée (portes des objets interactifs)',
      crop: { x: 0, y: 0, w: DOOR.w, h: DOOR.h },
      frames: [1, 2, 3].map((k) => ({ x: k * DOOR.w, y: 0 })),
      fps: 12,
      anchor: { x: 24, y: 76 },
      occludes: false,
    },
  ],
});
// Apparences importées depuis le studio (sources `studio-*`) : conservées d'une génération à l'autre.
const previousFile = path.join(OUT, 'artpack.json');
if (existsSync(previousFile)) {
  const previous = artPackSchema.safeParse(JSON.parse(readFileSync(previousFile, 'utf8')));
  if (previous.success) {
    const own = (id: string) => id.startsWith('studio-');
    pack.sources.push(...previous.data.sources.filter((s) => own(s.id)));
    pack.assets.push(...previous.data.assets.filter((a) => own(a.source) && !pack.assets.some((b) => b.id === a.id)));
  }
}
writeFileSync(previousFile, JSON.stringify(pack, null, 2) + '\n');
console.log(`✔ tileset ${tiles.length} tuiles, ${Object.keys(PROPS).length} objets, registre ${pack.assets.length} ressources → ${path.relative(ROOT, OUT)}`);
