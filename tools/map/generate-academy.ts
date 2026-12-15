/**
 * Génère la carte initiale de l'académie au format Tiled JSON (.tmj).
 *
 * Ce script n'est qu'un point de départ : une fois générée, la carte s'édite dans
 * Tiled (https://www.mapeditor.org). Le moteur ne lit que le .tmj, quel que soit son auteur.
 *   pnpm map:generate
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PACK = path.join(ROOT, 'content/packs/academie-elementa');
const meta = JSON.parse(readFileSync(path.join(PACK, 'tilesets/academie.tiles.json'), 'utf8')) as {
  tileWidth: number;
  tileHeight: number;
  columns: number;
  count: number;
  tiles: Record<string, { index: number; collides: boolean; animation?: { index: number; duration: number }[] }>;
};

const W = 44;
const H = 40;
const T = 16;

type Layer = number[];
const layer = (): Layer => new Array(W * H).fill(0);
const layers = { Ground: layer(), Shade: layer(), Walls: layer(), Decor: layer(), Above: layer() };
type LayerName = keyof typeof layers;

function gid(name: string): number {
  const t = meta.tiles[name];
  if (!t) throw new Error(`Tuile inconnue : ${name}`);
  return t.index + 1;
}

function put(l: LayerName, x: number, y: number, name: string | 0) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  layers[l][y * W + x] = name === 0 ? 0 : gid(name);
}

function fill(l: LayerName, x0: number, y0: number, x1: number, y1: number, name: string | ((x: number, y: number) => string)) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(l, x, y, typeof name === 'string' ? name : name(x, y));
}

/** Pose un objet multi-tuiles (noms en lignes) ; `aboveRows` = lignes du haut dessinées au-dessus du joueur. */
function stamp(x: number, y: number, names: string[][], aboveRows = 0) {
  names.forEach((row, j) => row.forEach((n, i) => put(j < aboveRows ? 'Above' : 'Decor', x + i, y + j, n)));
}

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/* ------------------------------- sols ------------------------------- */
// Cour extérieure
/** Tire une variante pondérée : [[nom, poids], …]. */
const pick = (choices: [string, number][]) => () => {
  const total = choices.reduce((s, [, w]) => s + w, 0);
  let t = rand() * total;
  for (const [name, w] of choices) if ((t -= w) < 0) return name;
  return choices[0]![0];
};
const grassMix = pick([['grass-1', 44], ['grass-2', 44], ['grass-flowers', 7], ['grass-pebbles', 3], ['grass-clover', 4]]);
const pavingMix = pick([['paving', 44], ['paving-2', 44], ['paving-moss', 6], ['paving-cracked', 5]]);
fill('Ground', 0, 0, W - 1, H - 1, grassMix);
fill('Ground', 16, 28, 27, 35, pavingMix);
fill('Ground', 20, 27, 23, H - 1, pavingMix);
// Intérieurs
const wood = (x: number, y: number) => ((x * 7 + y * 13) % 23 === 0 ? 'wood-knot' : (x + y) % 3 ? 'wood-1' : 'wood-2');
fill('Ground', 1, 1, 13, 23, wood);
fill('Ground', 15, 1, 28, 8, wood);
fill('Ground', 15, 10, 28, 24, (x, y) => ((x - 15) % 4 === 1 && (y - 10) % 4 === 1 && (x < 20 || x > 23) ? 'marble-inlay' : (x + y) % 2 ? 'marble-a' : 'marble-b'));
fill('Ground', 30, 1, 42, 23, (x, y) => (x === 36 && y === 17 ? 'lab-floor-drain' : (x * 3 + y) % 5 ? 'lab-floor' : 'lab-floor-2'));
// Tapis : allée centrale et tapis du bureau
const carpet = (x0: number, y0: number, x1: number, y1: number, openTop = false, openBottom = false) =>
  fill('Ground', x0, y0, x1, y1, (x, y) => {
    const v = y === y0 && !openTop ? 't' : y === y1 && !openBottom ? 'b' : '';
    const h = x === x0 ? 'l' : x === x1 ? 'r' : '';
    return `carpet-${v + h || 'c'}`;
  });
