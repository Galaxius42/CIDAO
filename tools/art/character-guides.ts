/**
 * Gabarits des feuilles de personnage (docs/art-kit/personnages/) : le cadre précis pour dessiner
 * ou générer un personnage importable depuis le studio.
 *
 *   pnpm art:guides
 *
 * Deux sortes d'images :
 *  - « calque-* » : à la TAILLE EXACTE de la feuille, fond transparent. À poser en calque de
 *    référence (Aseprite, LibreSprite, Krita…) au-dessus du dessin, puis à masquer avant l'export.
 *    Frames utilisées par le jeu en vert, lignes ignorées grisées, repères dans chaque frame utile.
 *  - « exemple-* » et « cadre-* » : planches annotées (lignes nommées, numéros de colonnes, repères
 *    d'une frame agrandie) avec un vrai personnage LPC du dépôt.
 *
 * Les dispositions viennent de packages/core/src/appearance.ts (le code qui lit les feuilles à
 * l'import) : gabarit et moteur ne peuvent pas diverger. Seuls des traits et du texte sont dessinés
 * (aucun personnage n'est créé ici : les exemples sont des feuilles d'artistes existantes).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { chromium } from '@playwright/test';
import { appearanceAsset, detectSheet, faceCrop, type SheetLayout } from '@elementa/core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'docs/art-kit/personnages');

/** Toutes les lignes d'une feuille ULPC « universelle » (ordre du générateur). */
const ULPC_ROWS: [string, number, number][] = [
  // nom, première ligne, nombre de lignes (4 = haut, gauche, bas, droite)
  ['incantation', 0, 4],
  ['estoc', 4, 4],
  ['marche', 8, 4],
  ['taille', 12, 4],
  ['tir', 16, 4],
  ['blessé', 20, 1],
  ['escalade', 21, 1],
  ['attente', 22, 4],
  ['saut', 26, 4],
  ['assis', 30, 4],
  ['émotion', 34, 4],
  ['course', 38, 4],
  ['garde', 42, 4],
  ['revers', 46, 4],
  ['demi-taille', 50, 4],
];
const LPC_ROWS: [string, number, number][] = [
  ['marche', 0, 4],
  ['attente', 4, 4],
  ['émotion', 8, 4],
  ['assis', 12, 4],
];
const DIRS4 = ['haut', 'gauche', 'bas', 'droite'];

const layout = (w: number, h: number): SheetLayout => {
  const l = detectSheet(w, h);
  if ('error' in l) throw new Error(l.error);
  return l;
};

interface Spec {
  key: string;
  title: string;
  layout: SheetLayout;
  width: number;
  height: number;
  /** Nom de chaque ligne de frames. */
  rowNames: string[];
  /** Frames lues par le moteur, avec le nom de l'animation. */
  used: Map<number, string>;
  frameW: number;
  frameH: number;
  anchor: { x: number; y: number };
  visibleHeight: number;
  body: { x: number; y: number; w: number; h: number };
  face: { x: number; y: number; w: number; h: number };
  example: string;
}

function spec(key: string, title: string, w: number, h: number, rows: [string, number, number][] | string[], example: string): Spec {
  const l = layout(w, h);
  const a = appearanceAsset({ id: 'gabarit', description: '', layout: l, file: '', source: 'gabarit', scale: 1 });
  const used = new Map<number, string>();
  for (const [name, anim] of Object.entries(a.animations)) for (const f of anim.frames) if (!used.has(f) || name.startsWith('stand')) used.set(f, name);
  const nRows = h / a.frame.height;
  const rowNames: string[] = Array.from({ length: nRows }, (_, r) => `ligne ${r}`);
  if (typeof rows[0] === 'string') (rows as string[]).forEach((n, r) => (rowNames[r] = n));
  else for (const [name, first, n] of rows as [string, number, number][]) for (let d = 0; d < n; d++) rowNames[first + d] = n === 4 ? `${name} · ${DIRS4[d]}` : name;
  return { key, title, layout: l, width: w, height: h, rowNames, used, frameW: a.frame.width, frameH: a.frame.height, anchor: a.anchor, visibleHeight: a.visibleHeight!, body: a.body, face: faceCrop(l), example };
}

