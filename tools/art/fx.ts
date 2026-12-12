/** Textures d'effets et d'UI du moteur (particules, particules subatomiques, marqueurs). */
import { Canvas } from './painter';

export function softDot(size = 32): Canvas {
  const c = new Canvas(size, size);
  const r = size / 2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - r, y + 0.5 - r) / r;
      if (d < 1) c.px(x, y, '#ffffff', Math.round(255 * Math.pow(1 - d, 2)));
    }
  return c;
}

export function sparkle(): Canvas {
  const c = new Canvas(7, 7);
  c.px(3, 0, '#ffffff', 160).px(3, 6, '#ffffff', 160).px(0, 3, '#ffffff', 160).px(6, 3, '#ffffff', 160);
  c.rect(3, 1, 1, 5, '#ffffff').rect(1, 3, 5, 1, '#ffffff');
  return c;
}

export function pixel(): Canvas {
  return new Canvas(2, 2).rect(0, 0, 2, 2, '#ffffff');
}

function ball(color: string, shade: string, light: string, label?: 'plus' | 'minus'): Canvas {
  const c = new Canvas(14, 14);
  c.circle(7, 7, 6, shade);
  c.circle(6.5, 6.5, 5.2, color);
  c.circle(5, 4.8, 2, light);
  c.px(4, 4, '#ffffff');
  if (label === 'plus') c.rect(6, 4, 2, 6, '#ffffff').rect(4, 6, 6, 2, '#ffffff');
  if (label === 'minus') c.rect(4, 6, 6, 2, '#ffffff');
  c.outline('#1f1a2e');
  return c;
}

export const proton = () => ball('#ef4a5c', '#a3243a', '#ff8f9c', 'plus');
export const neutron = () => ball('#9aa4b8', '#5d6578', '#d5dbe6');
export const electron = () => {
  const c = new Canvas(10, 10);
  c.circle(5, 5, 4, '#1b6fd8').circle(4.6, 4.6, 3.3, '#4ea8ff').circle(3.8, 3.6, 1.2, '#cfe8ff');
  c.rect(3, 4, 4, 2, '#ffffff');
  c.outline('#0e1630');
  return c;
};

/** Marqueur de quête flottant (losange doré « ! »). */
export function questMarker(): Canvas {
  const c = new Canvas(11, 15);
  for (let y = 0; y < 11; y++) {
    const w = 5 - Math.abs(5 - y);
    c.hline(5 - w, y, w * 2 + 1, y < 5 ? '#ffe27a' : '#f2b92f');
  }
  c.rect(5, 2, 1, 4, '#5a3a0a').px(5, 7, '#5a3a0a');
  c.rect(4, 12, 3, 2, '#000000', 60);
  c.outline('#3a2508', 11, 11);
  return c;
}

/** Bulle « interagir » au-dessus des PNJ. */
export function talkBubble(): Canvas {
  const c = new Canvas(13, 11);
  c.rect(1, 0, 11, 7, '#ffffff').rect(0, 1, 13, 5, '#ffffff');
  c.px(4, 7, '#ffffff').px(5, 7, '#ffffff').px(4, 8, '#ffffff');
  c.px(3, 3, '#3a3350').px(6, 3, '#3a3350').px(9, 3, '#3a3350');
  c.outline('#1f1a2e');
  return c;
}
