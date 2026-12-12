/**
 * Tileset « académie » 16×16 — art original généré.
 * Chaque tuile a un nom stable ; le générateur de carte s'y réfère par nom,
 * jamais par index, pour que l'ordre puisse évoluer sans casser les cartes.
 */
import { Canvas, mix, normalMap, rng } from './painter';

export const TILE = 16;
export const COLUMNS = 8;

export interface TileDef {
  name: string;
  collides?: boolean;
  draw: (c: Canvas, r: () => number) => void;
  /** Animation Tiled : noms des tuiles-frames (la première est la tuile elle-même) et durée par frame. */
  animation?: { frames: string[]; ms: number };
  /** Objet multi-tuiles : dessin complet et position de la tuile, pour calculer la normal map sans couture. */
  group?: { canvas: Canvas; tx: number; ty: number };
}

const P = {
  outline: '#1f1a2e',
  grass: '#5d9c4c',
  grassDark: '#447f3d',
  grassLight: '#82c35f',
  stone: '#bcae90',
  stoneDark: '#8f7f66',
  stoneLight: '#d8cbae',
  wood: '#9a6a43',
  woodDark: '#734d31',
  woodLight: '#b98a5c',
  woodLine: '#573823',
  marbleA: '#ddd7ca',
  marbleB: '#c4bcac',
  marbleVein: '#ada594',
  labA: '#93a8b5',
  labB: '#8398a5',
  labGrout: '#66798a',
  carpet: '#8b2e45',
  carpetPattern: '#a53f57',
  gold: '#e0b04f',
  goldDark: '#a77b2f',
  wallTop: '#3d3554',
  wallTopLight: '#51476e',
  wallTopDark: '#2a243b',
  plaster: '#ebdfc7',
  plasterShade: '#d3c4a6',
  wainscot: '#8a5a3a',
  wainscotDark: '#6a4329',
  labTileWall: '#e3ebef',
  labTileGrout: '#b7c5cd',
  facade: '#cdb99c',
  facadeDark: '#a8957a',
  facadeLight: '#e2d2b8',
  glass: '#8fd3f0',
  glassLight: '#d6f3ff',
  leaf: '#3f8f48',
  leafDark: '#2c6a3a',
  leafLight: '#6cbf5e',
  water: '#4aa8d8',
  waterLight: '#9be3ff',
  metal: '#8b95a7',
  metalDark: '#5d6578',
  metalLight: '#c5ccd8',
  cyan: '#4ee8ff',
  violet: '#a78bfa',
};

const books = ['#c0392b', '#2e86c1', '#27ae60', '#d4ac0d', '#8e44ad', '#e67e22', '#16a085', '#7f3b2e', '#34495e'];

/* ---------------------------- sols ---------------------------- */

function grass(c: Canvas, r: () => number, flowers = false) {
  c.rect(0, 0, 16, 16, P.grass);
  c.speckle(0, 0, 16, 16, P.grassDark, 0.18, r);
  c.speckle(0, 0, 16, 16, P.grassLight, 0.08, r);
  for (let i = 0; i < 5; i++) {
    const x = Math.floor(r() * 15);
    const y = Math.floor(r() * 14) + 1;
    c.px(x, y, P.grassLight).px(x, y - 1, P.grassLight);
  }
  if (flowers) {
    const cols = ['#f4d35e', '#ef7fa6', '#ffffff', '#b39ddb'];
    for (let i = 0; i < 4; i++) {
      const x = 2 + Math.floor(r() * 12);
      const y = 2 + Math.floor(r() * 12);
      const col = cols[Math.floor(r() * cols.length)]!;
      c.px(x, y, col).px(x - 1, y, col, 160).px(x + 1, y, col, 160).px(x, y - 1, col, 160).px(x, y + 1, '#2c6a3a');
    }
  }
}

function paving(c: Canvas, r: () => number) {
  c.rect(0, 0, 16, 16, P.stoneDark);
  const blocks = [
    [0, 0, 7, 5], [8, 0, 8, 5], [0, 6, 4, 4], [5, 6, 6, 4], [12, 6, 4, 4], [0, 11, 9, 5], [10, 11, 6, 5],
  ];
  for (const [x, y, w, h] of blocks) {
    const base = mix(P.stone, P.stoneLight, r() * 0.4);
    c.rect(x!, y!, w! - 1, h! - 1, base);
    c.hline(x!, y!, w! - 1, P.stoneLight);
    c.speckle(x!, y!, w! - 1, h! - 1, P.stoneDark, 0.06, r);
  }
}

function woodFloor(c: Canvas, r: () => number, offset: number) {
  for (let row = 0; row < 4; row++) {
    const y = row * 4;
    const base = mix(P.wood, row % 2 ? P.woodLight : P.woodDark, 0.25 + r() * 0.2);
    c.rect(0, y, 16, 4, base);
    c.hline(0, y, 16, mix(base, '#ffffff', 0.12));
    c.hline(0, y + 3, 16, P.woodLine, 200);
    const seam = (row * 7 + offset * 5) % 16;
    c.vline(seam, y, 3, P.woodLine, 180);
    for (let k = 0; k < 3; k++) c.px(Math.floor(r() * 16), y + 1 + Math.floor(r() * 2), P.woodDark, 120);
  }
}

