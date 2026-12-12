/**
 * Génère la carte « Art Benchmark » (pack d'art lpc, tuiles 32 px) au format Tiled JSON :
 * hall, bibliothèque, laboratoire et couloir de l'académie, avec les ressources LPC.
 *
 * Point de départ seulement : la carte s'édite ensuite dans Tiled (calques groupés, Wang set
 * « Murs » pour peindre les dessus de murs, mobilier = objets-tuiles visibles dans l'éditeur).
 *   pnpm map:benchmark
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ART = path.join(ROOT, 'content/art/lpc');
const meta = JSON.parse(readFileSync(path.join(ART, 'tilesets/interior.tiles.json'), 'utf8')) as {
  columns: number;
  count: number;
  tiles: Record<string, { index: number; collides: boolean }>;
};
const props = JSON.parse(readFileSync(path.join(ART, 'props.json'), 'utf8')) as Record<string, { file: string; width: number; height: number; layer: string; description: string }>;

const T = 32;
const W = 40;
const H = 24;
const gid = (name: string) => {
  const t = meta.tiles[name];
  if (!t) throw new Error(`tuile inconnue : ${name}`);
  return t.index + 1;
};

type Grid = number[];
const grid = (): Grid => new Array(W * H).fill(0);
const L = { ground: grid(), details: grid(), wallBase: grid(), wallDetails: grid(), shadows: grid(), foreground: grid(), ceiling: grid() };
const put = (g: Grid, x: number, y: number, v: number) => {
  if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = v;
};

/* ------------------------------- plan ------------------------------- */

type Cell = 'void' | 'top' | 'face' | 'floor';
const cells: Cell[] = new Array(W * H).fill('void');
const floorStyle: string[] = new Array(W * H).fill('');
const at = (x: number, y: number): Cell => (x < 0 || y < 0 || x >= W || y >= H ? 'void' : cells[y * W + x]!);
const set = (x: number, y: number, c: Cell, style = '') => {
  cells[y * W + x] = c;
  if (style) floorStyle[y * W + x] = style;
};
const rect = (x0: number, y0: number, x1: number, y1: number, c: Cell, style = '') => {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, c, style);
};

interface Room {
  id: string;
  title: string;
  x0: number;
  x1: number;
  paint: string;
  floor: string;
  ambient: string;
  grade: string;
  ambience: string;
}
const ROOMS: Room[] = [
  { id: 'bibliotheque', title: 'Bibliothèque', x0: 2, x1: 11, paint: 'library', floor: 'floor-library', ambient: '#8a7a68', grade: '#fff1dc', ambience: 'library' },
  { id: 'grand-hall', title: 'Grand hall', x0: 13, x1: 26, paint: 'hall', floor: 'floor-hall', ambient: '#a4a6ad', grade: '#fff8f0', ambience: 'hall' },
  { id: 'laboratoire', title: 'Laboratoire', x0: 28, x1: 37, paint: 'lab', floor: 'floor-lab', ambient: '#9aa6b4', grade: '#eef7ff', ambience: 'lab' },
];
const CORRIDOR = { id: 'couloir', title: 'Couloir des sciences', x0: 2, x1: 37, y0: 17, y1: 21 };
const DOORS: Record<string, [number, number]> = { bibliotheque: [6, 7], 'grand-hall': [18, 21], laboratoire: [32, 33] };

rect(1, 1, 38, 22, 'top');
for (const r of ROOMS) {
  rect(r.x0, 2, r.x1, 4, 'face');
  rect(r.x0, 5, r.x1, 12, 'floor', r.floor);
}
rect(CORRIDOR.x0, 14, CORRIDOR.x1, 16, 'face');
rect(CORRIDOR.x0, CORRIDOR.y0, CORRIDOR.x1, CORRIDOR.y1, 'floor', 'floor-corridor');
for (const r of ROOMS) {
  const [a, b] = DOORS[r.id]!;
  rect(a, 13, b, 13, 'floor', r.floor);
  rect(a, 14, b, 16, 'floor', 'floor-corridor');
}

/* ------------------------------- tuiles ------------------------------- */

let seed = 11;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const variants = (prefix: string) => Object.keys(meta.tiles).filter((n) => n.startsWith(`${prefix}-`) && /-\d+$/.test(n));

