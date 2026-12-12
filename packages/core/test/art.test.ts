import { describe, expect, it } from 'vitest';
import { artPackSchema, licenseIssues, resolveArtAsset, artPackChain, type ArtPack } from '../src';

const source = (id: string, licenses: string[]) => ({ id, title: id, authors: ['Artiste'], licenses, credits: 'CREDITS.md' });

const classic = artPackSchema.parse({
  id: 'classic',
  title: 'Classique',
  version: '1.0.0',
  tileSize: 16,
  sources: [source('elementa', ['project-original'])],
  assets: [
    { id: 'npc-ionis', category: 'character', source: 'elementa', file: 'a.png', frame: { width: 16, height: 24 }, anchor: { x: 8, y: 23 }, body: { x: -5, y: -4, w: 10, h: 5 }, animations: { 'walk-down': { frames: [0, 1, 2, 3] } } },
    { id: 'player', category: 'character', source: 'elementa', file: 'p.png', frame: { width: 16, height: 24 }, anchor: { x: 8, y: 23 }, body: { x: -5, y: -4, w: 10, h: 5 }, animations: {} },
  ],
});
const lpc = artPackSchema.parse({
  id: 'lpc',
  title: 'LPC',
  version: '0.1.0',
  tileSize: 32,
  fallback: 'classic',
  sources: [source('ulpc', ['CC-BY-SA-3.0', 'GPL-3.0'])],
  assets: [{ id: 'player', category: 'character', source: 'ulpc', file: 'p.png', frame: { width: 64, height: 64 }, anchor: { x: 32, y: 60 }, body: { x: -8, y: -6, w: 16, h: 8 }, animations: {} }],
});

describe('registre graphique', () => {
  const packs = new Map<string, ArtPack>([
    ['classic', classic],
    ['lpc', lpc],
  ]);

  it('résout une ressource dans le pack choisi puis dans le repli', () => {
    expect(resolveArtAsset(packs, 'lpc', 'player')?.pack.id).toBe('lpc');
    expect(resolveArtAsset(packs, 'lpc', 'npc-ionis')?.pack.id).toBe('classic');
    expect(resolveArtAsset(packs, 'lpc', 'inconnu')).toBeNull();
    expect(artPackChain(packs, 'lpc').map((p) => p.id)).toEqual(['lpc', 'classic']);
  });

  it('refuse une source inconnue ou une ressource en double', () => {
    const bad = { ...lpc, assets: [...lpc.assets, { ...lpc.assets[0]!, source: 'nope' }] };
    const r = artPackSchema.safeParse(bad);
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.message).join()).toMatch(/double|inconnue/);
  });

  it('interdit de publier un pack commercial dans le dépôt', () => {
    const shop = artPackSchema.parse({ ...lpc, id: 'boutique', sources: [source('ulpc', ['commercial'])] });
    expect(licenseIssues(shop, true)).toHaveLength(1);
    expect(licenseIssues(shop, false)).toHaveLength(0);
    expect(licenseIssues(lpc, true)).toHaveLength(0);
  });
});
