/**
 * Kit artiste : planches agrandies et annotées pour remplacer l'art généré par de l'art fait main.
 * Écrit dans docs/art-kit/ (voir docs/art-kit.md). Régénéré par `pnpm art:generate`.
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { Canvas, drawNumber, upscale } from './painter';
import type { TileDef } from './tileset';

const GRID = '#ff3d7f';
const LABEL_BG = '#1f1a2e';
const LABEL = '#ffffff';

function grid(c: Canvas, cellW: number, cellH: number, color: string): void {
  for (let x = 0; x < c.width; x += cellW) c.vline(x, 0, c.height, color, 200);
  for (let y = 0; y < c.height; y += cellH) c.hline(0, y, c.width, color, 200);
  c.vline(c.width - 1, 0, c.height, color, 200).hline(0, c.height - 1, c.width, color, 200);
}

/** Planche du tileset ×4 : grille et index de chaque tuile (coin haut-gauche). */
export function tilesetGuide(tileset: Canvas, tile: number, columns: number, count: number, factor = 4): Canvas {
  const big = upscale(tileset, factor);
  const cell = tile * factor;
  grid(big, cell, cell, GRID);
  for (let i = 0; i < count; i++) {
    const x = (i % columns) * cell + 1;
    const y = Math.floor(i / columns) * cell + 1;
    const w = String(i).length * 4 + 1;
    big.rect(x, y, w, 7, LABEL_BG, 210);
    drawNumber(big, x + 1, y + 1, i, LABEL);
  }
  return big;
}

/** Gabarit personnage ×6 : grille des 16 frames, numéros de ligne (direction) et de colonne (pas). */
export function characterTemplate(sheet: Canvas, frameW: number, frameH: number, factor = 6): Canvas {
  const margin = 12;
  const big = upscale(sheet, factor);
  const out = new Canvas(big.width + margin, big.height + margin);
  out.rect(0, 0, out.width, out.height, '#2a243b');
  out.blit(big, 0, 0, big.width, big.height, margin, margin);
  // damier discret derrière la transparence
  for (let y = 0; y < big.height; y++)
    for (let x = 0; x < big.width; x++)
      if (big.data[(y * big.width + x) * 4 + 3] === 0) out.px(margin + x, margin + y, ((x >> 3) + (y >> 3)) % 2 ? '#3a3352' : '#332d48');
  out.cell(margin, margin, big.width, big.height);
  grid(out, frameW * factor, frameH * factor, GRID);
  out.reset();
  for (let k = 0; k < 4; k++) {
    drawNumber(out, margin + k * frameW * factor + (frameW * factor) / 2 - 2, 3, k, LABEL);
    drawNumber(out, 4, margin + k * frameH * factor + (frameH * factor) / 2 - 3, k, LABEL);
  }
  return out;
}

/** Index lisible des tuiles (Markdown). */
export function tileIndexMarkdown(defs: TileDef[], columns: number): string {
  const lines = [
    '# Index des tuiles — `academie.png`',
    '',
    'Généré par `pnpm art:generate` (ne pas éditer à la main). Ligne/colonne comptées depuis 0, tuiles de 16×16 px.',
    '',
    '| Index | Ligne | Col. | Nom | Collision | Animation |',
    '| ---: | ---: | ---: | --- | :---: | --- |',
  ];
  defs.forEach((d, i) => {
    const anim = d.animation ? `${d.animation.frames.length} frames × ${d.animation.ms} ms` : d.name.includes('~') ? '_frame_' : '';
    lines.push(`| ${i} | ${Math.floor(i / columns)} | ${i % columns} | \`${d.name}\` | ${d.collides ? 'oui' : ''} | ${anim} |`);
  });
  return lines.join('\n') + '\n';
}

export function writeText(file: string, text: string): void {
  writeFileSync(path.resolve(file), text);
}
