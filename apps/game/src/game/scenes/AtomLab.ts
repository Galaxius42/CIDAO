import Phaser from 'phaser';
import { SHELL_CAPACITY, SHELL_NAMES, elementByZ, shellDistribution, type AtomState } from '@elementa/core';
import { store, type MinigameState } from '../../state/store';

/** Largeur réservée au panneau React à droite (cf. AtomBuilderPanel). */
export const PANEL_WIDTH = 420;

type Kind = 'proton' | 'neutron' | 'electron';

/**
 * Scène du banc atomique : rendu « hologramme » du modèle de Bohr simplifié.
 * Les commandes (ajout / retrait / validation) sont dans l'UI React ; cette scène
 * ne fait que représenter l'état du store et jouer les effets.
 */
export class AtomLab extends Phaser.Scene {
  private nucleus: Phaser.GameObjects.Image[] = [];
  private nucleusKinds: Kind[] = [];
  private electrons: Phaser.GameObjects.Image[] = [];
  private shellGfx!: Phaser.GameObjects.Graphics;
  private bg!: Phaser.GameObjects.Graphics;
  private halo!: Phaser.GameObjects.Image;
  private labels: Phaser.GameObjects.Text[] = [];
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private last: AtomState = { protons: 0, neutrons: 0, electrons: 0 };
  private lastStatus: MinigameState['status'] = 'building';
  private lastTarget = -1;
  private spin = 0;
  private center = { x: 0, y: 0 };
  private unit = 1;

  constructor() {
    super('AtomLab');
  }

  create() {
    this.nucleus = [];
    this.nucleusKinds = [];
    this.electrons = [];
    this.labels = [];
    this.last = { protons: 0, neutrons: 0, electrons: 0 };
    this.lastTarget = -1;

    this.bg = this.add.graphics();
    this.halo = this.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35);
    this.shellGfx = this.add.graphics();
    this.sparks = this.add.particles(0, 0, 'sparkle', {
      emitting: false,
      speed: { min: 60, max: 260 },
      lifespan: 900,
      scale: { start: 2, end: 0 },
      tint: [0x4ee8ff, 0xa78bfa, 0xffe27a, 0xffffff],
      blendMode: Phaser.BlendModes.ADD,
    });
    this.sparks.setDepth(50);

    // Particules d'ambiance « labo »
    this.add.particles(0, 0, 'soft-dot', {
      x: { min: 0, max: 2000 },
      y: { min: 0, max: 1200 },
      lifespan: 6000,
      frequency: 120,
      speedY: { min: -12, max: -4 },
      scale: { min: 0.05, max: 0.18 },
      alpha: { start: 0, end: 0.35, ease: 'Sine.inOut' },
      tint: [0x4ee8ff, 0xa78bfa],
      blendMode: Phaser.BlendModes.ADD,
    });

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

  /**
   * Emplacement du panneau React du banc (doit rester cohérent avec `.atom-panel` dans styles.css) :
   * à droite sur grand écran et sur téléphone en paysage, en bas sur téléphone en portrait.
   */
  private panelRect() {
    const { width, height } = this.scale;
    if (width > 900) return { x: width - PANEL_WIDTH, y: 0, w: PANEL_WIDTH, h: height };
    if (width > height) {
      const w = width * 0.52;
      return { x: width - w, y: 0, w, h: height };
    }
    const h = height * 0.58;
    return { x: 0, y: height - h, w: width, h };
  }

  private layout() {
    const { width, height } = this.scale;
    const panel = this.panelRect();
    const area = panel.y > 0 ? { w: width, h: panel.y } : { w: panel.x, h: height };
    this.unit = Math.max(0.35, Math.min(1.4, Math.min(area.w / 480, area.h / 620)));
    this.center = { x: area.w / 2, y: area.h / 2 + 10 * this.unit };

    const g = this.bg.clear();
    g.fillGradientStyle(0x0d0a1c, 0x0d0a1c, 0x161233, 0x101a2e, 1);
    g.fillRect(0, 0, width, height);
    g.lineStyle(1, 0x2a3a5e, 0.35);
    for (let x = 0; x < width; x += 32) g.lineBetween(x, 0, x, height);
    for (let y = 0; y < height; y += 32) g.lineBetween(0, y, width, y);
    // socle de l'hologramme
    g.fillStyle(0x1d2a3a, 1).fillEllipse(this.center.x, this.center.y + 250 * this.unit, 360 * this.unit, 60 * this.unit);
    g.fillStyle(0x4ee8ff, 0.15).fillEllipse(this.center.x, this.center.y + 246 * this.unit, 300 * this.unit, 40 * this.unit);

    this.halo.setPosition(this.center.x, this.center.y).setScale(3.2 * this.unit);
    this.relayout(false);
  }

  private shellRadius(i: number) {
    return (95 + i * 62) * this.unit;
  }

  private sync() {
    const mg = store.get().minigame;
    if (!mg) return;
    if (mg.targetIndex !== this.lastTarget) {
      this.lastTarget = mg.targetIndex;
    }
    const a = mg.atom;
    this.adjust('proton', a.protons - this.last.protons);
    this.adjust('neutron', a.neutrons - this.last.neutrons);
    this.adjustElectrons(a.electrons - this.last.electrons);
    this.last = { ...a };

    const el = elementByZ(a.protons);
    this.halo.setTint(el ? Phaser.Display.Color.HexStringToColor(el.color).color : 0x4ee8ff);
    this.relayout(true);

    if (mg.status !== this.lastStatus) {
      this.lastStatus = mg.status;
      if (mg.status === 'success' || mg.status === 'complete') this.celebrate();
      if (mg.status === 'error') this.cameras.main.shake(220, 0.006);
    }
  }

