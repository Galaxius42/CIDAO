/**
 * Import d'une apparence de personnage depuis le studio : reconnaissance du format de la feuille
 * (générateur ULPC, feuille LPC d'ELEMENTA, feuille classique 16×24), construction des entrées des
 * registres graphiques (`artpack.json`) et zone du visage pour un portrait par défaut.
 *
 * Pur (aucune dépendance à Node ni au navigateur) : utilisé par le serveur et par le studio.
 */
import { REDISTRIBUTABLE_LICENSES, type ArtLicense, type ArtSource, type CharacterAsset } from './art';

export type SheetFormat = 'ulpc' | 'lpc' | 'classic';

/** Format reconnu, avec le nombre de colonnes et de lignes de frames. */
export interface SheetLayout {
  format: SheetFormat;
  cols: number;
  rows: number;
  /** Taille d'une frame (px). */
  frame: number;
  /** Première ligne (direction « haut ») de chaque animation présente dans la feuille. */
  walk: number;
  idle?: number;
  emote?: number;
  sit?: number;
  label: string;
}

const LPC = 64;
/** Générateur ULPC (« Universal LPC Spritesheet Character Generator ») : lignes des animations utiles. */
const ULPC_ROWS = { walk: 8, idle: 22, sit: 30, emote: 34 } as const;
/** Une feuille ULPC « de base » compte au moins 21 lignes (jusqu'à `hurt`). */
const ULPC_MIN_ROWS = 21;

/** Licences proposées à l'import : publiables dans le dépôt (les packs achetés passent par `pnpm assets:import`). */
export const APPEARANCE_LICENSES: readonly ArtLicense[] = REDISTRIBUTABLE_LICENSES;

/** Lit largeur et hauteur d'un PNG (en-tête IHDR) ; null si ce n'est pas un PNG. */
export function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || sig.some((b, i) => bytes[i] !== b)) return null;
  // Premier bloc : longueur (4 octets), type « IHDR », puis largeur et hauteur (big-endian).
  if (String.fromCharCode(...bytes.slice(12, 16)) !== 'IHDR') return null;
  const u32 = (o: number) => ((bytes[o]! << 24) | (bytes[o + 1]! << 16) | (bytes[o + 2]! << 8) | bytes[o + 3]!) >>> 0;
  return { width: u32(16), height: u32(20) };
}

/** Reconnaît le format d'une feuille d'après ses dimensions, ou explique pourquoi elle est refusée. */
export function detectSheet(width: number, height: number): SheetLayout | { error: string } {
  if (width === 64 && height === 96) return { format: 'classic', cols: 4, rows: 4, frame: 16, walk: 0, label: 'feuille classique (4 × 4 frames de 16 × 24)' };
  if (width === 576 && height === 1024)
    return { format: 'lpc', cols: 9, rows: 16, frame: LPC, walk: 0, idle: 4, emote: 8, sit: 12, label: 'feuille LPC ELEMENTA (9 × 16 frames de 64 px)' };
  // Feuille exportée agrandie (×2, ×3, ×4) : refusée, elle serait lue avec de mauvaises frames.
  for (const k of [2, 3, 4]) {
    const w = width / k;
    const h = height / k;
    if (Number.isInteger(w) && Number.isInteger(h) && ((w === 64 && h === 96) || (w === 576 && h === 1024) || (w === 13 * LPC && h >= ULPC_MIN_ROWS * LPC && h % LPC === 0)))
      return { error: `Feuille de ${width} × ${height} px : elle semble agrandie ×${k}. Exporter à la taille réelle (${w} × ${h} px).` };
  }
  if (width % LPC === 0 && height % LPC === 0 && width >= 13 * LPC && height >= ULPC_MIN_ROWS * LPC) {
    const rows = height / LPC;
    const has = (row: number) => (rows >= row + 4 ? row : undefined);
    return {
      format: 'ulpc',
      cols: width / LPC,
      rows,
      frame: LPC,
      walk: ULPC_ROWS.walk,
      idle: has(ULPC_ROWS.idle),
      sit: has(ULPC_ROWS.sit),
      emote: has(ULPC_ROWS.emote),
      label: `feuille du générateur ULPC (${width / LPC} × ${rows} frames de 64 px)`,
    };
  }
  return {
    error:
      `Feuille de ${width} × ${height} px non reconnue. Formats acceptés : export « universel » du générateur ULPC ` +
      `(832 px de large, au moins ${ULPC_MIN_ROWS * LPC} px de haut), feuille LPC ELEMENTA (576 × 1024) ou feuille classique (64 × 96).`,
  };
}

