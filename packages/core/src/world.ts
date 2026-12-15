/**
 * Lecture et retouche minimale des cartes Tiled (.tmj) : points (apparitions), obstacles et recherche
 * d'une place libre. Module pur, partagé par le serveur (placement à l'enregistrement) et le studio.
 */

import type { ContentPack } from './schemas';

export interface TiledProperty {
  name: string;
  type?: string;
  value: unknown;
}

export interface TiledObject {
  id?: number;
  name: string;
  type?: string;
  class?: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  gid?: number;
  point?: boolean;
  rotation?: number;
  visible?: boolean;
  properties?: TiledProperty[];
}

export interface TiledLayer {
  name: string;
  type: 'tilelayer' | 'objectgroup' | 'group' | 'imagelayer';
  id?: number;
  data?: number[];
  width?: number;
  height?: number;
  objects?: TiledObject[];
  layers?: TiledLayer[];
}

export interface TiledTileset {
  firstgid: number;
  name: string;
  /** Planche unique (tileset en grille) ; absente pour une collection d'images. */
  image?: string;
  columns?: number;
  tilewidth?: number;
  tileheight?: number;
  margin?: number;
  spacing?: number;
  tiles?: { id: number; image?: string; imagewidth?: number; imageheight?: number; properties?: TiledProperty[] }[];
}

export interface TiledMap {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  nextobjectid?: number;
  layers: TiledLayer[];
  tilesets: TiledTileset[];
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Collision d'un meuble (coordonnées relatives au coin haut-gauche de l'objet). */
export type PropCollision = (assetId: string) => Rect | null;

/** Calques à plat (les groupes sont dépliés), dans l'ordre de dessin. */
export function flatLayers(map: Pick<TiledMap, 'layers'>): TiledLayer[] {
  const out: TiledLayer[] = [];
  const walk = (ls: TiledLayer[]) => {
    for (const l of ls) {
      if (l.type === 'group') walk(l.layers ?? []);
      else out.push(l);
    }
  };
  walk(map.layers);
  return out;
}

export function findLayer(map: Pick<TiledMap, 'layers'>, name: string): TiledLayer | undefined {
  return flatLayers(map).find((l) => l.name === name);
}

/** Calque des points d'apparition : `Spawns` (cartes 16 px) ou `Entities` (cartes en couches). */
export function spawnLayer(map: Pick<TiledMap, 'layers'>): TiledLayer | undefined {
  return findLayer(map, 'Spawns') ?? findLayer(map, 'Entities');
}

export function spawnPoints(map: Pick<TiledMap, 'layers'>): TiledObject[] {
  return spawnLayer(map)?.objects ?? [];
}

export function prop<T>(o: Pick<TiledObject, 'properties'>, name: string): T | undefined {
  return o.properties?.find((p) => p.name === name)?.value as T | undefined;
}

const GID_MASK = 0x1fffffff;

/** Obstacles fixes d'une carte : tuiles `collides`, rectangles `Collisions`, mobilier à collision. */
export function mapObstacles(map: TiledMap, propCollision: PropCollision = () => null): Rect[] {
  const rects: Rect[] = [];
  const colliding = new Set<number>();
  const gidAsset = new Map<number, string>();
  for (const t of map.tilesets)
    for (const tile of t.tiles ?? []) {
      if (prop<boolean>(tile, 'collides')) colliding.add(t.firstgid + tile.id);
      const asset = prop<string>(tile, 'asset');
      if (asset) gidAsset.set(t.firstgid + tile.id, asset);
    }
  for (const layer of flatLayers(map)) {
    if (layer.type === 'tilelayer' && layer.data && colliding.size) {
      const w = layer.width ?? map.width;
      layer.data.forEach((raw, i) => {
        if (colliding.has(raw & GID_MASK)) rects.push({ x: (i % w) * map.tilewidth, y: Math.floor(i / w) * map.tileheight, w: map.tilewidth, h: map.tileheight });
      });
    }
    if (layer.type !== 'objectgroup') continue;
    if (layer.name === 'Collisions') for (const o of layer.objects ?? []) rects.push({ x: o.x, y: o.y, w: o.width ?? 0, h: o.height ?? 0 });
    if (layer.name === 'Furniture' || layer.name === 'Objects')
      for (const o of layer.objects ?? []) {
        const id = o.gid ? gidAsset.get(o.gid & GID_MASK) : o.type || o.name;
        const c = id ? propCollision(id) : null;
        // Objets à tuile : (x, y) est le coin bas-gauche.
        if (c) rects.push({ x: o.x + c.x, y: o.y - (o.height ?? 0) + c.y, w: c.w, h: c.h });
      }
  }
  return rects;
}

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Pieds d'un personnage posé en (x, y) : boîte centrée, sous le point. */
export function footprint(map: Pick<TiledMap, 'tilewidth'>, x: number, y: number): Rect {
  const t = map.tilewidth;
  return { x: x - t * 0.45, y: y - t * 0.4, w: t * 0.9, h: t * 0.8 };
}