for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const c = at(x, y);
    if (c === 'floor') {
      const style = floorStyle[y * W + x]!;
      const v = variants(style);
      // Carrelage du hall : motif 2×2 régulier ; autres sols : variantes aléatoires pondérées.
      const name = style === 'floor-hall' ? `${style}-${(x % 2) + 2 * (y % 2)}` : v[rand() < 0.7 ? 0 : Math.floor(rand() * v.length)]!;
      put(L.ground, x, y, gid(name));
    }
    if (c === 'top') {
      // Dessus de mur : choix par voisins (autotile 4 directions).
      const n = at(x, y - 1) === 'top';
      const s = at(x, y + 1) === 'top';
      const w = at(x - 1, y) === 'top';
      const e = at(x + 1, y) === 'top';
      const col = !w && !e ? 'v' : !w ? 'l' : !e ? 'r' : 'm';
      const row = !n && !s ? 'h' : !n ? 't' : !s ? 'b' : 'm';
      let name: string;
      if (col === 'v' && row === 'h') name = 'top-o';
      else if (col === 'v') name = ({ t: 'top-vt', m: 'top-vm', b: 'top-vb' } as Record<string, string>)[row]!;
      else if (row === 'h') name = ({ l: 'top-hl', m: 'top-hm', r: 'top-hr' } as Record<string, string>)[col]!;
      else name = `top-${row === 'm' ? '' : row}${col === 'm' ? (row === 'm' ? 'c' : '') : col}`;
      put(L.ceiling, x, y, gid(name));
    }
  }

// Façades : chaque segment horizontal reçoit bords gauche/droit, 3 rangées.
function faces(y0: number, paint: (x: number) => string) {
  for (let x = 0; x < W; x++) {
    if (at(x, y0) !== 'face') continue;
    const col = at(x - 1, y0) !== 'face' ? 'l' : at(x + 1, y0) !== 'face' ? 'r' : 'm';
    for (let k = 0; k < 3; k++) put(L.wallBase, x, y0 + k, gid(`wall-${paint(x)}-${col}${k}`));
  }
}
const roomAt = (x: number) => ROOMS.find((r) => x >= r.x0 && x <= r.x1);
faces(2, (x) => roomAt(x)!.paint);
faces(14, () => 'corridor');

// Détails muraux : fenêtres et lambris.
const WINDOWS: Record<string, number[]> = { bibliotheque: [4, 9], 'grand-hall': [15, 18, 21, 24], laboratoire: [30, 35] };
for (const r of ROOMS) {
  const wains = r.paint === 'library' ? 'wainscot-dark' : r.paint === 'hall' ? 'wainscot-white' : null;
  for (let x = r.x0; x <= r.x1; x++) {
    if (WINDOWS[r.id]!.includes(x)) {
      for (let k = 0; k < 3; k++) put(L.wallDetails, x, 2 + k, gid(`window-${k}`));
    } else if (wains) put(L.wallDetails, x, 4, gid(`${wains}-${x === r.x0 ? 'l' : x === r.x1 ? 'r' : 'm'}`));
  }
}

// Ombres portées au pied des murs (calque « Static Shadows »).
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    if (at(x, y) !== 'floor') continue;
    const top = at(x, y - 1) === 'face' || at(x, y - 1) === 'top';
    const left = at(x - 1, y) === 'top';
    const right = at(x + 1, y) === 'top';
    if (top && left) put(L.shadows, x, y, gid('shadow-corner'));
    else if (top) put(L.shadows, x, y, gid('shadow-top'));
    else if (left) put(L.shadows, x, y, gid('shadow-left'));
    else if (right) put(L.shadows, x, y, gid('shadow-right'));
  }

/* ------------------------------- objets ------------------------------- */

const PROP_IDS = Object.keys(props);
const TILES_FIRSTGID = 1;
const PROPS_FIRSTGID = TILES_FIRSTGID + meta.count;
let nextId = 1;
type Prop = { name: string; value: unknown; type: string };
const pr = (name: string, value: string | number | boolean): Prop => ({ name, value, type: typeof value === 'number' ? (Number.isInteger(value) ? 'int' : 'float') : typeof value === 'boolean' ? 'bool' : name.includes('color') || name === 'ambient' || name === 'grade-tint' ? 'color' : 'string' });

/** Pose un objet du registre : (cx, by) = milieu du bas en tuiles. */
function obj(id: string, cx: number, by: number, extra: Prop[] = []) {
  const m = props[id];
  if (!m) throw new Error(`objet inconnu : ${id}`);
  return {
    id: nextId++,
    name: id,
    type: '',
    gid: PROPS_FIRSTGID + PROP_IDS.indexOf(id),
    x: Math.round(cx * T - m.width / 2),
    y: Math.round(by * T),
    width: m.width,
    height: m.height,
    rotation: 0,
    visible: true,
    ...(extra.length ? { properties: extra } : {}),
  };
}
const onTable = [pr('sortOffset', 24)];

