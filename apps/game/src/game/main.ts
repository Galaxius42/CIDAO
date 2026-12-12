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

/**
 * Zoom entier pour afficher au moins ~25×15 tuiles : la vue de référence (400×240 pour des tuiles
 * de 16 px) est adaptée à la taille de tuile du pack d'art.
 */
export function integerZoom(width: number, height: number, tileSize = 16): number {
  // Autres tailles : au moins 20×11 tuiles visibles, soit une pièce entière à l'écran.
  if (tileSize !== 16) return Math.max(1, Math.floor(Math.min(width / (tileSize * 20), height / (tileSize * 11))));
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
