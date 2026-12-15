import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { artPackSchema, resolveArtAsset, type ArtPack } from '@elementa/core';
import { buildApp } from '../src/app';
import { MemoryRepository } from '../src/repositories/memory';

const SOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../content');
let dir: string;
let app: FastifyInstance;

/** En-tête PNG minimal (signature + IHDR) aux dimensions voulues : le serveur ne lit que l'en-tête. */
function pngHeader(width: number, height: number): Buffer {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}
const packs = async () => {
  const m = new Map<string, ArtPack>();
  for (const id of ['lpc', 'classic']) m.set(id, artPackSchema.parse(JSON.parse(await readFile(path.join(dir, 'art', id, 'artpack.json'), 'utf8'))));
  return m;
};
const upload = (payload: object) => app.inject({ method: 'POST', url: '/api/art/appearances', payload });

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'elementa-appearance-'));
  await cp(SOURCE, dir, { recursive: true });
  app = await buildApp({ contentDir: dir, repo: new MemoryRepository() });
});
afterAll(async () => {
  await app.close();
  await rm(dir, { recursive: true, force: true });
});

describe('API : import d’apparence depuis le studio', () => {
  it('refuse un format inconnu, une licence commerciale, un identifiant pris', async () => {
    const base = { id: 'npc-test', name: 'Test', authors: ['Moi'], license: 'project-original' };
    const bad = await upload({ ...base, sheet: pngHeader(100, 100).toString('base64') });
    expect(bad.statusCode).toBe(422);
    expect(bad.json().issues.join()).toMatch(/non reconnue/);
    expect((await upload({ ...base, license: 'commercial', sheet: pngHeader(64, 96).toString('base64') })).json().issues.join()).toMatch(/assets:import/);
    expect((await upload({ ...base, sheet: Buffer.from('pas une image').toString('base64') })).json().issues.join()).toMatch(/PNG/);
    expect((await upload({ ...base, id: 'npc-ionis', sheet: pngHeader(64, 96).toString('base64') })).json().issues.join()).toMatch(/existe déjà/);
  });

  it('importe une feuille ULPC + portrait dans les deux registres, puis la remplace', async () => {
    const portrait = await readFile(path.join(dir, 'art/lpc/characters/npc-leo-portrait.png'));
    const r = await upload({ id: 'npc-buron', name: 'Buron', authors: ['Générateur ULPC (voir crédits)'], license: 'CC-BY-SA-3.0', sheet: pngHeader(832, 3456).toString('base64'), portrait: portrait.toString('base64') });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ id: 'npc-buron', format: 'ulpc' });
    expect(r.json().animations).toEqual(expect.arrayContaining(['walk-down', 'idle-down', 'sit-left', 'emote-right']));
    expect(existsSync(path.join(dir, 'art/lpc/characters/npc-buron.png'))).toBe(true);
    const art = await packs();
    const inLpc = resolveArtAsset(art, 'lpc', 'npc-buron');
    const inClassic = resolveArtAsset(art, 'classic', 'npc-buron');
    expect(inLpc?.asset).toMatchObject({ file: 'characters/npc-buron.png', scale: 1, portrait: { file: 'characters/npc-buron-portrait.png' } });
    expect(inClassic?.pack.id).toBe('classic');
    expect(inClassic?.asset).toMatchObject({ file: '../lpc/characters/npc-buron.png', scale: 0.5 });
    expect(art.get('classic')!.sources.find((s) => s.id === 'studio-npc-buron')?.licenses).toEqual(['CC-BY-SA-3.0']);

    // Elle apparaît dans le choix d'apparence (avec son portrait) et un PNJ peut la porter.
    const w = (await app.inject('/api/packs/academie-elementa/world')).json();
    const s = w.sprites.find((x: { id: string }) => x.id === 'npc-buron');
    expect(s.preview.src).toBe('/api/art/lpc/characters/npc-buron-portrait.png');
    const npc = { id: 'buron', name: 'Buron', role: 'Professeur', sprite: 'npc-buron', map: 'academie', spawn: 'npc-buron', facing: 'down', dialogue: 'buron', idle: 'breathe', accent: '#7c5cd6' };
    expect((await app.inject({ method: 'PUT', url: '/api/packs/academie-elementa/npcs/buron', payload: { npc, placement: { near: 'npc-ionis', side: 'left' } } })).statusCode).toBe(200);

    // Réimport en feuille classique : fichiers déplacés, registres réécrits sans doublon.
    const again = await upload({ id: 'npc-buron', name: 'Buron', authors: [], license: 'project-original', sheet: pngHeader(64, 96).toString('base64') });
    expect(again.statusCode).toBe(201);
    expect(existsSync(path.join(dir, 'art/lpc/characters/npc-buron.png'))).toBe(false);
    expect(existsSync(path.join(dir, 'art/classic/characters/npc-buron.png'))).toBe(true);
    const art2 = await packs();
    expect(art2.get('lpc')!.assets.filter((a) => a.id === 'npc-buron')).toHaveLength(1);
    expect(resolveArtAsset(art2, 'lpc', 'npc-buron')?.asset).toMatchObject({ file: '../classic/characters/npc-buron.png', scale: 2 });
  });
});
