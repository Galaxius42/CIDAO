import Phaser from 'phaser';
import { blocks, interact, isDepleted, isOpen, promptFor, type Direction, type GameSession, type Interactable, type Npc } from '@elementa/core';
import { isModalOpen, lastModalClose, store } from '../../state/store';
import { touchInput } from '../../state/touch';
import { classmates, live, myEmote } from '../../state/live';
import { integerZoom } from '../main';
import { buildLayeredMap, hasLayeredMap, DEPTH as LDEPTH, type LayeredMap } from '../LayeredMap';
import { art, artTileSize, characterAsset, mapPlayable, propAsset } from '../../state/art';
import { setAmbience, type Ambience } from '../../state/audio';

type Mode = 'attract' | 'play';

interface Actor {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
}

interface NpcActor extends Actor {
  npc: Npc;
  facing: Direction;
  baseY: number;
}

/** Étalonnage de couleur d'une zone (propriétés Tiled `grade-*` du calque Zones). */
interface Grade {
  r: number;
  g: number;
  b: number;
  saturation: number;
  brightness: number;
}

/** Avatar d'un·e camarade (mode classe) : interpolé vers la dernière position reçue. */
interface MateActor extends Actor {
  tag: Phaser.GameObjects.Text;
  bubble: Phaser.GameObjects.Text | null;
  emoteAt: number;
}

interface ZoneRect {
  id: string;
  title: string;
  rect: Phaser.Geom.Rectangle;
  grade: Grade;
  /** Lumière ambiante de la pièce (cartes en couches). */
  ambient: number | null;
}

/** Tuiles animées (format Tiled `animation`) : chaque groupe partage la même horloge. */
interface TileAnimation {
  frames: { index: number; duration: number }[];
  total: number;
  tiles: Phaser.Tilemaps.Tile[];
}

/** Objet interactif posé sur la carte : rectangle Tiled + visuel éventuel + corps bloquant (porte fermée). */
interface InteractableActor {
  def: Interactable;
  rect: Phaser.Geom.Rectangle;
  sprite: Phaser.GameObjects.Sprite | null;
  block: Phaser.GameObjects.Zone | null;
  /** Repère discret des points de récolte, stations et rencontres encore actifs. */
  marker: Phaser.GameObjects.Image | null;
}

const NEUTRAL_GRADE: Grade = { r: 1, g: 1, b: 1, saturation: 0, brightness: 1 };

const SPEED = 82;
const TALK_DISTANCE = 30;
const DEPTH = { decor: LDEPTH.decor, actors: LDEPTH.actors, above: LDEPTH.above, glow: LDEPTH.glow, ui: LDEPTH.ui } as const;

/** Récupère une propriété personnalisée Tiled. */
function prop<T>(obj: Phaser.Types.Tilemaps.TiledObject, name: string, fallback: T): T {
  const p = (obj.properties as { name: string; value: unknown }[] | undefined)?.find((x) => x.name === name);
  return (p?.value as T) ?? fallback;
}

const hexColor = (s: string) => Phaser.Display.Color.HexStringToColor(s).color;

export class World extends Phaser.Scene {
  private mode: Mode = 'attract';
  private session: GameSession | null = null;
  private map!: Phaser.Tilemaps.Tilemap;
  private player: (Actor & { body: Phaser.Physics.Arcade.Body }) | null = null;
  private facing: Direction = 'up';
  private npcs = new Map<string, NpcActor>();
  private zones: ZoneRect[] = [];
  private currentZone: string | null = null;
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'up2' | 'left2' | 'upArrow' | 'downArrow' | 'leftArrow' | 'rightArrow', Phaser.Input.Keyboard.Key>;
  private interactKeys: Phaser.Input.Keyboard.Key[] = [];
  private talkBubble!: Phaser.GameObjects.Image;
  private questMarker!: Phaser.GameObjects.Image;
  private nearNpc: NpcActor | null = null;
  private playerLight: Phaser.GameObjects.Light | null = null;
  private lit = false;
  private saveTimer = 0;
  private tileAnimations: TileAnimation[] = [];
  private mates = new Map<string, MateActor>();
  private liveTimer = 0;
  private myBubble: Phaser.GameObjects.Text | null = null;
  private myEmoteAt = 0;
  private grade: Grade = { ...NEUTRAL_GRADE };
  private gradeFilter: Phaser.Filters.ColorMatrix | null = null;
  private gradeTween: Phaser.Tweens.Tween | null = null;
  private cleanups: (() => void)[] = [];
  /** Carte d'un pack d'art (calques groupés, mobilier du registre), sinon carte classique. */
  private layered: LayeredMap | null = null;
  /** Échelle des distances : 1 pour les tuiles de 16 px, 2 pour 32 px. */
  private S = 1;
  private ambientTween: Phaser.Tweens.Tween | null = null;
  /** Carte affichée (identifiant métier) et point d'arrivée demandé par un passage. */
  private mapId = '';
  private arrival: string | null = null;
  private things: InteractableActor[] = [];
  private nearThing: InteractableActor | null = null;
  private thingBlocks: Phaser.GameObjects.Zone[] = [];
  private travelling = false;
  /** Feuille de sprites du joueur (tenue portée). */
  private playerKey = 'player';

  constructor() {
    super('World');
  }

  init(data: { mode?: Mode; map?: string; spawn?: string }) {
    this.mode = data.mode ?? 'attract';
    this.session = this.mode === 'play' ? store.get().session : null;
    const pack = store.get().pack!;
    // Carte : celle demandée par un passage, sinon celle de la sauvegarde, sinon la carte de départ.
    const saved = this.session?.state.player.map.split('@')[0];
    const wanted = data.map ?? saved;
    const known = pack.manifest.maps.find((m) => m.id === wanted);
    // Une carte propre à un autre style graphique (région LPC en « classic ») renvoie au départ.
    this.mapId = known && mapPlayable(known) ? known.id : pack.manifest.start.map;
    if (this.mapId !== wanted) data.spawn = undefined;
    if (this.mode === 'attract') this.mapId = pack.manifest.start.map;
    this.arrival = data.spawn ?? null;
    this.things = [];
    this.nearThing = null;
    this.thingBlocks = [];
    this.travelling = false;
    this.npcs.clear();
    this.zones = [];
    this.currentZone = null;
    this.player = null;
    this.nearNpc = null;
    this.playerLight = null;
    this.npcBlocks = [];
    this.cleanups = [];
    this.tileAnimations = [];
    this.mates = new Map();
    this.liveTimer = 0;
    this.myBubble = null;
    this.myEmoteAt = 0;
    this.grade = { ...NEUTRAL_GRADE };
    this.gradeFilter = null;
    this.gradeTween = null;
    this.layered = null;
    this.ambientTween = null;
  }

