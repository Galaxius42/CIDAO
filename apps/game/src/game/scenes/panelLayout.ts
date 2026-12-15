/**
 * Découpage de l'écran des mini-jeux : le panneau React (`.atom-panel` dans styles.css)
 * est à droite sur grand écran et sur téléphone en paysage, en bas sur téléphone en portrait.
 * Les scènes Phaser dessinent dans la zone restante.
 */
export const PANEL_WIDTH = 420;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function panelRect(width: number, height: number): Rect {
  if (width > 900) return { x: width - PANEL_WIDTH, y: 0, w: PANEL_WIDTH, h: height };
  if (width > height) {
    const w = width * 0.52;
    return { x: width - w, y: 0, w, h: height };
  }
  const h = height * 0.58;
  return { x: 0, y: height - h, w: width, h };
}

/** Zone libre pour la scène (à gauche ou au-dessus du panneau). */
export function stageRect(width: number, height: number): Rect {
  const p = panelRect(width, height);
  return p.y > 0 ? { x: 0, y: 0, w: width, h: p.y } : { x: 0, y: 0, w: p.x, h: height };
}
