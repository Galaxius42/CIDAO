import Phaser from 'phaser';
import { store, type LabState } from '../../state/store';
import { stageRect, type Rect } from './panelLayout';

/** Thème v2 (packs d'art modernes) ou thème historique, lu sur <html data-ui>. */
const v2 = () => document.documentElement.dataset.ui === 'v2';

/** Police des textes des ateliers : Inter (lisible) en v2, Pixelify Sans sinon. */
export const labFont = () => (v2() ? '"Inter Variable", system-ui, sans-serif' : '"Pixelify Sans", monospace');

/** Couleurs du décor des ateliers (fond, quadrillage, paillasse, socle). */
export const labColors = () =>
  v2()
    ? { top: 0x101b23, bottom: 0x16252e, grid: 0x2c4753, bench: 0x1c2d35, benchEdge: 0x2c4753, stand: 0x233a44 }
    : { top: 0x0d0a1c, bottom: 0x1a1330, grid: 0x3a2f5e, bench: 0x1c1636, benchEdge: 0x2b2350, stand: 0x2a2346 };

/**
 * Base des scènes d'atelier : fond du laboratoire, mise en page dans la zone libre à côté
 * du panneau React, abonnement au store (retiré au SHUTDOWN), étincelles de réussite.
 * Les sous-classes dessinent l'expérience à partir de `store.get().lab`.
 */
export abstract class LabScene extends Phaser.Scene {
  protected bg!: Phaser.GameObjects.Graphics;
  protected title!: Phaser.GameObjects.Text;
  protected sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  /** Zone de dessin et facteur d'échelle (1 ≈ 660 × 460 px). */
  protected area: Rect = { x: 0, y: 0, w: 1, h: 1 };
  protected u = 1;
  private lastKey = '';
  private lastStatus: LabState['status'] = 'building';

  protected abstract readonly labType: LabState['config']['type'];
  /** Création des objets propres à l'atelier. */
  protected abstract build(): void;
  /** Mise en page après redimensionnement. */
  protected abstract arrange(): void;
  /** Mise à jour à chaque changement du store ; `fresh` = nouvelle cible. */
  protected abstract render(lab: LabState, fresh: boolean): void;
  /** Point d'émission des étincelles de réussite. */
  protected abstract successPoint(): { x: number; y: number };

  create() {
    this.lastKey = '';
    this.lastStatus = 'building';
    this.bg = this.add.graphics();
    this.title = this.add.text(0, 0, '', { fontFamily: labFont(), fontSize: '20px', color: '#e9e4ff' }).setOrigin(0.5, 0).setAlpha(0.9).setDepth(40);
    this.add.particles(0, 0, 'soft-dot', {
      x: { min: 0, max: 2000 },
      y: { min: 0, max: 1200 },
      lifespan: 6000,
      frequency: 160,
      speedY: { min: -12, max: -4 },
      scale: { min: 0.05, max: 0.16 },
      alpha: { start: 0, end: 0.3, ease: 'Sine.inOut' },
      tint: [0x4ee8ff, 0xa78bfa],
      blendMode: Phaser.BlendModes.ADD,
    });
    this.build();
    this.sparks = this.add.particles(0, 0, 'sparkle', {
      emitting: false,
      speed: { min: 60, max: 240 },
      lifespan: 900,
      scale: { start: 2, end: 0 },
      tint: [0x4ee8ff, 0xa78bfa, 0xffe27a, 0xffffff],
      blendMode: Phaser.BlendModes.ADD,
    });
    this.sparks.setDepth(50);

    this.layout();
    const onResize = () => this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    const unsubscribe = store.subscribe(() => this.sync());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize);
      unsubscribe();
    });
    this.cameras.main.fadeIn(350, 10, 8, 20);
    this.sync();
  }

  private layout() {
    const { width, height } = this.scale;
    this.area = stageRect(width, height);
    this.u = Math.max(0.4, Math.min(1.4, Math.min(this.area.w / 660, this.area.h / 460)));
    const c = labColors();
    const g = this.bg.clear();
    g.fillGradientStyle(c.top, c.top, c.bottom, c.bottom, 1);
    g.fillRect(0, 0, width, height);
    g.lineStyle(1, c.grid, 0.35);
    for (let x = 0; x < width; x += 32) g.lineBetween(x, 0, x, height);
    for (let y = 0; y < height; y += 32) g.lineBetween(0, y, width, y);
    // Paillasse
    const top = this.area.y + this.area.h * 0.8;
    g.fillStyle(c.bench, 1).fillRect(0, top, this.area.w, this.area.y + this.area.h - top);
    g.fillStyle(c.benchEdge, 1).fillRect(0, top, this.area.w, 4 * this.u);
    this.title.setPosition(this.area.x + this.area.w / 2, Math.max(8, this.area.y + 10 * this.u)).setFontSize(Math.max(12, Math.round(20 * this.u)));
    this.arrange();
    const lab = store.get().lab;
    if (lab?.config.type === this.labType) this.render(lab, true);
  }

  /** Plan de travail (haut de la paillasse). */
  protected get benchY() {
    return this.area.y + this.area.h * 0.8;
  }

  private sync() {
    const lab = store.get().lab;
    if (!lab || lab.config.type !== this.labType) return;
    const key = `${lab.config.id}:${lab.targetIndex}`;
    const fresh = key !== this.lastKey;
    this.lastKey = key;
    this.render(lab, fresh);
    if (lab.status === 'success' && this.lastStatus !== 'success') {
      const p = this.successPoint();
      this.sparks.explode(40, p.x, p.y);
      this.cameras.main.flash(250, 120, 255, 200, false);
    }
    this.lastStatus = lab.status;
  }
}

export const hex = (color: string) => Phaser.Display.Color.HexStringToColor(color).color;
