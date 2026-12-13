import { flatLayers, type TiledLayer } from '@elementa/core';
import { apiUrl, type StudioMap } from '../../api';

const GID_MASK = 0x1fffffff;

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = apiUrl(src);
  });

/** Calques que le jeu ne dessine pas (logique) ou qui masquent le plan (plafonds). */
const HIDDEN = new Set(['Ceiling']);

/**
 * Dessine une carte Tiled (orthogonale) dans un canvas : calques de tuiles et objets à tuile
 * (mobilier), dans l'ordre de la carte. Aperçu fidèle pour placer les objets, sans éclairage.
 */
export async function renderTiledMap(map: StudioMap): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = map.width * map.tilewidth;
  canvas.height = map.height * map.tileheight;
  const g = canvas.getContext('2d')!;
  g.imageSmoothingEnabled = false;

  const sets = [...map.tilesets].sort((a, b) => a.firstgid - b.firstgid);
  const images = new Map<string, HTMLImageElement | null>();
  const srcs = sets.flatMap((t) => [t.image, ...(t.tiles ?? []).map((x) => x.image)]).filter((s): s is string => !!s);
  await Promise.all([...new Set(srcs)].map(async (s) => images.set(s, await loadImage(s))));

  /** Image et découpe d'une tuile, ou null. */
  const tile = (raw: number) => {
    const gid = raw & GID_MASK;
    if (!gid) return null;
    let set = sets[0];
    for (const t of sets) if (t.firstgid <= gid) set = t;
    if (!set) return null;
    const local = gid - set.firstgid;
    if (set.image) {
      const img = images.get(set.image);
      const tw = set.tilewidth ?? map.tilewidth;
      const th = set.tileheight ?? map.tileheight;
      const cols = set.columns || Math.floor((img?.width ?? tw) / tw);
      const m = set.margin ?? 0;
      const sp = set.spacing ?? 0;
      return img ? { img, sx: m + (local % cols) * (tw + sp), sy: m + Math.floor(local / cols) * (th + sp), w: tw, h: th } : null;
    }
    const t = set.tiles?.find((x) => x.id === local);
    const img = t?.image ? images.get(t.image) : null;
    return img ? { img, sx: 0, sy: 0, w: img.width, h: img.height } : null;
  };

  const draw = (layer: TiledLayer & { opacity?: number; visible?: boolean }) => {
    if (layer.visible === false || HIDDEN.has(layer.name)) return;
    g.globalAlpha = layer.opacity ?? 1;
    if (layer.type === 'tilelayer' && layer.data) {
      const w = layer.width ?? map.width;
      layer.data.forEach((raw, i) => {
        const t = tile(raw);
        if (!t) return;
        // Tuile plus haute que la grille : posée sur le bas de sa case (convention Tiled).
        g.drawImage(t.img, t.sx, t.sy, t.w, t.h, (i % w) * map.tilewidth, Math.floor(i / w) * map.tileheight + map.tileheight - t.h, t.w, t.h);
      });
    }
    if (layer.type === 'objectgroup')
      for (const o of [...(layer.objects ?? [])].filter((o) => o.gid).sort((a, b) => a.y - b.y)) {
        const t = tile(o.gid!);
        // Objet à tuile : (x, y) est le coin bas-gauche.
        if (t) g.drawImage(t.img, t.sx, t.sy, t.w, t.h, o.x, o.y - (o.height ?? t.h), o.width ?? t.w, o.height ?? t.h);
      }
    g.globalAlpha = 1;
  };
  for (const layer of flatLayers(map)) draw(layer as TiledLayer & { opacity?: number; visible?: boolean });
  return canvas;
}