function marble(c: Canvas, r: () => number, dark: boolean) {
  const base = dark ? P.marbleB : P.marbleA;
  c.rect(0, 0, 16, 16, base);
  let x = Math.floor(r() * 16);
  for (let y = 0; y < 16; y++) {
    x += Math.floor(r() * 3) - 1;
    if (r() < 0.7) c.px(((x % 16) + 16) % 16, y, P.marbleVein, 140);
  }
  c.hline(0, 0, 16, mix(base, '#ffffff', 0.35));
  c.vline(0, 0, 16, mix(base, '#ffffff', 0.2));
  c.hline(0, 15, 16, mix(base, '#000000', 0.12));
  c.vline(15, 0, 16, mix(base, '#000000', 0.08));
}

function pebbles(c: Canvas, r: () => number) {
  for (let i = 0; i < 4; i++) {
    const x = 2 + r() * 12;
    const y = 2 + r() * 12;
    c.ellipse(x, y, 1.4, 1, P.stoneDark).px(x - 1, y - 1, P.stoneLight);
  }
}

function clover(c: Canvas, r: () => number) {
  for (let i = 0; i < 3; i++) {
    const x = 3 + Math.floor(r() * 10);
    const y = 3 + Math.floor(r() * 10);
    c.px(x, y, P.leafLight).px(x + 1, y, P.leaf).px(x, y + 1, P.leaf).px(x + 1, y + 1, P.leafLight);
  }
}

function crack(c: Canvas, r: () => number) {
  let x = 2 + Math.floor(r() * 4);
  for (let y = 1; y < 15; y++) {
    x += Math.floor(r() * 3) - 1;
    c.px(Math.max(0, Math.min(15, x)), y, '#5e5242', 200);
  }
}

function labFloor(c: Canvas, r: () => number) {
  c.rect(0, 0, 16, 16, P.labGrout);
  for (const [x, y] of [[0, 0], [8, 0], [0, 8], [8, 8]] as const) {
    const base = (x + y) % 16 === 0 ? P.labA : P.labB;
    c.rect(x, y, 7, 7, base);
    c.hline(x, y, 7, mix(base, '#ffffff', 0.25));
    c.speckle(x, y, 7, 7, mix(base, '#000000', 0.1), 0.05, r);
  }
}

function carpet(part: string) {
  return (c: Canvas, r: () => number) => {
    c.rect(0, 0, 16, 16, P.carpet);
    for (let y = 1; y < 16; y += 4) for (let x = (y % 8) - 1; x < 16; x += 8) c.px(x, y, P.carpetPattern).px(x + 1, y + 1, P.carpetPattern).px(x - 1, y + 1, P.carpetPattern).px(x, y + 2, P.carpetPattern);
    c.speckle(0, 0, 16, 16, '#6e2236', 0.05, r);
    const border = (x: number, y: number, w: number, h: number) => {
      c.rect(x, y, w, h, P.gold);
    };
    if (part.includes('l')) { border(1, 0, 2, 16); c.vline(0, 0, 16, P.goldDark); c.vline(3, 0, 16, P.goldDark); }
    if (part.includes('r')) { border(13, 0, 2, 16); c.vline(15, 0, 16, P.goldDark); c.vline(12, 0, 16, P.goldDark); }
    if (part.includes('t')) { border(0, 1, 16, 2); c.hline(0, 0, 16, P.goldDark); c.hline(0, 3, 16, P.goldDark); }
    if (part.includes('b')) { border(0, 13, 16, 2); c.hline(0, 15, 16, P.goldDark); c.hline(0, 12, 16, P.goldDark); }
  };
}

/* ---------------------------- murs ---------------------------- */

function wallTop(c: Canvas, r: () => number) {
  c.rect(0, 0, 16, 16, P.wallTop);
  c.speckle(0, 0, 16, 16, P.wallTopLight, 0.1, r);
  c.speckle(0, 0, 16, 16, P.wallTopDark, 0.1, r);
}

function plasterUpper(c: Canvas, r: () => number) {
  c.rect(0, 0, 16, 16, P.plaster);
  c.speckle(0, 3, 16, 13, P.plasterShade, 0.08, r);
  // corniche
  c.rect(0, 0, 16, 3, P.woodDark);
  c.hline(0, 0, 16, P.wainscotDark);
  c.hline(0, 2, 16, P.woodLight);
  c.hline(0, 3, 16, P.plasterShade);
}

