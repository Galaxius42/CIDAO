import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';
import { MemoryRepository } from '../src/repositories/memory';

const SOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../content');
let dir: string;
let app: FastifyInstance;

beforeAll(async () => {
  // Copie du contenu dans un dossier temporaire : les tests d'écriture ne touchent pas le dépôt.
  dir = await mkdtemp(path.join(os.tmpdir(), 'elementa-content-'));
  await cp(SOURCE, dir, { recursive: true });
  app = await buildApp({ contentDir: dir, repo: new MemoryRepository() });
});
afterAll(async () => {
  await app.close();
  await rm(dir, { recursive: true, force: true });
});

describe('API', () => {
  it('health', async () => {
    const r = await app.inject('/api/health');
    expect(r.json()).toMatchObject({ ok: true, storage: 'memory' });
  });

  it('liste et charge le pack validé', async () => {
    expect((await app.inject('/api/packs')).json()[0].id).toBe('academie-elementa');
    const pack = (await app.inject('/api/packs/academie-elementa')).json();
    expect(Object.keys(pack.dialogues)).toEqual(expect.arrayContaining(['leo', 'becher', 'professeure-ionis']));
  });

  it('refuse les identifiants dangereux', async () => {
    expect((await app.inject('/api/packs/..%2F..%2Fetc')).statusCode).toBe(400);
  });

  it('modifie un dialogue, incrémente les versions et refuse un contenu invalide', async () => {
    const pack = (await app.inject('/api/packs/academie-elementa')).json();
    const leo = pack.dialogues.leo;
    leo.nodes.avant.text = 'Texte modifié par le studio.';
    const ok = await app.inject({ method: 'PUT', url: '/api/packs/academie-elementa/dialogues/leo', payload: leo });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().version).toBe('1.0.1');
    const onDisk = JSON.parse(await readFile(path.join(dir, 'packs/academie-elementa/dialogues/leo.json'), 'utf8'));
    expect(onDisk.nodes.avant.text).toBe('Texte modifié par le studio.');
    const manifest = JSON.parse(await readFile(path.join(dir, 'packs/academie-elementa/pack.json'), 'utf8'));
    expect(manifest.version).toBe('1.5.1');

    leo.nodes.avant.next = 'noeud-inexistant';
    const bad = await app.inject({ method: 'PUT', url: '/api/packs/academie-elementa/dialogues/leo', payload: leo });
    expect(bad.statusCode).toBe(422);
    expect(bad.json().issues.join(' ')).toContain('noeud-inexistant');
  });

  it('crée un dialogue depuis un modèle', async () => {
    const r = await app.inject({
      method: 'POST',
      url: '/api/packs/academie-elementa/from-template',
      payload: { templateId: 'dialogue-quiz', newId: 'quiz-azote', values: { question: "Combien de protons pour l'azote ?", bonne: '7' } },
    });
    expect(r.statusCode).toBe(201);
    const pack = (await app.inject('/api/packs/academie-elementa')).json();
    expect(pack.dialogues['quiz-azote'].nodes.question.text).toBe("Combien de protons pour l'azote ?");
    expect(pack.manifest.version).toBe('1.6.0');
    const again = await app.inject({ method: 'POST', url: '/api/packs/academie-elementa/from-template', payload: { templateId: 'dialogue-quiz', newId: 'quiz-azote' } });
    expect(again.statusCode).toBe(422);
  });

  it('chaque modèle de mini-jeu produit un contenu valide', async () => {
    const templates = (await app.inject('/api/templates')).json() as { id: string; kind: string }[];
    const ids = templates.filter((t) => t.kind === 'minigame').map((t) => t.id);
    expect(ids).toEqual(expect.arrayContaining(['atelier-etats', 'atelier-tableau', 'atelier-ions', 'atelier-ph']));
    for (const templateId of ids) {
      const r = await app.inject({ method: 'POST', url: '/api/packs/academie-elementa/from-template', payload: { templateId, newId: `essai-${templateId}` } });
      expect(r.statusCode, `${templateId} : ${r.body}`).toBe(201);
    }
  });

  it('sauvegarde de démonstration', async () => {
    expect((await app.inject('/api/saves/demo')).statusCode).toBe(404);
    const save = {
      schemaVersion: 1, packId: 'academie-elementa', packVersion: '1.0.0', savedAt: new Date().toISOString(), playTimeSec: 12,
      player: { name: 'Test', map: 'academie', x: 10, y: 20, facing: 'up' }, xp: 40, flags: [], badges: [], quests: {}, minigames: {},
    };
    expect((await app.inject({ method: 'PUT', url: '/api/saves/demo', payload: save })).statusCode).toBe(200);
    expect((await app.inject('/api/saves/demo')).json().xp).toBe(40);
    expect((await app.inject({ method: 'PUT', url: '/api/saves/demo', payload: { nope: 1 } })).statusCode).toBe(422);
  });

  it('données enseignant fictives', async () => {
    const classes = (await app.inject('/api/teacher/classes')).json();
    expect(classes).toHaveLength(2);
    const detail = (await app.inject('/api/teacher/classes/4e-b')).json();
    expect(detail.students).toHaveLength(26);
    expect(detail.classroom.completionRate).toBeGreaterThan(0);
  });
});
