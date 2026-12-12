/**
 * Mini « peintre » pixel art : dessine dans un buffer RGBA et l'exporte en PNG (pngjs).
 * Toutes les ressources graphiques du vertical slice sont produites ainsi : originales,
 * déterministes (RNG à graine) et remplaçables par des PNG d'artiste du même format.
 */
import { PNG } from 'pngjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export type RGBA = [number, number, number, number];

export function hex(c: string, alpha = 255): RGBA {
  const h = c.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), alpha];
}

export function mix(a: string, b: string, t: number): string {
  const ca = hex(a);
  const cb = hex(b);
  const m = (i: number) => Math.round(ca[i]! + (cb[i]! - ca[i]!) * t).toString(16).padStart(2, '0');
  return `#${m(0)}${m(1)}${m(2)}`;
}

/** RNG déterministe (mulberry32). */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Canvas {
  readonly data: Uint8Array;
  /** Décalage d'origine : permet de dessiner une tuile / frame en coordonnées locales. */
  ox = 0;
  oy = 0;
  clipW = Infinity;
  clipH = Infinity;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.data = new Uint8Array(width * height * 4);
  }

  /** Restreint le dessin à une cellule (tuile ou frame). */
  cell(x: number, y: number, w: number, h: number): this {
    this.ox = x;
    this.oy = y;
    this.clipW = w;
    this.clipH = h;
    return this;
  }

  reset(): this {
    this.ox = 0;
    this.oy = 0;
    this.clipW = Infinity;
    this.clipH = Infinity;
    return this;
  }

  private idx(x: number, y: number): number {
    return ((this.oy + y) * this.width + (this.ox + x)) * 4;
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.clipW && y < this.clipH && this.ox + x < this.width && this.oy + y < this.height;
  }

  px(x: number, y: number, color: string | RGBA, alpha?: number): this {
    x = Math.floor(x);
    y = Math.floor(y);
    if (!this.inside(x, y)) return this;
    const c = typeof color === 'string' ? hex(color, alpha ?? 255) : color;
    const i = this.idx(x, y);
    const a = c[3] / 255;
    if (a >= 1 || this.data[i + 3] === 0) {
      this.data.set(c, i);
    } else {
      for (let k = 0; k < 3; k++) this.data[i + k] = Math.round(this.data[i + k]! * (1 - a) + c[k]! * a);
      this.data[i + 3] = Math.max(this.data[i + 3]!, c[3]);
    }
    return this;
  }

  get(x: number, y: number): RGBA {
    if (!this.inside(x, y)) return [0, 0, 0, 0];
    const i = this.idx(x, y);
    return [this.data[i]!, this.data[i + 1]!, this.data[i + 2]!, this.data[i + 3]!];
  }

  rect(x: number, y: number, w: number, h: number, color: string, alpha?: number): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, color, alpha);
    return this;
  }

  hline(x: number, y: number, w: number, color: string, alpha?: number): this {
    return this.rect(x, y, w, 1, color, alpha);
  }

  vline(x: number, y: number, h: number, color: string, alpha?: number): this {
    return this.rect(x, y, 1, h, color, alpha);
  }

  /** Disque plein (centre en demi-pixels possible). */
  circle(cx: number, cy: number, r: number, color: string, alpha?: number): this {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) this.px(x, y, color, alpha);
      }
    return this;
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, color: string, alpha?: number): this {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.px(x, y, color, alpha);
      }
    return this;
  }

  /** Bruit coloré : parsème des pixels d'une couleur avec une probabilité donnée. */
  speckle(x: number, y: number, w: number, h: number, color: string, density: number, rand: () => number, alpha?: number): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (rand() < density) this.px(x + i, y + j, color, alpha);
    return this;
  }

  /**
   * Contour automatique : tout pixel transparent voisin (4-connexité) d'un pixel opaque
   * de la cellule courante reçoit la couleur de contour. Signature du pixel art « moderne ».
   */
  outline(color: string, w = Math.min(this.clipW, this.width - this.ox), h = Math.min(this.clipH, this.height - this.oy)): this {
    const marks: [number, number][] = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (this.get(x, y)[3] !== 0) continue;
        const n = [this.get(x - 1, y), this.get(x + 1, y), this.get(x, y - 1), this.get(x, y + 1)];
        if (n.some((c) => c[3] > 160)) marks.push([x, y]);
      }
    for (const [x, y] of marks) this.px(x, y, color);
    return this;
  }

  /** Copie une région (miroir horizontal possible) vers une autre cellule. */
  blit(src: Canvas, sx: number, sy: number, w: number, h: number, dx: number, dy: number, flipX = false): this {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const si = ((sy + y) * src.width + (sx + (flipX ? w - 1 - x : x))) * 4;
        const di = ((dy + y) * this.width + (dx + x)) * 4;
        this.data.set(src.data.subarray(si, si + 4), di);
      }
    return this;
  }

  save(file: string): void {
    const png = new PNG({ width: this.width, height: this.height });
    png.data = Buffer.from(this.data);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, PNG.sync.write(png));
  }
}