const furniture = [
  // Bibliothèque : rayonnages contre le mur, tables de lecture, coin lecture
  ...[2, 3, 5, 6, 7, 8, 10, 11].map((x, i) => obj(['bookshelf-a', 'bookshelf-b', 'bookshelf-c'][i % 3]!, x + 0.5, 5.9)),
  obj('rug-vine', 7, 11.2),
  obj('reading-table', 5.5, 8.9),
  obj('reading-table', 8.5, 8.9),
  obj('floor-lamp', 2.7, 11.4),
  obj('armchair', 3.6, 11.9),
  obj('grandfather-clock', 11.5, 7.2),
  obj('planter-palm', 11.4, 12.8),
  // Hall : accueil, salon, plantes, distributeurs
  obj('planter-tree', 13.6, 6.3),
  obj('planter-tree', 26.4, 6.3),
  obj('vending-machine', 20, 6.1),
  obj('water-cooler', 22.6, 6.0),
  obj('office-desk', 16.5, 8.6),
  obj('office-chair', 16.5, 8.0),
  obj('sofa-front', 23.5, 10.2),
  obj('sofa-front', 15.5, 12.4),
  obj('planter-box', 25.8, 12.8),
  obj('rug-diamond', 19.5, 11.9),
  obj('planter-palm', 13.6, 12.9),
  obj('bin', 18, 8.4),
  // Laboratoire : armoires vitrées, paillasses, poste informatique
  obj('glass-cabinet', 28.5, 5.9),
  obj('glass-cabinet', 29.5, 5.9),
  obj('glassware-cabinet', 31.5, 5.9),
  obj('glassware-cabinet', 32.5, 5.9),
  obj('glass-cabinet', 33.5, 5.9),
  obj('fridge', 36.5, 6.0),
  obj('lab-bench-sink', 30.6, 8.9),
  obj('lab-bench-sink', 35.4, 8.9),
  obj('lab-bench', 30.6, 11.6),
  obj('workbench', 35.6, 11.8),
  obj('copy-machine', 37.2, 12.9),
  // Couloir
  obj('planter-tree', 2.6, 18.2),
  obj('planter-palm', 37.4, 18.1),
  obj('water-cooler', 11, 17.9),
  obj('coffee-maker', 25.2, 17.9),
  obj('bin', 26, 17.9),
  obj('boxes', 35, 21.6),
  obj('planter-box', 14.5, 21.8),
  obj('sofa', 8, 21.9),
  obj('sofa', 30, 21.9),
  obj('planter-palm', 22.6, 21.9),
];
const small = [
  obj('table-lamp', 5.2, 8.5, onTable),
  obj('papers', 8.9, 8.6, onTable),
  obj('laptop', 16.4, 8.25, onTable),
  obj('papers', 17.1, 8.3, onTable),
  obj('desk-lamp', 29.4, 8.45, onTable),
  obj('laptop', 31.6, 11.2, onTable),
  obj('desk-lamp', 36.6, 8.45, onTable),
  obj('laptop', 35.2, 11.4, onTable),
  obj('table-lamp', 24.6, 9.3, [pr('sortOffset', -40)]),
];
const wallItems = [
  obj('wall-sconce', 16.5, 3.3),
  obj('wall-sconce', 22.5, 3.3),
  obj('painting-abstract', 19.5, 3.2),
  obj('wall-sconce', 6.5, 3.3),
  obj('painting-landscape', 33, 3.4),
  ...[5, 12, 24, 30].map((x) => obj('wall-sconce', x, 15.2)),
  obj('painting-landscape', 9, 15.5),
  obj('painting-abstract', 28.5, 15.4),
];

// Collisions : murs (dessus + façades) fusionnés par rangées.
const collisions: object[] = [];
for (let y = 0; y < H; y++) {
  let x = 0;
  while (x < W) {
    if (at(x, y) === 'top' || at(x, y) === 'face') {
      const x0 = x;
      while (x < W && (at(x, y) === 'top' || at(x, y) === 'face')) x++;
      collisions.push({ id: nextId++, name: 'mur', type: 'wall', x: x0 * T, y: y * T, width: (x - x0) * T, height: T, rotation: 0, visible: true });
    } else x++;
  }
}

const point = (name: string, x: number, y: number, properties: Prop[] = [], type = '') => ({ id: nextId++, name, type, x: x * T, y: y * T, width: 0, height: 0, point: true, rotation: 0, visible: true, ...(properties.length ? { properties } : {}) });
const area = (name: string, x: number, y: number, w: number, h: number, properties: Prop[] = [], type = '') => ({ id: nextId++, name, type, x: x * T, y: y * T, width: w * T, height: h * T, rotation: 0, visible: true, ...(properties.length ? { properties } : {}) });