/** Exemple ULPC : feuille LPC du dépôt recopiée sur les lignes ULPC (marche, attente, émotion, assis). */
function ulpcExample(): string {
  const src = PNG.sync.read(readFileSync(path.join(ROOT, 'content/art/lpc/characters/npc-leo.png')));
  const out = new PNG({ width: 13 * 64, height: 54 * 64 });
  for (let d = 0; d < 4; d++)
    for (const [from, to] of [[d, 8 + d], [4 + d, 22 + d], [8 + d, 34 + d], [12 + d, 30 + d]] as const) PNG.bitblt(src, out, 0, from * 64, 9 * 64, 64, 0, to * 64);
  return `data:image/png;base64,${PNG.sync.write(out).toString('base64')}`;
}
const fileUrl = (rel: string) => `data:image/png;base64,${readFileSync(path.join(ROOT, rel)).toString('base64')}`;

const SPECS: Spec[] = [
  spec('ulpc', 'Générateur ULPC — export « universel »', 832, 3456, ULPC_ROWS, ulpcExample()),
  spec('lpc', 'Feuille LPC ELEMENTA', 576, 1024, LPC_ROWS, fileUrl('content/art/lpc/characters/npc-leo.png')),
  spec('classique', 'Feuille classique 16 × 24', 64, 96, ['marche · bas', 'marche · gauche', 'marche · droite', 'marche · haut'], fileUrl('apps/game/public/assets/sprites/npc-leo.png')),
];

/* ------------------------- dessin (dans le navigateur) ------------------------- */