carpet(20, 12, 23, 24, true, true);
carpet(19, 6, 24, 8);
fill('Ground', 21, 9, 22, 11, 'carpet-c');
// Portes latérales
fill('Ground', 14, 17, 14, 19, 'marble-a');
fill('Ground', 29, 17, 29, 19, 'marble-b');

/* ------------------------------- murs ------------------------------- */
fill('Walls', 0, 0, W - 1, 0, 'wall-top');
for (const x of [0, 14, 29, 43]) fill('Walls', x, 0, x, 24, 'wall-top');
fill('Walls', 0, 24, W - 1, 24, 'wall-top');
fill('Walls', 15, 9, 28, 9, 'wall-top');
// ouvertures
for (const y of [17, 18, 19]) {
  put('Walls', 14, y, 0);
  put('Walls', 29, y, 0);
}
for (const x of [21, 22]) {
  put('Walls', x, 9, 0);
}
for (const x of [20, 21, 22, 23]) put('Walls', x, 24, 0);

// Faces des murs nord
fill('Walls', 1, 1, 13, 1, 'library-upper');
fill('Walls', 1, 2, 13, 2, 'library-lower');
fill('Walls', 15, 1, 28, 1, 'plaster-upper');
fill('Walls', 15, 2, 28, 2, 'plaster-lower');
fill('Walls', 30, 1, 42, 1, 'lab-wall-upper');
fill('Walls', 30, 2, 42, 2, 'lab-wall-lower');
fill('Walls', 15, 10, 28, 10, 'plaster-upper');
fill('Walls', 15, 11, 28, 11, 'plaster-lower');
for (const x of [21, 22]) {
  put('Walls', x, 10, 0);
  put('Walls', x, 11, 0);
}
// décor mural du bureau et du hall
put('Walls', 16, 1, 'window');
put('Walls', 27, 1, 'window');
put('Walls', 18, 1, 'banner');
put('Walls', 25, 1, 'banner');
put('Walls', 21, 1, 'chalkboard-l');
put('Walls', 22, 1, 'chalkboard-r');
put('Walls', 17, 10, 'banner');
put('Walls', 26, 10, 'banner');
put('Walls', 19, 10, 'periodic-poster');
put('Walls', 24, 10, 'window');
put('Walls', 33, 1, 'periodic-poster');
put('Walls', 15, 10, 'window');
put('Walls', 28, 10, 'window');

// Façade extérieure
fill('Walls', 0, 25, W - 1, 25, (x) => (x % 4 === 2 ? 'facade-window' : 'facade-upper'));
fill('Walls', 0, 26, W - 1, 26, 'facade-lower');
['l', 'm', 'm', 'r'].forEach((s, i) => {
  put('Walls', 20 + i, 25, `door-upper-${s}`);
  put('Walls', 20 + i, 26, `door-lower-${s}`);
});

/* ------------------------------ ombres ------------------------------ */
fill('Shade', 1, 3, 13, 3, 'shade-top');
fill('Shade', 15, 3, 28, 3, 'shade-top');
fill('Shade', 30, 3, 42, 3, 'shade-top');
fill('Shade', 15, 12, 28, 12, 'shade-top');
fill('Shade', 1, 4, 1, 23, 'shade-left');
fill('Shade', 15, 4, 15, 8, 'shade-left');
fill('Shade', 15, 13, 15, 23, 'shade-left');
fill('Shade', 30, 4, 30, 23, 'shade-left');
for (const [x, y] of [[1, 3], [15, 3], [30, 3], [15, 12]] as const) put('Shade', x, y, 'shade-corner');
fill('Shade', 0, 27, W - 1, 27, (x) => (x >= 20 && x <= 23 ? 'empty' : 'shade-top'));

/* ------------------------------ mobilier ----------------------------- */
// Bibliothèque
for (let x = 1; x <= 13; x++) if (x !== 7) stamp(x, 2, [['bookshelf-top'], ['bookshelf-bottom']], 1);
for (const y of [7, 11]) {
  for (let x = 2; x <= 5; x++) stamp(x, y, [['bookshelf-top'], ['bookshelf-bottom']], 1);
  for (let x = 9; x <= 12; x++) stamp(x, y, [['bookshelf-top'], ['bookshelf-bottom']], 1);
}
stamp(3, 17, [['reading-table-l', 'reading-table-r']]);
stamp(9, 17, [['reading-table-l', 'reading-table-r']]);
stamp(3, 21, [['reading-table-l', 'reading-table-r']]);
for (const [x, y] of [[3, 18], [4, 18], [9, 18], [10, 18], [4, 22]] as const) stamp(x, y, [['stool']]);
stamp(12, 22, [['plant']]);
stamp(1, 22, [['plant']]);
stamp(7, 4, [['plant']]);