const DIRS = ['up', 'left', 'down', 'right'] as const;
type Anim = CharacterAsset['animations'][string];
const anim = (frames: number[], fps: number, repeat: number): Anim => ({ frames, fps, repeat, yoyo: false });
const range = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);

/** Animations du moteur (`walk-<dir>`, `stand-<dir>`, `idle-`, `emote-`, `sit-`) d'après la disposition. */
export function sheetAnimations(layout: SheetLayout): CharacterAsset['animations'] {
  const out: CharacterAsset['animations'] = {};
  if (layout.format === 'classic') {
    // Lignes : bas, gauche, droite, haut ; 4 frames de marche, la première sert de pose.
    (['down', 'left', 'right', 'up'] as const).forEach((dir, row) => {
      out[`walk-${dir}`] = anim(range(row * 4, 4), 8, -1);
      out[`stand-${dir}`] = anim([row * 4], 1, 0);
    });
    return out;
  }
  const at = (row: number, col: number) => row * layout.cols + col;
  DIRS.forEach((dir, d) => {
    const walk = layout.walk + d;
    out[`walk-${dir}`] = anim(range(at(walk, 1), 8), 11, -1);
    out[`stand-${dir}`] = anim([at(walk, 0)], 1, 0);
    if (layout.idle !== undefined) out[`idle-${dir}`] = anim([at(layout.idle + d, 0), at(layout.idle + d, 1)], 2, -1);
    if (layout.emote !== undefined) out[`emote-${dir}`] = anim(range(at(layout.emote + d, 0), 3), 6, 0);
    if (layout.sit !== undefined) out[`sit-${dir}`] = anim(range(at(layout.sit + d, 0), 3), 6, -1);
  });
  return out;
}

/** Zone du visage (frame de face, au repos) : portrait par défaut quand aucun n'est fourni. */
export function faceCrop(layout: SheetLayout): { x: number; y: number; w: number; h: number } {
  if (layout.format === 'classic') return { x: 0, y: 1, w: 16, h: 16 };
  return { x: 16, y: (layout.walk + 2) * LPC + 8, w: 32, h: 32 };
}

/** Pack d'art qui accueille le fichier (format natif) et pack qui le réutilise à une autre échelle. */
export function appearanceHome(format: SheetFormat): { native: 'lpc' | 'classic'; other: 'lpc' | 'classic'; otherScale: number } {
  return format === 'classic' ? { native: 'classic', other: 'lpc', otherScale: 2 } : { native: 'lpc', other: 'classic', otherScale: 0.5 };
}

export interface AppearanceInput {
  id: string;
  description: string;
  layout: SheetLayout;
  /** Chemin de la feuille et du portrait, relatifs au pack d'art concerné. */
  file: string;
  portrait?: string;
  source: string;
  scale: number;
}

/** Entrée `character` d'un registre graphique pour une feuille importée. */
export function appearanceAsset({ id, description, layout, file, portrait, source, scale }: AppearanceInput): CharacterAsset {
  const classic = layout.format === 'classic';
  return {
    id,
    source,
    file,
    description,
    category: 'character',
    frame: classic ? { width: 16, height: 24 } : { width: LPC, height: LPC },
    anchor: classic ? { x: 8, y: 22.5 } : { x: 32, y: 60 },
    visibleHeight: classic ? 22 : 46,
    body: classic ? { x: -5, y: -6.5, w: 10, h: 6 } : { x: -9, y: -8, w: 18, h: 9 },
    animations: sheetAnimations(layout),
    ...(portrait ? { portrait: { file: portrait } } : {}),
    scale,
  };
}

/** Source (crédits) propre à une apparence importée. */
export function appearanceSource(id: string, name: string, authors: string[], license: ArtLicense, url?: string): ArtSource {
  return {
    id: `studio-${id}`,
    title: `Apparence importée depuis le studio : ${name}`,
    authors,
    licenses: [license],
    urls: url ? [url] : [],
    notes: 'Ajoutée par l’éditeur de personnages du studio.',
  };
}
