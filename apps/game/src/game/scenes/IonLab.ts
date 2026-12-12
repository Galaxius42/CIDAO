import Phaser from 'phaser';
import { ionById, observe, reagentById, type IonTestsConfig } from '@elementa/core';
import type { LabState } from '../../state/store';
import { hex, LabScene, labFont, labColors } from './LabScene';

interface Tube {
  x: number;
  reagent: string | null;
  label: Phaser.GameObjects.Text;
  /** Teinte du précipité (animée pour le chlorure d'argent qui noircit). */
  color: Phaser.Display.Color | null;
  amount: number;
}

const COLORLESS = 0xdfe9f5;

/**
 * Les flacons sans étiquette : le flacon inconnu à gauche, un portoir de tubes à essais.
 * Chaque test verse une goutte de réactif dans un tube ; un précipité éventuel apparaît, tombe et se dépose.
 */
export class IonLab extends LabScene {
  protected readonly labType = 'ion-tests' as const;
  private glass!: Phaser.GameObjects.Graphics;
  private liquid!: Phaser.GameObjects.Graphics;
  private flaskLabel!: Phaser.GameObjects.Text;
  private grains!: Phaser.GameObjects.Particles.ParticleEmitter;
  private tubes: Tube[] = [];
  private flask = { x: 0, y: 0, w: 1, h: 1 };
  private tube = { w: 1, h: 1, top: 0 };
  private solution = COLORLESS;
  private tested = 0;
  private reagentCount = 3;

  constructor() {
    super('IonLab');
  }

  protected build() {
    this.tubes = [];
    this.tested = 0;
    this.liquid = this.add.graphics().setDepth(4);
    this.glass = this.add.graphics().setDepth(6);
    this.flaskLabel = this.add.text(0, 0, '', { fontFamily: labFont(), fontSize: '16px', color: '#160f26', backgroundColor: '#f3e9c6', padding: { x: 6, y: 2 } }).setOrigin(0.5).setDepth(7);
    this.grains = this.add.particles(0, 0, 'soft-dot', {
      emitting: false,
      lifespan: 1400,
      speedY: { min: 10, max: 50 },
      speedX: { min: -6, max: 6 },
      gravityY: 30,
      scale: { min: 0.05, max: 0.1 },
      alpha: { start: 1, end: 0.6 },
    }).setDepth(5);
  }

  protected arrange() {
    const u = this.u;
    const n = this.reagentCount;
    this.flask = { x: this.area.x + this.area.w * 0.12, y: this.benchY - 170 * u, w: 110 * u, h: 170 * u };
    this.tube = { w: 34 * u, h: 150 * u, top: this.benchY - 170 * u };
    const start = this.flask.x + this.flask.w + 70 * u;
    const gap = Math.min(110 * u, (this.area.x + this.area.w - start - 30 * u) / Math.max(1, n));
    this.tubes.forEach((t) => t.label.destroy());
    this.tubes = Array.from({ length: n }, (_, i) => ({
      x: start + gap * i + gap / 2,
      reagent: null,
      color: null,
      amount: 0,
      label: this.add.text(0, 0, '', { fontFamily: labFont(), fontSize: `${Math.max(9, Math.round(12 * u))}px`, color: '#cfe8ff', align: 'center', wordWrap: { width: gap - 6 } }).setOrigin(0.5, 0).setDepth(7),
    }));
    this.tubes.forEach((t) => t.label.setPosition(t.x, this.benchY + 6 * u));
    this.tested = 0;
    this.flaskLabel.setPosition(this.flask.x + this.flask.w / 2, this.flask.y + this.flask.h * 0.55).setFontSize(Math.max(11, Math.round(15 * u)));
  }

  protected render(lab: LabState, fresh: boolean) {
    const l = lab as LabState<IonTestsConfig>;
    const t = l.config.targets[l.targetIndex]!;
    if (this.reagentCount !== l.config.reagents.length) {
      this.reagentCount = l.config.reagents.length;
      this.arrange();
      fresh = true;
    }
    if (fresh) {
      this.title.setText(t.label);
      this.flaskLabel.setText(`${t.label} ?`);
      const ion = ionById(t.ion)!;
      this.solution = ion.solution ? hex(ion.solution) : COLORLESS;
      this.tubes.forEach((tube) => {
        tube.reagent = null;
        tube.color = null;
        tube.amount = 0;
        tube.label.setText('');
      });
      this.tested = 0;
    }
    l.answer.tests.forEach((reagent, i) => {
      const tube = this.tubes[i];
      if (!tube || tube.reagent) return;
      tube.reagent = reagent;
      tube.label.setText(reagentById(reagent)?.name.replace(/ \(.*\)$/, '') ?? reagent);
      if (i >= this.tested) this.pour(tube, t.ion, reagent);
    });
    this.tested = l.answer.tests.length;
    this.draw();
  }