const spawns = [
  point('player-start', 19.5, 19.6, [pr('facing', 'up')]),
  point('npc-ionis', 18.6, 9.6),
  point('npc-leo', 8.5, 11.4),
  point('npc-becher', 33, 10.2),
  point('npc-kelvin', 27.5, 18.4),
];
const lightsObjs = [
  // Lumière du jour par les fenêtres (couleur selon la pièce)
  ...WINDOWS.bibliotheque!.map((x) => point(`fenetre-biblio-${x}`, x + 0.5, 5.6, [pr('color', '#ffe7c4'), pr('radius', 140), pr('intensity', 0.45), pr('shaft', true)])),
  ...WINDOWS['grand-hall']!.map((x) => point(`fenetre-hall-${x}`, x + 0.5, 5.6, [pr('color', '#f4f8ff'), pr('radius', 150), pr('intensity', 0.4), pr('shaft', true)])),
  ...WINDOWS.laboratoire!.map((x) => point(`fenetre-labo-${x}`, x + 0.5, 5.6, [pr('color', '#e4f3ff'), pr('radius', 150), pr('intensity', 0.4), pr('shaft', true)])),
  // Plafonniers du laboratoire (blanc froid) et du couloir
  point('plafonnier-labo-1', 30.6, 10, [pr('color', '#eef8ff'), pr('radius', 170), pr('intensity', 0.3)]),
  point('plafonnier-labo-2', 35.4, 10, [pr('color', '#eef8ff'), pr('radius', 170), pr('intensity', 0.3)]),
];
const zones = [
  ...ROOMS.map((r) => area(r.id, r.x0, 2, r.x1 - r.x0 + 1, 11, [pr('title', r.title), pr('ambient', r.ambient), pr('grade-tint', r.grade), pr('grade-saturation', 0.06), pr('grade-brightness', 1.02)])),
  area(CORRIDOR.id, CORRIDOR.x0, 13, CORRIDOR.x1 - CORRIDOR.x0 + 1, 9, [pr('title', CORRIDOR.title), pr('ambient', '#959aa6'), pr('grade-tint', '#f6f6ff'), pr('grade-saturation', 0), pr('grade-brightness', 1)]),
];
const audio = [
  ...ROOMS.map((r) => area(`ambiance-${r.id}`, r.x0, 2, r.x1 - r.x0 + 1, 11, [pr('ambience', r.ambience), pr('volume', 0.6)])),
  area('ambiance-couloir', CORRIDOR.x0, 13, CORRIDOR.x1 - CORRIDOR.x0 + 1, 9, [pr('ambience', 'corridor'), pr('volume', 0.4)]),
];
const interactions = ROOMS.map((r) => {
  const [a, b] = DOORS[r.id]!;
  return area(`porte-${r.id}`, a, 13, b - a + 1, 4, [pr('kind', 'door'), pr('to', r.id)]);
});
const effects = [
  ...['bibliotheque', 'grand-hall', 'laboratoire'].map((id) => {
    const r = ROOMS.find((x) => x.id === id)!;
    return area(`poussiere-${id}`, r.x0, 5, r.x1 - r.x0 + 1, 5, [pr('effect', 'dust')]);
  }),
  point('bulles-paillasse-1', 30.2, 8.1, [pr('effect', 'bubbles'), pr('color', '#7cd5c4')]),
  point('bulles-paillasse-2', 35.9, 8.1, [pr('effect', 'bubbles'), pr('color', '#62a8e5')]),
];
const navigation = [
  { id: nextId++, name: 'ronde-couloir', type: 'path', x: 0, y: 0, rotation: 0, visible: true, polyline: [[4, 19], [12, 19.5], [20, 19], [28, 19.5], [36, 19]].map(([x, y]) => ({ x: x! * T, y: y! * T })) },
];

/* ------------------------------- export ------------------------------- */

const tileLayer = (name: string, data: Grid, extra: object = {}) => ({ id: nextId++, name, type: 'tilelayer', width: W, height: H, x: 0, y: 0, opacity: 1, visible: true, data, ...extra });
const objectLayer = (name: string, objects: object[], extra: object = {}) => ({ id: nextId++, name, type: 'objectgroup', draworder: 'topdown', x: 0, y: 0, opacity: 1, visible: true, objects, ...extra });
const group = (name: string, layers: object[]) => ({ id: nextId++, name, type: 'group', x: 0, y: 0, opacity: 1, visible: true, layers });

