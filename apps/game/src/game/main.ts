import Phaser from 'phaser';
import { Boot } from './scenes/Boot';
import { World } from './scenes/World';
import { AtomLab } from './scenes/AtomLab';
import { ReactionLab } from './scenes/ReactionLab';
import { MatterLab } from './scenes/MatterLab';
import { PeriodicLab } from './scenes/PeriodicLab';
import { IonLab } from './scenes/IonLab';
import { PhLab } from './scenes/PhLab';

/** Taille de la vue « logique » visée : le zoom entier est calculé pour s'en approcher. */
export const VIEW_HEIGHT = 240;
export const VIEW_WIDTH = 400;

export function integerZoom(width: number, height: number): number {
  return Math.max(2, Math.floor(Math.min(width / VIEW_WIDTH, height / VIEW_HEIGHT)));
}

export function startGame(parent: string): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#120e1f',
    pixelArt: true,
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: '100%',
      height: '100%',
    },
    render: {
      maxLights: 16,
    },
    physics: {
      default: 'arcade',
      arcade: { debug: false },
    },
    input: { keyboard: true },
    scene: [Boot, World, AtomLab, ReactionLab, MatterLab, PeriodicLab, IonLab, PhLab],
  });
}
