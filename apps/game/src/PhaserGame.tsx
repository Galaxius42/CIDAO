import { useLayoutEffect, useRef } from 'react';
import type Phaser from 'phaser';
import { startGame } from './game/main';

/**
 * Hôte React du jeu Phaser (adapté de phaserjs/template-react-ts).
 * Le jeu est créé une seule fois et détruit au démontage.
 */
export function PhaserGame() {
  const game = useRef<Phaser.Game | null>(null);

  useLayoutEffect(() => {
    if (game.current === null) game.current = startGame('game-container');
    return () => {
      game.current?.destroy(true);
      game.current = null;
    };
  }, []);

  return <div id="game-container" className="game-container" aria-label="Monde du jeu ELEMENTA" />;
}