  create() {
    const pack = store.get().pack!;
    const mapDef = pack.manifest.maps.find((m) => m.id === this.mapId)!;
    const settings = store.get().settings;
    const effects = settings.effects;
    this.lit = effects && this.renderer.type === Phaser.WEBGL;
    this.S = artTileSize() / 16;
    let colliders: Phaser.Types.Physics.Arcade.ArcadeColliderType[];

    if (hasLayeredMap(this, mapDef.id)) {
      if (this.lit) this.lights.enable().setAmbientColor(0xa4a6ad);
      this.layered = buildLayeredMap(this, mapDef.id, { lit: this.lit, effects, high: settings.quality === 'high', reducedMotion: settings.reducedMotion });
      this.map = this.layered.map;
      colliders = [this.layered.blockers];
    } else {
      this.map = this.make.tilemap({ key: `map-${mapDef.id}` });
      const tileset = this.map.addTilesetImage(mapDef.tilesetName ?? mapDef.id, `tiles-${mapDef.id}`)!;
      const layer = (name: string, depth: number) => {
        const l = this.map.createLayer(name, tileset, 0, 0) as Phaser.Tilemaps.TilemapLayer;
        l.setDepth(depth);
        if (this.lit) l.setLighting(true);
        return l;
      };
      const ground = layer('Ground', 0);
      layer('Shade', 1);
      const walls = layer('Walls', 1);
      const decor = layer('Decor', DEPTH.decor);
      const above = layer('Above', DEPTH.above);
      this.collectTileAnimations(tileset, [ground, walls, decor, above]);
      walls.setCollisionByProperty({ collides: true });
      decor.setCollisionByProperty({ collides: true });
      colliders = [walls, decor];
    }

    const { widthInPixels: mw, heightInPixels: mh } = this.map;
    this.physics.world.setBounds(0, 0, mw, mh);
    const cam = this.cameras.main.setBounds(0, 0, mw, mh).setRoundPixels(true);
    this.applyZoom();
    const onResize = () => this.applyZoom();
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    this.cleanups.push(() => this.scale.off(Phaser.Scale.Events.RESIZE, onResize));

    if (!this.layered) this.createLights();
    if (this.lit) this.createCameraEffects();
    // Particules d'ambiance de la carte classique de l'académie (positions propres à cette carte).
    if (effects && !this.layered && this.mapId === 'academie') this.createAmbientParticles();
    this.createZones();
    this.createNpcs();
    this.createInteractables();
    this.refreshMarkers();

    this.talkBubble = this.add.image(0, 0, 'talk-bubble').setDepth(DEPTH.ui).setVisible(false).setScale(this.S);
    this.tweens.add({ targets: this.talkBubble, y: '-=2', duration: 500, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.questMarker = this.add.image(0, 0, 'quest-marker').setDepth(DEPTH.ui).setVisible(false).setOrigin(0.5, 1).setScale(this.S);

    if (this.mode === 'play' && this.session) {
      this.createPlayer(colliders);
      this.bindSession(this.session);
      if (this.layered) {
        // Suivi doux avec zone morte : la caméra ne bouge pas pour un pas de côté.
        cam.startFollow(this.player!.sprite, true, 0.1, 0.1);
        cam.setDeadzone(40, 24);
      } else cam.startFollow(this.player!.sprite, true, 0.12, 0.12);
      cam.fadeIn(600, 18, 14, 31);
    } else {
      this.startAttractCamera();
    }

    // Réagit aux changements du store (nouvelle partie, retour menu, quêtes, mini-jeu).
    let lastSession = store.get().session;
    let lastRevision = store.get().revision;
    const unsubscribe = store.subscribe(() => {
      const s = store.get();
      if (s.session !== lastSession) {
        lastSession = s.session;
        this.scene.restart({ mode: s.session ? 'play' : 'attract' });
        return;
      }
      if (s.revision !== lastRevision) {
        lastRevision = s.revision;
        this.refreshQuestMarker();
      }
      this.syncMinigameScene();
    });
    this.cleanups.push(unsubscribe);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      setAmbience(null);
      this.cleanups.forEach((c) => c());
      this.cleanups = [];
      if ((window as unknown as { __ELEMENTA__?: unknown }).__ELEMENTA__) delete (window as unknown as { __ELEMENTA__?: unknown }).__ELEMENTA__;
    });

    this.exposeDebugApi();
    this.refreshQuestMarker();
  }

  /* ------------------------------------------------------------------ */
  /* Construction                                                        */
  /* ------------------------------------------------------------------ */

  private applyZoom() {
    this.cameras.main.setZoom(integerZoom(this.scale.width, this.scale.height, artTileSize()));
  }

