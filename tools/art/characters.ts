/**
 * Feuilles de sprites des personnages (art original généré).
 * Format : frames de 16×24, 4 colonnes (cycle de marche) × 4 lignes (bas, gauche, droite, haut).
 */
import { Canvas, mix } from './painter';

export const FRAME_W = 16;
export const FRAME_H = 24;
export const DIRECTIONS = ['down', 'left', 'right', 'up'] as const;

export interface Look {
  skin: string;
  hair: string;
  hairStyle: 'short' | 'bun' | 'curly' | 'long';
  top: string;
  accent: string;
  pants: string;
  shoes: string;
  coat?: string;
  glasses?: boolean;
}

const OUTLINE = '#1f1a2e';
const EYE = '#231c35';

function drawHuman(c: Canvas, look: Look, dir: (typeof DIRECTIONS)[number], f: number) {
  const step = f === 1 ? -1 : f === 3 ? 1 : 0;
  const bob = f % 2 === 1 ? 1 : 0;
  const skinShade = mix(look.skin, '#7a3b2e', 0.3);
  const hairShade = mix(look.hair, '#000000', 0.3);
  const hairLight = mix(look.hair, '#ffffff', 0.25);
  const topShade = mix(look.top, '#000000', 0.25);
  const pantsShade = mix(look.pants, '#000000', 0.3);
  const coat = look.coat;
  const coatShade = coat ? mix(coat, '#5a6a8a', 0.3) : '';
  const y0 = bob;

  if (dir === 'down' || dir === 'up') {
    // jambes
    const lLeg = step < 0 ? 1 : 0;
    const rLeg = step > 0 ? 1 : 0;
    c.rect(5, 18 + y0, 2, 3 - lLeg, look.pants).rect(9, 18 + y0, 2, 3 - rLeg, look.pants);
    c.vline(6, 18 + y0, 3 - lLeg, pantsShade).vline(10, 18 + y0, 3 - rLeg, pantsShade);
    c.rect(5, 21 + y0 - lLeg, 2, 2, look.shoes).rect(9, 21 + y0 - rLeg, 2, 2, look.shoes);
    // torse
    const body = coat ?? look.top;
    const bodyShade = coat ? coatShade : topShade;
    c.rect(4, 12 + y0, 8, 7, body);
    c.vline(11, 12 + y0, 7, bodyShade);
    if (coat && dir === 'down') {
      c.rect(7, 12 + y0, 2, 5, look.top);
      c.rect(4, 18 + y0, 3, 2, coat).rect(9, 18 + y0, 3, 2, coat);
    }
    if (dir === 'down') {
      c.rect(6, 12 + y0, 4, 1, look.accent).px(7, 13 + y0, look.accent).px(8, 13 + y0, look.accent);
    } else {
      c.rect(5, 12 + y0, 6, 1, look.accent);
    }
    // bras (balancement)
    const lArm = step < 0 ? 1 : step > 0 ? -1 : 0;
    c.rect(3, 12 + y0, 1, 5 + lArm, body).rect(12, 12 + y0, 1, 5 - lArm, bodyShade);
    c.px(3, 17 + y0 + lArm, look.skin).px(12, 17 + y0 - lArm, skinShade);
    // tête
    c.rect(4, 3 + y0, 8, 9, look.skin);
    c.vline(11, 4 + y0, 7, skinShade);
    if (dir === 'down') {
      c.rect(5, 8 + y0, 1, 2, EYE).rect(10, 8 + y0, 1, 2, EYE);
      c.px(5, 8 + y0, '#ffffff', 120).px(10, 8 + y0, '#ffffff', 120);
      c.px(4, 10 + y0, '#f19a9a', 140).px(11, 10 + y0, '#f19a9a', 140);
      c.px(7, 11 + y0, skinShade).px(8, 11 + y0, skinShade);
      if (look.glasses) {
        c.rect(4, 7 + y0, 3, 3, '#e8e2ff', 70).rect(9, 7 + y0, 3, 3, '#e8e2ff', 70);
        c.hline(4, 7 + y0, 3, '#3a3350').hline(9, 7 + y0, 3, '#3a3350').hline(7, 8 + y0, 2, '#3a3350');
      }
    }
    // cheveux
    c.rect(3, 2 + y0, 10, 4, look.hair).rect(4, 1 + y0, 8, 1, look.hair);
    c.hline(5, 1 + y0, 4, hairLight);
    if (dir === 'down') {
      c.rect(3, 6 + y0, 1, 3, look.hair).rect(12, 6 + y0, 1, 3, hairShade);
      c.px(6, 6 + y0, look.hair).px(9, 6 + y0, look.hair).px(7, 6 + y0, hairShade);
    } else {
      c.rect(3, 6 + y0, 10, 5, look.hair).hline(4, 10 + y0, 8, hairShade);
    }
    if (look.hairStyle === 'long') c.rect(3, 6 + y0, 1, 8, look.hair).rect(12, 6 + y0, 1, 8, hairShade);
    if (look.hairStyle === 'bun') c.circle(8, 1 + y0, 2.2, look.hair).px(7, 0 + y0, hairLight);
    if (look.hairStyle === 'curly') {
      for (const [x, y] of [[3, 2], [12, 2], [2, 4], [13, 4], [5, 0], [10, 0], [8, 0]] as const) c.px(x, y + y0, look.hair);
      c.px(4, 3 + y0, hairLight).px(9, 2 + y0, hairLight);
    }
  } else {
    // profil gauche (la droite est un miroir)
    const front = step;
    c.rect(6 + Math.min(0, front), 18 + y0, 2, 3, look.pants).rect(8 + Math.max(0, front), 18 + y0, 2, 3, pantsShade);
    c.rect(5 + Math.min(0, front), 21 + y0, 3, 2, look.shoes).rect(8 + Math.max(0, front), 21 + y0, 2, 2, mix(look.shoes, '#000', 0.3));
    const body = coat ?? look.top;
    c.rect(5, 12 + y0, 6, 7, body);
    c.vline(10, 12 + y0, 7, coat ? coatShade : topShade);
    if (coat) c.rect(5, 18 + y0, 5, 2, coat);
    c.rect(5, 12 + y0, 3, 1, look.accent);
    // bras visible
    const arm = f === 1 ? -1 : f === 3 ? 1 : 0;
    c.rect(7 + arm, 13 + y0, 2, 4, coat ? coatShade : topShade).px(7 + arm, 17 + y0, look.skin);
    // tête
    c.rect(4, 3 + y0, 8, 9, look.skin);
    c.px(3, 8 + y0, look.skin);
    c.rect(5, 8 + y0, 1, 2, EYE).px(4, 10 + y0, '#f19a9a', 140);
    if (look.glasses) c.rect(4, 7 + y0, 3, 3, '#e8e2ff', 70).hline(4, 7 + y0, 3, '#3a3350').hline(7, 8 + y0, 5, '#3a3350');
    c.rect(4, 1 + y0, 8, 5, look.hair).rect(3, 2 + y0, 2, 3, look.hair);
    c.rect(8, 5 + y0, 4, 6, look.hair).vline(11, 4 + y0, 7, hairShade);
    c.px(9, 7 + y0, look.skin).px(8, 8 + y0, look.skin);
    c.hline(5, 1 + y0, 4, hairLight);
    if (look.hairStyle === 'long') c.rect(9, 6 + y0, 3, 8, look.hair);
    if (look.hairStyle === 'bun') c.circle(11, 2 + y0, 2.2, look.hair);
    if (look.hairStyle === 'curly') c.px(12, 3 + y0, look.hair).px(12, 6 + y0, look.hair).px(4, 0 + y0, look.hair).px(8, 0 + y0, look.hair);
  }
}

