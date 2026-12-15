/**
 * Génère la carte « Art Benchmark » (pack d'art lpc, tuiles 32 px) au format Tiled JSON :
 * hall, bibliothèque, laboratoire et couloir de l'académie, avec les ressources LPC.
 *
 * Point de départ seulement : la carte s'édite ensuite dans Tiled (calques groupés, Wang set
 * « Murs » pour peindre les dessus de murs, mobilier = objets-tuiles visibles dans l'éditeur).
 *   pnpm map:benchmark
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLpcMap, pr, type Prop } from './lpc-map';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ART = path.join(ROOT, 'content/art/lpc');

/* ============================ Académie (40×24) ============================ */

const W = 40;
const H = 24;
const M = createLpcMap(ART, W, H, 11);
const { at, rect, put, gid, L, obj, point, area } = M;

/* ------------------------------- plan ------------------------------- */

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

M.paintFloorsAndTops();
const faces = M.faces;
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

M.shadows();

/* ------------------------------- objets ------------------------------- */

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

const collisions = M.wallCollisions();

const spawns = [
  point('player-start', 19.5, 19.6, [pr('facing', 'up')]),
  point('npc-ionis', 18.6, 9.6),
  point('npc-leo', 8.5, 11.4),
  point('npc-becher', 33, 10.2),
  point('npc-kelvin', 27.5, 18.4),
  // Retour de la réserve (porte du laboratoire)
  point('retour-reserve', 34.5, 6.4, [pr('facing', 'down')]),
  // Retour de la rivière d'Argent
  point('depuis-riviere', 19.5, 20.4, [pr('facing', 'up')]),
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
const interactions = [
  ...ROOMS.map((r) => {
    const [a, b] = DOORS[r.id]!;
    return area(`porte-${r.id}`, a, 13, b - a + 1, 4, [pr('kind', 'door'), pr('to', r.id)]);
  }),
  // Objets interactifs du contenu (interactables.json) : le nom de l'objet = identifiant.
  area('porte-reserve', 34, 4, 1, 1),
  area('armoire-reactifs', 36, 4, 1, 2),
  // Aventure : avis de mission et sortie vers la rivière d'Argent (bas du couloir)
  area('tableau-missions', 16, 21.2, 1, 0.8),
  area('chemin-riviere', 18.5, 21.3, 2, 0.7),
];
const effects = [
  ...['bibliotheque', 'grand-hall', 'laboratoire'].map((id) => {
    const r = ROOMS.find((x) => x.id === id)!;
    return area(`poussiere-${id}`, r.x0, 5, r.x1 - r.x0 + 1, 5, [pr('effect', 'dust')]);
  }),
  point('bulles-paillasse-1', 30.2, 8.1, [pr('effect', 'bubbles'), pr('color', '#7cd5c4')]),
  point('bulles-paillasse-2', 35.9, 8.1, [pr('effect', 'bubbles'), pr('color', '#62a8e5')]),
];
const navigation = [
  M.polyline('ronde-couloir', [[4, 19], [12, 19.5], [20, 19], [28, 19.5], [36, 19]]),
];

/* ------------------------------- export ------------------------------- */

const academie = M.build({
  description: 'Art Benchmark — hall, bibliothèque, laboratoire, couloir (ressources LPC)',
  furniture: [...furniture, ...wallItems],
  small,
  entities: spawns,
  lighting: lightsObjs,
  effects,
  collisions,
  interactions,
  navigation,
  audio,
  zones,
});
mkdirSync(path.join(ART, 'maps'), { recursive: true });
writeFileSync(path.join(ART, 'maps/academie.tmj'), JSON.stringify(academie, null, 1) + '\n');
console.log(`✔ Art Benchmark ${W}×${H} tuiles de 32 px : ${furniture.length + wallItems.length + small.length} objets, ${lightsObjs.length} lumières → content/art/lpc/maps/academie.tmj`);

/* ======================= Réserve de chimie (16×16) ======================= */
{
  const R = createLpcMap(ART, 16, 16, 23);
  R.rect(1, 1, 14, 14, 'top');
  // Zone de stockage au nord, entrée au sud ; une ouverture d'une tuile (x = 7) fermée par une porte.
  R.rect(3, 2, 12, 4, 'face');
  R.rect(3, 5, 12, 6, 'floor', 'floor-lab');
  R.rect(2, 8, 13, 10, 'face');
  R.rect(2, 11, 13, 13, 'floor', 'floor-corridor');
  R.rect(7, 7, 7, 10, 'floor', 'floor-lab');
  R.paintFloorsAndTops();
  R.faces(2, () => 'lab');
  R.faces(8, () => 'corridor');
  R.shadows();

  const onTable = [pr('sortOffset', 24)];
  const furniture = [
    R.obj('glassware-cabinet', 3.5, 5.9),
    R.obj('glassware-cabinet', 4.5, 5.9),
    R.obj('glassware-cabinet', 5.5, 5.9),
    R.obj('glass-cabinet', 9.5, 5.9),
    R.obj('glass-cabinet', 10.5, 5.9),
    R.obj('fridge', 12, 6.0),
    R.obj('workbench', 3.2, 13.8),
    R.obj('reading-table', 5.9, 13.8),
    R.obj('planter-palm', 13.3, 13.9),
    R.obj('boxes', 13.2, 11.9),
  ];
  const wall = [R.obj('wall-sconce', 4.5, 9.3), R.obj('painting-abstract', 9.5, 9.2)];
  const small = [R.obj('laptop', 3.1, 13.0, onTable), R.obj('papers', 6.1, 13.1, onTable)];
  const collisions = R.wallCollisions();
  const entities = [R.point('entree', 11.5, 12.3, [pr('facing', 'down')])];
  const lighting = [
    R.point('plafonnier-stockage', 7.5, 6, [pr('color', '#eef8ff'), pr('radius', 170), pr('intensity', 0.35)]),
    R.point('plafonnier-entree', 7.5, 12.5, [pr('color', '#ffe9c8'), pr('radius', 190), pr('intensity', 0.35)]),
    R.point('ecran-console', 3.1, 12.6, [pr('color', '#7cc8ff'), pr('radius', 60), pr('intensity', 0.6)]),
  ];
  const interactions = [
    R.area('porte-sortie-reserve', 11, 10, 1, 1),
    R.area('porte-stockage', 7, 10, 1, 1),
    R.area('console-ventilation', 2, 12, 2, 2),
    R.area('fiche-securite', 5, 12.6, 2, 1.2),
    R.area('flacons', 3, 4.6, 3, 1.4),
  ];
  const zones = [R.area('reserve', 2, 2, 12, 12, [pr('title', 'Réserve de chimie'), pr('ambient', '#8f9aa8'), pr('grade-tint', '#eef4ff'), pr('grade-saturation', 0), pr('grade-brightness', 1)])];
  const audio = [R.area('ambiance-reserve', 2, 2, 12, 12, [pr('ambience', 'lab'), pr('volume', 0.5)])];
  const reserve = R.build({
    description: 'Réserve de chimie : entrée, console de ventilation, zone de stockage fermée par une porte',
    furniture: [...furniture, ...wall],
    small,
    entities,
    lighting,
    effects: [],
    collisions,
    interactions,
    navigation: [],
    audio,
    zones,
  });
  writeFileSync(path.join(ART, 'maps/reserve.tmj'), JSON.stringify(reserve, null, 1) + '\n');
  console.log('✔ Réserve 16×16 tuiles de 32 px → content/art/lpc/maps/reserve.tmj');
}
