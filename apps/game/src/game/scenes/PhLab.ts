import Phaser from 'phaser';
import { PH_PAPER, phColor, type PhScaleConfig } from '@elementa/core';
import type { LabState } from '../../state/store';
import { hex, LabScene, PIXEL_FONT } from './LabScene';

/**
 * Le nuancier du pH : un bécher de solution, une bandelette de papier pH qu'on trempe
 * (elle se colore), et l'échelle de teintes de 0 à 14 sous la paillasse, avec la lecture de l'élève.
 */
export class PhLab extends LabScene {
  protected readonly labType = 'ph-scale' as const;
  private glass!: Phaser.GameObjects.Graphics;
  private scaleBar!: Phaser.GameObjects.Graphics;
  private strip!: Phaser.GameObjects.Rectangle;
  private stripTop!: Phaser.GameObjects.Rectangle;
  private numbers: Phaser.GameObjects.Text[] = [];
  private zones: Phaser.GameObjects.Text[] = [];
  private marker!: Phaser.GameObjects.Triangle;
  private beaker = { x: 0, y: 0, w: 1, h: 1 };
  private bar = { x: 0, y: 0, w: 1, h: 1 };
  private dipped = false;

  constructor() {
    super('PhLab');
  }

  protected build() {
    this.numbers = [];
    this.zones = [];
    this.dipped = false;
    this.glass = this.add.graphics().setDepth(6);
    this.scaleBar = this.add.graphics().setDepth(6);
    this.strip = this.add.rectangle(0, 0, 10, 60, 0xf3e9c6).setOrigin(0.5, 1).setDepth(5);
    this.stripTop = this.add.rectangle(0, 0, 10, 20, 0xf3e9c6).setOrigin(0.5, 1).setDepth(5);
    this.marker = this.add.triangle(0, 0, 0, 0, 16, 0, 8, 12, 0xffffff).setOrigin(0.5, 1).setDepth(7).setVisible(false);
  }

  protected arrange() {
    const u = this.u;
    const cx = this.area.x + this.area.w / 2;
    this.beaker = { x: cx - 90 * u, y: this.benchY - 150 * u, w: 180 * u, h: 150 * u };
    this.bar = { x: this.area.x + this.area.w * 0.08, y: this.area.y + this.area.h * 0.86, w: this.area.w * 0.84, h: 18 * u };
    const b = this.beaker;
    const g = this.glass.clear();
    g.fillStyle(0xe6f3ff, 0.12).fillRoundedRect(b.x + 4 * u, b.y + b.h * 0.3, b.w - 8 * u, b.h * 0.7 - 4 * u, 8 * u);
    g.lineStyle(4 * u, 0xcfe8ff, 0.7).strokeRoundedRect(b.x, b.y, b.w, b.h, 10 * u);
    g.fillStyle(0xffffff, 0.12).fillRect(b.x + b.w - 22 * u, b.y + 14 * u, 7 * u, b.h - 34 * u);
    const s = this.scaleBar.clear();
    const cell = this.bar.w / PH_PAPER.length;
    this.numbers.forEach((t) => t.destroy());
    this.zones.forEach((t) => t.destroy());
    this.numbers = PH_PAPER.map((color, i) => {
      s.fillStyle(hex(color), 1).fillRect(this.bar.x + i * cell, this.bar.y, cell + 0.5, this.bar.h);
      return this.add.text(this.bar.x + (i + 0.5) * cell, this.bar.y + this.bar.h + 3 * u, String(i), { fontFamily: PIXEL_FONT, fontSize: `${Math.max(9, Math.round(13 * u))}px`, color: '#cfe8ff' }).setOrigin(0.5, 0).setDepth(7);
    });
    s.lineStyle(2 * u, 0x0d0a1c, 1).strokeRect(this.bar.x, this.bar.y, this.bar.w, this.bar.h);
    const zone = (label: string, from: number, to: number) =>
      this.add.text(this.bar.x + ((from + to) / 2) * cell, this.bar.y - 4 * u, label, { fontFamily: PIXEL_FONT, fontSize: `${Math.max(9, Math.round(12 * u))}px`, color: '#9fb4d8' }).setOrigin(0.5, 1).setDepth(7);
    this.zones = [zone('acide', 0, 7), zone('neutre', 7, 8), zone('basique', 8, 15)];
    this.strip.setSize(14 * u, 90 * u);
    this.stripTop.setSize(14 * u, 30 * u);
    this.restStrip();
  }

  private restStrip() {
    const b = this.beaker;
    const x = b.x + b.w * 0.62;
    const y = this.dipped ? b.y - 6 * this.u : b.y - 30 * this.u;
    this.strip.setPosition(x, y);
    this.stripTop.setPosition(x, y - 90 * this.u);
  }

  protected render(lab: LabState, fresh: boolean) {
    const l = lab as LabState<PhScaleConfig>;
    const t = l.config.targets[l.targetIndex]!;
    if (fresh) {
      this.title.setText(t.solution);
      this.dipped = false;
      this.strip.setFillStyle(0xf3e9c6);
      this.restStrip();
    }
    if (l.answer.dipped && !this.dipped) {
      this.dipped = true;
      const color = Phaser.Display.Color.ValueToColor(phColor(t.ph));
      const dry = Phaser.Display.Color.ValueToColor('#f3e9c6');
      const depth = this.beaker.h * 0.55;
      const pieces = [this.strip, this.stripTop];
      // Le papier plonge dans la solution, se colore, puis remonte au-dessus du bécher.
      this.tweens.add({
        targets: pieces,
        y: `+=${depth}`,
        duration: 450,
        ease: 'Quad.in',
        onComplete: () =>
          this.tweens.addCounter({
            from: 0,
            to: 100,
            duration: 500,
            onUpdate: (tw) => {
              const c = Phaser.Display.Color.Interpolate.ColorWithColor(dry, color, 100, Math.round(tw.getValue() ?? 0));
              this.strip.setFillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b));
            },
            onComplete: () => this.tweens.add({ targets: pieces, y: `-=${depth - 24 * this.u}`, duration: 450, ease: 'Quad.out' }),
          }),
      });
    }
    const cell = this.bar.w / PH_PAPER.length;
    if (l.answer.ph === null) this.marker.setVisible(false);
    else this.marker.setVisible(true).setPosition(this.bar.x + (l.answer.ph + 0.5) * cell, this.bar.y - 16 * this.u).setScale(this.u);
  }

  protected successPoint() {
    return { x: this.beaker.x + this.beaker.w / 2, y: this.beaker.y };
  }
}
