/**
 * Retouches d'une carte Tiled depuis l'éditeur de carte du studio : points d'apparition, zones
 * (pièces), lumières et rectangles d'objets interactifs. Les deux familles de cartes sont prises en
 * charge (cartes 16 px : `Spawns`, `Lights` ; cartes en couches : `Entities`, `Lighting`).
 * Module pur : le serveur applique les retouches, le studio les prépare et les affiche.
 */
import type { ContentPack } from './schemas';
import { findLayer, flatLayers, type TiledLayer, type TiledMap, type TiledObject, type TiledProperty } from './world';

export type MapObjectRole = 'spawn' | 'zone' | 'light' | 'interaction';
export const MAP_OBJECT_ROLES: readonly MapObjectRole[] = ['spawn', 'zone', 'light', 'interaction'];

/** Calques possibles de chaque rôle, par ordre de préférence. */
export const ROLE_LAYERS: Record<MapObjectRole, string[]> = {
  spawn: ['Spawns', 'Entities'],
  zone: ['Zones'],
  light: ['Lights', 'Lighting'],
  interaction: ['Interactions'],
};

/** Rôles représentés par un point (sans largeur ni hauteur). */
export const POINT_ROLES: readonly MapObjectRole[] = ['spawn', 'light'];

export type MapPropValue = string | number | boolean;

/** Objet modifiable, sous une forme simple pour le studio. */
export interface MapObjectView {
  role: MapObjectRole;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  props: Record<string, MapPropValue>;
}

/** Retouche : crée l'objet s'il n'existe pas, le déplace / redimensionne / renseigne, ou le retire. */
export interface MapEdit {
  role: MapObjectRole;
  name: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  props?: Record<string, MapPropValue>;
  remove?: boolean;
}

export function roleLayer(map: Pick<TiledMap, 'layers'>, role: MapObjectRole): TiledLayer | undefined {
  for (const name of ROLE_LAYERS[role]) {
    const l = findLayer(map, name);
    if (l?.type === 'objectgroup') return l;
  }
  return undefined;
}

const view = (role: MapObjectRole, o: TiledObject): MapObjectView => ({
  role,
  name: o.name,
  x: o.x,
  y: o.y,
  w: o.width ?? 0,
  h: o.height ?? 0,
  props: Object.fromEntries((o.properties ?? []).filter((p) => ['string', 'number', 'boolean'].includes(typeof p.value)).map((p) => [p.name, p.value as MapPropValue])),
});

/** Objets modifiables de la carte (dans l'ordre des calques). */
export function editableObjects(map: Pick<TiledMap, 'layers'>): MapObjectView[] {
  return MAP_OBJECT_ROLES.flatMap((role) => (roleLayer(map, role)?.objects ?? []).map((o) => view(role, o)));
}

const round = (n: number) => Math.round(n * 10) / 10;

function propType(value: MapPropValue, previous?: TiledProperty): string {
  if (previous?.type) return previous.type;
  if (typeof value === 'boolean') return 'bool';
  if (typeof value === 'number') return Number.isInteger(value) ? 'int' : 'float';
  return 'string';
}

function setProps(o: TiledObject, props: Record<string, MapPropValue>) {
  const list = (o.properties ??= []);
  for (const [name, value] of Object.entries(props)) {
    const i = list.findIndex((p) => p.name === name);
    const next: TiledProperty = { name, type: propType(value, list[i]), value: list[i]?.type === 'int' && typeof value === 'number' ? Math.round(value) : value };
    if (i >= 0) list[i] = next;
    else list.push(next);
  }
}

/**
 * Applique des retouches (modifie la carte). Lève une erreur lisible si une retouche est impossible :
 * calque absent, objet hors carte, rectangle vide, nom invalide.
 */
export function applyMapEdits(map: TiledMap, edits: MapEdit[]): void {
  const W = map.width * map.tilewidth;
  const H = map.height * map.tileheight;
  const nextId = () => {
    const id = map.nextobjectid ?? Math.max(0, ...flatLayers(map).flatMap((l) => l.objects ?? []).map((o) => o.id ?? 0)) + 1;
    map.nextobjectid = id + 1;
    return id;
  };
  for (const e of edits) {
    const layer = roleLayer(map, e.role);
    if (!layer) throw new Error(`calque des « ${e.role} » absent de la carte`);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e.name)) throw new Error(`nom « ${e.name} » invalide (kebab-case attendu)`);
    layer.objects ??= [];
    const i = layer.objects.findIndex((o) => o.name === e.name);
    if (e.remove) {
      if (i >= 0) layer.objects.splice(i, 1);
      continue;
    }
    const point = POINT_ROLES.includes(e.role);
    let o = layer.objects[i];
    if (!o) {
      // Nouvel objet : mêmes propriétés que ses voisins (types Tiled, réglages d'ambiance), puis celles données.
      const sample = layer.objects[0];
      o = {
        id: nextId(),
        name: e.name,
        type: sample?.type ?? '',
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        ...(point ? { point: true } : {}),
        rotation: 0,
        visible: true,
        properties: e.role === 'spawn' ? [] : structuredClone(sample?.properties ?? []),
      };
      layer.objects.push(o);
    }
    if (e.x !== undefined) o.x = round(e.x);
    if (e.y !== undefined) o.y = round(e.y);
    if (!point) {
      if (e.w !== undefined) o.width = round(e.w);
      if (e.h !== undefined) o.height = round(e.h);
      if ((o.width ?? 0) <= 0 || (o.height ?? 0) <= 0) throw new Error(`« ${e.name} » : rectangle vide`);
    }
    if (o.x < 0 || o.y < 0 || o.x + (o.width ?? 0) > W || o.y + (o.height ?? 0) > H) throw new Error(`« ${e.name} » : hors de la carte`);
    if (e.props) setProps(o, e.props);
    if (o.properties?.length === 0) delete o.properties;
  }
}

/** Zones citées par les quêtes (déclencheur « entrer dans une pièce » ou repère) : à ne pas supprimer. */
export function zonesInUse(pack: ContentPack): Set<string> {
  const used = new Set<string>();
  for (const q of Object.values(pack.quests))
    for (const o of q.objectives) {
      if (o.trigger?.kind === 'zone') used.add(o.trigger.zone);
      if (o.marker?.zone) used.add(o.marker.zone);
    }
  return used;
}

/**
 * Rectangle par défaut d'un nouvel objet interactif : une tuile (deux de haut pour une porte),
 * alignée sur la grille, au point donné.
 */
export function defaultInteractionRect(map: Pick<TiledMap, 'tilewidth' | 'tileheight'>, x: number, y: number, kind: string): { x: number; y: number; w: number; h: number } {
  const t = map.tilewidth;
  const h = kind === 'door' ? map.tileheight * 2 : map.tileheight;
  return { x: Math.floor(x / t) * t, y: Math.floor((y - h) / map.tileheight) * map.tileheight, w: t, h };
}
