import Phaser from 'phaser';
import { elementBySymbol, periodicShells, type PeriodicTableConfig } from '@elementa/core';
import type { LabState } from '../../state/store';
import { hex, LabScene, PIXEL_FONT } from './LabScene';

const SHELL_NAMES = ['K', 'L', 'M', 'N'];

/**
 * Le grand tableau : l'atome de l'élément à ranger (modèle en couches) tourne au-dessus de la
 * paillasse. Compter les couches occupées donne la ligne, les électrons externes la colonne.
 */
export class PeriodicLab extends LabScene {
  protected readonly labType = 'periodic-table' as const;
  private rings!: Phaser.GameObjects.Graphics;
  private nucleus!: Phaser.GameObjects.Image;
  private nucleusText!: Phaser.GameObjects.Text;
  private halo!: Phaser.GameObjects.Image;
  private shells: Phaser.GameObjects.Container[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private center = { x: 0, y: 0 };
  private symbol = '';

  constructor() {
    super('PeriodicLab');
  }

  protected build() {
    this.shells = [];
    this.labels = [];
    this.symbol = '';
    this.halo = this.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.3);
    this.rings = this.add.graphics().setDepth(5);
    this.nucleus = this.add.image(0, 0, 'soft-dot').setDepth(8);
    this.nucleusText = this.add.text(0, 0, '', { fontFamily: PIXEL_FONT, fontSize: '18px', color: '#160f26' }).setOrigin(0.5).setDepth(9);
  }

  protected arrange() {
    this.center = { x: this.area.x + this.area.w / 2, y: this.area.y + this.area.h * 0.45 };
    this.symbol = '';
  }

  private radius(i: number) {
    const max = Math.min(this.area.w, this.area.h) * 0.4;
    return max * (0.32 + i * 0.22);
  }

  private rebuild(symbol: string) {
    const el = elementBySymbol(symbol)!;
    const shells = periodicShells(el.z);
    const color = hex(el.color);
    const { x, y } = this.center;
    this.shells.forEach((c) => c.destroy());
    this.labels.forEach((t) => t.destroy());
    this.shells = [];
    this.labels = [];
    const g = this.rings.clear();
    shells.forEach((n, i) => {
      const r = this.radius(i);
      g.lineStyle(2 * this.u, 0xcfe8ff, 0.35).strokeCircle(x, y, r);
      const c = this.add.container(x, y).setDepth(7);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        c.add(this.add.image(Math.cos(a) * r, Math.sin(a) * r, 'soft-dot').setScale(0.22 * this.u).setTint(0x4ee8ff).setBlendMode(Phaser.BlendModes.ADD));
        c.add(this.add.image(Math.cos(a) * r, Math.sin(a) * r, 'soft-dot').setScale(0.09 * this.u).setTint(0xffffff));
      }
      this.shells.push(c);
      this.labels.push(
        this.add
          .text(x + r * Math.cos(-0.8), y + r * Math.sin(-0.8) - 6 * this.u, SHELL_NAMES[i]!, { fontFamily: PIXEL_FONT, fontSize: `${Math.max(10, Math.round(14 * this.u))}px`, color: '#9fb4d8' })
          .setOrigin(0, 1)
          .setDepth(9),
      );
    });
    this.nucleus.setPosition(x, y).setScale(0.55 * this.u).setTint(color);
    this.nucleusText.setPosition(x, y).setText(`${el.z}+`).setFontSize(Math.max(11, Math.round(16 * this.u)));
    this.halo.setPosition(x, y).setScale(2.2 * this.u).setTint(color);
    this.title.setText(`${el.name} · ${el.z} protons, ${el.z} électrons`);
    this.tweens.add({ targets: this.shells, scale: { from: 0.6, to: 1 }, alpha: { from: 0, to: 1 }, duration: 450, ease: 'Back.out' });
  }

  protected render(lab: LabState, fresh: boolean) {
    const l = lab as LabState<PeriodicTableConfig>;
    const symbol = l.config.targets[l.targetIndex]!.symbol;
    if (fresh || symbol !== this.symbol) {
      this.symbol = symbol;
      this.rebuild(symbol);
    }
  }

  protected successPoint() {
    return this.center;
  }

  update(_t: number, delta: number) {
    this.shells.forEach((c, i) => (c.rotation += (delta / 1000) * (0.9 / (i + 1)) * (i % 2 ? -1 : 1)));
  }
}