function plasterLower(c: Canvas, r: () => number) {
  c.rect(0, 0, 16, 5, P.plaster);
  c.speckle(0, 0, 16, 5, P.plasterShade, 0.08, r);
  c.rect(0, 5, 16, 11, P.wainscot);
  c.hline(0, 5, 16, P.woodLight);
  c.hline(0, 6, 16, P.wainscotDark);
  c.rect(2, 8, 12, 5, mix(P.wainscot, P.woodLight, 0.25));
  c.hline(2, 8, 12, P.woodLight);
  c.hline(2, 13, 12, P.wainscotDark);
  c.rect(0, 14, 16, 2, P.wainscotDark);
}

function libraryUpper(c: Canvas, r: () => number) {
  c.rect(0, 0, 16, 16, '#5b3a2a');
  for (let x = 0; x < 16; x += 4) c.vline(x, 0, 16, '#432a1e');
  c.speckle(0, 0, 16, 16, '#6e4935', 0.1, r);
  c.rect(0, 0, 16, 2, '#3a2418');
  c.hline(0, 2, 16, P.goldDark);
}

function libraryLower(c: Canvas, r: () => number) {
  libraryUpper(c, r);
  c.rect(0, 0, 16, 2, '#5b3a2a');
  c.hline(0, 2, 16, '#5b3a2a');
  c.rect(0, 13, 16, 3, '#3a2418');
  c.hline(0, 12, 16, P.goldDark);
}

function labWall(lower: boolean) {
  return (c: Canvas) => {
    c.rect(0, 0, 16, 16, P.labTileWall);
    for (let y = 0; y < 16; y += 4) c.hline(0, y, 16, P.labTileGrout);
    for (let y = 0; y < 16; y += 4) for (let x = (y / 4) % 2 ? 2 : 6; x < 16; x += 8) c.vline(x, y, 4, P.labTileGrout);
    if (!lower) {
      c.rect(0, 0, 16, 2, P.metalDark);
      c.hline(0, 2, 16, P.metalLight);
    } else {
      c.rect(0, 12, 16, 4, P.metalDark);
      c.hline(0, 12, 16, P.metal);
      c.hline(0, 7, 16, '#4ec9e8');
    }
  };
}

function windowTile(c: Canvas, r: () => number) {
  plasterUpper(c, r);
  c.rect(3, 4, 10, 11, P.woodDark);
  c.rect(4, 5, 8, 9, P.glass);
  c.rect(4, 5, 8, 3, P.glassLight);
  c.vline(7, 5, 9, P.woodDark).vline(8, 5, 9, P.woodDark);
  c.hline(4, 9, 8, P.woodDark);
  c.px(5, 6, '#ffffff').px(10, 6, '#ffffff');
  c.hline(2, 14, 12, P.woodLight);
}

function chalkboard(side: 'l' | 'r') {
  return (c: Canvas, r: () => number) => {
    plasterUpper(c, r);
    const x0 = side === 'l' ? 2 : 0;
    const w = 14;
    c.rect(x0, 4, w, 10, '#6b4a2f');
    c.rect(side === 'l' ? 3 : 0, 5, side === 'l' ? 13 : 13, 8, '#2f4b3a');
    c.speckle(0, 5, 16, 8, '#38584a', 0.15, r);
    const chalk = '#e8efe6';
    if (side === 'l') {
      // H₂O
      c.vline(5, 6, 4, chalk).vline(7, 6, 4, chalk).hline(5, 8, 3, chalk);
      c.px(8, 10, chalk).px(9, 10, chalk);
      c.rect(11, 6, 3, 4, chalk).rect(12, 7, 1, 2, '#2f4b3a');
    } else {
      // petit atome
      c.px(6, 9, '#f6c445').px(5, 9, '#f6c445');
      for (let a = 0; a < 16; a++) c.px(5.5 + Math.cos(a / 2.55) * 4, 9 + Math.sin(a / 2.55) * 2, chalk);
      c.hline(1, 6, 3, chalk);
    }
    c.rect(side === 'l' ? 3 : 0, 13, 13, 1, P.woodLight);
  };
}

function periodicPoster(c: Canvas, r: () => number) {
  plasterUpper(c, r);
  c.rect(2, 4, 12, 10, '#f5f0e6');
  const cols = ['#7dd3fc', '#f0abfc', '#fca5a5', '#fdba74', '#d9f99d', '#c4b5fd'];
  c.px(3, 5, cols[0]!).px(12, 5, cols[1]!);
  for (let y = 6; y < 13; y += 2)
    for (let x = 3; x < 13; x++) if (!(y === 6 && x > 4 && x < 9)) c.px(x, y, cols[(x + y) % cols.length]!);
  c.hline(2, 13, 12, P.plasterShade);
}

