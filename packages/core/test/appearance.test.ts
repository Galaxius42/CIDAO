import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { appearanceAsset, artPackSchema, characterAssetSchema, detectSheet, faceCrop, pngSize, sheetAnimations, type SheetLayout } from '../src';

const layout = (w: number, h: number) => {
  const l = detectSheet(w, h);
  if ('error' in l) throw new Error(l.error);
  return l;
};

describe('import d’apparence', () => {
  it('lit les dimensions d’un PNG et refuse un autre fichier', () => {
    expect(pngSize(new Uint8Array(readFileSync(new URL('../../../content/art/lpc/characters/player.png', import.meta.url))))).toEqual({ width: 576, height: 1024 });
    expect(pngSize(new TextEncoder().encode('GIF89a, pas un PNG du tout'))).toBeNull();
  });

  it('reconnaît les trois formats et explique un refus', () => {
    expect(layout(64, 96).format).toBe('classic');
    expect(layout(576, 1024).format).toBe('lpc');
    const base = layout(832, 1344);
    expect(base).toMatchObject({ format: 'ulpc', cols: 13, rows: 21, idle: undefined, emote: undefined });
    expect(layout(832, 3456)).toMatchObject({ idle: 22, sit: 30, emote: 34 });
    const doubled = detectSheet(1664, 6912);
    expect('error' in doubled && doubled.error).toMatch(/agrandie ×2.*832 × 3456/);
    expect('error' in detectSheet(128, 192)).toBe(true);
    const bad = detectSheet(100, 100);
    expect('error' in bad && bad.error).toMatch(/non reconnue/);
  });

  it('retrouve exactement les animations des personnages LPC du dépôt', () => {
    const pack = artPackSchema.parse(JSON.parse(readFileSync(new URL('../../../content/art/lpc/artpack.json', import.meta.url), 'utf8')));
    const ionis = pack.assets.find((a) => a.id === 'npc-ionis');
    expect(ionis?.category === 'character' && ionis.animations).toEqual(sheetAnimations(layout(576, 1024)));
  });

  it('place les animations ULPC sur les bonnes lignes (haut, gauche, bas, droite)', () => {
    const anims = sheetAnimations(layout(832, 3456));
    expect(anims['stand-down']!.frames).toEqual([10 * 13]);
    expect(anims['walk-right']!.frames).toEqual([11 * 13 + 1, 11 * 13 + 2, 11 * 13 + 3, 11 * 13 + 4, 11 * 13 + 5, 11 * 13 + 6, 11 * 13 + 7, 11 * 13 + 8]);
    expect(anims['idle-left']!.frames).toEqual([23 * 13, 23 * 13 + 1]);
    expect(anims['emote-up']!.frames).toEqual([34 * 13, 34 * 13 + 1, 34 * 13 + 2]);
    expect(Object.keys(sheetAnimations(layout(832, 1344)))).toHaveLength(8);
    expect(faceCrop(layout(832, 1344))).toEqual({ x: 16, y: 10 * 64 + 8, w: 32, h: 32 });
  });

  it('produit une entrée de registre valide', () => {
    const l: SheetLayout = layout(832, 3456);
    const asset = appearanceAsset({ id: 'npc-buron', description: 'Buron', layout: l, file: 'characters/npc-buron.png', portrait: 'characters/npc-buron-portrait.png', source: 'studio-npc-buron', scale: 1 });
    expect(characterAssetSchema.parse(asset)).toEqual(asset);
  });
});
