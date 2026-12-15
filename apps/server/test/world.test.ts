import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { spawnPoints, type TiledMap } from '@elementa/core';
import { buildApp } from '../src/app';
import { MemoryRepository } from '../src/repositories/memory';

const SOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../content');
let dir: string;
let app: FastifyInstance;
const P = '/api/packs/academie-elementa';
const maps = async () =>
  Promise.all(['packs/academie-elementa/maps/academie.tmj', 'art/lpc/maps/academie.tmj'].map(async (f) => JSON.parse(await readFile(path.join(dir, f), 'utf8')) as TiledMap));

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'elementa-world-'));
  await cp(SOURCE, dir, { recursive: true });
  app = await buildApp({ contentDir: dir, repo: new MemoryRepository() });
});
afterAll(async () => {
  await app.close();
  await rm(dir, { recursive: true, force: true });
});

const curie = { id: 'mme-curie', name: 'Mme Curie', role: 'Chercheuse invitée', sprite: 'classmate-3', map: 'academie', spawn: 'npc-curie', facing: 'down', dialogue: 'mme-curie', idle: 'breathe', accent: '#f59e0b' };

describe('API monde : PNJ et quêtes', () => {
  it('décrit le monde : repères communs, apparences, zones', async () => {
    const w = (await app.inject(`${P}/world`)).json();
    expect(w.spawns).toEqual(expect.arrayContaining(['player-start', 'npc-ionis', 'npc-kelvin']));
    expect(w.sprites.map((s: { id: string }) => s.id)).toEqual(expect.arrayContaining(['npc-ionis', 'classmate-3']));
    expect(w.zones.map((z: { id: string }) => z.id)).toEqual(expect.arrayContaining(['laboratoire', 'bibliotheque']));
    const img = await app.inject(w.sprites.find((s: { preview: { origin: string } }) => s.preview.origin === 'api').preview.src);
    expect(img.headers['content-type']).toBe('image/png');
    expect((await app.inject('/api/art/lpc/..%2F..%2Fpacks%2Facademie-elementa%2Fpack.json')).statusCode).not.toBe(200);
  });

  it('crée un PNJ placé sur les deux cartes, avec un dialogue vierge', async () => {
    expect((await app.inject({ method: 'PUT', url: `${P}/npcs/mme-curie`, payload: { npc: curie } })).statusCode).toBe(422); // placement requis
    const r = await app.inject({ method: 'PUT', url: `${P}/npcs/mme-curie`, payload: { npc: curie, placement: { near: 'npc-ionis', side: 'right' } } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ created: true, dialogueCreated: true, packVersion: '1.8.0' });
    for (const m of await maps()) {
      const p = spawnPoints(m).find((o) => o.name === 'npc-curie');
      expect(p, 'apparition posée').toBeTruthy();
    }
    const pack = (await app.inject(P)).json();
    expect(pack.npcs.map((n: { id: string }) => n.id)).toContain('mme-curie');
    expect(pack.dialogues['mme-curie'].nodes.accueil.text).toContain('Mme Curie');
  });

  it('refuse une apparence ou un repère inconnus', async () => {
    const bad = await app.inject({ method: 'PUT', url: `${P}/npcs/mme-curie`, payload: { npc: { ...curie, sprite: 'dragon' } } });
    expect(bad.json().issues.join()).toContain('dragon');
    const far = await app.inject({ method: 'PUT', url: `${P}/npcs/mme-curie`, payload: { npc: curie, placement: { near: 'nulle-part', side: 'left' } } });
    expect(far.statusCode).toBe(422);
  });

  it('crée une quête, la réordonne, puis refuse de supprimer un PNJ encore cité', async () => {
    const quest = {
      id: 'radioactivite', version: '1.0.0', title: 'Le noyau instable', summary: 'Découvrir la radioactivité.', giver: 'mme-curie', curriculum: [],
      objectives: [
        { id: 'visiter-labo', description: 'Aller au laboratoire.', trigger: { kind: 'zone', zone: 'laboratoire' } },
        { id: 'rapport', description: 'Revenir voir Mme Curie.', marker: { npc: 'mme-curie' } },
      ],
      rewards: { xp: 80 },
    };
    const r = await app.inject({ method: 'PUT', url: `${P}/quests/radioactivite`, payload: quest });
    expect(r.json()).toMatchObject({ created: true });
    const again = await app.inject({ method: 'PUT', url: `${P}/quests/radioactivite`, payload: { ...quest, title: 'Le noyau' } });
    expect(again.json().quest.version).toBe('1.0.1');

    const pack = (await app.inject(P)).json();
    const ids = pack.manifest.quests.map((f: string) => path.basename(f, '.json'));
    expect(ids.at(-1)).toBe('radioactivite');
    const order = ['radioactivite', ...ids.filter((x: string) => x !== 'radioactivite')];
    expect((await app.inject({ method: 'PUT', url: `${P}/quest-order`, payload: { order } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'PUT', url: `${P}/quest-order`, payload: { order: order.slice(1) } })).statusCode).toBe(422);

    const del = await app.inject({ method: 'DELETE', url: `${P}/npcs/mme-curie` });
    expect(del.statusCode).toBe(422);
    expect(del.json().issues.join()).toContain('mme-curie');

    // Quête retirée → le PNJ peut l'être aussi, avec ses apparitions.
    expect((await app.inject({ method: 'DELETE', url: `${P}/quests/radioactivite` })).statusCode).toBe(200);
    expect((await app.inject({ method: 'DELETE', url: `${P}/npcs/mme-curie` })).statusCode).toBe(200);
    for (const m of await maps()) expect(spawnPoints(m).some((o) => o.name === 'npc-curie')).toBe(false);
  });

  it('refuse de supprimer la quête principale ou une quête citée par un dialogue', async () => {
    expect((await app.inject({ method: 'DELETE', url: `${P}/quests/eveil-atome` })).json().issues.join()).toContain('principale');
    const r = await app.inject({ method: 'DELETE', url: `${P}/quests/equilibre-reactions` });
    expect(r.statusCode).toBe(422);
    expect(r.json().issues.join()).toContain('equilibre-reactions');
  });
});
