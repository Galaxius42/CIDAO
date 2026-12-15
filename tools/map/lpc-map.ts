/**
 * Constructeur de cartes du pack d'art lpc (tuiles 32 px) : plan en cellules (vide, dessus de mur,
 * façade, sol), autotile des dessus de murs, façades sur 3 rangées, ombres au pied des murs,
 * collisions des murs, objets du registre et export Tiled. Utilisé par generate-benchmark.ts.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

export type Prop = { name: string; value: unknown; type: string };
type Grid = number[];
export type Cell = 'void' | 'top' | 'face' | 'floor';

export const T = 32;

export function loadLpcMeta(art: string) {
  const meta = JSON.parse(readFileSync(path.join(art, 'tilesets/interior.tiles.json'), 'utf8')) as {
    columns: number;
    count: number;
    tiles: Record<string, { index: number; collides: boolean }>;
  };
  const props = JSON.parse(readFileSync(path.join(art, 'props.json'), 'utf8')) as Record<string, { file: string; width: number; height: number; layer: string; description: string }>;
  return { meta, props };
}

export const pr = (name: string, value: string | number | boolean): Prop => ({
  name,
  value,
  type: typeof value === 'number' ? (Number.isInteger(value) ? 'int' : 'float') : typeof value === 'boolean' ? 'bool' : name.includes('color') || name === 'ambient' || name === 'grade-tint' ? 'color' : 'string',
});

// Wang set « Murs » (bords) : permet de peindre les dessus de murs au pinceau dans Tiled.
const WANG: Record<string, [number, number, number, number]> = {
  // [haut, droite, bas, gauche] : 1 = le mur continue de ce côté
  'top-tl': [0, 1, 1, 0], 'top-t': [0, 1, 1, 1], 'top-tr': [0, 0, 1, 1], 'top-l': [1, 1, 1, 0], 'top-c': [1, 1, 1, 1], 'top-r': [1, 0, 1, 1],
  'top-bl': [1, 1, 0, 0], 'top-b': [1, 1, 0, 1], 'top-br': [1, 0, 0, 1], 'top-vt': [0, 0, 1, 0], 'top-vm': [1, 0, 1, 0], 'top-vb': [1, 0, 0, 0],
  'top-hl': [0, 1, 0, 0], 'top-hm': [0, 1, 0, 1], 'top-hr': [0, 0, 0, 1], 'top-o': [0, 0, 0, 0],
};

export function createLpcMap(art: string, W: number, H: number, seed: number, opts: { exterior?: boolean } = {}) {
  const { meta, props } = loadLpcMeta(art);
  const extMeta = opts.exterior
    ? (JSON.parse(readFileSync(path.join(art, 'tilesets/exterior.tiles.json'), 'utf8')) as typeof meta)
    : null;
  const gid = (name: string) => {
    const t = meta.tiles[name];
    if (!t) throw new Error(`tuile inconnue : ${name}`);
    return t.index + 1;
  };
  const grid = (): Grid => new Array(W * H).fill(0);
  const L = { ground: grid(), details: grid(), wallBase: grid(), wallDetails: grid(), shadows: grid(), foreground: grid(), ceiling: grid() };
  const put = (g: Grid, x: number, y: number, v: number) => {
    if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = v;
  };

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

  let s = seed;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const variants = (prefix: string) => Object.keys(meta.tiles).filter((n) => n.startsWith(`${prefix}-`) && /-\d+$/.test(n));

  /** Sols (variantes) et dessus de murs (autotile 4 directions). */
  function paintFloorsAndTops() {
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
          const n = at(x, y - 1) === 'top';
          const so = at(x, y + 1) === 'top';
          const w = at(x - 1, y) === 'top';
          const e = at(x + 1, y) === 'top';
          const col = !w && !e ? 'v' : !w ? 'l' : !e ? 'r' : 'm';
          const row = !n && !so ? 'h' : !n ? 't' : !so ? 'b' : 'm';
          let name: string;
          if (col === 'v' && row === 'h') name = 'top-o';
          else if (col === 'v') name = ({ t: 'top-vt', m: 'top-vm', b: 'top-vb' } as Record<string, string>)[row]!;
          else if (row === 'h') name = ({ l: 'top-hl', m: 'top-hm', r: 'top-hr' } as Record<string, string>)[col]!;
          else name = `top-${row === 'm' ? '' : row}${col === 'm' ? (row === 'm' ? 'c' : '') : col}`;
          put(L.ceiling, x, y, gid(name));
        }
      }
  }

  /** Façades : chaque segment horizontal (rangée y0) reçoit bords gauche/droit, 3 rangées. */
  function faces(y0: number, paint: (x: number) => string) {
    for (let x = 0; x < W; x++) {
      if (at(x, y0) !== 'face') continue;
      const col = at(x - 1, y0) !== 'face' ? 'l' : at(x + 1, y0) !== 'face' ? 'r' : 'm';
      for (let k = 0; k < 3; k++) put(L.wallBase, x, y0 + k, gid(`wall-${paint(x)}-${col}${k}`));
    }
  }

  /** Ombres portées au pied des murs (calque « Static Shadows »). */
  function shadows() {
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
  }

  const PROP_IDS = Object.keys(props);
  const TILES_FIRSTGID = 1;
  const PROPS_FIRSTGID = TILES_FIRSTGID + meta.count;
  const EXT_FIRSTGID = PROPS_FIRSTGID + PROP_IDS.length;
  /** Tuile du tileset extérieur (terrain, eau, pont) : carte créée avec `{ exterior: true }`. */
  const egid = (name: string) => {
    const t = extMeta?.tiles[name];
    if (!t) throw new Error(`tuile extérieure inconnue : ${name}`);
    return EXT_FIRSTGID + t.index;
  };
  let nextId = 1;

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

  /** Collisions : murs (dessus + façades) fusionnés par rangées. */
  function wallCollisions() {
    const out: object[] = [];
    for (let y = 0; y < H; y++) {
      let x = 0;
      while (x < W) {
        if (at(x, y) === 'top' || at(x, y) === 'face') {
          const x0 = x;
          while (x < W && (at(x, y) === 'top' || at(x, y) === 'face')) x++;
          out.push({ id: nextId++, name: 'mur', type: 'wall', x: x0 * T, y: y * T, width: (x - x0) * T, height: T, rotation: 0, visible: true });
        } else x++;
      }
    }
    return out;
  }

  const point = (name: string, x: number, y: number, properties: Prop[] = [], type = '') => ({ id: nextId++, name, type, x: x * T, y: y * T, width: 0, height: 0, point: true, rotation: 0, visible: true, ...(properties.length ? { properties } : {}) });
  const area = (name: string, x: number, y: number, w: number, h: number, properties: Prop[] = [], type = '') => ({ id: nextId++, name, type, x: x * T, y: y * T, width: w * T, height: h * T, rotation: 0, visible: true, ...(properties.length ? { properties } : {}) });
  const polyline = (name: string, pts: [number, number][]) => ({ id: nextId++, name, type: 'path', x: 0, y: 0, rotation: 0, visible: true, polyline: pts.map(([x, y]) => ({ x: x * T, y: y * T })) });

  const tileLayer = (name: string, data: Grid, extra: object = {}) => ({ id: nextId++, name, type: 'tilelayer', width: W, height: H, x: 0, y: 0, opacity: 1, visible: true, data, ...extra });
  const objectLayer = (name: string, objects: object[], extra: object = {}) => ({ id: nextId++, name, type: 'objectgroup', draworder: 'topdown', x: 0, y: 0, opacity: 1, visible: true, objects, ...extra });
  const group = (name: string, layers: object[]) => ({ id: nextId++, name, type: 'group', x: 0, y: 0, opacity: 1, visible: true, layers });

  interface Scene {
    description: string;
    furniture: object[];
    small: object[];
    entities: object[];
    lighting: object[];
    effects: object[];
    collisions: object[];
    interactions: object[];
    navigation: object[];
    audio: object[];
    zones: object[];
  }

  /** Carte Tiled complète (calques groupés, tileset + objets-tuiles du registre, Wang set « Murs »). */
  function build(scene: Scene) {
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
      properties: [pr('artPack', 'lpc'), pr('description', scene.description)],
      layers: [
        group('Sol', [tileLayer('Ground', L.ground), tileLayer('Ground Details', L.details)]),
        group('Murs', [tileLayer('Wall Base', L.wallBase), tileLayer('Wall Details', L.wallDetails), tileLayer('Static Shadows', L.shadows, { opacity: 1 })]),
        group('Scène', [objectLayer('Furniture', scene.furniture), objectLayer('Objects', scene.small), objectLayer('Entities', scene.entities)]),
        group('Dessus', [tileLayer('Foreground', L.foreground), tileLayer('Ceiling', L.ceiling)]),
        group('Logique', [
          objectLayer('Lighting', scene.lighting),
          objectLayer('Effects', scene.effects),
          objectLayer('Collisions', scene.collisions, { visible: false }),
          objectLayer('Interactions', scene.interactions),
          objectLayer('Navigation', scene.navigation),
          objectLayer('Audio Zones', scene.audio),
          objectLayer('Zones', scene.zones),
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
        ...(extMeta
          ? [
              {
                firstgid: EXT_FIRSTGID,
                name: 'exterior',
                image: '../tilesets/exterior.png',
                imagewidth: extMeta.columns * T,
                imageheight: Math.ceil(extMeta.count / extMeta.columns) * T,
                tilewidth: T,
                tileheight: T,
                tilecount: extMeta.count,
                columns: extMeta.columns,
                margin: 0,
                spacing: 0,
                tiles: Object.entries(extMeta.tiles)
                  .filter(([, t]) => t.collides)
                  .map(([, t]) => ({ id: t.index, properties: [pr('collides', true)] })),
              },
            ]
          : []),
      ],
    };
    map.nextlayerid = nextId;
    map.nextobjectid = nextId;
    return map;
  }

  return { W, H, gid, egid, L, put, at, set, rect, rand, paintFloorsAndTops, faces, shadows, obj, wallCollisions, point, area, polyline, build };
}