function banner(c: Canvas, r: () => number) {
  plasterUpper(c, r);
  c.rect(4, 3, 8, 11, '#5b3fa0');
  c.px(4, 14, '#5b3fa0').px(5, 14, '#5b3fa0').px(10, 14, '#5b3fa0').px(11, 14, '#5b3fa0').px(4, 15, '#5b3fa0').px(11, 15, '#5b3fa0');
  c.vline(4, 3, 11, '#7c5cc4');
  c.hline(3, 3, 10, P.gold);
  c.circle(8, 8.5, 1.2, P.gold);
  for (let a = 0; a < 20; a++) {
    c.px(8 + Math.cos(a / 3.18) * 3, 8.5 + Math.sin(a / 3.18) * 1.5, P.gold, 200);
    c.px(8 + Math.cos(a / 3.18 + 1) * 1.5, 8.5 + Math.sin(a / 3.18) * 3, P.gold, 200);
  }
}

function facadeUpper(withWindow: boolean) {
  return (c: Canvas, r: () => number) => {
    c.rect(0, 0, 16, 16, P.facade);
    for (let y = 3; y < 16; y += 4) c.hline(0, y, 16, P.facadeDark);
    for (let y = 0; y < 16; y += 4) for (let x = (y / 4) % 2 ? 0 : 8; x < 16; x += 8) c.vline(x, y, 3, P.facadeDark);
    c.speckle(0, 0, 16, 16, P.facadeLight, 0.05, r);
    c.rect(0, 0, 16, 2, '#6f5b8f');
    c.hline(0, 2, 16, '#4a3b66');
    if (withWindow) {
      c.rect(3, 4, 10, 11, '#4a3b66');
      c.rect(4, 5, 8, 10, '#ffd88a');
      c.rect(4, 5, 8, 2, '#fff1c9');
      c.vline(7, 5, 10, '#4a3b66').vline(8, 5, 10, '#4a3b66');
      c.hline(4, 10, 8, '#4a3b66');
      c.circle(8, 4.5, 4, '#4a3b66');
      c.circle(8, 5, 3, '#ffd88a');
    }
  };
}

function facadeLower(c: Canvas, r: () => number) {
  c.rect(0, 0, 16, 16, P.facade);
  for (let y = 3; y < 16; y += 4) c.hline(0, y, 16, P.facadeDark);
  for (let y = 0; y < 16; y += 4) for (let x = (y / 4) % 2 ? 0 : 8; x < 16; x += 8) c.vline(x, y, 3, P.facadeDark);
  c.speckle(0, 0, 16, 16, P.facadeLight, 0.05, r);
  c.rect(0, 12, 16, 4, P.facadeDark);
  c.hline(0, 12, 16, P.facadeLight);
}

function doorway(upper: boolean, side: 'l' | 'm' | 'r') {
  return (c: Canvas) => {
    c.rect(0, 0, 16, 16, '#2a2238');
    if (side !== 'm') {
      const edge = side === 'l' ? 0 : 13;
      c.rect(edge, 0, 3, 16, P.facadeDark);
      c.vline(side === 'l' ? 2 : 13, 0, 16, P.facadeLight);
    }
    if (upper) {
      c.rect(0, 0, 16, 3, '#6f5b8f');
      c.hline(0, 3, 16, P.gold);
    } else {
      c.rect(0, 10, 16, 6, '#3a3048');
      for (let y = 11; y < 16; y += 2) c.hline(0, y, 16, '#4a3e5a');
    }
  };
}

/* ---------------------------- props ---------------------------- */

function bookshelf(part: 'top' | 'bottom') {
  return (c: Canvas, r: () => number) => {
    c.rect(0, 0, 16, 16, '#5a3826');
    c.vline(0, 0, 16, '#3b2417').vline(15, 0, 16, '#3b2417');
    if (part === 'top') c.rect(0, 0, 16, 2, '#7a4f35').hline(0, 0, 16, '#9b6a48');
    const shelves = part === 'top' ? [3, 10] : [1, 8];
    for (const sy of shelves) {
      let x = 1;
      while (x < 15) {
        const w = 1 + Math.floor(r() * 2);
        const h = 4 + Math.floor(r() * 3);
        const col = books[Math.floor(r() * books.length)]!;
        if (r() < 0.12) {
          x += 1;
          continue;
        }
        c.rect(x, sy + 6 - h, w, h, col);
        c.vline(x, sy + 6 - h, h, mix(col, '#ffffff', 0.3));
        c.px(x, sy + 7 - h + 1, P.gold, 160);
        x += w;
      }
      c.rect(1, sy + 6, 14, 1, '#3b2417');
    }
  };
}

function multi(names: string[][], draw: (c: Canvas, r: () => number) => void, opts: { collides?: (name: string) => boolean; outline?: boolean; seed?: number } = {}): TileDef[] {
  const h = names.length;
  const w = names[0]!.length;
  const big = new Canvas(w * TILE, h * TILE);
  draw(big, rng(opts.seed ?? names.flat().join('').length * 977));
  if (opts.outline !== false) big.outline(P.outline);
  const defs: TileDef[] = [];
  names.forEach((row, ty) =>
    row.forEach((name, tx) => {
      defs.push({
        name,
        group: { canvas: big, tx, ty },
        collides: opts.collides ? opts.collides(name) : true,
        draw: (c) => {
          for (let y = 0; y < TILE; y++)
            for (let x = 0; x < TILE; x++) {
              const px = big.get(tx * TILE + x, ty * TILE + y);
              if (px[3]) c.px(x, y, px);
            }
        },
      });
    }),
  );
  return defs;
}