/** Code exécuté dans la page : dessine sur un canvas et renvoie un PNG en data URL. */
const DRAW = String.raw`
const C = { used: '#22c55e', grid: '#ff3d7f', dim: 'rgba(20,16,32,0.55)', anchor: '#ef4444', head: '#f59e0b', body: '#22d3ee', face: '#60a5fa', text: '#f8f7ff', bg: '#1f1a2e' };
const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = src; });
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g]; }
function line(g, x1, y1, x2, y2, color, width = 1, dash = []) { g.save(); g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.restore(); }
function box(g, x, y, w, h, color, width = 1, dash = []) { g.save(); g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash); g.strokeRect(x, y, w, h); g.restore(); }
function px(g, x, y, color) { g.fillStyle = color; g.fillRect(x, y, 1, 1); }

/** Repères d'une frame à l'échelle 1 (pixels pleins, pas d'anticrénelage). */
function marks(g, ox, oy, s) {
  const { anchor, visibleHeight, body, face, frameW } = s;
  const ax = ox + Math.floor(anchor.x), ay = oy + Math.floor(anchor.y);
  for (let x = ox; x < ox + frameW; x += 2) { px(g, x, ay, C.anchor); px(g, x, Math.round(ay - visibleHeight), C.head); }
  for (let d = -2; d <= 2; d++) { px(g, ax + d, ay, C.anchor); px(g, ax, ay + d, C.anchor); }
  const bx = ax + body.x, by = ay + body.y;
  for (let x = bx; x < bx + body.w; x++) { px(g, x, by, C.body); px(g, x, by + body.h - 1, C.body); }
  for (let y = by; y < by + body.h; y++) { px(g, bx, y, C.body); px(g, bx + body.w - 1, y, C.body); }
}

/** Calque de référence à la taille exacte de la feuille. */
async function guideLayer(s) {
  const [c, g] = canvas(s.width, s.height);
  const cols = s.width / s.frameW, rows = s.height / s.frameH;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const i = r * cols + k, x = k * s.frameW, y = r * s.frameH;
    if (s.used[i]) { g.fillStyle = 'rgba(34,197,94,0.10)'; g.fillRect(x, y, s.frameW, s.frameH); marks(g, x, y, s); }
    else { g.fillStyle = 'rgba(120,120,140,0.28)'; g.fillRect(x, y, s.frameW, s.frameH); }
  }
  g.fillStyle = C.grid;
  for (let x = 0; x <= s.width; x += s.frameW) g.fillRect(Math.min(x, s.width - 1), 0, 1, s.height);
  for (let y = 0; y <= s.height; y += s.frameH) g.fillRect(0, Math.min(y, s.height - 1), s.width, 1);
  return c.toDataURL('image/png');
}

/** Planche annotée : feuille d'exemple, lignes nommées, colonnes numérotées, frames lues en vert. */
async function sheetPlate(s) {
  const img = await load(s.example);
  const k = s.width >= 800 ? 1 : s.width >= 500 ? 1.25 : 6;
  const left = 230, top = 86, fw = s.frameW * k, fh = s.frameH * k;
  const cols = s.width / s.frameW, rows = s.height / s.frameH;
  const [c, g] = canvas(left + s.width * k + 24, top + s.height * k + 24);
  g.fillStyle = '#2a243b'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = C.text; g.font = '600 22px Inter, Arial, sans-serif'; g.fillText(s.title + '  —  ' + s.width + ' × ' + s.height + ' px', 16, 32);
  g.font = '14px Inter, Arial, sans-serif'; g.fillStyle = '#c9c2e8';
  g.fillText('Frames de ' + s.frameW + ' × ' + s.frameH + ' px. Vert : lu par le jeu (numéro de frame affiché). Grisé : ignoré (peut rester vide).', 16, 56);
  for (let y = 0; y < s.height * k; y += 16) for (let x = 0; x < s.width * k; x += 16) { g.fillStyle = ((x + y) / 16) % 2 ? '#3a3352' : '#332d48'; g.fillRect(left + x, top + y, 16, 16); }
  g.drawImage(img, left, top, s.width * k, s.height * k);
  g.font = '12px Inter, Arial, sans-serif';
  for (let kx = 0; kx < cols; kx++) { g.fillStyle = C.text; g.fillText(String(kx), left + kx * fw + fw / 2 - 4, top - 8); }
  for (let r = 0; r < rows; r++) {
    const usedRow = Array.from({ length: cols }, (_, kx) => s.used[r * cols + kx]).some(Boolean);
    g.fillStyle = usedRow ? C.text : '#8a83a8'; g.font = (usedRow ? '600 ' : '') + '13px Inter, Arial, sans-serif';
    g.fillText(r + ' · ' + s.rowNames[r], 12, top + r * fh + fh / 2 + 4);
    for (let kx = 0; kx < cols; kx++) {
      const i = r * cols + kx, x = left + kx * fw, y = top + r * fh;
      if (s.used[i]) { box(g, x + 1, y + 1, fw - 2, fh - 2, C.used, 2); g.fillStyle = 'rgba(15,40,25,0.85)'; g.fillRect(x + 2, y + 2, 26, 14); g.fillStyle = '#bbf7d0'; g.font = '11px Inter, Arial, sans-serif'; g.fillText(String(i), x + 4, y + 13); }
      else { g.fillStyle = C.dim; g.fillRect(x, y, fw, fh); }
    }
  }
  for (let x = 0; x <= cols; x++) line(g, left + x * fw, top, left + x * fw, top + s.height * k, 'rgba(255,61,127,0.5)');
  for (let y = 0; y <= rows; y++) line(g, left, top + y * fh, left + s.width * k, top + y * fh, 'rgba(255,61,127,0.5)');
  return c.toDataURL('image/png');
}

/** Une frame agrandie : ancre, hauteur visible, boîte de collision, zone du portrait. */
async function framePlate(s, standFrame) {
  const img = await load(s.example);
  const k = s.frameW === 64 ? 8 : 20, fw = s.frameW * k, fh = s.frameH * k;
  const left = 40, top = 70, legend = 430;
  const [c, g] = canvas(left + fw + legend, Math.max(top + fh + 40, 560));
  g.fillStyle = '#2a243b'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = C.text; g.font = '600 22px Inter, Arial, sans-serif'; g.fillText('Cadre d\'une frame ' + s.frameW + ' × ' + s.frameH + ' px (agrandie ×' + k + ')', left, 36);
  for (let y = 0; y < fh; y += k * 2) for (let x = 0; x < fw; x += k * 2) { g.fillStyle = ((x + y) / (k * 2)) % 2 ? '#3a3352' : '#332d48'; g.fillRect(left + x, top + y, k * 2, k * 2); }
  const cols = s.width / s.frameW, sx = (standFrame % cols) * s.frameW, sy = Math.floor(standFrame / cols) * s.frameH;
  g.drawImage(img, sx, sy, s.frameW, s.frameH, left, top, fw, fh);
  for (let x = 0; x <= s.frameW; x += s.frameW === 64 ? 8 : 4) line(g, left + x * k, top, left + x * k, top + fh, 'rgba(255,255,255,0.10)');
  for (let y = 0; y <= s.frameH; y += s.frameW === 64 ? 8 : 4) line(g, left, top + y * k, left + fw, top + y * k, 'rgba(255,255,255,0.10)');
  box(g, left, top, fw, fh, C.grid, 2);
  const ax = left + s.anchor.x * k, ay = top + s.anchor.y * k, hy = ay - s.visibleHeight * k;
  line(g, left, ay, left + fw, ay, C.anchor, 2);
  line(g, left, hy, left + fw, hy, C.head, 2, [8, 6]);
  line(g, ax, top, ax, top + fh, 'rgba(239,68,68,0.45)', 1, [4, 6]);
  g.fillStyle = C.anchor; g.beginPath(); g.arc(ax, ay, 7, 0, Math.PI * 2); g.fill();
  box(g, ax + s.body.x * k, ay + s.body.y * k, s.body.w * k, s.body.h * k, C.body, 3);
  if (s.face.w === 32) box(g, left + s.face.x * k, top + (s.face.y % s.frameH) * k, s.face.w * k, s.face.h * k, C.face, 3, [10, 6]);
  const lx = left + fw + 30;
  const items = [
    [C.anchor, 'Ancre (pieds) : x ' + s.anchor.x + ', y ' + s.anchor.y, 'Point posé au sol, tri en profondeur, ombre.', 'Les pieds touchent cette ligne, centrés.'],
    [C.head, 'Haut de la tête : ' + s.visibleHeight + ' px au-dessus', 'Place la bulle, le marqueur de quête.', 'Rester sous cette ligne (sauf cheveux, chapeau).'],
    [C.body, 'Collision : ' + s.body.w + ' × ' + s.body.h + ' px aux pieds', 'Boîte qui bloque (relative à l\'ancre).', ''],
  ];
  if (s.face.w === 32) items.push([C.face, 'Portrait par défaut : x ' + s.face.x + ', y ' + (s.face.y % s.frameH) + ', 32 × 32', 'Découpé dans cette frame si aucun', 'portrait n\'est fourni.']);
  items.push([C.grid, 'Bord de la frame : ' + s.frameW + ' × ' + s.frameH + ' px', 'Rien ne doit déborder sur la voisine.', 'Fond transparent.']);
  let y = top + 10;
  for (const [color, a, b, d] of items) {
    g.fillStyle = color; g.fillRect(lx, y - 12, 18, 18);
    g.fillStyle = C.text; g.font = '600 16px Inter, Arial, sans-serif'; g.fillText(a, lx + 28, y + 2);
    g.fillStyle = '#c9c2e8'; g.font = '14px Inter, Arial, sans-serif'; g.fillText(b, lx + 28, y + 22); if (d) g.fillText(d, lx + 28, y + 40);
    y += 78;
  }
  return c.toDataURL('image/png');
}
`;

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<html><body></body></html>');
  await page.addScriptTag({ content: DRAW });
  const save = (name: string, dataUrl: string) => {
    writeFileSync(path.join(OUT, name), Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
    console.log(`  ${path.relative(ROOT, path.join(OUT, name))}`);
  };
  for (const s of SPECS) {
    const data = { ...s, used: Object.fromEntries(s.used), layout: undefined };
    const stand = Number([...s.used].find(([, n]) => n === 'stand-down')![0]);
    const [layer, plate, frame] = await page.evaluate(
      async ([d, st]) => {
        const w = window as unknown as Record<string, (...a: unknown[]) => Promise<string>>;
        return [await w.guideLayer!(d), await w.sheetPlate!(d), await w.framePlate!(d, st)];
      },
      [data, stand] as const,
    );
    save(`calque-${s.key}-${s.width}x${s.height}.png`, layer);
    save(`exemple-${s.key}.png`, plate);
    if (s.key !== 'lpc') save(`cadre-frame-${s.frameW}x${s.frameH}.png`, frame);
  }
  await browser.close();
  console.log(`✔ gabarits des personnages → ${path.relative(ROOT, OUT)}`);
}

await main();