  private createLights() {
    const objects = this.map.getObjectLayer('Lights')?.objects ?? [];
    if (this.lit) {
      this.lights.enable().setAmbientColor(0x7d7598);
    }
    for (const o of objects) {
      const color = hexColor(prop(o, 'color', '#ffffff'));
      const radius = prop(o, 'radius', 100);
      const intensity = prop(o, 'intensity', 1);
      const flicker = prop(o, 'flicker', false);
      const x = o.x ?? 0;
      const y = o.y ?? 0;
      // Halo additif (« bloom » léger), visible même sans éclairage dynamique.
      const glow = this.add
        .image(x, y, 'glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(color)
        .setAlpha(0.22)
        .setScale((radius / 64) * 0.55)
        .setDepth(DEPTH.glow);
      if (this.lit) {
        const light = this.lights.addLight(x, y, radius * 1.15, color, intensity);
        if (flicker) {
          this.tweens.add({
            targets: light,
            intensity: intensity * 0.75,
            duration: Phaser.Math.Between(90, 160),
            yoyo: true,
            repeat: -1,
            repeatDelay: Phaser.Math.Between(40, 400),
            ease: 'Stepped',
          });
        }
      }
      if (flicker) this.tweens.add({ targets: glow, alpha: 0.15, duration: 140, yoyo: true, repeat: -1, repeatDelay: 300 });
      else this.tweens.add({ targets: glow, alpha: 0.28, duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
  }

  /**
   * Post-traitement caméra (WebGL uniquement, désactivable via « Effets visuels ») :
   * étalonnage par zone (ColorMatrix), halo lumineux (bloom) sur les sources claires et vignettage.
   */
  private createCameraEffects() {
    const cam = this.cameras.main;
    this.gradeFilter = cam.filters.internal.addColorMatrix();
    // Seuil haut : seules les sources vraiment claires (lampes, écrans, eau) débordent en halo.
    const high = store.get().settings.quality === 'high';
    // Cartes en couches : pas de halo par défaut (l'art doit tenir sans effets) ; bloom discret en « élevé ».
    if (!this.layered || high) Phaser.Actions.AddEffectBloom(cam, { threshold: this.layered ? 0.92 : 0.84, blurRadius: 2, blurSteps: 2, blendAmount: this.layered ? 0.3 : 0.5 });
    // Le shader de vignette mélange linéairement vers la couleur depuis le centre : force très faible.
    if (!this.layered || high) cam.filters.external.addVignette(0.5, 0.5, 0.9, 0.06, 0x101b23);
    this.applyGrade();
  }

  private applyGrade() {
    if (!this.gradeFilter) return;
    const { r, g, b, saturation, brightness } = this.grade;
    const cm = this.gradeFilter.colorMatrix;
    cm.saturate(saturation);
    cm.multiply([r * brightness, 0, 0, 0, 0, 0, g * brightness, 0, 0, 0, 0, 0, b * brightness, 0, 0, 0, 0, 0, 1, 0], true);
  }

  /** Transition douce vers l'étalonnage de la zone où l'on entre. */
  private blendToGrade(target: Grade) {
    if (!this.gradeFilter) return;
    this.gradeTween?.stop();
    const from = { ...this.grade };
    this.gradeTween = this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 900,
      ease: 'Sine.inOut',
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 1;
        for (const k of Object.keys(target) as (keyof Grade)[]) this.grade[k] = from[k] + (target[k] - from[k]) * t;
        this.applyGrade();
      },
    });
  }

  private collectTileAnimations(tileset: Phaser.Tilemaps.Tileset, layers: Phaser.Tilemaps.TilemapLayer[]) {
    const data = tileset.tileData as Record<string, { animation?: { tileid: number; duration: number }[] }>;
    const byIndex = new Map<number, TileAnimation>();
    for (const [id, d] of Object.entries(data)) {
      if (!d.animation?.length) continue;
      const frames = d.animation.map((f) => ({ index: tileset.firstgid + f.tileid, duration: f.duration }));
      byIndex.set(tileset.firstgid + Number(id), { frames, total: frames.reduce((s, f) => s + f.duration, 0), tiles: [] });
    }
    if (!byIndex.size) return;
    for (const l of layers) l.forEachTile((tile) => byIndex.get(tile.index)?.tiles.push(tile));
    this.tileAnimations = [...byIndex.values()].filter((a) => a.tiles.length);
  }

  private animateTiles(time: number) {
    for (const anim of this.tileAnimations) {
      let t = time % anim.total;
      let frame = anim.frames[0]!;
      for (const f of anim.frames) {
        frame = f;
        if ((t -= f.duration) < 0) break;
      }
      if (anim.tiles[0]!.index !== frame.index) for (const tile of anim.tiles) tile.index = frame.index;
    }
  }

  private createAmbientParticles() {
    const T = 16;
    const rect = (x: number, y: number, w: number, h: number) => new Phaser.Geom.Rectangle(x * T, y * T, w * T, h * T);
    // Poussière dorée dans les rayons du hall et de la bibliothèque
    for (const zone of [rect(15, 12, 14, 12), rect(1, 3, 13, 20)]) {
      this.add
        .particles(0, 0, 'soft-dot', {
          emitZone: { type: 'random', source: zone },
          lifespan: 7000,
          frequency: 380,
          speedX: { min: -3, max: 3 },
          speedY: { min: -4, max: 1 },
          scale: { min: 0.05, max: 0.11 },
          alpha: { start: 0, end: 0.6, ease: 'Sine.inOut' },
          tint: 0xffe2a8,
          blendMode: Phaser.BlendModes.ADD,
        })
        .setDepth(DEPTH.glow);
    }
    // Étincelles de la station atomique
    this.add
      .particles(36 * T, 4.2 * T, 'sparkle', {
        lifespan: 1400,
        frequency: 110,
        speed: { min: 6, max: 22 },
        gravityY: -14,
        scale: { start: 0.9, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [0x4ee8ff, 0xa78bfa, 0xffffff],
        blendMode: Phaser.BlendModes.ADD,
      })
      .setDepth(DEPTH.glow);
    // Bulles des paillasses
    for (const [x, y, c] of [[32.5, 9.4, 0xff6b9a], [39.5, 14.4, 0x9cff6b], [32.5, 20.4, 0xffd36b]] as const) {
      this.add
        .particles(x * T, y * T, 'soft-dot', {
          lifespan: 1600,
          frequency: 420,
          speedY: { min: -14, max: -6 },
          speedX: { min: -3, max: 3 },
          scale: { start: 0.09, end: 0.02 },
          alpha: { start: 0.9, end: 0 },
          tint: c,
          blendMode: Phaser.BlendModes.ADD,
        })
        .setDepth(DEPTH.glow);
    }
    // Jet de la fontaine
    this.add
      .particles(22 * T, 30.4 * T, 'pixel', {
        lifespan: 650,
        frequency: 28,
        angle: { min: 255, max: 285 },
        speed: { min: 34, max: 52 },
        gravityY: 150,
        scale: { min: 0.5, max: 1 },
        alpha: { start: 0.95, end: 0.2 },
        tint: [0xbff4ff, 0x7fd8ff, 0xffffff],
      })
      .setDepth(DEPTH.actors + 31 * T);
    // Lucioles dans la cour
    this.add
      .particles(0, 0, 'soft-dot', {
        emitZone: { type: 'random', source: rect(1, 27, 42, 12) },
        lifespan: 5000,
        frequency: 260,
        speed: { min: 3, max: 12 },
        scale: { start: 0.1, end: 0.04 },
        alpha: { start: 0, end: 0.95, ease: 'Sine.inOut' },
        tint: [0xd7ff7a, 0xfff3a0],
        blendMode: Phaser.BlendModes.ADD,
      })
      .setDepth(DEPTH.glow);
  }

  private createZones() {
    for (const o of this.objectsOf('Zones')) {
      const ambient = prop<string | null>(o, 'ambient', null);
      this.zones.push({
        id: o.name,
        title: prop(o, 'title', o.name),
        rect: new Phaser.Geom.Rectangle(o.x ?? 0, o.y ?? 0, o.width ?? 0, o.height ?? 0),
        grade: this.readGrade(o),
        ambient: ambient ? Phaser.Display.Color.HexStringToColor(ambient.length === 9 ? `#${ambient.slice(3)}` : ambient).color : null,
      });
    }
  }

  private readGrade(o: Phaser.Types.Tilemaps.TiledObject): Grade {
    // Tiled enregistre les couleurs en #AARRGGBB une fois éditées : on ignore l'alpha.
    const raw = prop(o, 'grade-tint', '#ffffff');
    const tint = Phaser.Display.Color.HexStringToColor(raw.length === 9 ? `#${raw.slice(3)}` : raw);
    return {
      r: tint.redGL,
      g: tint.greenGL,
      b: tint.blueGL,
      saturation: prop(o, 'grade-saturation', 0),
      brightness: prop(o, 'grade-brightness', 1),
    };
  }

  private spawnPoint(name: string): { x: number; y: number; facing?: Direction } {
    const o = this.objectsOf('Spawns').find((obj) => obj.name === name);
    if (!o) throw new Error(`Spawn « ${name} » absent de la carte`);
    return { x: o.x ?? 0, y: o.y ?? 0, facing: prop<Direction | undefined>(o, 'facing', undefined) };
  }

  /** Objets d'un calque d'objets, quel que soit le format de carte (classique ou en couches). */
  private objectsOf(name: string): Phaser.Types.Tilemaps.TiledObject[] {
    if (this.layered) return this.layered.objects(({ Spawns: 'Entities', Lights: 'Lighting' } as Record<string, string>)[name] ?? name);
    return this.map.getObjectLayer(name)?.objects ?? [];
  }

  /** Frame de repos d'un personnage dans une direction (animation « stand-<dir> » du registre). */
  private standFrame(key: string, dir: Direction): number {
    const frame = this.anims.get(`${key}-stand-${dir}`)?.frames[0]?.frame.name;
    return Number(frame ?? 0);
  }

  /** Pose de repos : animation « idle » si le pack en fournit une, sinon frame fixe. */
  private rest(sprite: Phaser.GameObjects.Sprite, key: string, dir: Direction) {
    const idle = `${key}-idle-${dir}`;
    if (this.anims.exists(idle)) sprite.anims.play(idle, true);
    else {
      sprite.anims.stop();
      sprite.setFrame(this.standFrame(key, dir));
    }
  }

  /** Haut de la tête d'un personnage (px monde) : place bulles, marqueurs et pseudos. */
  private headY(sprite: Phaser.GameObjects.Sprite, baseY = sprite.y): number {
    const info = characterAsset(sprite.texture.key)?.asset;
    return baseY - (info?.visibleHeight ?? 22) * (info?.scale ?? 1);
  }

  private makeActor(x: number, y: number, key: string, dir: Direction): Actor {
    const info = characterAsset(key)!.asset;
    const shadow = this.add.image(x, y, 'soft-dot').setTint(0x0a0614).setAlpha(this.layered ? 0.4 : 0.55).setScale(0.5 * this.S, 0.2 * this.S);
    const sprite = this.add
      .sprite(x, y, key, this.standFrame(key, dir))
      .setOrigin(info.anchor.x / info.frame.width, info.anchor.y / info.frame.height)
      .setScale(info.scale);
    if (this.lit) sprite.setLighting(true);
    return { sprite, shadow };
  }

  private createNpcs() {
    const pack = store.get().pack!;
    for (const npc of pack.npcs.filter((n) => n.map === this.mapId)) {
      const at = this.spawnPoint(npc.spawn);
      const actor = this.makeActor(at.x, at.y, npc.sprite, npc.facing);
      const a: NpcActor = { ...actor, npc, facing: npc.facing, baseY: at.y };
      actor.sprite.setDepth(DEPTH.actors + at.y);
      actor.shadow.setDepth(DEPTH.actors + at.y - 1);
      // Corps statique pour bloquer le joueur
      const block = this.add.zone(at.x, at.y - 3 * this.S, 12 * this.S, 8 * this.S);
      this.physics.add.existing(block, true);
      block.setData('npc', npc.id);
      this.npcBlocks.push(block);

      if (npc.idle === 'hover') {
        actor.sprite.play(`${npc.sprite}-walk-${npc.facing}`);
        this.tweens.add({ targets: actor.sprite, y: at.y - 3 * this.S, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        this.tweens.add({ targets: actor.shadow, scaleX: 0.4 * this.S, alpha: 0.35, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      } else if (this.anims.exists(`${npc.sprite}-idle-${npc.facing}`)) {
        this.rest(actor.sprite, npc.sprite, npc.facing);
      } else {
        this.tweens.add({ targets: actor.sprite, scaleY: 1.035, duration: 900 + Math.random() * 300, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      }
      if (npc.idle === 'look-around') {
        const dirs: Direction[] = ['down', 'left', 'down', 'right'];
        let i = 0;
        this.time.addEvent({
          delay: 2600,
          loop: true,
          callback: () => {
            if (store.get().dialogue?.npcId === npc.id) return;
            a.facing = dirs[i++ % dirs.length]!;
            this.rest(actor.sprite, npc.sprite, a.facing);
          },
        });
      }
      this.npcs.set(npc.id, a);
    }
  }

  private npcBlocks: Phaser.GameObjects.Zone[] = [];

  /**
   * Objets interactifs de la carte (interactables.json) placés par les rectangles du calque
   * `Interactions` : visuel (porte animée ou ressource du pack d'art), corps bloquant des portes
   * fermées, clic/toucher pour les utiliser à portée.
   */
  private createInteractables() {
    const session = this.session;
    const rects = new Map(this.objectsOf('Interactions').map((o) => [o.name, o]));
    for (const def of store.get().pack!.interactables.filter((i) => i.map === this.mapId)) {
      const o = rects.get(def.id);
      if (!o) continue;
      const rect = new Phaser.Geom.Rectangle(o.x ?? 0, o.y ?? 0, o.width ?? 0, o.height ?? 0);
      const visual = def.asset ?? (def.kind === 'door' ? 'door-panel' : null);
      const found = visual ? propAsset(visual) : null;
      let sprite: Phaser.GameObjects.Sprite | null = null;
      if (found) {
        const a = found.asset;
        const w = a.crop?.w ?? this.textures.getFrame(`prop-${visual}`)?.width ?? 32;
        const h = a.crop?.h ?? this.textures.getFrame(`prop-${visual}`)?.height ?? 32;
        const anchor = a.anchor ?? { x: w / 2, y: h };
        const open = session ? isOpen(session, def) : false;
        sprite = this.add
          .sprite(rect.centerX, rect.bottom, `prop-${visual}`, open && a.frames?.length ? a.frames.length : 0)
          .setOrigin(anchor.x / w, anchor.y / h)
          .setScale(a.scale)
          .setDepth(DEPTH.actors + rect.bottom - 1);
        if (this.lit) sprite.setLighting(true);
      }
      let block: Phaser.GameObjects.Zone | null = null;
      if (session && blocks(session, def)) {
        block = this.add.zone(rect.centerX, rect.centerY, rect.width, rect.height);
        this.physics.add.existing(block, true);
        this.thingBlocks.push(block);
      }
      let marker: Phaser.GameObjects.Image | null = null;
      if (def.kind === 'resource' || def.kind === 'station' || def.kind === 'encounter') {
        const tint = def.kind === 'resource' ? 0xd9f99d : def.kind === 'station' ? 0x7dd3fc : 0xfca5a5;
        marker = this.add.image(rect.centerX, rect.top - 4 * this.S, 'sparkle').setTint(tint).setScale(0.5 * this.S).setDepth(DEPTH.above + 1).setAlpha(0.85);
        if (!store.get().settings.reducedMotion)
          this.tweens.add({ targets: marker, alpha: 0.35, y: marker.y - 2 * this.S, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      const thing: InteractableActor = { def, rect, sprite, block, marker };
      // Clic / toucher : utilisable à portée de bras, sinon une invite rappelle de s'approcher.
      const hit = this.add.zone(rect.centerX, rect.centerY, Math.max(rect.width, 12 * this.S), Math.max(rect.height, 12 * this.S));
      hit.setInteractive({ useHandCursor: true });
      hit.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.clickThing(thing));
      this.things.push(thing);
    }
  }

  /** Repères : masqués pour un point épuisé ou une rencontre terminée. */
  private refreshMarkers() {
    const session = this.session;
    if (!session) return;
    for (const t of this.things) {
      if (!t.marker) continue;
      const done =
        (t.def.kind === 'resource' && isDepleted(session, t.def)) ||
        (t.def.kind === 'encounter' && !!t.def.encounter && !!session.state.encounters[t.def.encounter]?.done);
      t.marker.setVisible(!done);
    }
  }

  private reach(thing: InteractableActor, x: number, y: number): number {
    const r = thing.rect;
    const cx = Phaser.Math.Clamp(x, r.left, r.right);
    const cy = Phaser.Math.Clamp(y, r.top, r.bottom);
    return Phaser.Math.Distance.Between(x, y, cx, cy);
  }

  private clickThing(thing: InteractableActor) {
    const s = store.get();
    if (this.mode !== 'play' || !this.player || isModalOpen(s) || s.paused || this.travelling) return;
    const p = this.player.sprite;
    if (this.reach(thing, p.x, p.y - 6 * this.S) > 40 * this.S) {
      this.floatText('Approche-toi', '#ffe9c8');
      return;
    }
    this.useThing(thing);
  }

  /** Utilise un objet : règles du core, puis animation, message, dialogue ou passage. */
  private useThing(thing: InteractableActor) {
    const session = this.session;
    if (!session || this.travelling) return;
    this.player?.body.setVelocity(0, 0);
    this.syncPlayer();
    const outcome = interact(session, thing.def);
    for (const id of outcome.opened) {
      const t = this.things.find((x) => x.def.id === id);
      if (t) this.openDoor(t);
    }
    if (outcome.go) {
      const target = store.get().pack!.manifest.maps.find((m) => m.id === outcome.go!.map);
      if (target && !mapPlayable(target)) {
        store.showNotice(target.title, 'Cette région n’existe qu’avec le style graphique « LPC » : choisis-le dans Paramètres (menu principal) pour la visiter.');
        return;
      }
      this.travel(outcome.go.map, outcome.go.spawn, outcome.opened.length > 0 || thing.def.kind === 'door');
      return;
    }
    store.save();
    if (outcome.gathered) {
      const item = store.get().pack!.items[outcome.gathered.item];
      this.floatText(`+${outcome.gathered.count} ${item?.name ?? outcome.gathered.item}`, '#d9f99d');
      this.refreshMarkers();
      if (outcome.text && outcome.result === 'used') store.showNotice(thing.def.label, outcome.text);
      return;
    }
    if (outcome.result !== 'locked' && outcome.station) return store.openPanel({ kind: 'station', station: outcome.station });
    if (outcome.result !== 'locked' && outcome.encounter && !session.state.encounters[outcome.encounter]?.done) return store.openPanel({ kind: 'encounter', encounter: outcome.encounter });
    this.refreshMarkers();
    if (outcome.dialogue) store.startDialogueById(outcome.dialogue);
    else if (outcome.text) store.showNotice(thing.def.label, outcome.text);
  }

  /** Ouvre une porte : animation des frames du battant, le passage se libère. */
  private openDoor(thing: InteractableActor) {
    if (thing.block?.body) (thing.block.body as Phaser.Physics.Arcade.StaticBody).enable = false;
    const sprite = thing.sprite;
    const frames = sprite ? (propAsset(sprite.texture.key.replace(/^prop-/, ''))?.asset.frames?.length ?? 0) : 0;
    if (!sprite || !frames) return;
    const reduced = store.get().settings.reducedMotion;
    if (reduced) {
      sprite.setFrame(frames);
      return;
    }
    let k = 0;
    this.time.addEvent({ delay: 70, repeat: frames - 1, callback: () => sprite.setFrame(++k) });
  }

  /** Passage vers une carte (ou un point) : fondu, sauvegarde, puis la scène se reconstruit. */
  private travel(map: string, spawn: string, animate: boolean) {
    this.travelling = true;
    store.setPrompt(null);
    const cam = this.cameras.main;
    const go = () => {
      this.session!.updatePlayer({ map: this.layoutKeyOf(map), x: -1, y: -1 });
      store.save();
      this.scene.restart({ mode: 'play', map, spawn });
    };
    this.time.delayedCall(animate ? 260 : 0, () => {
      if (store.get().settings.reducedMotion) return go();
      cam.fadeOut(280, 18, 14, 31);
      cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, go);
    });
  }

  private layoutKeyOf(mapId: string): string {
    return hasLayeredMap(this, mapId) ? `${mapId}@${art().id}` : mapId;
  }

  /** Clé de disposition enregistrée avec la position : une position n'est valable que sur sa carte. */
  private layoutKey(): string {
    return this.layered ? `${this.mapId}@${art().id}` : this.mapId;
  }

  private createPlayer(colliders: Phaser.Types.Physics.Arcade.ArcadeColliderType[]) {
    const save = this.session!.state.player;
    const pack = store.get().pack!;
    // Point d'arrivée : passage emprunté, sinon départ du pack (sur sa carte), sinon premier point de la carte.
    const spawnName = this.arrival ?? (this.mapId === pack.manifest.start.map ? pack.manifest.start.spawn : this.objectsOf('Spawns')[0]?.name ?? '');
    const start = this.spawnPoint(spawnName);
    const known = !this.arrival && save.x >= 0 && save.map === this.layoutKey();
    const x = known ? save.x : start.x;
    const y = known ? save.y : start.y;
    this.facing = known ? save.facing : (start.facing ?? 'up');

    // Tenue portée (récompense cosmétique) si le pack d'art la fournit, sinon la feuille du joueur.
    const outfit = this.session!.playerSprite();
    this.playerKey = this.textures.exists(outfit) ? outfit : 'player';
    const actor = this.makeActor(x, y, this.playerKey, this.facing);
    this.physics.add.existing(actor.sprite);
    const body = actor.sprite.body as Phaser.Physics.Arcade.Body;
    const info = characterAsset(this.playerKey)!.asset;
    body.setSize(info.body.w, info.body.h).setOffset(info.anchor.x + info.body.x, info.anchor.y + info.body.y).setCollideWorldBounds(true);
    this.player = { ...actor, body };
    for (const c of colliders) this.physics.add.collider(actor.sprite, c);
    this.physics.add.collider(actor.sprite, this.npcBlocks);
    this.npcBlocks = [];
    this.physics.add.collider(actor.sprite, this.thingBlocks);

    // Cartes en couches : pas de « lampe torche » sur le joueur, la lumière vient des sources réelles.
    if (this.lit && !this.layered) this.playerLight = this.lights.addLight(x, y - 8, 75, 0xffe6c4, 0.55);

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = {
      up: kb.addKey(K.W, false),
      up2: kb.addKey(K.Z, false),
      down: kb.addKey(K.S, false),
      left: kb.addKey(K.A, false),
      left2: kb.addKey(K.Q, false),
      right: kb.addKey(K.D, false),
      upArrow: kb.addKey(K.UP, false),
      downArrow: kb.addKey(K.DOWN, false),
      leftArrow: kb.addKey(K.LEFT, false),
      rightArrow: kb.addKey(K.RIGHT, false),
    };
    this.interactKeys = [kb.addKey(K.E, false), kb.addKey(K.SPACE, false), kb.addKey(K.ENTER, false)];
    // Réactions du mode classe : touches 1 à 9 (dans l'ordre du fichier emotes.json). Événement
    // « keydown » plutôt que JustDown : un appui bref entre deux images n'est pas perdu.
    const onEmoteKey = (event: KeyboardEvent) => {
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1];
      const s = store.get();
      if (!digit || !s.live || isModalOpen(s) || s.paused) return;
      const emote = s.pack?.emotes[Number(digit) - 1];
      if (emote) live.sendEmote(emote.id);
    };
    kb.on(Phaser.Input.Keyboard.Events.ANY_KEY_DOWN, onEmoteKey);
    this.cleanups.push(() => kb.off(Phaser.Input.Keyboard.Events.ANY_KEY_DOWN, onEmoteKey));
    const onEsc = (event: KeyboardEvent) => {
      const s = store.get();
      if (event?.defaultPrevented || performance.now() - lastModalClose < 300) return;
      if (!isModalOpen(s)) store.setPaused(!s.paused);
    };
    kb.on(Phaser.Input.Keyboard.Events.KEY_DOWN + 'ESC', onEsc);
    this.cleanups.push(() => kb.off(Phaser.Input.Keyboard.Events.KEY_DOWN + 'ESC', onEsc));
  }

  private bindSession(session: GameSession) {
    this.cleanups.push(
      session.on('xp', ({ amount }) => this.floatText(`+${amount} XP`, '#ffe27a')),
      session.on('levelUp', ({ level }) => {
        this.floatText(`NIVEAU ${level} !`, '#7ef0ff', 18);
        this.burst(0xffe27a, 40);
        this.cameras.main.flash(250, 255, 240, 200);
      }),
      session.on('questCompleted', () => this.burst(0xa78bfa, 50)),
      session.on('badge', () => this.burst(0x4ee8ff, 30)),
    );
  }

  private startAttractCamera() {
    const cam = this.cameras.main;
    const T = 16;
    // Carte en couches : visite des pièces (centres des zones) ; sinon parcours fixe de la carte classique.
    const points = this.layered
      ? this.zones.map((z) => [z.rect.centerX / T, z.rect.centerY / T] as const)
      : [
          [22, 34],
          [22, 18],
          [8, 14],
          [22, 6],
          [36, 10],
          [36, 30],
        ];
    cam.centerOn(points[0]![0]! * T, points[0]![1]! * T);
    const target = { x: cam.midPoint.x, y: cam.midPoint.y };
    let i = 0;
    const next = () => {
      i = (i + 1) % points.length;
      this.tweens.add({
        targets: target,
        x: points[i]![0]! * T,
        y: points[i]![1]! * T,
        duration: 7000,
        ease: 'Sine.inOut',
        onUpdate: () => cam.centerOn(target.x, target.y),
        onComplete: next,
      });
    };
    next();
  }

  /* ------------------------------------------------------------------ */
  /* Boucle                                                              */
  /* ------------------------------------------------------------------ */

  update(time: number, delta: number) {
    this.animateTiles(time);
    this.updateClassmates(delta);
    if (this.mode !== 'play' || !this.player || !this.session) return;
    const s = store.get();
    const blocked = isModalOpen(s) || s.paused;
    const { sprite, shadow, body } = this.player;

    let vx = 0;
    let vy = 0;
    let speed = SPEED * this.S;
    if (!blocked) {
      const k = this.keys;
      if (k.left.isDown || k.left2.isDown || k.leftArrow.isDown) vx -= 1;
      if (k.right.isDown || k.rightArrow.isDown) vx += 1;
      if (k.up.isDown || k.up2.isDown || k.upArrow.isDown) vy -= 1;
      if (k.down.isDown || k.downArrow.isDown) vy += 1;
      if (vx === 0 && vy === 0 && (touchInput.x !== 0 || touchInput.y !== 0)) {
        // Joystick analogique : la vitesse suit l'inclinaison, la direction est arrondie
        const mag = Math.min(1, Math.hypot(touchInput.x, touchInput.y));
        speed = SPEED * this.S * Math.max(0.45, mag);
        body.setVelocity((touchInput.x / mag) * speed, (touchInput.y / mag) * speed);
        vx = Math.abs(touchInput.x) > 0.38 * mag ? Math.sign(touchInput.x) : 0;
        vy = Math.abs(touchInput.y) > 0.38 * mag ? Math.sign(touchInput.y) : 0;
      } else {
        const vec = new Phaser.Math.Vector2(vx, vy).normalize().scale(speed);
        body.setVelocity(vec.x, vec.y);
      }
    } else body.setVelocity(0, 0);

    // Tenue changée depuis le menu : on change de feuille de sprites.
    const outfit = this.session?.playerSprite();
    if (outfit && outfit !== this.playerKey && this.textures.exists(outfit)) {
      this.playerKey = outfit;
      sprite.setTexture(outfit);
    }

    if (vx !== 0 || vy !== 0) {
      // Priorité à l'axe dominant, en gardant la direction courante si possible
      if (vx !== 0 && vy !== 0) {
        if (!((this.facing === 'left' && vx < 0) || (this.facing === 'right' && vx > 0) || (this.facing === 'up' && vy < 0) || (this.facing === 'down' && vy > 0)))
          this.facing = vy < 0 ? 'up' : 'down';
      } else this.facing = vx < 0 ? 'left' : vx > 0 ? 'right' : vy < 0 ? 'up' : 'down';
      sprite.anims.play(`${this.playerKey}-walk-${this.facing}`, true);
    } else this.rest(sprite, this.playerKey, this.facing);
    shadow.setPosition(sprite.x, sprite.y);
    sprite.setDepth(DEPTH.actors + sprite.y);
    shadow.setDepth(DEPTH.actors + sprite.y - 1);
    this.playerLight?.setPosition(sprite.x, sprite.y - 10);

    this.layered?.updateOcclusion([sprite], delta);
    this.updateInteraction(blocked);
    this.updateZone();
    this.updateLive(delta, blocked, vx !== 0 || vy !== 0);

    this.session.addPlayTime(delta / 1000);
    this.saveTimer += delta;
    if (this.saveTimer > 15000) {
      this.saveTimer = 0;
      this.syncPlayer();
      store.save();
    }
  }

  private updateInteraction(blocked: boolean) {
    const p = this.player!.sprite;
    const S = this.S;
    const off = { down: [0, 8], up: [0, -10], left: [-9, -2], right: [9, -2] }[this.facing];
    const fx = p.x + off[0]! * S;
    const fy = p.y + off[1]! * S;
    let best: NpcActor | null = null;
    let bestD = TALK_DISTANCE * S;
    for (const a of this.npcs.values()) {
      const d = Phaser.Math.Distance.Between(fx, fy, a.sprite.x, a.baseY - 4 * S);
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
    // Objet interactif visé (porte, interrupteur…) : plus proche que le PNJ, il l'emporte.
    let thing: InteractableActor | null = null;
    let thingD = 14 * S;
    for (const t of this.things) {
      if (!promptFor(this.session!, t.def)) continue;
      const d = this.reach(t, fx, fy);
      if (d < thingD) {
        thingD = d;
        thing = t;
      }
    }
    if (thing && best && bestD < thingD) thing = null;
    if (thing) best = null;
    this.nearNpc = best;
    this.nearThing = thing;
    if (thing && !blocked && !this.travelling) {
      this.talkBubble.setVisible(false);
      store.setPrompt(promptFor(this.session!, thing.def));
      const pressed = this.interactKeys.some((k) => Phaser.Input.Keyboard.JustDown(k)) || touchInput.interact;
      touchInput.interact = false;
      if (pressed && performance.now() - lastModalClose > 300) this.useThing(thing);
      return;
    }
    if (best && !blocked) {
      this.talkBubble.setVisible(true).setX(best.sprite.x + 9 * S);
      if (!this.tweens.isTweening(this.talkBubble)) this.talkBubble.setY(this.headY(best.sprite, best.baseY) - 8 * S);
      store.setPrompt(`Parler à ${best.npc.name}`);
      const pressed = this.interactKeys.some((k) => Phaser.Input.Keyboard.JustDown(k)) || touchInput.interact;
      touchInput.interact = false;
      if (pressed && performance.now() - lastModalClose > 300) this.talk(best);
    } else {
      this.talkBubble.setVisible(false);
      store.setPrompt(null);
      this.interactKeys.forEach((k) => Phaser.Input.Keyboard.JustDown(k));
      touchInput.interact = false;
    }
    const by = best ? this.headY(best.sprite, best.baseY) - 8 * S : 0;
    if (best && this.talkBubble.visible && Math.abs(this.talkBubble.y - by) > 4 * S) this.talkBubble.setY(by);
  }

  private talk(a: NpcActor) {
    const p = this.player!.sprite;
    const dx = p.x - a.sprite.x;
    const dy = p.y - a.baseY;
    a.facing = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    if (a.npc.idle === 'hover') a.sprite.play(`${a.npc.sprite}-walk-${a.facing}`);
    else this.rest(a.sprite, a.npc.sprite, a.facing);
    this.player!.body.setVelocity(0, 0);
    this.syncPlayer();
    store.startDialogue(a.npc.id);
  }

  private updateZone() {
    const p = this.player!.sprite;
    // Ambiance sonore de la pièce (calque « Audio Zones » des cartes en couches).
    const audio = this.objectsOf('Audio Zones').find((o) => new Phaser.Geom.Rectangle(o.x ?? 0, o.y ?? 0, o.width ?? 0, o.height ?? 0).contains(p.x, p.y));
    setAmbience(audio ? prop<Ambience>(audio, 'ambience', null) : null);
    const zone = this.zones.find((z) => z.rect.contains(p.x, p.y));
    const id = zone?.id ?? null;
    if (id !== this.currentZone) {
      this.currentZone = id;
      store.showArea(zone?.title ?? null);
      this.blendToGrade(zone?.grade ?? NEUTRAL_GRADE);
      if (zone?.ambient != null) this.blendAmbient(zone.ambient);
      if (zone) this.session!.notify({ kind: 'zone', zone: zone.id });
    }
  }

  /** Fondu de la lumière ambiante vers celle de la pièce (cartes en couches). */
  private blendAmbient(target: number) {
    if (!this.lit) return;
    this.ambientTween?.stop();
    const a = this.lights.ambientColor;
    const from = new Phaser.Display.Color(Math.round(a.r * 255), Math.round(a.g * 255), Math.round(a.b * 255));
    const to = Phaser.Display.Color.IntegerToColor(target);
    const reduced = store.get().settings.reducedMotion;
    this.ambientTween = this.tweens.addCounter({
      from: 0,
      to: 100,
      duration: reduced ? 1 : 700,
      onUpdate: (tw) => {
        const c = Phaser.Display.Color.Interpolate.ColorWithColor(from, to, 100, tw.getValue() ?? 100);
        this.lights.setAmbientColor(Phaser.Display.Color.GetColor(c.r, c.g, c.b));
      },
    });
  }

  private refreshQuestMarker() {
    const session = this.session;
    if (!session || !this.questMarker) {
      this.questMarker?.setVisible(false);
      return;
    }
    const tracked = session.trackedQuest();
    const quest = tracked ? session.pack.quests[tracked] : undefined;
    let npcId: string | undefined;
    if (tracked && session.questStatus(tracked) === 'inactive') npcId = quest?.giver;
    else if (tracked) npcId = session.currentObjective(tracked)?.marker?.npc;
    const target = npcId ? this.npcs.get(npcId) : undefined;
    this.tweens.killTweensOf(this.questMarker);
    if (!target) {
      this.questMarker.setVisible(false);
      return;
    }
    const top = this.headY(target.sprite, target.baseY);
    this.questMarker.setVisible(true).setPosition(target.sprite.x, top - 5 * this.S);
    this.tweens.add({ targets: this.questMarker, y: top - 9 * this.S, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  private syncMinigameScene() {
    const s = store.get();
    const lab = s.lab?.config.type;
    for (const [key, open] of [
      ['AtomLab', !!s.minigame],
      ['ReactionLab', !!s.reaction],
      ['MatterLab', lab === 'state-changes'],
      ['PeriodicLab', lab === 'periodic-table'],
      ['IonLab', lab === 'ion-tests'],
      ['PhLab', lab === 'ph-scale'],
    ] as const) {
      const running = this.scene.isActive(key);
      if (open && !running) this.scene.launch(key);
      if (!open && running) this.scene.stop(key);
    }
  }

  private syncPlayer() {
    if (!this.player || !this.session) return;
    this.session.updatePlayer({
      x: Math.round(this.player.sprite.x),
      y: Math.round(this.player.sprite.y),
      facing: this.facing,
      map: this.layoutKey(),
    });
  }

  /* ------------------------------------------------------------------ */
  /* Effets                                                              */
  /* ------------------------------------------------------------------ */

  private floatText(text: string, color: string, size = 12) {
    if (!this.player) return;
    const p = this.player.sprite;
    const t = this.add
      .text(p.x, this.headY(p) - 8 * this.S, text, {
        fontFamily: this.layered ? '"Inter Variable", sans-serif' : '"Pixelify Sans", monospace',
        fontSize: `${size * 4}px`,
        color,
        stroke: '#1b1430',
        strokeThickness: 12,
      })
      .setOrigin(0.5)
      .setScale(0.25 * this.S)
      .setDepth(DEPTH.ui + 1);
    this.tweens.add({ targets: t, y: this.headY(p) - 30 * this.S, alpha: 0, duration: 1600, ease: 'Cubic.out', onComplete: () => t.destroy() });
  }

  private burst(tint: number, count: number) {
    if (!this.player || !store.get().settings.effects) return;
    const p = this.player.sprite;
    const e = this.add
      .particles(p.x, p.y - 10, 'sparkle', {
        emitting: false,
        speed: { min: 30, max: 110 },
        lifespan: 900,
        scale: { start: 1.2, end: 0 },
        tint: [tint, 0xffffff],
        blendMode: Phaser.BlendModes.ADD,
      })
      .setDepth(DEPTH.ui);
    e.explode(count);
    this.time.delayedCall(1200, () => e.destroy());
  }

  /* ------------------------------------------------------------------ */
  /* Mode classe                                                         */
  /* ------------------------------------------------------------------ */

  /** Envoie ma position (10 Hz, seulement si elle change) et affiche ma dernière réaction. */
  private updateLive(delta: number, blocked: boolean, moving: boolean) {
    if (!store.get().live || !this.player) return;
    this.liveTimer += delta;
    if (this.liveTimer >= 100) {
      this.liveTimer = 0;
      const p = this.player.sprite;
      live.sendMove(p.x, p.y, this.facing, moving && !blocked, this.currentZone);
    }
    const mine = myEmote.current;
    if (mine && mine.at !== this.myEmoteAt) {
      this.myEmoteAt = mine.at;
      this.myBubble?.destroy();
      this.myBubble = this.emoteBubble(mine.id);
    }
    if (this.myBubble) this.myBubble.setPosition(this.player.sprite.x, this.headY(this.player.sprite) - 8 * this.S);
  }

  private emoteBubble(emoteId: string): Phaser.GameObjects.Text | null {
    const emote = store.get().pack?.emotes.find((e) => e.id === emoteId);
    if (!emote) return null;
    const t = this.add
      .text(0, 0, emote.icon, { fontFamily: '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif', fontSize: '48px', padding: { x: 6, y: 6 } })
      .setOrigin(0.5, 1)
      .setScale(0.25 * this.S)
      .setDepth(DEPTH.ui + 2);
    this.tweens.add({ targets: t, scale: 0.3 * this.S, duration: 160, yoyo: true, ease: 'Back.out' });
    this.tweens.add({
      targets: t,
      alpha: 0,
      delay: 2400,
      duration: 400,
      onComplete: () => {
        t.destroy();
        if (this.myBubble === t) this.myBubble = null;
        for (const m of this.mates.values()) if (m.bubble === t) m.bubble = null;
      },
    });
    return t;
  }

  /** Crée, déplace (interpolation) et retire les avatars des camarades. */
  private updateClassmates(delta: number) {
    if (this.mode !== 'play') return;
    for (const [id, actor] of this.mates) {
      if (!classmates.has(id)) {
        actor.sprite.destroy();
        actor.shadow.destroy();
        actor.tag.destroy();
        actor.bubble?.destroy();
        this.mates.delete(id);
      }
    }
    const k = 1 - Math.exp(-delta / 90);
    // Un·e camarade dont la pièce n'existe pas sur cette carte est sur une autre carte : pas d'avatar ici.
    const here = new Set(this.zones.map((z) => z.id));
    for (const [id, mate] of classmates) {
      if (mate.tx < 0 || mate.ty < 0) continue; // pas encore entré·e sur la carte
      if (mate.player.zone && !here.has(mate.player.zone)) {
        const gone = this.mates.get(id);
        if (gone) {
          gone.sprite.destroy();
          gone.shadow.destroy();
          gone.tag.destroy();
          gone.bubble?.destroy();
          this.mates.delete(id);
        }
        continue;
      }
      let a = this.mates.get(id);
      const key = `classmate-${mate.player.look}`;
      if (!a) {
        const base = this.makeActor(mate.tx, mate.ty, key, mate.facing);
        const tag = this.add
          .text(mate.tx, mate.ty - 26, mate.player.pseudo, {
            fontFamily: '"Pixelify Sans", monospace',
            fontSize: '28px',
            color: '#f4f0ff',
            stroke: '#1b1430',
            strokeThickness: 8,
          })
          .setOrigin(0.5, 1)
          .setScale(0.25 * this.S)
          .setDepth(DEPTH.ui);
        a = { ...base, tag, bubble: null, emoteAt: 0 };
        this.mates.set(id, a);
      }
      const { sprite, shadow, tag } = a;
      if (Math.hypot(mate.tx - sprite.x, mate.ty - sprite.y) > 48) sprite.setPosition(mate.tx, mate.ty);
      else sprite.setPosition(sprite.x + (mate.tx - sprite.x) * k, sprite.y + (mate.ty - sprite.y) * k);
      if (mate.moving) sprite.anims.play(`${key}-walk-${mate.facing}`, true);
      else this.rest(sprite, key, mate.facing);
      shadow.setPosition(sprite.x, sprite.y);
      sprite.setDepth(DEPTH.actors + sprite.y);
      shadow.setDepth(DEPTH.actors + sprite.y - 1);
      tag.setPosition(sprite.x, this.headY(sprite) - 2 * this.S);
      if (mate.emote && mate.emote.at !== a.emoteAt) {
        a.emoteAt = mate.emote.at;
        a.bubble?.destroy();
        a.bubble = this.emoteBubble(mate.emote.id);
      }
      a.bubble?.setPosition(sprite.x, this.headY(sprite) - 10 * this.S);
    }
  }

  /** API de pilotage pour les tests Playwright et le débogage (dev ou `?debug`). */
  private exposeDebugApi() {
    if (!import.meta.env.DEV && !location.search.includes('debug')) return;
    (window as unknown as Record<string, unknown>).__ELEMENTA__ = {
      mode: this.mode,
      renderer: this.renderer.type === Phaser.WEBGL ? 'webgl' : 'canvas',
      /** Pack d'art actif, taille de tuile et échelle des distances (1 en 16 px, 2 en 32 px). */
      art: { id: art().id, tileSize: artTileSize(), scale: this.S, layered: !!this.layered },
      zoom: () => this.cameras.main.zoom,
      player: () => (this.player ? { x: this.player.sprite.x, y: this.player.sprite.y, facing: this.facing } : null),
      npc: (id: string) => {
        const a = this.npcs.get(id);
        return a ? { x: a.sprite.x, y: a.baseY, sprite: a.sprite.texture.key, height: a.sprite.displayHeight } : null;
      },
      teleport: (x: number, y: number, facing: Direction = 'up') => {
        if (!this.player) return;
        this.player.body.reset(x, y);
        this.player.sprite.setPosition(x, y);
        this.facing = facing;
        this.cameras.main.centerOn(x, y);
      },
      zone: () => this.currentZone,
      nearNpc: () => this.nearNpc?.npc.id ?? null,
      /** Carte affichée, objets interactifs (rectangle, porte ouverte ?) et objet visé. */
      map: () => this.mapId,
      interactables: () =>
        this.things.map((t) => ({ id: t.def.id, x: t.rect.centerX, y: t.rect.centerY, bottom: t.rect.bottom, right: t.rect.right, open: this.session ? isOpen(this.session, t.def) : false, blocking: !!(t.block?.body as Phaser.Physics.Arcade.StaticBody | undefined)?.enable })),
      nearInteractable: () => this.nearThing?.def.id ?? null,
      /** Point du monde → coordonnées de la page (pour cliquer un objet comme un·e joueur·se). */
      toScreen: (x: number, y: number) => {
        const cam = this.cameras.main;
        const box = this.game.canvas.getBoundingClientRect();
        const k = box.width / this.scale.width;
        return { x: box.left + (x - cam.worldView.x) * cam.zoom * k, y: box.top + (y - cam.worldView.y) * cam.zoom * k };
      },
      state: () => store.get().session?.snapshot() ?? null,
      fps: () => this.game.loop.actualFps,
      classmates: () => [...this.mates.entries()].map(([id, a]) => ({ id, pseudo: a.tag.text, x: Math.round(a.sprite.x), y: Math.round(a.sprite.y), emote: !!a.bubble })),
    };
  }
}