// Bureau de la Pr Ionis
stamp(18, 4, [['desk-l', 'desk-r']]);
stamp(15, 3, [['plant']]);
stamp(28, 3, [['plant']]);
stamp(26, 3, [['flask-shelf']]);
stamp(17, 3, [['crate']]);

// Grand hall
for (const y of [14, 17, 20, 23]) {
  stamp(16, y - 1, [['column-top'], ['column-bottom']], 1);
  stamp(27, y - 1, [['column-top'], ['column-bottom']], 1);
}
stamp(19, 12, [['plant']]);
stamp(24, 12, [['plant']]);
stamp(18, 22, [['bench-l', 'bench-r']]);
stamp(24, 22, [['bench-l', 'bench-r']]);

// Laboratoire
stamp(35, 3, [['station-tl', 'station-tr'], ['station-bl', 'station-br']]);
for (const x of [31, 32, 40, 41]) stamp(x, 3, [['flask-shelf']]);
for (const [x, y] of [[31, 9], [38, 9], [31, 14], [38, 14], [31, 20], [38, 20]] as const)
  stamp(x, y, [['lab-bench-l', 'lab-bench-m', 'lab-bench-r']]);
stamp(42, 22, [['crate']]);
stamp(42, 23, [['crate']]);
stamp(41, 23, [['crate']]);
stamp(30, 23, [['plant']]);
stamp(34, 10, [['stool']]);
stamp(41, 10, [['stool']]);

// Cour
stamp(20, 30, [0, 1, 2].map((y) => [0, 1, 2, 3].map((x) => `fountain-${x}-${y}`)));
for (const [x, y] of [[2, 29], [7, 32], [2, 35], [11, 36], [36, 29], [40, 33], [34, 36], [29, 30], [13, 29]] as const)
  stamp(x, y, [['tree-tl', 'tree-tr'], ['tree-bl', 'tree-br']], 1);
for (const [x, y] of [[17, 28], [26, 28], [17, 35], [26, 35]] as const) stamp(x, y - 1, [['lamp-top'], ['lamp-bottom']], 1);
stamp(17, 32, [['bench-l', 'bench-r']]);
stamp(25, 32, [['bench-l', 'bench-r']]);
for (const [x, y] of [[6, 28], [10, 30], [15, 37], [28, 37], [32, 28], [39, 30], [5, 38], [42, 36]] as const) stamp(x, y, [['bush']]);
fill('Decor', 0, 28, 0, H - 1, 'hedge');
fill('Decor', W - 1, 28, W - 1, H - 1, 'hedge');
fill('Decor', 0, H - 1, W - 1, H - 1, (x) => (x >= 20 && x <= 23 ? 'empty' : 'hedge'));
for (let i = 0; i < layers.Decor.length; i++) if (layers.Decor[i] === gid('empty')) layers.Decor[i] = 0;
for (let i = 0; i < layers.Shade.length; i++) if (layers.Shade[i] === gid('empty')) layers.Shade[i] = 0;

/* ------------------------------ objets ------------------------------ */
let nextId = 1;
type Prop = { name: string; type: 'string' | 'int' | 'float' | 'bool' | 'color'; value: string | number | boolean };
const point = (name: string, type: string, tx: number, ty: number, properties: Prop[] = []) => ({
  id: nextId++, name, type, x: tx * T, y: ty * T, width: 0, height: 0, point: true, rotation: 0, visible: true, properties,
});
const rect = (name: string, type: string, tx: number, ty: number, tw: number, th: number, properties: Prop[] = []) => ({
  id: nextId++, name, type, x: tx * T, y: ty * T, width: tw * T, height: th * T, rotation: 0, visible: true, properties,
});
const light = (name: string, tx: number, ty: number, color: string, radius: number, intensity: number, flicker = false) =>
  point(name, 'light', tx, ty, [
    { name: 'color', type: 'string', value: color },
    { name: 'radius', type: 'float', value: radius },
    { name: 'intensity', type: 'float', value: intensity },
    { name: 'flicker', type: 'bool', value: flicker },
  ]);

