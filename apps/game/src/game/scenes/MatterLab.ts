import Phaser from 'phaser';
import { matterAt, STATE_LABEL, type MatterState, type StateChangesConfig } from '@elementa/core';
import type { LabState } from '../../state/store';
import { hex, LabScene, labFont, labColors } from './LabScene';

const COUNT = 30;
const COLS = 6;

interface Particle {
  dot: Phaser.GameObjects.Image;
  /** Position dans le réseau du solide (0..1). */
  home: { x: number; y: number };
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/**
 * Thermostat des états : un bécher dont les particules s'organisent selon l'état
 * (modèle particulaire : réseau ordonné / particules au contact et mobiles / dispersées et rapides),
 * un thermomètre gradué avec les températures de changement d'état, et le brûleur ou le froid.
 */
export class MatterLab extends LabScene {
  protected readonly labType = 'state-changes' as const;
  private glass!: Phaser.GameObjects.Graphics;
  private thermo!: Phaser.GameObjects.Graphics;
  private flame!: Phaser.GameObjects.Particles.ParticleEmitter;
  private frost!: Phaser.GameObjects.Particles.ParticleEmitter;
  private stateText!: Phaser.GameObjects.Text;
  private marks: Phaser.GameObjects.Text[] = [];
  private particles: Particle[] = [];
  private beaker = { x: 0, y: 0, w: 1, h: 1 };
  private state: MatterState = 'solide';
  private plateau: 'fusion' | 'ebullition' | null = null;
  private lastTemp = 0;
  private frostZone = new Phaser.Geom.Rectangle(0, 0, 1, 10);

  constructor() {
    super('MatterLab');
  }

  protected build() {
    this.particles = [];
    this.marks = [];
    this.glass = this.add.graphics().setDepth(5);
    this.thermo = this.add.graphics().setDepth(5);
    this.stateText = this.add.text(0, 0, '', { fontFamily: labFont(), fontSize: '16px', color: '#cfe8ff' }).setOrigin(0.5, 0).setDepth(10);
    for (let i = 0; i < COUNT; i++) {
      const dot = this.add.image(0, 0, 'soft-dot').setDepth(4);
      this.particles.push({ dot, home: { x: (i % COLS) / (COLS - 1), y: Math.floor(i / COLS) / (COUNT / COLS - 1) }, x: 0, y: 0, vx: 0, vy: 0 });
    }
    this.flame = this.add.particles(0, 0, 'soft-dot', {
      emitting: false,
      frequency: 30,
      lifespan: 500,
      speedY: { min: -90, max: -40 },
      speedX: { min: -12, max: 12 },
      scale: { start: 0.35, end: 0 },
      tint: [0xffb347, 0xff6b3d, 0xffe27a],
      blendMode: Phaser.BlendModes.ADD,
    }).setDepth(3);
    this.frost = this.add.particles(0, 0, 'sparkle', {
      emitting: false,
      frequency: 70,
      lifespan: 1200,
      speedY: { min: 10, max: 40 },
      speedX: { min: -20, max: 20 },
      scale: { start: 1.2, end: 0 },
      tint: [0xbfefff, 0x7dd3fc, 0xffffff],
      emitZone: { type: 'random', source: this.frostZone },
      blendMode: Phaser.BlendModes.ADD,
    }).setDepth(6);
  }

  protected arrange() {
    const u = this.u;
    const cx = this.area.x + this.area.w * 0.42;
    const w = 220 * u;
    const h = 230 * u;
    this.beaker = { x: cx - w / 2, y: this.benchY - h - 30 * u, w, h };
    const b = this.beaker;
    const g = this.glass.clear();
    // Bécher : verre + reflets + graduations
    g.fillStyle(0xbfe6ff, 0.06).fillRoundedRect(b.x, b.y, b.w, b.h, 10 * u);
    g.lineStyle(4 * u, 0xcfe8ff, 0.7).strokeRoundedRect(b.x, b.y, b.w, b.h, 10 * u);
    g.fillStyle(labColors().bench, 1).fillRect(b.x - 6 * u, b.y - 4 * u, b.w + 12 * u, 8 * u);
    g.lineStyle(2 * u, 0xcfe8ff, 0.35);
    for (let i = 1; i < 5; i++) g.lineBetween(b.x + 8 * u, b.y + (b.h * i) / 5, b.x + 24 * u, b.y + (b.h * i) / 5);
    g.fillStyle(0xffffff, 0.12).fillRect(b.x + b.w - 26 * u, b.y + 14 * u, 8 * u, b.h - 40 * u);
    // Support et brûleur
    g.fillStyle(0x3b3163, 1).fillRect(b.x - 10 * u, b.y + b.h + 4 * u, b.w + 20 * u, 6 * u);
    g.fillStyle(labColors().stand, 1).fillRect(b.x + b.w / 2 - 14 * u, b.y + b.h + 10 * u, 28 * u, this.benchY - (b.y + b.h + 10 * u));
    this.flame.setPosition(b.x + b.w / 2, b.y + b.h + 8 * u);
    this.frost.setPosition(b.x + b.w / 2, b.y - 10 * u);
    this.frostZone.setTo(-b.w / 2, 0, b.w, 10);
    this.stateText.setPosition(b.x + b.w / 2, this.benchY + 8 * u).setFontSize(Math.max(11, Math.round(16 * u)));
    this.particles.forEach((p) => {
      p.dot.setScale(0.6 * u);
      p.x = b.x + b.w / 2;
      p.y = b.y + b.h - 20 * u;
    });
  }