export function humanSheet(look: Look): Canvas {
  const sheet = new Canvas(FRAME_W * 4, FRAME_H * 4);
  DIRECTIONS.forEach((dir, row) => {
    for (let f = 0; f < 4; f++) {
      if (dir === 'right') continue;
      sheet.cell(f * FRAME_W, row * FRAME_H, FRAME_W, FRAME_H);
      drawHuman(sheet, look, dir, f);
      sheet.outline(OUTLINE);
    }
  });
  sheet.reset();
  // droite = miroir de gauche
  for (let f = 0; f < 4; f++) sheet.blit(sheet, f * FRAME_W, FRAME_H, FRAME_W, FRAME_H, f * FRAME_W, FRAME_H * 2, true);
  return sheet;
}

/** Bécher : robot-fiole en lévitation. */
export function robotSheet(): Canvas {
  const sheet = new Canvas(FRAME_W * 4, FRAME_H * 4);
  const metal = '#8b95a7';
  const metalDark = '#5d6578';
  const metalLight = '#c5ccd8';
  DIRECTIONS.forEach((dir, row) => {
    for (let f = 0; f < 4; f++) {
      sheet.cell(f * FRAME_W, row * FRAME_H, FRAME_W, FRAME_H);
      const y0 = [0, -1, -2, -1][f]!;
      // propulseur
      sheet.rect(6, 19 + y0, 4, 2, metalDark).rect(7, 21 + y0, 2, 1, '#4ee8ff');
      // corps
      sheet.rect(4, 12 + y0, 8, 7, metal).vline(11, 12 + y0, 7, metalDark).vline(4, 12 + y0, 7, metalLight);
      sheet.rect(6, 14 + y0, 4, 3, '#1d2a3a').px(7, 15 + y0, '#4ee8ff').px(8, 15 + y0, '#9cff6b');
      // bras
      const side = dir === 'left' || dir === 'right';
      if (!side) sheet.rect(2, 13 + y0, 2, 4, metalDark).rect(12, 13 + y0, 2, 4, metalDark).px(2, 17 + y0, metalLight).px(13, 17 + y0, metalLight);
      else sheet.rect(7, 13 + y0, 3, 2, metalDark).px(5, 14 + y0, metalLight);
      // tête-fiole
      sheet.rect(6, 1 + y0, 4, 3, '#d6f3ff', 220).hline(5, 1 + y0, 6, metalLight);
      sheet.circle(8, 8 + y0, 4.6, '#d6f3ff', 230);
      sheet.ellipse(8, 9.5 + y0, 4, 2.6, '#4ee8ff');
      sheet.px(6, 9 + y0, '#ffffff').px(9, 10 + y0, '#b8f7ff');
      sheet.px(10, 6 + y0, '#ffffff').px(5, 6 + y0, '#ffffff', 160);
      if (dir === 'down') sheet.rect(6, 7 + y0, 1, 2, '#1d2a3a').rect(9, 7 + y0, 1, 2, '#1d2a3a');
      if (dir === 'left') sheet.rect(5, 7 + y0, 1, 2, '#1d2a3a');
      if (dir === 'right') sheet.rect(10, 7 + y0, 1, 2, '#1d2a3a');
      sheet.rect(5, 12 + y0, 6, 1, metalDark);
      sheet.outline(OUTLINE);
    }
  });
  sheet.reset();
  return sheet;
}

