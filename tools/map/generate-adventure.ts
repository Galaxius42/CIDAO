/**
 * Cartes de l'aventure « Le mystère de la rivière d'Argent » (pack d'art lpc, tuiles 32 px) :
 *   - riviere-argent : région extérieure (rive sud, pont, rive nord, ruines du complexe) ;
 *   - complexe : complexe abandonné (salle des machines, salle de la cuve).
 *
 * Le terrain est posé par transitions « par coins » (corner Wang) : chaque sommet de la grille dit
 * s'il est en herbe / en eau ; la tuile choisie dépend de ses 4 coins. Aucun pixel n'est dessiné :
 * les tuiles et objets viennent de « LPC Revised » (voir tools/assets/lpc-environment.ts).
 * Point de départ seulement : les cartes s'éditent ensuite dans Tiled ou dans le studio.
 *   pnpm map:adventure
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLpcMap, pr } from './lpc-map';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ART = path.join(ROOT, 'content/art/lpc');

/* ===================== Rivière d'Argent (44×30) ===================== */
{
  const W = 44;
  const H = 30;
  const M = createLpcMap(ART, W, H, 37, { exterior: true });
  const { egid, put, L, obj, point, area } = M;

  // Sommets (W+1)×(H+1) : herbe (sinon terre battue) et eau.
  const V = (W + 1) * (H + 1);
  const grassV = new Array<boolean>(V).fill(true);
  const waterV = new Array<boolean>(V).fill(false);
  const vi = (x: number, y: number) => y * (W + 1) + x;
  const cellRect = (grid: boolean[], x0: number, y0: number, x1: number, y1: number, value: boolean) => {
    for (let y = y0; y <= y1 + 1; y++) for (let x = x0; x <= x1 + 1; x++) if (x >= 0 && y >= 0 && x <= W && y <= H) grid[vi(x, y)] = value;
  };
  const waterCells = new Set<number>();
  const water = (x0: number, y0: number, x1: number, y1: number) => {
    cellRect(waterV, x0, y0, x1, y1, true);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) waterCells.add(y * W + x);
  };
  const path_ = (x0: number, y0: number, x1: number, y1: number) => cellRect(grassV, x0, y0, x1, y1, false);

  // La rivière coule d'est (amont) en ouest (aval) ; un décrochement au droit des ruines.
  water(-1, 9, 17, 12);
  water(18, 8, W, 11);
  // Pont (colonnes 21-23) : le tablier couvre les rives.
  const BRIDGE = { x0: 21, x1: 23, y0: 7, y1: 12 };
  // Chemins : arrivée de l'académie (sud-ouest) → pont → ruines (nord-ouest).
  path_(1, 25, 23, 26);
  path_(21, 13, 23, 26);
  path_(21, 4, 23, 6);
  path_(6, 4, 23, 5);
  // Clairière du camp de la garde-rivière
  path_(25, 19, 31, 23);

  const mask = (grid: boolean[], x: number, y: number) =>
    (grid[vi(x, y)] ? 1 : 0) | (grid[vi(x + 1, y)] ? 2 : 0) | (grid[vi(x, y + 1)] ? 4 : 0) | (grid[vi(x + 1, y + 1)] ? 8 : 0);
  const grassFill = (x: number, y: number) => egid(`grass-${(x * 7 + y * 13) % 11 < 7 ? 0 : 1 + ((x + y * 3) % 5)}`);
  const dirtFill = (x: number, y: number) => egid(`dirt-${(x * 5 + y * 3) % 9 < 6 ? 0 : 1 + ((x * 3 + y) % 5)}`);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const wm = mask(waterV, x, y);
      if (wm) {
        // Les tuiles d'eau contiennent leur berge en herbe : posées seules au sol.
        put(L.ground, x, y, wm === 15 ? egid('water-0') : wm === 6 || wm === 9 ? egid('water-0') : egid(`water-edge-${wm}`));
        continue;
      }
      const gm = mask(grassV, x, y);
      if (gm === 15) put(L.ground, x, y, grassFill(x, y));
      else {
        put(L.ground, x, y, dirtFill(x, y));
        if (gm && gm !== 6 && gm !== 9) put(L.details, x, y, egid(`grass-edge-${gm}`));
      }
    }
  for (let y = BRIDGE.y0; y <= BRIDGE.y1; y++)
    for (let x = BRIDGE.x0; x <= BRIDGE.x1; x++) put(L.details, x, y, egid(`bridge-${x - BRIDGE.x0}`));
  for (let y = BRIDGE.y0; y <= BRIDGE.y1; y++) {
    put(L.foreground, BRIDGE.x0 - 1, y, egid(`bridge-rail-${y % 2}`));
    put(L.foreground, BRIDGE.x1 + 1, y, egid(`bridge-rail-${y % 2}`));
  }

  // Ruines du complexe (nord-ouest) : façade de 3 rangées sous un dessus de mur.
  M.rect(3, 0, 12, 0, 'top');
  M.rect(3, 1, 12, 3, 'face');
  M.paintFloorsAndTops();
  M.faces(1, () => 'corridor');

  /* ---------------------------- objets ---------------------------- */
  const trees: [string, number, number][] = [
    // Lisière sud et ouest
    ['tree-oak', 1.5, 22], ['tree-pine', 3.5, 20.5], ['tree-oak-b', 1.4, 29.6], ['tree-pine-b', 6, 29.8], ['tree-oak', 10.5, 29.7], ['tree-pine', 15, 29.9],
    ['tree-oak-b', 19.5, 29.8], ['tree-oak', 27, 29.8], ['tree-pine', 31.5, 29.9], ['tree-oak-b', 36, 29.7], ['tree-pine-b', 40.5, 29.9], ['tree-oak', 43, 27],
    ['tree-pine', 42.8, 22.5], ['tree-oak-b', 7.5, 19.5], ['tree-oak', 14.5, 21.5], ['tree-pine-b', 17.5, 17.8], ['tree-oak', 35.5, 17],
    // Rive nord
    ['tree-pine', 26.5, 3.5], ['tree-pine-b', 30, 2.5], ['tree-oak', 40.5, 3], ['tree-pine', 43, 6.5], ['tree-oak-b', 16.5, 2.8],
    ['tree-dead', 10.2, 7.4], ['tree-dead', 1.5, 7.3],
  ];
  const furniture = [
    ...trees.map(([id, x, y]) => obj(id, x, y)),
    // Camp de la garde-rivière
    obj('barrel', 25.6, 19.6), obj('barrel', 26.4, 19.9), obj('crate', 30.6, 19.8), obj('lamp-post', 31.6, 20.5),
    obj('bucket', 29.2, 22.4), obj('crate', 28.4, 22.6),
    // Rochers, buissons
    obj('rock-grey-big', 33.5, 6.6), obj('rock-grey', 38.4, 14.8), obj('rock-flat', 9, 16.6), obj('rock-grey', 4.5, 15.8),
    obj('bush-round', 12.4, 17.6), obj('bush-leafy', 18.6, 22.4), obj('shrub-tall', 33, 24.6), obj('bush-round', 39.6, 24.2),
    obj('bush-leafy', 2.5, 13.6), obj('shrub-tall', 28.2, 6.8),
    // Abords des ruines : canalisation qui fuit dans la rivière, flaques, tonneaux abandonnés
    obj('outflow-pipe', 13.5, 8.2), obj('barrel', 2.6, 5.4), obj('crate', 11.6, 5.6),
    // Panneaux
    obj('sign-board', 4.6, 24.6), obj('sign-board', 24.6, 13.6),
    obj('lamp-post', 20.3, 13.6),
  ];
  const small = [
    obj('reeds', 35, 12.9), obj('reeds', 36.4, 13), obj('reeds', 8.4, 13.9), obj('reeds', 16.2, 13.9), obj('reeds', 30, 7.9),
    obj('lily-pad', 30.5, 10.6), obj('lily-pad', 12, 11.7), obj('lily-pad', 39, 9.9),
    obj('grass-tuft', 6.5, 22.2), obj('grass-tuft', 16.5, 24.2), obj('grass-tuft', 36.5, 21), obj('grass-tuft', 41, 16.5), obj('fern', 13, 27.9),
    obj('flowers-wild', 10.5, 23.5), obj('flowers-wild', 33.5, 27.5), obj('flowers-wild', 27.5, 15.6),
    obj('mushrooms', 2.4, 19.2), obj('slime-puddle', 13.5, 8.9), obj('slime-puddle', 9.6, 7.9),
    obj('pebbles', 37, 15.5),
  ];
  // Points de récolte (visuel posé par le contenu : interactables.json → asset)
  const collisions = [
    ...M.wallCollisions(),
    // Eau (hors pont)
    ...[...waterCells]
      .map((c) => ({ x: c % W, y: Math.floor(c / W) }))
      .filter(({ x, y }) => x >= 0 && x < W && y >= 0 && y < H && !(x >= BRIDGE.x0 && x <= BRIDGE.x1))
      .map(({ x, y }) => area('eau', x, y, 1, 1, [], 'water')),
    // Garde-corps du pont
    area('garde-corps', BRIDGE.x0 - 1 + 0.6, BRIDGE.y0, 0.4, BRIDGE.y1 - BRIDGE.y0 + 1, [], 'wall'),
    area('garde-corps', BRIDGE.x1 + 1, BRIDGE.y0, 0.4, BRIDGE.y1 - BRIDGE.y0 + 1, [], 'wall'),
    // Bords de la carte
    area('bord', 0, 0, W, 0.5, [], 'wall'), area('bord', 0, H - 0.5, W, 0.5, [], 'wall'),
    area('bord', 0, 0, 0.5, H, [], 'wall'), area('bord', W - 0.5, 0, 0.5, H, [], 'wall'),
  ];
  const entities = [
    point('depuis-academie', 3.5, 26.2, [pr('facing', 'right')]),
    point('devant-complexe', 7.5, 5.6, [pr('facing', 'down')]),
    point('npc-maelle', 27.5, 21.4, [pr('facing', 'down')]),
    point('npc-ionis-terrain', 26.6, 16.2, [pr('facing', 'down')]),
  ];
  const interactions = [
    area('chemin-academie', 1, 25, 1.2, 2),
    area('porte-complexe', 7, 3, 1, 1),
    area('prelevement-amont', 37, 11.6, 1.4, 1.2),
    area('prelevement-pont', 24, 11.6, 1.4, 1.2),
    area('prelevement-aval', 5, 12.6, 1.4, 1.2),
    area('gravier-berge', 15, 13.4, 1, 1),
    area('calcaire-est', 40, 18.6, 1.4, 1.4),
    area('calcaire-nord', 36.5, 5.4, 1.4, 1.4),
    area('fleurs-garance', 11, 22.4, 1, 1),
    area('fleurs-bleuet', 38, 26.4, 1, 1),
    area('fleurs-souci', 28, 14.4, 1, 1),
    area('malachite-nord', 33, 3.2, 1, 1),
    area('kit-terrain', 28, 21.2, 1.2, 1.2),
    area('canalisation', 13, 6.8, 1, 1.4),
    area('panneau-riviere', 4.1, 23.6, 1, 1),
  ];
  const zones = [
    area('rive-sud', 0, 13, W, 17, [pr('title', 'Rivière d’Argent — rive sud'), pr('ambient', '#d8dccf'), pr('grade-tint', '#fff8ea'), pr('grade-saturation', 0.08), pr('grade-brightness', 1.03)]),
    area('rive-nord', 14, 0, 30, 8, [pr('title', 'Rivière d’Argent — rive nord'), pr('ambient', '#cfd6cf'), pr('grade-tint', '#f6fff2'), pr('grade-saturation', 0.04), pr('grade-brightness', 1.01)]),
    area('deversoir', 0, 4, 14, 5, [pr('title', 'Le déversoir'), pr('ambient', '#a6b2a4'), pr('grade-tint', '#e8ffe6'), pr('grade-saturation', -0.12), pr('grade-brightness', 0.96)]),
  ];
  const lighting = [
    point('soleil-1', 10, 20, [pr('color', '#fff3d6'), pr('radius', 420), pr('intensity', 0.35)]),
    point('soleil-2', 32, 22, [pr('color', '#fff3d6'), pr('radius', 420), pr('intensity', 0.35)]),
    point('soleil-3', 28, 4, [pr('color', '#fff3d6'), pr('radius', 420), pr('intensity', 0.3)]),
    point('lueur-fuite', 13.5, 8.6, [pr('color', '#7dffb0'), pr('radius', 70), pr('intensity', 0.6)]),
  ];
  const audio = [area('ambiance-riviere', 0, 0, W, H, [pr('ambience', 'outdoor'), pr('volume', 0.6)])];
  const map = M.build({
    description: 'Rivière d’Argent : rive sud (camp de la garde-rivière), pont, rive nord, ruines du complexe',
    furniture,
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
  (map as { backgroundcolor: string }).backgroundcolor = '#3f6b2e';
  writeFileSync(path.join(ART, 'maps/riviere-argent.tmj'), JSON.stringify(map, null, 1) + '\n');
  console.log(`✔ Rivière d’Argent ${W}×${H} → content/art/lpc/maps/riviere-argent.tmj`);
}

/* ===================== Complexe abandonné (24×16) ===================== */
{
  const W = 24;
  const H = 16;
  const C = createLpcMap(ART, W, H, 53, { exterior: true });
  C.rect(1, 1, 22, 14, 'top');
  // Salle des machines (ouest) et salle de la cuve (est), reliées par un passage fermé.
  C.rect(2, 2, 10, 4, 'face');
  C.rect(2, 5, 10, 13, 'floor', 'floor-corridor');
  C.rect(12, 2, 21, 4, 'face');
  C.rect(12, 5, 21, 13, 'floor', 'floor-lab');
  C.rect(11, 9, 11, 10, 'floor', 'floor-corridor');
  C.paintFloorsAndTops();
  C.faces(2, () => 'corridor');
  C.shadows();
  // Sol de terre battue dans la salle des machines (installation laissée à l'abandon).
  for (let y = 5; y <= 13; y++) for (let x = 2; x <= 10; x++) C.put(C.L.ground, x, y, C.egid(`grit-${(x % 2) + 2 * (y % 2)}`));

  const furniture = [
    C.obj('workbench', 4, 6.6), C.obj('boxes', 7.2, 6.2), C.obj('barrel', 9.6, 6.4), C.obj('barrel', 9.8, 12.9),
    C.obj('glassware-cabinet', 2.5, 5.9), C.obj('crate', 3.2, 12.8), C.obj('chest', 8.4, 12.6),
    C.obj('smelter', 17, 7.2), C.obj('cauldron-tank', 17, 9.6), C.obj('glass-cabinet', 12.5, 5.9), C.obj('glass-cabinet', 13.5, 5.9),
    C.obj('fridge', 21, 6.0), C.obj('office-desk', 20, 12.4), C.obj('barrel', 12.6, 12.8), C.obj('boxes', 14.6, 12.9),
  ];
  const small = [
    C.obj('papers', 4, 6.1, [pr('sortOffset', 24)]), C.obj('slime-puddle', 15.4, 10.6), C.obj('slime-puddle', 18.8, 11.2), C.obj('slime-puddle', 7, 10.2),
    C.obj('cobweb', 2.6, 4.9), C.obj('cobweb', 21.4, 4.9), C.obj('laptop', 20, 11.9, [pr('sortOffset', 24)]),
  ];
  const collisions = C.wallCollisions();
  const entities = [C.point('entree', 5.5, 11.6, [pr('facing', 'up')]), C.point('apres-cuve', 15.5, 11.4, [pr('facing', 'up')])];
  const interactions = [
    C.area('porte-sortie-complexe', 5, 13, 1, 1),
    C.area('journal-de-bord', 3.4, 5.6, 1.4, 1.2),
    C.area('caisse-outils', 2.6, 11.8, 1.2, 1.2),
    C.area('coffre-archives', 7.9, 11.6, 1.2, 1.2),
    C.area('vanne-secours', 9.6, 8, 1, 1),
    C.area('porte-cuve', 11, 9, 1, 1),
    C.area('cuve-instable', 16, 8.4, 2, 1.6),
    C.area('bureau-chercheur', 19.4, 11.2, 1.4, 1.4),
  ];
  const lighting = [
    C.point('veilleuse-machines', 6, 8, [pr('color', '#ffcf8a'), pr('radius', 150), pr('intensity', 0.35)]),
    C.point('lueur-cuve', 17, 9, [pr('color', '#7dffb0'), pr('radius', 200), pr('intensity', 0.75)]),
    C.point('ecran-bureau', 20, 11.6, [pr('color', '#7cc8ff'), pr('radius', 70), pr('intensity', 0.5)]),
  ];
  const effects = [C.point('bulles-cuve', 17, 9, [pr('effect', 'bubbles'), pr('color', '#7dffb0')]), C.area('poussiere-machines', 2, 5, 9, 6, [pr('effect', 'dust')])];
  const zones = [
    C.area('salle-machines', 2, 2, 9, 12, [pr('title', 'Complexe abandonné — salle des machines'), pr('ambient', '#5a5f6a'), pr('grade-tint', '#e6ecff'), pr('grade-saturation', -0.15), pr('grade-brightness', 0.95)]),
    C.area('salle-cuve', 12, 2, 10, 12, [pr('title', 'Complexe abandonné — salle de la cuve'), pr('ambient', '#4f5c58'), pr('grade-tint', '#e4ffef'), pr('grade-saturation', -0.1), pr('grade-brightness', 0.95)]),
  ];
  const audio = [C.area('ambiance-complexe', 2, 2, 20, 12, [pr('ambience', 'lab'), pr('volume', 0.4)])];
  const map = C.build({
    description: 'Complexe abandonné : salle des machines, passage fermé, salle de la cuve',
    furniture,
    small,
    entities,
    lighting,
    effects,
    collisions,
    interactions,
    navigation: [],
    audio,
    zones,
  });
  writeFileSync(path.join(ART, 'maps/complexe.tmj'), JSON.stringify(map, null, 1) + '\n');
  console.log(`✔ Complexe ${W}×${H} → content/art/lpc/maps/complexe.tmj`);
}