  private spawnFrom(kind: Kind) {
    // Les particules arrivent depuis le panneau de commandes.
    const p = this.panelRect();
    return { x: p.x + p.w / 2, y: p.y + p.h * (kind === 'electron' ? 0.7 : 0.45) };
  }

  private adjust(kind: 'proton' | 'neutron', diff: number) {
    for (let i = 0; i < diff; i++) {
      const from = this.spawnFrom(kind);
      const img = this.add.image(from.x, from.y, kind).setScale(2.4 * this.unit).setDepth(10);
      // On intercale protons et neutrons pour un noyau homogène.
      const insertAt = kind === 'proton' ? this.nucleus.length : Math.max(0, this.nucleus.length - Math.floor(Math.random() * 3));
      this.nucleus.splice(insertAt, 0, img);
      this.nucleusKinds.splice(insertAt, 0, kind);
    }
    for (let i = 0; i < -diff; i++) {
      const idx = this.nucleusKinds.lastIndexOf(kind);
      if (idx < 0) break;
      const [img] = this.nucleus.splice(idx, 1);
      this.nucleusKinds.splice(idx, 1);
      this.tweens.add({ targets: img, alpha: 0, scale: 0, duration: 200, onComplete: () => img!.destroy() });
    }
  }

  private adjustElectrons(diff: number) {
    for (let i = 0; i < diff; i++) {
      const from = this.spawnFrom('electron');
      this.electrons.push(this.add.image(from.x, from.y, 'electron').setScale(2.2 * this.unit).setDepth(20));
    }
    for (let i = 0; i < -diff; i++) {
      const img = this.electrons.pop();
      if (img) this.tweens.add({ targets: img, alpha: 0, scale: 0, duration: 200, onComplete: () => img.destroy() });
    }
  }

  /** Repositionne le noyau (phyllotaxie compacte) et dessine les couches. */
  private relayout(animate: boolean) {
    const { x: cx, y: cy } = this.center;
    const n = this.nucleus.length;
    const step = 9.5 * this.unit;
    this.nucleus.forEach((img, i) => {
      const r = step * Math.sqrt(i + (n > 1 ? 0.5 : 0));
      const a = i * 2.39996;
      const tx = cx + Math.cos(a) * r;
      const ty = cy + Math.sin(a) * r;
      img.setScale(2.4 * this.unit).setDepth(10 + i * 0.01);
      if (animate) this.tweens.add({ targets: img, x: tx, y: ty, duration: 380, ease: 'Back.out' });
      else img.setPosition(tx, ty);
    });

    const shells = shellDistribution(this.electrons.length);
    const g = this.shellGfx.clear();
    this.labels.forEach((l) => l.destroy());
    this.labels = [];
    const visibleShells = Math.max(1, shells.length);
    for (let i = 0; i < SHELL_CAPACITY.length; i++) {
      const used = i < visibleShells;
      const r = this.shellRadius(i);
      g.lineStyle(used ? 2 : 1, i === 0 ? 0x4ee8ff : i === 1 ? 0xa78bfa : 0xf472b6, used ? 0.55 : 0.12);
      g.strokeCircle(cx, cy, r);
      if (used) {
        g.lineStyle(6, 0x4ee8ff, 0.05).strokeCircle(cx, cy, r);
        this.labels.push(
          this.add
            .text(cx + r * 0.72 + 6, cy - r * 0.72 - 6, `${SHELL_NAMES[i]} · ${shells[i] ?? 0}/${SHELL_CAPACITY[i]}`, {
              fontFamily: '"Pixelify Sans", monospace',
              fontSize: `${Math.max(10, Math.round(15 * this.unit))}px`,
              color: '#cfe8ff',
            })
            .setAlpha(0.85),
        );
      }
    }
  }

  update(_t: number, delta: number) {
    this.spin += delta * 0.00045;
    const shells = shellDistribution(this.electrons.length);
    let k = 0;
    shells.forEach((count, s) => {
      const r = this.shellRadius(s);
      const speed = 1 / (s + 1);
      for (let j = 0; j < count; j++) {
        const img = this.electrons[k++];
        if (!img) continue;
        const a = this.spin * speed * Math.PI * 2 + (j / count) * Math.PI * 2 + s * 0.6;
        const tx = this.center.x + Math.cos(a) * r;
        const ty = this.center.y + Math.sin(a) * r;
        // rapprochement progressif (arrivée fluide depuis le panneau)
        img.x += (tx - img.x) * Math.min(1, delta * 0.012);
        img.y += (ty - img.y) * Math.min(1, delta * 0.012);
      }
    });
    this.halo.setAlpha(0.3 + Math.sin(this.spin * 8) * 0.05);
  }

  private celebrate() {
    this.sparks.explode(70, this.center.x, this.center.y);
    const ring = this.add.circle(this.center.x, this.center.y, 30, 0x4ee8ff, 0).setStrokeStyle(4, 0x7ef0ff, 0.9);
    this.tweens.add({ targets: ring, scale: 9 * this.unit, alpha: 0, duration: 900, ease: 'Cubic.out', onComplete: () => ring.destroy() });
    this.cameras.main.flash(220, 120, 240, 255);
  }
}