export const LOOKS: Record<string, Look> = {
  player: {
    skin: '#f2c6a0',
    hair: '#4a3020',
    hairStyle: 'short',
    top: '#3a4f9a',
    accent: '#f08a3c',
    pants: '#2b2f45',
    shoes: '#5a3826',
  },
  'npc-ionis': {
    skin: '#e8b996',
    hair: '#d8d6e6',
    hairStyle: 'bun',
    top: '#6d4bb8',
    accent: '#c4b5fd',
    pants: '#3a2f5a',
    shoes: '#2e2a3a',
    coat: '#f4f4fb',
    glasses: true,
  },
  'npc-leo': {
    skin: '#a8714f',
    hair: '#1f1a1a',
    hairStyle: 'curly',
    top: '#2f9a6b',
    accent: '#f4d35e',
    pants: '#4a4f6a',
    shoes: '#e8e2d6',
    glasses: true,
  },
};

/**
 * Tenues des camarades en mode classe (`classmate-0` … `classmate-5`) : variété de peaux,
 * coiffures et couleurs, attribuées à tour de rôle par la salle (LIVE.looks).
 */
export const CLASSMATE_LOOKS: Look[] = [
  { skin: '#f2c6a0', hair: '#c9772f', hairStyle: 'long', top: '#c2415d', accent: '#ffd166', pants: '#2b2f45', shoes: '#3a2a22' },
  { skin: '#8d5a3b', hair: '#1c1616', hairStyle: 'curly', top: '#2a9d8f', accent: '#e9f5db', pants: '#3d405b', shoes: '#f1f1f1' },
  { skin: '#e9b48a', hair: '#2d2a4a', hairStyle: 'bun', top: '#f4a261', accent: '#264653', pants: '#4a4e69', shoes: '#22223b' },
  { skin: '#c68b62', hair: '#5b3a29', hairStyle: 'short', top: '#6a4c93', accent: '#8ac926', pants: '#1d3557', shoes: '#6b4226' },
  { skin: '#5e3a24', hair: '#0f0d0d', hairStyle: 'short', top: '#e9c46a', accent: '#e76f51', pants: '#2f3e46', shoes: '#d9d9d9', glasses: true },
  { skin: '#f6d2b8', hair: '#e8d27a', hairStyle: 'long', top: '#4d908e', accent: '#f9c74f', pants: '#577590', shoes: '#3c2f2f' },
];
