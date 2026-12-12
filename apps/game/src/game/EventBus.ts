import Phaser from 'phaser';

/** Bus d'événements Phaser ↔ React (motif du template officiel phaserjs/template-react-ts). */
export const EventBus = new Phaser.Events.EventEmitter();

export const GameEvents = {
  SCENE_READY: 'scene-ready',
} as const;
