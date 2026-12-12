/**
 * Entrées tactiles (joystick et bouton d'action) écrites par l'UI React et lues à chaque
 * frame par la scène World. État volontairement non réactif : aucune re-rendu React.
 */
export const touchInput = {
  /** Direction du joystick, composantes dans [-1, 1], norme ≤ 1. */
  x: 0,
  y: 0,
  /** Demande d'interaction, consommée par la scène. */
  interact: false,
};

export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (new URLSearchParams(window.location.search).has('touch')) return true;
  return window.matchMedia?.('(pointer: coarse)').matches ?? false;
}