const spawns = [
  point('player-start', 'spawn', 22, 37.5, [{ name: 'facing', type: 'string', value: 'up' }]),
  point('npc-ionis', 'spawn', 22.5, 5.6),
  point('npc-leo', 'spawn', 7.5, 18.4),
  point('npc-becher', 'spawn', 36, 7.2),
  point('npc-kelvin', 'spawn', 24.5, 16.6),
  // Retour de la réserve (porte du laboratoire)
  point('retour-reserve', 'spawn', 38.5, 4.4, [{ name: 'facing', type: 'string', value: 'down' }]),
  // Retour de la rivière d'Argent
  point('depuis-riviere', 'spawn', 22, 36.4, [{ name: 'facing', type: 'string', value: 'up' }]),
];

const lights = [
  light('lustre-hall-1', 22, 15, '#ffd9a0', 170, 1.1),
  light('lustre-hall-2', 22, 20.5, '#ffd9a0', 170, 1.1),
  light('lampe-bureau', 19.4, 4.3, '#ffcf87', 90, 1.4, true),
  light('fenetre-bureau-1', 16.5, 3, '#cfe8ff', 80, 0.9),
  light('fenetre-bureau-2', 27.5, 3, '#cfe8ff', 80, 0.9),
  light('bougie-biblio-1', 5, 17.5, '#ffb25e', 85, 1.4, true),
  light('bougie-biblio-2', 11, 17.5, '#ffb25e', 85, 1.4, true),
  light('bougie-biblio-3', 5, 21.5, '#ffb25e', 85, 1.3, true),
  light('biblio-ambiance', 7, 9, '#ffc98a', 150, 0.6),
  light('station-atomique', 36, 4.5, '#4ee8ff', 140, 1.8),
  light('station-violet', 36, 4, '#a78bfa', 70, 1.2),
  light('paillasse-1', 32.5, 9.3, '#ff6b9a', 60, 0.9),
  light('paillasse-2', 39.5, 14.3, '#9cff6b', 60, 0.9),
  light('paillasse-3', 32.5, 20.3, '#ffd36b', 60, 0.9),
  light('labo-plafonnier', 36.5, 16, '#e6f6ff', 160, 0.7),
  light('lanterne-1', 17.5, 27.4, '#ffd27a', 90, 1.5, true),
  light('lanterne-2', 26.5, 27.4, '#ffd27a', 90, 1.5, true),
  light('lanterne-3', 17.5, 34.4, '#ffd27a', 90, 1.5, true),
  light('lanterne-4', 26.5, 34.4, '#ffd27a', 90, 1.5, true),
  light('fontaine', 22, 31.5, '#7fe1ff', 70, 0.8),
  light('porche', 22, 26, '#ffcf87', 90, 1.2),
];

/** Étalonnage d'ambiance : teinte multipliée, saturation (−1…1) et luminosité, appliqués par la caméra. */
type Grade = { tint: string; saturation: number; brightness: number };
const zone = (name: string, title: string, tx: number, ty: number, tw: number, th: number, g: Grade) =>
  rect(name, 'zone', tx, ty, tw, th, [
    { name: 'title', type: 'string', value: title },
    { name: 'grade-tint', type: 'color', value: g.tint },
    { name: 'grade-saturation', type: 'float', value: g.saturation },
    { name: 'grade-brightness', type: 'float', value: g.brightness },
  ]);
const zones = [
  zone('bibliotheque', 'Bibliothèque', 1, 1, 13, 23, { tint: '#fff2e0', saturation: 0.08, brightness: 1.04 }),
  zone('bureau', 'Bureau de la Pr Ionis', 15, 1, 14, 8, { tint: '#fff5e8', saturation: 0.05, brightness: 1.04 }),
  zone('grand-hall', 'Grand hall', 15, 10, 14, 15, { tint: '#fff8f0', saturation: 0.04, brightness: 0.98 }),
  zone('laboratoire', 'Laboratoire', 30, 1, 13, 23, { tint: '#eef7ff', saturation: 0.12, brightness: 1.05 }),
  zone('cour', "Cour de l'académie", 0, 27, 44, 13, { tint: '#fff6ea', saturation: 0.1, brightness: 1.04 }),
];