// Wang set « Murs » (bords) : permet de peindre les dessus de murs au pinceau dans Tiled.
const WANG: Record<string, [number, number, number, number]> = {
  // [haut, droite, bas, gauche] : 1 = le mur continue de ce côté
  'top-tl': [0, 1, 1, 0], 'top-t': [0, 1, 1, 1], 'top-tr': [0, 0, 1, 1], 'top-l': [1, 1, 1, 0], 'top-c': [1, 1, 1, 1], 'top-r': [1, 0, 1, 1],
  'top-bl': [1, 1, 0, 0], 'top-b': [1, 1, 0, 1], 'top-br': [1, 0, 0, 1], 'top-vt': [0, 0, 1, 0], 'top-vm': [1, 0, 1, 0], 'top-vb': [1, 0, 0, 0],
  'top-hl': [0, 1, 0, 0], 'top-hm': [0, 1, 0, 1], 'top-hr': [0, 0, 0, 1], 'top-o': [0, 0, 0, 0],
};

const map = {
  type: 'map',
  version: '1.10',
  tiledversion: '1.11.2',
  orientation: 'orthogonal',
  renderorder: 'right-down',
  width: W,
  height: H,
  tilewidth: T,
  tileheight: T,
  infinite: false,
  backgroundcolor: '#101b23',
  nextlayerid: 0,
  nextobjectid: 0,
  properties: [pr('artPack', 'lpc'), pr('description', 'Art Benchmark — hall, bibliothèque, laboratoire, couloir (ressources LPC)')],
  layers: [
    group('Sol', [tileLayer('Ground', L.ground), tileLayer('Ground Details', L.details)]),
    group('Murs', [tileLayer('Wall Base', L.wallBase), tileLayer('Wall Details', L.wallDetails), tileLayer('Static Shadows', L.shadows, { opacity: 1 })]),
    group('Scène', [objectLayer('Furniture', [...furniture, ...wallItems]), objectLayer('Objects', small), objectLayer('Entities', spawns)]),
    group('Dessus', [tileLayer('Foreground', L.foreground), tileLayer('Ceiling', L.ceiling)]),
    group('Logique', [
      objectLayer('Lighting', lightsObjs),
      objectLayer('Effects', effects),
      objectLayer('Collisions', collisions, { visible: false }),
      objectLayer('Interactions', interactions),
      objectLayer('Navigation', navigation),
      objectLayer('Audio Zones', audio),
      objectLayer('Zones', zones),
    ]),
  ],
  tilesets: [
    {
      firstgid: TILES_FIRSTGID,
      name: 'interior',
      image: '../tilesets/interior.png',
      imagewidth: meta.columns * T,
      imageheight: Math.ceil(meta.count / meta.columns) * T,
      tilewidth: T,
      tileheight: T,
      tilecount: meta.count,
      columns: meta.columns,
      margin: 0,
      spacing: 0,
      tiles: Object.entries(meta.tiles)
        .filter(([, t]) => t.collides)
        .map(([, t]) => ({ id: t.index, properties: [pr('collides', true)] })),
      wangsets: [
        {
          name: 'Murs',
          type: 'edge',
          tile: meta.tiles['top-c']!.index,
          colors: [{ name: 'Mur', color: '#d9ba78', tile: meta.tiles['top-c']!.index, probability: 1 }],
          wangtiles: Object.entries(WANG).map(([name, [t, r, b, l]]) => ({ tileid: meta.tiles[name]!.index, wangid: [t, 0, r, 0, b, 0, l, 0] })),
        },
      ],
    },
    {
      firstgid: PROPS_FIRSTGID,
      name: 'props',
      tilewidth: Math.max(...Object.values(props).map((m) => m.width)),
      tileheight: Math.max(...Object.values(props).map((m) => m.height)),
      tilecount: PROP_IDS.length,
      columns: 0,
      margin: 0,
      spacing: 0,
      grid: { orientation: 'orthogonal', width: 1, height: 1 },
      tiles: PROP_IDS.map((id, i) => ({ id: i, image: `../${props[id]!.file}`, imagewidth: props[id]!.width, imageheight: props[id]!.height, properties: [pr('asset', id)] })),
    },
  ],
};
map.nextlayerid = nextId;
map.nextobjectid = nextId;
mkdirSync(path.join(ART, 'maps'), { recursive: true });
writeFileSync(path.join(ART, 'maps/academie.tmj'), JSON.stringify(map, null, 1) + '\n');
console.log(`✔ Art Benchmark ${W}×${H} tuiles de ${T} px : ${furniture.length + wallItems.length + small.length} objets, ${lightsObjs.length} lumières → content/art/lpc/maps/academie.tmj`);
