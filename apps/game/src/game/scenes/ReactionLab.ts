import Phaser from 'phaser';
import { ELEMENTS, analyzeEquation, parseFormula, type EquationTarget } from '@elementa/core';
import { labColors, labFont } from './LabScene';
import { store, type ReactionState } from '../../state/store';
import { stageRect } from './panelLayout';

/** Rayon (en pixels de texture) d'un atome selon l'élément. */
const atomRadius = (symbol: string) => (symbol === 'H' ? 3 : ELEMENTS.find((e) => e.symbol === symbol)!.z > 10 ? 5 : 4);
const atomColor = (symbol: string) => Phaser.Display.Color.HexStringToColor(ELEMENTS.find((e) => e.symbol === symbol)?.color ?? '#ffffff').color;

const MAX_TILT = 0.32;
const PER_ROW = 4;

interface Pan {
  container: Phaser.GameObjects.Container;
  /** Images par espèce (index dans la liste des coefficients). */
  molecules: Map<number, Phaser.GameObjects.Image[]>;
  label: Phaser.GameObjects.Text;
}

/**
 * Scène de la balance des réactions : une balance dont chaque plateau porte les molécules
 * des réactifs (gauche) et des produits (droite). Elle penche du côté le plus lourd et
 * s'équilibre quand les atomes — donc la masse — se conservent.
 * Les commandes sont dans ReactionPanel (React) ; la scène ne fait que représenter le store.
 */
export class ReactionLab extends Phaser.Scene {
  private bg!: Phaser.GameObjects.Graphics;
  private beam!: Phaser.GameObjects.Graphics;
  private halo!: Phaser.GameObjects.Image;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private pans: Pan[] = [];
  private title!: Phaser.GameObjects.Text;
  private tilt = 0;
  private tiltVelocity = 0;
  private tiltTarget = 0;
  private balanced = false;
  private unit = 1;
  private pivot = { x: 0, y: 0 };
  private lastTarget = -1;
  private lastStatus: ReactionState['status'] = 'building';

  constructor() {
    super('ReactionLab');
  }