/** Objets interactifs du contenu (interactables.json) : le nom du rectangle = identifiant de l'objet. */
const interactions = [
  rect('porte-reserve', 'interaction', 38, 2, 1, 1),
  rect('armoire-reactifs', 'interaction', 40, 3, 2, 1),
  // Aventure : avis de mission et chemin de la rivière d'Argent (sortie sud de la cour)
  rect('tableau-missions', 'interaction', 19, 37, 1, 1),
  rect('chemin-riviere', 'interaction', 21, 38.4, 2, 0.6),
];

/* ------------------------------ export ------------------------------ */
const tileLayer = (id: number, name: LayerName) => ({
  id, name, type: 'tilelayer', width: W, height: H, x: 0, y: 0, opacity: 1, visible: true, data: layers[name],
});
const objectLayer = (id: number, name: string, objects: object[]) => ({
  id, name, type: 'objectgroup', draworder: 'topdown', x: 0, y: 0, opacity: 1, visible: true, objects,
});

const tsRows = Math.ceil(meta.count / meta.columns);
const tilesetJson = {
  firstgid: 1,
  name: 'academie',
  image: '../tilesets/academie.png',
  imagewidth: meta.columns * T,
  imageheight: tsRows * T,
  tilewidth: T,
  tileheight: T,
  columns: meta.columns,
  tilecount: meta.columns * tsRows,
  margin: 0,
  spacing: 0,
  tiles: Object.values(meta.tiles)
    .filter((t) => t.collides || t.animation)
    .map((t) => ({
      id: t.index,
      ...(t.collides ? { properties: [{ name: 'collides', type: 'bool', value: true }] } : {}),
      // Animation au format Tiled : jouée par le moteur (World.animateTiles).
      ...(t.animation ? { animation: t.animation.map((f) => ({ tileid: f.index, duration: f.duration })) } : {}),
    })),
};
const map = {
  type: 'map',
  version: '1.10',
  tiledversion: '1.11.0',
  orientation: 'orthogonal',
  renderorder: 'right-down',
  infinite: false,
  compressionlevel: -1,
  width: W,
  height: H,
  tilewidth: T,
  tileheight: T,
  nextlayerid: 10,
  nextobjectid: nextId,
  properties: [{ name: 'title', type: 'string', value: 'Académie Elementa' }],
  layers: [
    tileLayer(1, 'Ground'),
    tileLayer(2, 'Shade'),
    tileLayer(3, 'Walls'),
    tileLayer(4, 'Decor'),
    tileLayer(5, 'Above'),
    objectLayer(6, 'Spawns', spawns),
    objectLayer(7, 'Lights', lights),
    objectLayer(8, 'Zones', zones),
    objectLayer(9, 'Interactions', interactions),
  ],
  tilesets: [tilesetJson],
};

writeFileSync(path.join(PACK, 'maps/academie.tmj'), JSON.stringify(map) + '\n');
console.log(`✔ Carte ${W}×${H} écrite (${spawns.length} spawns, ${lights.length} lumières, ${zones.length} zones).`);

