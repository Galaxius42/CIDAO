/**
 * Carte « en couches » d'un pack d'art (format décrit dans docs/level-design.md) :
 * calques groupés Tiled (Sol, Murs, Scène, Dessus, Logique), mobilier = objets-tuiles du registre
 * graphique (ancre aux pieds, tri en Y, collision séparée de l'affichage, lumière liée à l'objet).
 */
import Phaser from 'phaser';
import { propAsset } from '../state/art';
import { rawMapKey } from './scenes/Boot';

export const DEPTH = { ground: 0, groundDetails: 0.5, wallBase: 1, wallDetails: 1.2, shadows: 1.5, floorProps: 1.8, wallProps: 1.9, decor: 2, actors: 100, above: 5000, glow: 6000, ui: 7000 } as const;

type TiledObject = Phaser.Types.Tilemaps.TiledObject;
type RawProp = { name: string; value: unknown };

interface Occluder {
  image: Phaser.GameObjects.Image;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface LayeredMap {
  map: Phaser.Tilemaps.Tilemap;
  blockers: Phaser.Physics.Arcade.StaticGroup;
  /** Objets d'un calque d'objets (nom court : « Zones », « Entities », « Lighting »…). */
  objects(name: string): TiledObject[];
  /** Estompe le mobilier devant les personnages (silhouettes visibles derrière une bibliothèque). */
  updateOcclusion(actors: { x: number; y: number }[], delta: number): void;
  tileLayers: Phaser.Tilemaps.TilemapLayer[];
}

export function prop<T>(obj: { properties?: unknown }, name: string, fallback: T): T {
  const p = (obj.properties as RawProp[] | undefined)?.find((x) => x.name === name);
  return (p?.value as T) ?? fallback;
}

const hexColor = (s: string) => {
  // Tiled enregistre les couleurs éditées en #AARRGGBB : on ignore l'alpha.
  const c = s.length === 9 ? `#${s.slice(3)}` : s;
  return Phaser.Display.Color.HexStringToColor(c).color;
};

const TILE_DEPTH: Record<string, number> = {
  Ground: DEPTH.ground,
  'Ground Details': DEPTH.groundDetails,
  'Wall Base': DEPTH.wallBase,
  'Wall Details': DEPTH.wallDetails,
  'Static Shadows': DEPTH.shadows,
  Foreground: DEPTH.above - 1,
  Ceiling: DEPTH.above,
};

/** Texture d'un rayon de lumière (trapèze en dégradé) : effet procédural. */
function ensureShaftTexture(scene: Phaser.Scene) {
  if (scene.textures.exists('light-shaft')) return;
  const w = 96;
  const h = 160;
  const tex = scene.textures.createCanvas('light-shaft', w, h)!;
  const ctx = tex.getContext();
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(w * 0.36, 0);
  ctx.lineTo(w * 0.64, 0);
  ctx.lineTo(w, h);
  ctx.lineTo(w * 0.12, h);
  ctx.closePath();
  ctx.fill();
  tex.refresh();
}

export function hasLayeredMap(scene: Phaser.Scene, mapId: string): boolean {
  return scene.cache.json.exists(rawMapKey(mapId));
}

export function buildLayeredMap(scene: Phaser.Scene, mapId: string, opts: { lit: boolean; effects: boolean; high: boolean; reducedMotion: boolean }): LayeredMap {
  // Le parseur Tiled de Phaser modifie le JSON (noms de calques préfixés par leur groupe) :
  // on repart d'une copie fraîche à chaque création de la scène.
  const raw = scene.cache.json.get(rawMapKey(mapId)) as { tilesets: { firstgid: number; name: string; image?: string; tiles?: { id: number; properties?: RawProp[] }[] }[] };
  const key = `map-layered-${mapId}`;
  if (scene.cache.tilemap.exists(key)) scene.cache.tilemap.remove(key);
  scene.cache.tilemap.add(key, { format: Phaser.Tilemaps.Formats.TILED_JSON, data: structuredClone(raw) });
  const map = scene.make.tilemap({ key });

  const tilesets = raw.tilesets.filter((t) => t.image).map((t) => map.addTilesetImage(t.name, `art-tiles-${t.name}`)!);
  const gidAsset = new Map<number, string>();
  for (const t of raw.tilesets) for (const tile of t.tiles ?? []) {
    const asset = tile.properties?.find((p) => p.name === 'asset')?.value;
    if (typeof asset === 'string') gidAsset.set(t.firstgid + tile.id, asset);
  }

  const short = (name: string) => name.split('/').pop()!;
  const tileLayers: Phaser.Tilemaps.TilemapLayer[] = [];
  for (const data of map.layers) {
    const name = short(data.name);
    const layer = map.createLayer(data.name, tilesets, 0, 0) as Phaser.Tilemaps.TilemapLayer | null;
    if (!layer) continue;
    layer.setDepth(TILE_DEPTH[name] ?? DEPTH.wallDetails);
    if (opts.lit && name !== 'Static Shadows') layer.setLighting(true);
    tileLayers.push(layer);
  }

  const objects = (name: string): TiledObject[] => map.objects.find((o) => short(o.name) === name)?.objects ?? [];
  const blockers = scene.physics.add.staticGroup();
  const block = (x: number, y: number, w: number, h: number) => {
    const z = scene.add.zone(x + w / 2, y + h / 2, w, h);
    blockers.add(z);
  };

  // Murs : rectangles du calque Collisions (séparés de l'affichage).
  for (const o of objects('Collisions')) block(o.x ?? 0, o.y ?? 0, o.width ?? 0, o.height ?? 0);

  // Mobilier et petits objets : registre graphique.
  const occluders: Occluder[] = [];
  for (const layerName of ['Furniture', 'Objects']) {
    for (const o of objects(layerName)) {
      const id = o.gid ? gidAsset.get(o.gid) : o.type || o.name;
      const found = id ? propAsset(id) : null;
      if (!found) continue;
      const a = found.asset;
      const w = o.width ?? 32;
      const h = o.height ?? 32;
      const left = o.x ?? 0;
      const bottom = o.y ?? 0;
      const img = scene.add.image(left + w / 2, bottom, `prop-${a.id}`).setOrigin(0.5, 1);
      if (o.flippedHorizontal) img.setFlipX(true);
      const sortOffset = prop(o, 'sortOffset', a.sortOffset);
      img.setDepth(a.layer === 'floor' ? DEPTH.floorProps : a.layer === 'wall' ? DEPTH.wallProps : DEPTH.actors + bottom + sortOffset);
      if (opts.lit) img.setLighting(true);
      if (a.layer === 'object' && a.collision) {
        block(left + a.collision.x, bottom - h + a.collision.y, a.collision.w, a.collision.h);
        // Ombre de contact (procédurale) sous les meubles posés au sol.
        scene.add
          .image(left + w / 2, bottom - 2, 'soft-dot')
          .setTint(0x0b1218)
          .setAlpha(0.28)
          .setScale(Math.max(0.4, (w / 32) * 1.25), 0.32)
          .setDepth(DEPTH.shadows + 0.1);
      }
      if (a.layer === 'object' && a.occludes && h > 40) occluders.push({ image: img, left, right: left + w, top: bottom - h, bottom });
      if (a.light && opts.lit) {
        const L = a.light;
        const light = scene.lights.addLight(left + w / 2 + L.offset.x, bottom + L.offset.y, L.radius, hexColor(L.color), L.intensity);
        if (L.flicker && !opts.reducedMotion) scene.tweens.add({ targets: light, intensity: L.intensity * 0.8, duration: 140, yoyo: true, repeat: -1, repeatDelay: 500 });
      }
    }
  }

  // Lumières de la carte (fenêtres, plafonniers) + rayons de lumière du jour.
  if (opts.effects) ensureShaftTexture(scene);
  for (const o of objects('Lighting')) {
    const color = hexColor(prop(o, 'color', '#ffffff'));
    const radius = prop(o, 'radius', 120);
    const intensity = prop(o, 'intensity', 1);
    const x = o.x ?? 0;
    const y = o.y ?? 0;
    if (opts.lit) scene.lights.addLight(x, y + radius * 0.25, radius, color, intensity);
    if (prop(o, 'shaft', false) && opts.effects) {
      const shaft = scene.add
        .image(x, y - 34, 'light-shaft')
        .setOrigin(0.5, 0)
        .setTint(color)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(opts.high ? 0.12 : 0.09)
        .setDepth(DEPTH.glow);
      if (!opts.reducedMotion) scene.tweens.add({ targets: shaft, alpha: shaft.alpha * 0.7, duration: 4200 + Math.random() * 1800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
  }

  // Effets d'ambiance : poussière dans la lumière, bulles des paillasses.
  if (opts.effects) {
    for (const o of objects('Effects')) {
      const kind = prop<string>(o, 'effect', '');
      if (kind === 'dust' && !opts.reducedMotion) {
        scene.add
          .particles(0, 0, 'soft-dot', {
            emitZone: { type: 'random', source: new Phaser.Geom.Rectangle(o.x ?? 0, o.y ?? 0, o.width ?? 0, o.height ?? 0) } as Phaser.Types.GameObjects.Particles.EmitZoneData,
            lifespan: 8000,
            frequency: opts.high ? 420 : 900,
            speedX: { min: -3, max: 3 },
            speedY: { min: 2, max: 6 },
            scale: { min: 0.05, max: 0.09 },
            alpha: { start: 0, end: 0.45, ease: 'Sine.inOut' },
            tint: 0xfff1d6,
            blendMode: Phaser.BlendModes.ADD,
          })
          .setDepth(DEPTH.glow);
      }
      if (kind === 'bubbles') {
        scene.add
          .particles(o.x ?? 0, o.y ?? 0, 'soft-dot', {
            lifespan: 1400,
            frequency: opts.reducedMotion ? 1400 : 520,
            speedY: { min: -16, max: -8 },
            speedX: { min: -3, max: 3 },
            scale: { start: 0.1, end: 0.03 },
            alpha: { start: 0.8, end: 0 },
            tint: hexColor(prop(o, 'color', '#7cd5c4')),
          })
          .setDepth(DEPTH.actors + (o.y ?? 0) + 30);
      }
    }
  }

  return {
    map,
    blockers,
    tileLayers,
    objects,
    updateOcclusion(actors, delta) {
      const k = 1 - Math.exp(-delta / 90);
      for (const oc of occluders) {
        const hidden = actors.some((p) => p.y < oc.bottom - 4 && p.y > oc.top + 10 && p.x > oc.left - 6 && p.x < oc.right + 6);
        const target = hidden ? 0.45 : 1;
        oc.image.alpha += (target - oc.image.alpha) * k;
      }
    },
  };
}