  private drawThermometer(cfg: StateChangesConfig, t: number, melting: number, boiling: number) {
    const u = this.u;
    const x = this.beaker.x + this.beaker.w + 90 * u;
    const top = this.beaker.y - 10 * u;
    const bottom = this.benchY - 30 * u;
    const yOf = (v: number) => bottom - ((v - cfg.minTemperature) / (cfg.maxTemperature - cfg.minTemperature)) * (bottom - top);
    const g = this.thermo.clear();
    g.fillStyle(0xffffff, 0.12).fillRoundedRect(x - 9 * u, top - 8 * u, 18 * u, bottom - top + 16 * u, 9 * u);
    g.lineStyle(2 * u, 0xcfe8ff, 0.6).strokeRoundedRect(x - 9 * u, top - 8 * u, 18 * u, bottom - top + 16 * u, 9 * u);
    g.fillStyle(0xff5a5f, 1).fillCircle(x, bottom + 12 * u, 13 * u);
    g.fillRect(x - 4 * u, yOf(t), 8 * u, bottom + 10 * u - yOf(t));
    this.marks.forEach((m) => m.destroy());
    this.marks = [];
    for (const [v, label, color] of [
      [melting, 'fusion', 0x7dd3fc],
      [boiling, 'ébullition', 0xffb347],
    ] as const) {
      const y = yOf(v);
      g.lineStyle(2 * u, color, 0.9).lineBetween(x - 18 * u, y, x + 18 * u, y);
      this.marks.push(
        this.add.text(x + 22 * u, y, `${label} ${v.toLocaleString('fr-FR')} °C`, { fontFamily: labFont(), fontSize: `${Math.max(10, Math.round(13 * u))}px`, color: Phaser.Display.Color.IntegerToColor(color).rgba }).setOrigin(0, 0.5).setDepth(10),
      );
    }
    this.marks.push(
      this.add.text(x - 16 * u, yOf(t), `${t.toLocaleString('fr-FR')} °C`, { fontFamily: labFont(), fontSize: `${Math.max(11, Math.round(16 * u))}px`, color: '#ffe27a' }).setOrigin(1, 0.5).setDepth(10),
    );
  }

  protected render(lab: LabState, fresh: boolean) {
    const l = lab as LabState<StateChangesConfig>;
    const t = l.config.targets[l.targetIndex]!;
    const temp = l.answer.temperature;
    const r = matterAt(temp, t.melting, t.boiling);
    this.state = r.state;
    this.plateau = r.plateau;
    if (fresh) {
      this.title.setText(t.substance.charAt(0).toUpperCase() + t.substance.slice(1));
      const color = hex(t.color ?? '#7dd3fc');
      this.particles.forEach((p) => p.dot.setTint(color));
      this.lastTemp = temp;
    }
    const heating = temp > this.lastTemp;
    const cooling = temp < this.lastTemp;
    this.lastTemp = temp;
    if (heating) this.burst(this.flame, 700);
    if (cooling) this.burst(this.frost, 900);
    this.stateText.setText(r.plateau ? `${r.plateau === 'fusion' ? 'solide + liquide' : 'liquide + gaz'} (palier)` : `état ${STATE_LABEL[r.state]}`);
    this.drawThermometer(l.config, temp, t.melting, t.boiling);
  }

  private burst(emitter: Phaser.GameObjects.Particles.ParticleEmitter, ms: number) {
    emitter.start();
    this.time.delayedCall(ms, () => emitter.stop());
  }

  protected successPoint() {
    return { x: this.beaker.x + this.beaker.w / 2, y: this.beaker.y + this.beaker.h / 2 };
  }

  update(_time: number, delta: number) {
    const dt = Math.min(delta, 50) / 1000;
    const b = this.beaker;
    const u = this.u;
    const pad = 12 * u;
    const lattice = { w: b.w * 0.55, h: b.h * 0.42 };
    this.particles.forEach((p, i) => {
      // Au palier, la moitié des particules garde l'état précédent : les deux états coexistent.
      const half = this.plateau && i % 2 === 0;
      const state: MatterState = half ? (this.plateau === 'fusion' ? 'liquide' : 'gaz') : this.state;
      if (state === 'solide') {
        const hx = b.x + (b.w - lattice.w) / 2 + p.home.x * lattice.w;
        const hy = b.y + b.h - pad - lattice.h + p.home.y * lattice.h;
        const jitter = 1.5 * u;
        p.x += (hx - p.x) * Math.min(1, dt * 6) + (Math.random() - 0.5) * jitter;
        p.y += (hy - p.y) * Math.min(1, dt * 6) + (Math.random() - 0.5) * jitter;
        p.vx = p.vy = 0;
      } else {
        const speed = (state === 'gaz' ? 260 : 60) * u;
        if (Math.hypot(p.vx, p.vy) < speed * 0.5) {
          const a = Math.random() * Math.PI * 2;
          p.vx = Math.cos(a) * speed;
          p.vy = Math.sin(a) * speed;
        }
        if (state === 'liquide') {
          p.vy += 400 * u * dt; // les particules restent au contact, au fond
          p.vx += (Math.random() - 0.5) * 300 * u * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const minY = state === 'liquide' ? b.y + b.h * 0.45 : b.y + pad;
        if (p.x < b.x + pad) (p.x = b.x + pad), (p.vx = Math.abs(p.vx));
        if (p.x > b.x + b.w - pad) (p.x = b.x + b.w - pad), (p.vx = -Math.abs(p.vx));
        if (p.y < minY) (p.y = minY), (p.vy = Math.abs(p.vy));
        if (p.y > b.y + b.h - pad) (p.y = b.y + b.h - pad), (p.vy = -Math.abs(p.vy) * (state === 'liquide' ? 0.3 : 1));
        const v = Math.hypot(p.vx, p.vy);
        if (v > speed * 1.4) (p.vx *= (speed * 1.4) / v), (p.vy *= (speed * 1.4) / v);
      }
      p.dot.setPosition(p.x, p.y);
    });
  }
}