  create() {
    this.pans = [];
    this.lastTarget = -1;
    this.tilt = 0;
    this.tiltVelocity = 0;

    this.bg = this.add.graphics();
    this.halo = this.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.25);
    this.beam = this.add.graphics().setDepth(5);
    this.title = this.add
      .text(0, 0, '', { fontFamily: labFont(), fontSize: '20px', color: '#e9e4ff' })
      .setOrigin(0.5, 0)
      .setAlpha(0.9);
    for (const label of ['Réactifs', 'Produits']) {
      const container = this.add.container(0, 0).setDepth(10);
      const text = this.add
        .text(0, 0, label, { fontFamily: labFont(), fontSize: '16px', color: '#cfe8ff' })
        .setOrigin(0.5, 0)
        .setDepth(10);
      this.pans.push({ container, molecules: new Map(), label: text });
    }
    this.sparks = this.add.particles(0, 0, 'sparkle', {
      emitting: false,
      speed: { min: 60, max: 240 },
      lifespan: 900,
      scale: { start: 2, end: 0 },
      tint: [0x4ee8ff, 0xa78bfa, 0xffe27a, 0xffffff],
      blendMode: Phaser.BlendModes.ADD,
    });
    this.sparks.setDepth(50);
    this.add.particles(0, 0, 'soft-dot', {
      x: { min: 0, max: 2000 },
      y: { min: 0, max: 1200 },
      lifespan: 6000,
      frequency: 140,
      speedY: { min: -12, max: -4 },
      scale: { min: 0.05, max: 0.16 },
      alpha: { start: 0, end: 0.3, ease: 'Sine.inOut' },
      tint: [0xffe27a, 0xa78bfa],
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

  private layout() {
    const { width, height } = this.scale;
    const area = stageRect(width, height);
    this.unit = Math.max(0.4, Math.min(1.4, Math.min(area.w / 660, area.h / 460)));
    this.pivot = { x: area.w / 2, y: area.y + area.h * 0.36 };

    const g = this.bg.clear();
    const c = labColors();
    g.fillGradientStyle(c.top, c.top, c.bottom, c.bottom, 1);
    g.fillRect(0, 0, width, height);
    g.lineStyle(1, c.grid, 0.35);
    for (let x = 0; x < width; x += 32) g.lineBetween(x, 0, x, height);
    for (let y = 0; y < height; y += 32) g.lineBetween(0, y, width, y);
    // Pied de la balance
    const u = this.unit;
    const { x: px, y: py } = this.pivot;
    const foot = py + 210 * u;
    g.fillStyle(c.stand, 1).fillRect(px - 9 * u, py, 18 * u, foot - py);
    g.fillStyle(0x3b3163, 1).fillRect(px - 9 * u, py, 6 * u, foot - py);
    g.fillStyle(c.stand, 1).fillRoundedRect(px - 90 * u, foot, 180 * u, 18 * u, 6 * u);
    g.fillStyle(0xffe27a, 0.12).fillEllipse(px, foot + 22 * u, 260 * u, 26 * u);
    // Cadran de l'aiguille
    g.lineStyle(3 * u, 0x3b3163, 1).beginPath();
    g.arc(px, py, 70 * u, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5).strokePath();
    g.lineStyle(4 * u, 0x34d399, 0.9).beginPath();
    g.arc(px, py, 70 * u, -Math.PI / 2 - 0.05, -Math.PI / 2 + 0.05).strokePath();

    this.halo.setPosition(px, py).setScale(2.6 * u);
    this.title.setPosition(px, Math.max(8, area.y + 10 * u)).setFontSize(Math.max(12, Math.round(20 * u)));
    this.pans.forEach((p) => p.label.setFontSize(Math.max(11, Math.round(16 * u))));
    this.pans.forEach((_, side) => this.arrangePan(side, false));
  }

  /** Texture pixel art d'une molécule (atomes colorés par élément), générée une seule fois. */
  private moleculeTexture(formula: string): string {
    const key = `mol-${formula}`;
    if (this.textures.exists(key)) return key;
    const counts = parseFormula(formula);
    const atoms: string[] = [];
    for (const [s, n] of Object.entries(counts)) for (let i = 0; i < n; i++) atoms.push(s);
    const center = Object.entries(counts).find(([s, n]) => n === 1 && s !== 'H')?.[0];
    const placed: { s: string; x: number; y: number }[] = [];
    if (center && atoms.length > 1) {
      placed.push({ s: center, x: 0, y: 0 });
      const others = atoms.filter((s, i) => !(s === center && i === atoms.indexOf(center)));
      const bent = others.length === 2 && center === 'O';
      others.forEach((s, i) => {
        const d = atomRadius(center) + atomRadius(s) - 1;
        const a = bent ? (i === 0 ? 0.65 : Math.PI - 0.65) : others.length === 2 ? i * Math.PI : -Math.PI / 2 + (i * Math.PI * 2) / others.length;
        placed.push({ s, x: Math.cos(a) * d, y: Math.sin(a) * d });
      });
    } else {
      let x = 0;
      atoms.forEach((s, i) => {
        const r = atomRadius(s);
        if (i > 0) x += r;
        placed.push({ s, x, y: atoms.length > 2 ? (i % 2 ? 2 : -2) : 0 });
        x += r - 1;
      });
      const mid = x / 2;
      placed.forEach((p) => (p.x -= mid - atomRadius(atoms[0]!) / 2));
    }
    const pad = 2;
    const minX = Math.min(...placed.map((p) => p.x - atomRadius(p.s))) - pad;
    const minY = Math.min(...placed.map((p) => p.y - atomRadius(p.s))) - pad;
    const maxX = Math.max(...placed.map((p) => p.x + atomRadius(p.s))) + pad;
    const maxY = Math.max(...placed.map((p) => p.y + atomRadius(p.s))) + pad;
    const g = this.make.graphics({}, false);
    // Les plus petits atomes (H) dessinés en dernier, par-dessus
    const order = [...placed].sort((a, b) => atomRadius(b.s) - atomRadius(a.s));
    for (const p of order) {
      const x = Math.round(p.x - minX);
      const y = Math.round(p.y - minY);
      const r = atomRadius(p.s);
      g.fillStyle(0x140f24, 1).fillCircle(x, y, r + 1);
      g.fillStyle(atomColor(p.s), 1).fillCircle(x, y, r);
      g.fillStyle(0xffffff, 0.55).fillCircle(x - r / 3, y - r / 3, Math.max(1, r / 3));
    }
    g.generateTexture(key, Math.ceil(maxX - minX), Math.ceil(maxY - minY));
    g.destroy();
    return key;
  }

  private sync() {
    const r = store.get().reaction;
    if (!r) return;
    const target = r.config.targets[r.targetIndex]!;
    if (r.targetIndex !== this.lastTarget) {
      this.lastTarget = r.targetIndex;
      this.pans.forEach((p) => {
        p.molecules.forEach((list) => list.forEach((m) => m.destroy()));
        p.molecules.clear();
      });
      this.title.setText(target.label);
    }
    this.updateMolecules(target, r.coefficients);

    const a = analyzeEquation(target, r.coefficients);
    const heavier = Math.max(a.leftMass, a.rightMass, 1);
    this.tiltTarget = Phaser.Math.Clamp(((a.rightMass - a.leftMass) / heavier) * 0.9, -MAX_TILT, MAX_TILT);
    this.balanced = a.balanced;
    this.halo.setTint(a.balanced ? 0x34d399 : 0xa78bfa);

    if (r.status !== this.lastStatus) {
      this.lastStatus = r.status;
      if (r.status === 'success' || r.status === 'complete') this.celebrate();
      if (r.status === 'error') this.cameras.main.shake(220, 0.006);
    }
  }

  private updateMolecules(target: EquationTarget, coefficients: number[]) {
    const nr = target.reactants.length;
    [...target.reactants, ...target.products].forEach((sp, index) => {
      const pan = this.pans[index < nr ? 0 : 1]!;
      const list = pan.molecules.get(index) ?? [];
      pan.molecules.set(index, list);
      const want = coefficients[index] ?? 0;
      while (list.length < want) {
        const img = this.add.image(0, 0, this.moleculeTexture(sp.formula)).setScale(0);
        pan.container.add(img);
        list.push(img);
      }
      while (list.length > want) {
        const img = list.pop()!;
        this.tweens.add({ targets: img, scale: 0, alpha: 0, duration: 180, onComplete: () => img.destroy() });
      }
    });
    this.arrangePan(0, true);
    this.arrangePan(1, true);
  }

  /** Range les molécules d'un plateau en rangées, de bas en haut. */
  private arrangePan(side: number, animate: boolean) {
    const pan = this.pans[side];
    if (!pan) return;
    const u = this.unit;
    const scale = 3 * u;
    const all = [...pan.molecules.entries()].sort((a, b) => a[0] - b[0]).flatMap(([, l]) => l);
    const slot = 46 * u;
    all.forEach((img, i) => {
      const row = Math.floor(i / PER_ROW);
      const inRow = Math.min(PER_ROW, all.length - row * PER_ROW);
      const col = i % PER_ROW;
      const x = (col - (inRow - 1) / 2) * slot;
      const y = -12 * u - row * 34 * u - (img.height * scale) / 2;
      if (animate) {
        this.tweens.add({ targets: img, x, y, scale, alpha: 1, duration: 260, ease: 'Back.out' });
      } else img.setPosition(x, y).setScale(scale);
    });
  }

  private celebrate() {
    this.sparks.explode(40, this.pivot.x, this.pivot.y);
    this.tweens.add({ targets: this.halo, alpha: { from: 0.8, to: 0.25 }, scale: { from: 3.6 * this.unit, to: 2.6 * this.unit }, duration: 700, ease: 'Cubic.out' });
  }

  update(_time: number, delta: number) {
    // Ressort amorti : la balance oscille un peu avant de se stabiliser
    const dt = Math.min(delta, 50) / 1000;
    this.tiltVelocity += ((this.tiltTarget - this.tilt) * 28 - this.tiltVelocity * 6) * dt;
    this.tilt += this.tiltVelocity * dt;

    const u = this.unit;
    const { x: px, y: py } = this.pivot;
    const half = 220 * u;
    const cos = Math.cos(this.tilt);
    const sin = Math.sin(this.tilt);
    const ends = [
      { x: px - cos * half, y: py - sin * half },
      { x: px + cos * half, y: py + sin * half },
    ];
    const hang = 110 * u;
    const panW = 180 * u;

    const g = this.beam.clear();
    // Fléau
    g.lineStyle(10 * u, 0x4b3f7a, 1).lineBetween(ends[0]!.x, ends[0]!.y, ends[1]!.x, ends[1]!.y);
    g.lineStyle(3 * u, 0x8f7fd0, 1).lineBetween(ends[0]!.x, ends[0]!.y - 3 * u, ends[1]!.x, ends[1]!.y - 3 * u);
    // Aiguille
    const needle = this.balanced && Math.abs(this.tilt) < 0.02 ? 0x34d399 : 0xffe27a;
    g.lineStyle(4 * u, needle, 1).lineBetween(px, py, px + sin * 72 * u, py - cos * 72 * u);
    g.fillStyle(0xffe27a, 1).fillCircle(px, py, 9 * u);
    g.fillStyle(0x140f24, 1).fillCircle(px, py, 4 * u);

    ends.forEach((end, side) => {
      const panY = end.y + hang;
      // Fils et plateau
      g.lineStyle(2 * u, 0x8f7fd0, 0.9);
      g.lineBetween(end.x, end.y, end.x - panW / 2 + 8 * u, panY);
      g.lineBetween(end.x, end.y, end.x + panW / 2 - 8 * u, panY);
      g.fillStyle(0x4b3f7a, 1).fillRoundedRect(end.x - panW / 2, panY, panW, 10 * u, 5 * u);
      g.fillStyle(0x8f7fd0, 1).fillRect(end.x - panW / 2 + 6 * u, panY, panW - 12 * u, 3 * u);
      g.fillStyle(0xffe27a, 1).fillCircle(end.x, end.y, 5 * u);
      const pan = this.pans[side]!;
      pan.container.setPosition(end.x, panY);
      pan.label.setPosition(end.x, panY + 16 * u);
    });
  }
}