/**
 * Carte de normales (normal map) déduite d'un dessin : la luminance sert de relief
 * (clair = en relief), les bords transparents donnent un biseau. Le calcul est borné
 * à chaque cellule (tuile ou frame, avec bouclage) pour qu'aucune voisine ne « bave » sur l'autre.
 * La planche produite a exactement la même disposition que la source.
 */
export function normalMap(src: Canvas, cellW: number, cellH: number, strength = 0.7): Canvas {
  const out = new Canvas(src.width, src.height);
  const height = new Float32Array(src.width * src.height);
  for (let y = 0; y < src.height; y++)
    for (let x = 0; x < src.width; x++) {
      const i = (y * src.width + x) * 4;
      const a = src.data[i + 3]! / 255;
      const lum = (0.299 * src.data[i]! + 0.587 * src.data[i + 1]! + 0.114 * src.data[i + 2]!) / 255;
      height[y * src.width + x] = a * (0.35 + 0.65 * lum);
    }
  for (let y = 0; y < src.height; y++)
    for (let x = 0; x < src.width; x++) {
      const cx = Math.floor(x / cellW) * cellW;
      const cy = Math.floor(y / cellH) * cellH;
      const h = (dx: number, dy: number) => {
        // Bouclage dans la cellule : les sols se raccordent sans couture d'une tuile à l'autre.
        const sx = cx + ((((x - cx + dx) % cellW) + cellW) % cellW);
        const sy = cy + ((((y - cy + dy) % cellH) + cellH) % cellH);
        return height[sy * src.width + sx]!;
      };
      // Sobel
      const gx = h(1, -1) + 2 * h(1, 0) + h(1, 1) - h(-1, -1) - 2 * h(-1, 0) - h(-1, 1);
      const gy = h(-1, 1) + 2 * h(0, 1) + h(1, 1) - h(-1, -1) - 2 * h(0, -1) - h(1, -1);
      let nx = -gx * strength;
      let ny = gy * strength; // repère des normal maps « OpenGL » : vert = haut
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * src.width + x) * 4;
      out.data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      out.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out.data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out.data[i + 3] = 255;
    }
  return out;
}

/** Police pixel 3×5 (chiffres) pour annoter les planches du kit artiste. */
const DIGITS: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '011', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
};

export function drawNumber(c: Canvas, x: number, y: number, n: number, color: string, scale = 1): void {
  const text = String(n);
  for (let k = 0; k < text.length; k++) {
    const glyph = DIGITS[text[k]!]!;
    glyph.forEach((row, gy) =>
      [...row].forEach((bit, gx) => {
        if (bit === '1') c.rect(x + (k * 4 + gx) * scale, y + gy * scale, scale, scale, color);
      }),
    );
  }
}

/** Agrandit une planche d'un facteur entier (plus proche voisin). */
export function upscale(src: Canvas, factor: number): Canvas {
  const out = new Canvas(src.width * factor, src.height * factor);
  for (let y = 0; y < out.height; y++)
    for (let x = 0; x < out.width; x++) {
      const si = (Math.floor(y / factor) * src.width + Math.floor(x / factor)) * 4;
      out.data.set(src.data.subarray(si, si + 4), (y * out.width + x) * 4);
    }
  return out;
}