/** Une place est libre si les pieds ne touchent ni obstacle, ni autre personnage, ni le bord. */
export function isFreeSpot(map: TiledMap, obstacles: Rect[], x: number, y: number, ignore: string[] = []): boolean {
  const f = footprint(map, x, y);
  if (f.x < 0 || f.y < 0 || f.x + f.w > map.width * map.tilewidth || f.y + f.h > map.height * map.tileheight) return false;
  if (obstacles.some((r) => overlaps(f, r))) return false;
  return !spawnPoints(map).some((o) => !ignore.includes(o.name) && overlaps(f, footprint(map, o.x, o.y)));
}

/** Ni sur un objet interactif ni juste à côté : une porte « volerait » l'interaction au personnage. */
function clearOfInteractions(map: TiledMap, x: number, y: number): boolean {
  const f = footprint(map, x, y);
  const m = map.tilewidth;
  for (const r of interactionRects(map).values())
    if (overlaps(f, { x: r.x - m, y: r.y - m, w: (r.width ?? 0) + 2 * m, h: (r.height ?? 0) + 2 * m })) return false;
  return true;
}

/** Place libre la plus proche (spirale par demi-tuiles), ou null si rien dans le rayon (en tuiles). */
export function findFreeSpot(map: TiledMap, obstacles: Rect[], x: number, y: number, ignore: string[] = [], radiusTiles = 8): { x: number; y: number } | null {
  const step = map.tilewidth / 2;
  const max = Math.ceil((radiusTiles * map.tilewidth) / step);
  for (let r = 0; r <= max; r++) {
    const ring: { x: number; y: number; d: number }[] = [];
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        ring.push({ x: x + i * step, y: y + j * step, d: i * i + j * j });
      }
    ring.sort((a, b) => a.d - b.d);
    const hit = ring.find((p) => isFreeSpot(map, obstacles, p.x, p.y, ignore) && clearOfInteractions(map, p.x, p.y));
    if (hit) return { x: Math.round(hit.x * 10) / 10, y: Math.round(hit.y * 10) / 10 };
  }
  return null;
}

export type Side = 'left' | 'right' | 'above' | 'below';

/** Position de départ « à côté de » un point existant (1,5 tuile du côté demandé). */
export function besidePoint(map: TiledMap, point: Pick<TiledObject, 'x' | 'y'>, side: Side): { x: number; y: number } {
  const d = map.tilewidth * 1.5;
  const dx = side === 'left' ? -d : side === 'right' ? d : 0;
  const dy = side === 'above' ? -d : side === 'below' ? d : 0;
  return { x: point.x + dx, y: point.y + dy };
}

/** Ajoute ou déplace un point d'apparition (modifie la carte). */
export function upsertSpawn(map: TiledMap, name: string, x: number, y: number, properties: TiledProperty[] = []): TiledObject {
  const layer = spawnLayer(map);
  if (!layer) throw new Error('Calque des apparitions (Spawns / Entities) absent');
  layer.objects ??= [];
  const existing = layer.objects.find((o) => o.name === name);
  if (existing) {
    existing.x = x;
    existing.y = y;
    return existing;
  }
  const id = map.nextobjectid ?? Math.max(0, ...flatLayers(map).flatMap((l) => l.objects ?? []).map((o) => o.id ?? 0)) + 1;
  map.nextobjectid = id + 1;
  const sample = layer.objects[0];
  const obj: TiledObject = { id, name, type: sample?.type ?? (layer.name === 'Spawns' ? 'spawn' : ''), x, y, width: 0, height: 0, point: true, rotation: 0, visible: true, properties };
  layer.objects.push(obj);
  return obj;
}

/** Retire un point d'apparition ; vrai s'il existait. */
export function removeSpawn(map: TiledMap, name: string): boolean {
  const layer = spawnLayer(map);
  const before = layer?.objects?.length ?? 0;
  if (layer?.objects) layer.objects = layer.objects.filter((o) => o.name !== name);
  return (layer?.objects?.length ?? 0) < before;
}

/** Objets interactifs d'une carte : rectangles du calque `Interactions`, par nom. */
export function interactionRects(map: Pick<TiledMap, 'layers'>): Map<string, TiledObject> {
  return new Map((findLayer(map, 'Interactions')?.objects ?? []).map((o) => [o.name, o]));
}

/**
 * Cohérence entre le contenu et une carte (classique ou d'un pack d'art) : point de départ, apparitions
 * des PNJ, rectangle de chaque objet interactif, points d'arrivée des passages qui mènent à cette carte.
 */
export function mapContentIssues(pack: ContentPack, mapId: string, map: Pick<TiledMap, 'layers'>, file: string): string[] {
  const issues: string[] = [];
  const spawns = new Set(spawnPoints(map).map((o) => o.name));
  const rects = interactionRects(map);
  if (pack.manifest.start.map === mapId && !spawns.has(pack.manifest.start.spawn)) issues.push(`${file} : spawn joueur « ${pack.manifest.start.spawn} » absent`);
  for (const npc of pack.npcs.filter((n) => n.map === mapId)) if (!spawns.has(npc.spawn)) issues.push(`${file} : spawn « ${npc.spawn} » (PNJ ${npc.id}) absent`);
  for (const it of pack.interactables) {
    if (it.map === mapId && !rects.has(it.id)) issues.push(`${file} : objet interactif « ${it.id} » absent du calque Interactions`);
    if (it.go?.map === mapId && !spawns.has(it.go.spawn)) issues.push(`${file} : point d'arrivée « ${it.go.spawn} » (objet ${it.id}) absent`);
  }
  return issues;
}