/* ======================= Réserve de chimie (16×14) ======================= */
{
  const RW = 16;
  const RH = 14;
  const R = { Ground: new Array(RW * RH).fill(0), Shade: new Array(RW * RH).fill(0), Walls: new Array(RW * RH).fill(0), Decor: new Array(RW * RH).fill(0), Above: new Array(RW * RH).fill(0) };
  const rput = (l: LayerName, x: number, y: number, name: string | 0) => {
    if (x >= 0 && y >= 0 && x < RW && y < RH) R[l][y * RW + x] = name === 0 ? 0 : gid(name);
  };
  const rfill = (l: LayerName, x0: number, y0: number, x1: number, y1: number, name: string | ((x: number, y: number) => string)) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) rput(l, x, y, typeof name === 'string' ? name : name(x, y));
  };
  rfill('Ground', 0, 0, RW - 1, RH - 1, (x, y) => ((x * 3 + y) % 5 ? 'lab-floor' : 'lab-floor-2'));
  // Murs : pourtour, cloison (rangée 6) percée en x = 5 pour la porte du stockage.
  rfill('Walls', 0, 0, RW - 1, 0, 'wall-top');
  rfill('Walls', 0, RH - 1, RW - 1, RH - 1, 'wall-top');
  rfill('Walls', 0, 0, 0, RH - 1, 'wall-top');
  rfill('Walls', RW - 1, 0, RW - 1, RH - 1, 'wall-top');
  rfill('Walls', 1, 6, RW - 2, 6, 'wall-top');
  rfill('Walls', 1, 1, RW - 2, 1, 'lab-wall-upper');
  rfill('Walls', 1, 2, RW - 2, 2, 'lab-wall-lower');
  rfill('Walls', 1, 7, RW - 2, 7, 'plaster-upper');
  rfill('Walls', 1, 8, RW - 2, 8, 'plaster-lower');
  for (const y of [6, 7, 8]) rput('Walls', 5, y, 0);
  rput('Walls', 9, 7, 'periodic-poster');
  // Ombres
  rfill('Shade', 1, 3, RW - 2, 3, 'shade-top');
  rfill('Shade', 1, 9, RW - 2, 9, 'shade-top');
  rfill('Shade', 1, 4, 1, 5, 'shade-left');
  rfill('Shade', 1, 10, 1, 12, 'shade-left');
  rput('Shade', 1, 3, 'shade-corner');
  rput('Shade', 1, 9, 'shade-corner');
  rput('Shade', 5, 9, 'shade-top');
  // Mobilier : étagères de flacons, caisses, console, table de lecture
  for (const x of [2, 3, 4, 9, 10, 11, 12]) rput('Decor', x, 3, 'flask-shelf');
  rput('Decor', 14, 5, 'crate');
  rput('Decor', 13, 5, 'crate');
  [['station-tl', 'station-tr'], ['station-bl', 'station-br']].forEach((row, j) => row.forEach((n, i) => rput(j === 0 ? 'Above' : 'Decor', 1 + i, 9 + j, n)));
  rput('Decor', 7, 11, 'reading-table-l');
  rput('Decor', 8, 11, 'reading-table-r');
  rput('Decor', 14, 12, 'plant');

  nextId = 1;
  const spawnsR = [point('entree', 'spawn', 11.5, 10.4, [{ name: 'facing', type: 'string', value: 'down' }])];
  const lightsR = [light('plafonnier-stockage', 7.5, 4, '#eef8ff', 120, 0.8), light('plafonnier-entree', 7.5, 10.5, '#ffe9c8', 130, 0.8), light('console', 2, 9.6, '#4ee8ff', 70, 1.2)];
  const zonesR = [zone('reserve', 'Réserve de chimie', 1, 1, 14, 12, { tint: '#eef4ff', saturation: 0, brightness: 1 })];
  const interactionsR = [
    rect('porte-sortie-reserve', 'interaction', 11, 8, 1, 1),
    rect('porte-stockage', 'interaction', 5, 8, 1, 1),
    rect('console-ventilation', 'interaction', 1, 9, 2, 2),
    rect('fiche-securite', 'interaction', 7, 11, 2, 1),
    rect('flacons', 'interaction', 2, 3, 3, 1),
  ];
  const rLayer = (id: number, name: LayerName) => ({ id, name, type: 'tilelayer', width: RW, height: RH, x: 0, y: 0, opacity: 1, visible: true, data: R[name] });
  const reserve = {
    ...map,
    width: RW,
    height: RH,
    nextobjectid: nextId,
    properties: [{ name: 'title', type: 'string', value: 'Réserve de chimie' }],
    layers: [
      rLayer(1, 'Ground'),
      rLayer(2, 'Shade'),
      rLayer(3, 'Walls'),
      rLayer(4, 'Decor'),
      rLayer(5, 'Above'),
      objectLayer(6, 'Spawns', spawnsR),
      objectLayer(7, 'Lights', lightsR),
      objectLayer(8, 'Zones', zonesR),
      objectLayer(9, 'Interactions', interactionsR),
    ],
  };
  writeFileSync(path.join(PACK, 'maps/reserve.tmj'), JSON.stringify(reserve) + '\n');
  console.log(`✔ Réserve ${RW}×${RH} écrite (${interactionsR.length} objets interactifs).`);
}