/**
 * Objet multi-tuiles animé : `frames` dessins successifs. La frame 0 garde les noms donnés
 * (référencés par la carte) ; les suivantes sont suffixées `~1`, `~2`… et ne servent qu'à l'animation.
 */
function animatedMulti(
  names: string[][],
  frames: number,
  ms: number,
  draw: (c: Canvas, r: () => number, frame: number) => void,
  opts: { collides?: (name: string) => boolean } = {},
): TileDef[] {
  const seed = names.flat().join('').length * 977;
  const sets = Array.from({ length: frames }, (_, f) =>
    multi(
      names.map((row) => row.map((n) => (f ? `${n}~${f}` : n))),
      (c, r) => draw(c, r, f),
      { ...opts, seed },
    ),
  );
  sets[0]!.forEach((def, i) => {
    def.animation = { frames: sets.map((set) => set[i]!.name), ms };
  });
  return sets.flat();
}

/** Tuile d'objet unique avec contour automatique. */
function prop(name: string, draw: (c: Canvas, r: () => number) => void, collides = true): TileDef[] {
  return multi([[name]], draw, { collides: () => collides });
}

export function buildTileDefs(): TileDef[] {
  const defs: TileDef[] = [
    { name: 'empty', draw: () => {} },
    { name: 'grass-1', draw: (c, r) => grass(c, r) },
    { name: 'grass-2', draw: (c, r) => grass(c, r) },
    { name: 'grass-flowers', draw: (c, r) => grass(c, r, true) },
    { name: 'paving', draw: paving },
    { name: 'paving-2', draw: paving },
    { name: 'wood-1', draw: (c, r) => woodFloor(c, r, 0) },
    { name: 'wood-2', draw: (c, r) => woodFloor(c, r, 1) },
    { name: 'marble-a', draw: (c, r) => marble(c, r, false) },
    { name: 'marble-b', draw: (c, r) => marble(c, r, true) },
    { name: 'lab-floor', draw: labFloor },
    { name: 'lab-floor-2', draw: labFloor },
    ...['tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br'].map((p) => ({ name: `carpet-${p}`, draw: carpet(p === 'c' ? '' : p) })),
    { name: 'wall-top', collides: true, draw: wallTop },
    { name: 'plaster-upper', collides: true, draw: plasterUpper },
    { name: 'plaster-lower', collides: true, draw: plasterLower },
    { name: 'window', collides: true, draw: windowTile },
    { name: 'chalkboard-l', collides: true, draw: chalkboard('l') },
    { name: 'chalkboard-r', collides: true, draw: chalkboard('r') },
    { name: 'periodic-poster', collides: true, draw: periodicPoster },
    { name: 'banner', collides: true, draw: banner },
    { name: 'library-upper', collides: true, draw: libraryUpper },
    { name: 'library-lower', collides: true, draw: libraryLower },
    { name: 'lab-wall-upper', collides: true, draw: labWall(false) },
    { name: 'lab-wall-lower', collides: true, draw: labWall(true) },
    { name: 'facade-upper', collides: true, draw: facadeUpper(false) },
    { name: 'facade-window', collides: true, draw: facadeUpper(true) },
    { name: 'facade-lower', collides: true, draw: facadeLower },
    ...(['l', 'm', 'r'] as const).flatMap((s) => [
      { name: `door-upper-${s}`, draw: doorway(true, s) },
      { name: `door-lower-${s}`, draw: doorway(false, s) },
    ]),
    {
      name: 'shade-top',
      draw: (c) => {
        for (let y = 0; y < 6; y++) c.hline(0, y, 16, '#140f22', Math.round(110 * (1 - y / 6)));
      },
    },
    {
      name: 'shade-left',
      draw: (c) => {
        for (let x = 0; x < 4; x++) c.vline(x, 0, 16, '#140f22', Math.round(80 * (1 - x / 4)));
      },
    },
    {
      name: 'shade-corner',
      draw: (c) => {
        for (let y = 0; y < 6; y++) c.hline(0, y, 16, '#140f22', Math.round(110 * (1 - y / 6)));
        for (let x = 0; x < 4; x++) c.vline(x, 6, 10, '#140f22', Math.round(80 * (1 - x / 4)));
      },
    },
    { name: 'bookshelf-top', collides: true, draw: bookshelf('top') },
    { name: 'bookshelf-bottom', collides: true, draw: bookshelf('bottom') },
  ];

  defs.push(
    ...prop('plant', (c, r) => {
      c.rect(5, 11, 6, 5, '#b5653a').hline(4, 11, 8, '#d07f4f').rect(6, 15, 4, 1, '#8a4a2a');
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + (i - 4) * 0.35;
        for (let k = 1; k < 8; k++) c.px(8 + Math.cos(a) * k, 11 + Math.sin(a) * k * 1.1, k > 5 ? P.leafLight : i % 2 ? P.leaf : P.leafDark);
      }
      c.speckle(3, 2, 10, 8, P.leafLight, 0.05, r);
    }),
    ...prop('bush', (c, r) => {
      c.ellipse(8, 9.5, 7, 6, P.leafDark);
      c.ellipse(7.5, 8.5, 6, 5, P.leaf);
      c.ellipse(6, 7, 3, 2.5, P.leafLight);
      c.speckle(2, 4, 12, 10, P.leafDark, 0.12, r);
      c.px(10, 9, '#ef7fa6').px(5, 11, '#f4d35e');
    }),
    ...prop('hedge', (c, r) => {
      c.rect(0, 4, 16, 12, P.leafDark);
      c.rect(0, 3, 16, 9, P.leaf);
      c.hline(0, 3, 16, P.leafLight);
      c.speckle(0, 3, 16, 10, P.leafLight, 0.1, r);
      c.speckle(0, 6, 16, 10, P.leafDark, 0.15, r);
    }),
    ...prop('crate', (c) => {
      c.rect(2, 4, 12, 11, P.woodLight).rect(2, 4, 12, 2, '#d1a272');
      c.rect(3, 7, 10, 7, P.wood);
      for (let i = 0; i < 7; i++) c.px(3 + i * 1.4, 13 - i, P.woodLight);
      c.vline(2, 4, 11, P.woodDark).vline(13, 4, 11, P.woodDark);
    }),
    ...prop('stool', (c) => {
      c.ellipse(8, 9, 5, 3, '#c97b4a').ellipse(8, 8.5, 4, 2, '#e0965f');
      c.vline(4, 10, 5, P.woodDark).vline(11, 10, 5, P.woodDark).vline(8, 11, 4, P.woodDark);
    }),
    ...prop('flask-shelf', (c, r) => {
      c.rect(1, 2, 14, 14, P.metalDark).rect(2, 3, 12, 12, '#3a4252');
      for (const sy of [8, 14]) {
        c.hline(2, sy, 12, P.metalLight);
        for (let x = 3; x < 13; x += 3) {
          const col = ['#4ee8ff', '#ff6b9a', '#9cff6b', '#ffd36b'][Math.floor(r() * 4)]!;
          c.rect(x, sy - 3, 2, 3, col).px(x, sy - 4, P.glassLight).px(x, sy - 3, '#ffffff', 160);
        }
      }
    }),
  );

  defs.push(
    ...multi([['column-top'], ['column-bottom']], (c) => {
      c.rect(3, 0, 10, 3, P.marbleA).hline(2, 3, 12, P.marbleB).rect(2, 2, 12, 2, P.marbleA);
      c.rect(4, 4, 8, 24, P.marbleA);
      for (let x = 5; x < 12; x += 2) c.vline(x, 4, 24, P.marbleB);
      c.vline(4, 4, 24, '#f4f0e6');
      c.rect(2, 27, 12, 3, P.marbleA).hline(2, 29, 12, P.marbleVein).rect(3, 26, 10, 1, P.marbleB);
      c.ellipse(8, 31, 6, 1.2, '#000000', 60);
    }, { collides: (n) => n === 'column-bottom' }),
    ...animatedMulti([['lamp-top'], ['lamp-bottom']], 3, 180, (c, _r, f) => {
      // Flamme qui vacille : trois intensités de verre.
      const glass = ['#ffe9a8', '#ffdf8a', '#fff1c4'][f]!;
      const core = ['#fff8dc', '#ffeeb0', '#ffffff'][f]!;
      c.rect(5, 2, 6, 7, '#2e2a3a').rect(6, 3, 4, 5, glass).rect(7, 4 + (f === 1 ? 1 : 0), 2, 3 - (f === 1 ? 1 : 0), core);
      c.rect(4, 1, 8, 2, '#2e2a3a').px(7, 0, '#2e2a3a').px(8, 0, '#2e2a3a');
      c.rect(7, 9, 2, 20, '#2e2a3a').vline(7, 9, 20, '#4a4558');
      c.rect(5, 28, 6, 3, '#2e2a3a');
    }, { collides: (n) => n === 'lamp-bottom' }),
    ...multi([['tree-tl', 'tree-tr'], ['tree-bl', 'tree-br']], (c, r) => {
      c.rect(13, 20, 6, 10, '#6b4430').vline(13, 20, 10, '#8a5a3e').rect(11, 28, 10, 2, '#5a3826');
      c.ellipse(16, 30.5, 10, 2, '#000000', 70);
      c.ellipse(16, 13, 15, 11, P.leafDark);
      c.ellipse(15, 11, 13, 9.5, P.leaf);
      c.ellipse(12, 8, 7, 5, P.leafLight);
      c.speckle(2, 2, 28, 22, P.leafDark, 0.12, r);
      c.speckle(4, 2, 18, 12, P.leafLight, 0.08, r);
    }, { collides: (n) => n === 'tree-bl' || n === 'tree-br' }),
    ...animatedMulti([0, 1, 2].map((y) => [0, 1, 2, 3].map((x) => `fountain-${x}-${y}`)), 4, 220, (c, _r, f) => {
      c.ellipse(32, 26, 30, 18, P.stoneDark);
      c.ellipse(32, 24, 30, 18, P.stone);
      c.ellipse(32, 24, 26, 14, P.stoneLight);
      c.ellipse(32, 25, 24, 12, '#2d7fb0');
      c.ellipse(32, 24, 23, 11, P.water);
      // Ondes concentriques qui s'élargissent d'une frame à l'autre.
      for (const k of [0, 1]) {
        const rad = 3.5 + ((f + k * 2) % 4) * 1.7;
        for (let a = 0; a < 64; a++) {
          const t = (a / 64) * Math.PI * 2;
          if ((a + f * 3) % 4 === 0) continue;
          c.px(32 + Math.cos(t) * rad * 2.1, 24.5 + Math.sin(t) * rad, P.waterLight, 190 - rad * 12);
        }
      }
      const sparkle = rng(40 + f * 13);
      c.speckle(10, 14, 44, 20, P.waterLight, 0.03, sparkle);
      c.ellipse(32, 26, 6, 4, P.stoneDark).ellipse(32, 24, 5, 3, P.stone);
      c.rect(30, 10, 4, 14, P.stoneLight).vline(30, 10, 14, '#f0e6cf');
      c.ellipse(32, 10, 7, 2.5, P.stone).ellipse(32, 9.5, 6, 1.8, P.water);
      // Jet d'eau : gouttes qui retombent.
      c.circle(32, 6 - (f % 2) * 0.5, 1.6, P.waterLight);
      for (const side of [-1, 1]) {
        const dx = 3 + f;
        c.px(32 + side * dx, 7 + f * 0.7, P.waterLight).px(32 + side * (dx - 1), 6 + f * 0.5, P.glassLight, 200);
      }
    }),
    ...multi([['bench-l', 'bench-r']], (c) => {
      c.rect(1, 6, 30, 3, P.woodLight).rect(1, 9, 30, 2, P.wood).rect(1, 3, 30, 2, P.woodLight).hline(1, 3, 30, '#d1a272');
      c.rect(3, 11, 2, 4, '#2e2a3a').rect(27, 11, 2, 4, '#2e2a3a');
    }),
    ...multi([['desk-l', 'desk-r']], (c) => {
      c.rect(0, 3, 32, 9, P.woodDark).rect(0, 3, 32, 7, P.wood).hline(0, 3, 32, P.woodLight);
      c.rect(1, 12, 3, 3, P.woodDark).rect(28, 12, 3, 3, P.woodDark);
      c.rect(4, 4, 7, 5, '#f5f0e6').hline(5, 5, 5, '#9aa').hline(5, 7, 4, '#9aa');
      c.rect(22, 1, 2, 6, '#2e2a3a').rect(20, 0, 6, 2, '#3b6e4a').px(23, 2, '#ffe9a8');
      c.rect(14, 4, 4, 3, '#4b6fa6').rect(15, 2, 2, 2, P.glassLight);
    }),
    ...multi([['reading-table-l', 'reading-table-r']], (c) => {
      c.rect(0, 2, 32, 10, '#6b4430').rect(0, 2, 32, 8, P.wood).hline(0, 2, 32, P.woodLight);
      c.rect(1, 12, 3, 3, '#6b4430').rect(28, 12, 3, 3, '#6b4430');
      c.rect(6, 4, 9, 5, '#f8f1dc').vline(10, 4, 5, '#c9bfa5').hline(7, 5, 3, '#888').hline(11, 5, 3, '#888').hline(7, 7, 2, '#888');
      c.rect(20, 3, 6, 6, '#2e86c1').rect(21, 4, 4, 4, '#3b9ad8');
      c.circle(28, 5, 1.5, '#ffe9a8');
    }),
    ...multi([['lab-bench-l', 'lab-bench-m', 'lab-bench-r']], (c, r) => {
      c.rect(0, 3, 48, 10, P.metalDark).rect(0, 3, 48, 8, '#e3e9ee').hline(0, 3, 48, '#ffffff').hline(0, 10, 48, P.metal);
      c.rect(1, 13, 2, 3, P.metalDark).rect(45, 13, 2, 3, P.metalDark).rect(22, 13, 4, 3, P.metalDark);
      const liquids = ['#4ee8ff', '#ff6b9a', '#9cff6b', '#ffd36b', '#b28bff'];
      for (let x = 4; x < 46; x += 6 + Math.floor(r() * 3)) {
        const col = liquids[Math.floor(r() * liquids.length)]!;
        if (r() < 0.5) {
          c.rect(x, 2, 3, 6, P.glassLight, 200).rect(x, 5, 3, 3, col).px(x + 1, 1, P.glassLight);
        } else {
          c.ellipse(x + 2, 6.5, 2.5, 2, col).rect(x + 1, 2, 2, 3, P.glassLight, 210).px(x + 1, 5, '#ffffff');
        }
      }
    }),
    ...animatedMulti([['station-tl', 'station-tr'], ['station-bl', 'station-br']], 4, 200, (c, _r, f) => {
      c.rect(2, 14, 28, 17, P.metalDark).rect(3, 15, 26, 13, P.metal).hline(3, 15, 26, P.metalLight);
      c.rect(6, 19, 20, 6, '#1d2a3a').rect(7, 20, 18, 4, '#163447');
      // Écran : courbe qui défile.
      for (let x = 0; x < 16; x++) c.px(8 + x, 21.5 + Math.sin((x + f * 4) * 0.8) * 1.2, x % 2 ? P.cyan : P.violet, 230);
      c.px(9 + ((f * 5) % 15), 23, '#9cff6b');
      c.rect(4, 28, 4, 3, '#2e3442').rect(24, 28, 4, 3, '#2e3442');
      c.ellipse(16, 13, 10, 3, '#2e3442').ellipse(16, 12, 9, 2.4, '#3d4a5e');
      c.ellipse(16, 12, 6, 1.4, P.cyan, 170 + f * 20);
      c.circle(16, 6, 2, '#ffe36b');
      for (let a = 0; a < 40; a++) {
        const t = (a / 40) * Math.PI * 2;
        c.px(16 + Math.cos(t) * 7, 6 + Math.sin(t) * 2.5, P.cyan, 220);
        c.px(16 + Math.cos(t) * 2.5, 6 + Math.sin(t) * 5, P.violet, 220);
      }
      // Électrons en orbite (un quart de tour par frame).
      const t1 = (f / 4) * Math.PI * 2;
      const t2 = t1 + Math.PI * 0.6;
      c.circle(16 + Math.cos(t1) * 7, 6 + Math.sin(t1) * 2.5, 1, '#ffffff');
      c.circle(16 + Math.cos(t2) * 2.5, 6 + Math.sin(t2) * 5, 1, '#ffffff');
    }),
  );

  // Variantes de sol (ajoutées en fin de planche : les index existants ne bougent pas).
  defs.push(
    { name: 'grass-pebbles', draw: (c, r) => { grass(c, r); pebbles(c, r); } },
    { name: 'grass-clover', draw: (c, r) => { grass(c, r); clover(c, r); } },
    { name: 'paving-moss', draw: (c, r) => { paving(c, r); c.speckle(0, 0, 16, 16, P.grassDark, 0.05, r, 200); c.hline(0, 5, 16, P.grassDark, 120); } },
    { name: 'paving-cracked', draw: (c, r) => { paving(c, r); crack(c, r); } },
    { name: 'wood-knot', draw: (c, r) => { woodFloor(c, r, 2); c.ellipse(5 + r() * 6, 6, 1.5, 1, P.woodLine, 200); } },
    { name: 'marble-inlay', draw: (c, r) => { marble(c, r, false); c.rect(6, 6, 4, 4, P.gold, 150).rect(7, 7, 2, 2, P.goldDark, 160); } },
    { name: 'lab-floor-drain', draw: (c, r) => { labFloor(c, r); c.circle(8, 8, 3, P.metalDark).circle(8, 8, 2, '#3a4252'); for (let k = -1; k <= 1; k++) c.hline(6, 8 + k, 5, P.metal, 160); } },
  );

  return defs;
}

/**
 * Normal map de la planche : les sols bouclent dans leur tuile (raccord sans couture),
 * les objets multi-tuiles sont calculés sur leur dessin complet puis découpés.
 */
export function renderTilesetNormals(defs: TileDef[], tileset: Canvas): Canvas {
  const out = normalMap(tileset, TILE, TILE);
  const cache = new Map<Canvas, Canvas>();
  defs.forEach((def, i) => {
    if (!def.group) return;
    const { canvas, tx, ty } = def.group;
    let n = cache.get(canvas);
    if (!n) cache.set(canvas, (n = normalMap(canvas, canvas.width, canvas.height)));
    out.blit(n, tx * TILE, ty * TILE, TILE, TILE, (i % COLUMNS) * TILE, Math.floor(i / COLUMNS) * TILE);
  });
  return out;
}

export function renderTileset(defs: TileDef[]): Canvas {
  const rows = Math.ceil(defs.length / COLUMNS);
  const c = new Canvas(COLUMNS * TILE, rows * TILE);
  defs.forEach((def, i) => {
    c.cell((i % COLUMNS) * TILE, Math.floor(i / COLUMNS) * TILE, TILE, TILE);
    def.draw(c, rng(1000 + i * 31));
  });
  c.reset();
  return c;
}