  /** Goutte de réactif puis apparition du précipité. */
  private pour(tube: Tube, ion: string, reagent: string) {
    const u = this.u;
    const drop = this.add.image(tube.x, this.tube.top - 40 * u, 'soft-dot').setScale(0.12 * u).setTint(0xe8f4ff).setDepth(8);
    this.tweens.add({
      targets: drop,
      y: this.tube.top + this.tube.h * 0.45,
      duration: 420,
      ease: 'Quad.in',
      onComplete: () => {
        drop.destroy();
        const p = observe(ion, reagent);
        if (!p) return;
        tube.color = Phaser.Display.Color.ValueToColor(p.color);
        this.grains.setParticleTint(hex(p.color));
        this.grains.explode(30, tube.x, this.tube.top + this.tube.h * 0.45);
        this.tweens.addCounter({ from: 0, to: 1, duration: 1400, onUpdate: (tw) => ((tube.amount = tw.getValue() ?? 0), this.draw()) });
        if (p.darkensTo) {
          const from = Phaser.Display.Color.ValueToColor(p.color);
          const to = Phaser.Display.Color.ValueToColor(p.darkensTo);
          this.tweens.addCounter({
            from: 0,
            to: 100,
            delay: 1600,
            duration: 3000,
            onUpdate: (tw) => {
              const c = Phaser.Display.Color.Interpolate.ColorWithColor(from, to, 100, tw.getValue() ?? 0);
              tube.color = new Phaser.Display.Color(c.r, c.g, c.b);
              this.draw();
            },
          });
        }
      },
    });
  }

  private draw() {
    const u = this.u;
    const f = this.flask;
    const lg = this.liquid.clear();
    const g = this.glass.clear();
    // Flacon inconnu
    lg.fillStyle(this.solution, this.solution === COLORLESS ? 0.25 : 0.75).fillRoundedRect(f.x + 4 * u, f.y + f.h * 0.3, f.w - 8 * u, f.h * 0.7 - 4 * u, 8 * u);
    g.lineStyle(3 * u, 0xcfe8ff, 0.7).strokeRoundedRect(f.x, f.y + f.h * 0.18, f.w, f.h * 0.82, 12 * u);
    g.fillStyle(0x5b3f2a, 1).fillRect(f.x + f.w * 0.3, f.y, f.w * 0.4, f.h * 0.2);
    g.fillStyle(0xffffff, 0.12).fillRect(f.x + f.w - 18 * u, f.y + f.h * 0.3, 6 * u, f.h * 0.55);
    // Portoir
    const rackY = this.tube.top + this.tube.h * 0.25;
    if (this.tubes.length) {
      const x0 = this.tubes[0]!.x - this.tube.w;
      const x1 = this.tubes.at(-1)!.x + this.tube.w;
      g.fillStyle(0x3b3163, 1).fillRect(x0, rackY, x1 - x0, 8 * u);
      g.fillStyle(labColors().stand, 1).fillRect(x0, this.benchY - 6 * u, x1 - x0, 6 * u);
    }
    for (const t of this.tubes) {
      const x = t.x - this.tube.w / 2;
      const top = this.tube.top;
      const h = this.tube.h;
      if (t.reagent) {
        lg.fillStyle(this.solution, this.solution === COLORLESS ? 0.3 : 0.75).fillRoundedRect(x + 3 * u, top + h * 0.45, this.tube.w - 6 * u, h * 0.55 - 3 * u, { tl: 0, tr: 0, bl: 14 * u, br: 14 * u });
        if (t.color && t.amount > 0) {
          const depth = h * 0.2 * t.amount;
          const r = Math.min(14 * u, depth / 2);
          lg.fillStyle(t.color.color, 0.95).fillRoundedRect(x + 3 * u, top + h - 3 * u - depth, this.tube.w - 6 * u, depth, { tl: 0, tr: 0, bl: r, br: r });
          lg.fillStyle(t.color.color, 0.25 * t.amount).fillRect(x + 3 * u, top + h * 0.45, this.tube.w - 6 * u, h * 0.55 - depth - 3 * u);
        }
      }
      g.lineStyle(2 * u, 0xcfe8ff, t.reagent ? 0.8 : 0.35).strokeRoundedRect(x, top, this.tube.w, h, { tl: 2 * u, tr: 2 * u, bl: 16 * u, br: 16 * u });
      g.fillStyle(0xffffff, 0.1).fillRect(x + this.tube.w - 9 * u, top + 8 * u, 4 * u, h - 30 * u);
    }
  }

  protected successPoint() {
    return { x: this.flask.x + this.flask.w / 2, y: this.flask.y + this.flask.h / 2 };
  }
}
