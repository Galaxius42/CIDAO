import Phaser from 'phaser';
import { LIVE } from '@elementa/core';
import { store } from '../../state/store';
import { packUrl } from '../../state/content';
import { EventBus, GameEvents } from '../EventBus';

/** Camarades du mode classe : autant de tenues que LIVE.looks (feuilles générées par tools/art). */
export const CLASSMATE_SHEETS = Array.from({ length: LIVE.looks }, (_, i) => `classmate-${i}`);
export const CHARACTER_SHEETS = ['player', 'npc-ionis', 'npc-leo', 'npc-becher', ...CLASSMATE_SHEETS] as const;
const FX = ['soft-dot', 'glow', 'sparkle', 'pixel', 'proton', 'neutron', 'electron', 'quest-marker', 'talk-bubble'];
const DIRS = ['down', 'left', 'right', 'up'] as const;

/** Charge les assets du moteur + ceux du pack de contenu, crée les animations. */
export class Boot extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    const pack = store.get().pack!;
    for (const key of CHARACTER_SHEETS) {
      // [diffuse, normal map] : la carte de normales donne du relief sous les lumières (WebGL).
      this.load.spritesheet({
        key,
        url: `assets/sprites/${key}.png`,
        normalMap: `assets/sprites/${key}_n.png`,
        frameConfig: { frameWidth: 16, frameHeight: 24 },
      });
    }
    for (const key of FX) this.load.image(key, `assets/fx/${key}.png`);
    for (const map of pack.manifest.maps) {
      this.load.tilemapTiledJSON(`map-${map.id}`, packUrl(pack.manifest.id, map.file));
      const tiles = packUrl(pack.manifest.id, map.tileset);
      this.load.image(`tiles-${map.id}`, map.tilesetNormal ? [tiles, packUrl(pack.manifest.id, map.tilesetNormal)] : tiles);
    }
  }

  async create() {
    for (const key of CHARACTER_SHEETS) {
      DIRS.forEach((dir, row) => {
        this.anims.create({
          key: `${key}-walk-${dir}`,
          frames: this.anims.generateFrameNumbers(key, { start: row * 4, end: row * 4 + 3 }),
          frameRate: key === 'npc-becher' ? 5 : 8,
          repeat: -1,
        });
      });
    }
    // Les textes Phaser utilisent la police pixel : on attend qu'elle soit prête.
    await document.fonts.load('16px "Pixelify Sans"').catch(() => undefined);
    this.scene.start('World', { mode: 'attract' });
    EventBus.emit(GameEvents.SCENE_READY, this);
  }
}
