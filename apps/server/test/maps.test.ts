import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { interactionRects, spawnPoints, type TiledMap } from '@elementa/core';
import { buildApp } from '../src/app';
import { MemoryRepository } from '../src/repositories/memory';

const SOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../content');
let dir: string;
let app: FastifyInstance;
const P = '/api/packs/academie-elementa';
const tmj = async (rel: string) => JSON.parse(await readFile(path.join(dir, rel), 'utf8')) as TiledMap;
const CLASSIC = 'packs/academie-elementa/maps/academie.tmj';
const LPC = 'art/lpc/maps/academie.tmj';

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'elementa-maps-'));
  await cp(SOURCE, dir, { recursive: true });
  app = await buildApp({ contentDir: dir, repo: new MemoryRepository() });
});
afterAll(async () => {
  await app.close();
  await rm(dir, { recursive: true, force: true });
});

describe('API cartes : éditeur de placement', () => {
  it('liste les cartes et leurs variantes, sert une carte prête à dessiner', async () => {
    const maps = (await app.inject(`${P}/maps`)).json();
    expect(maps.find((m: { id: string }) => m.id === 'academie').variants.map((v: { id: string }) => v.id)).toEqual(['classic', 'lpc']);
    const v = (await app.inject(`${P}/maps/academie/lpc`)).json();
    expect(v.objects.some((o: { name: string }) => o.name === 'player-start')).toBe(true);
    const url: string = v.map.tilesets[0].image;
    expect(url).toBe('/api/files/art/lpc/tilesets/interior.png');
    expect((await app.inject(url)).headers['content-type']).toBe('image/png');
    expect((await app.inject(`${P}/maps/academie/classic`)).json().map.tilesets[0].image).toBe('/api/files/packs/academie-elementa/tilesets/academie.png');
    expect((await app.inject('/api/files/packs/academie-elementa/pack.json')).statusCode).toBe(404);
    expect((await app.inject(`${P}/maps/academie/inconnue`)).statusCode).toBe(404);
  });

  it('déplace un PNJ, ajoute une lumière et une zone ; refuse ce qui casserait le jeu', async () => {
    const ok = await app.inject({
      method: 'PUT',
      url: `${P}/maps/academie/classic`,
      payload: { edits: [{ role: 'spawn', name: 'npc-leo', x: 128, y: 300 }, { role: 'light', name: 'lampe-test', x: 100, y: 100, props: { color: '#ff8800', radius: 50 } }, { role: 'zone', name: 'coin-lecture', x: 32, y: 32, w: 64, h: 48, props: { title: 'Coin lecture' } }] },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().packVersion).toMatch(/^1\.7\.\d+$/);
    const m = await tmj(CLASSIC);
    expect(spawnPoints(m).find((o) => o.name === 'npc-leo')).toMatchObject({ x: 128, y: 300 });

    const removeNpc = await app.inject({ method: 'PUT', url: `${P}/maps/academie/classic`, payload: { edits: [{ role: 'spawn', name: 'npc-leo', remove: true }] } });
    expect(removeNpc.statusCode).toBe(422);
    expect(removeNpc.json().issues.join()).toMatch(/npc-leo/);
    // Une zone citée par une quête (repère sur la carte) ne peut pas être supprimée.
    const quest = Object.values((await app.inject(P)).json().quests as Record<string, { id: string; objectives: { marker?: object }[] }>)[0]!;
    quest.objectives[0]!.marker = { zone: 'laboratoire' };
    expect((await app.inject({ method: 'PUT', url: `${P}/quests/${quest.id}`, payload: quest })).statusCode).toBe(200);
    const removeZone = await app.inject({ method: 'PUT', url: `${P}/maps/academie/lpc`, payload: { edits: [{ role: 'zone', name: 'laboratoire', remove: true }] } });
    expect(removeZone.json().issues.join()).toMatch(/utilisée par une quête/);
    const outside = await app.inject({ method: 'PUT', url: `${P}/maps/academie/lpc`, payload: { edits: [{ role: 'light', name: 'loin', x: 99999, y: 0 }] } });
    expect(outside.json().issues.join()).toMatch(/hors de la carte/);
  });

  it('crée un objet interactif placé sur toutes les variantes, le modifie puis le supprime', async () => {
    const affiche = { id: 'affiche-securite', map: 'academie', kind: 'sign', label: 'Lire l’affiche', text: 'Blouse, lunettes, cheveux attachés.', effects: [{ type: 'giveXp', amount: 5 }], once: true };
    const r = await app.inject({ method: 'PUT', url: `${P}/interactables/affiche-securite`, payload: { interactable: affiche, place: { variant: 'lpc', x: 640, y: 600 } } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ created: true });
    expect(interactionRects(await tmj(LPC)).get('affiche-securite')).toMatchObject({ x: 640, y: 544, width: 32, height: 32 });
    expect(interactionRects(await tmj(CLASSIC)).has('affiche-securite')).toBe(true);
    const pack = (await app.inject(P)).json();
    expect(pack.interactables.find((i: { id: string }) => i.id === 'affiche-securite').text).toMatch(/Blouse/);

    // Une porte ouverte par un objet inconnu, ou un interrupteur qui ouvre autre chose qu'une porte : refusé.
    const bad = await app.inject({ method: 'PUT', url: `${P}/interactables/affiche-securite`, payload: { interactable: { ...affiche, opens: ['armoire-reactifs'] } } });
    expect(bad.statusCode).toBe(422);
    // Une porte ouverte par un interrupteur ne peut pas être supprimée.
    const lever = { id: 'levier-stockage', map: 'reserve', kind: 'switch', label: 'Tirer le levier', opens: ['porte-stockage'] };
    expect((await app.inject({ method: 'PUT', url: `${P}/interactables/levier-stockage`, payload: { interactable: lever } })).statusCode).toBe(200);
    expect(interactionRects(await tmj('art/lpc/maps/reserve.tmj')).has('levier-stockage')).toBe(true);
    expect((await app.inject({ method: 'DELETE', url: `${P}/interactables/porte-stockage` })).statusCode).toBe(422);

    expect((await app.inject({ method: 'DELETE', url: `${P}/interactables/affiche-securite` })).statusCode).toBe(200);
    expect(interactionRects(await tmj(LPC)).has('affiche-securite')).toBe(false);
    expect(interactionRects(await tmj(CLASSIC)).has('affiche-securite')).toBe(false);
  });
});
