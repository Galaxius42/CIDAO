import { mkdtemp, cp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { ServerMessage } from '@elementa/core';
import { buildApp } from '../src/app';
import { MemoryRepository } from '../src/repositories/memory';

const SOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../content');
let dir: string;
let app: FastifyInstance;
let base: string;

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'elementa-live-'));
  await cp(SOURCE, dir, { recursive: true });
  app = await buildApp({ contentDir: dir, repo: new MemoryRepository() });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const addr = app.server.address();
  base = `127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
});
afterAll(async () => {
  await app.close();
  await rm(dir, { recursive: true, force: true });
});

/** Client WebSocket de test (WebSocket natif de Node 22). */
function connect(url: string) {
  const ws = new WebSocket(`ws://${base}${url}`);
  const inbox: ServerMessage[] = [];
  const waiters: (() => void)[] = [];
  ws.addEventListener('message', (e) => {
    inbox.push(JSON.parse(String(e.data)) as ServerMessage);
    waiters.splice(0).forEach((w) => w());
  });
  const closed = new Promise<number>((resolve) => ws.addEventListener('close', (e) => resolve(e.code)));
  async function next<T extends ServerMessage['t']>(t: T, timeout = 3000): Promise<Extract<ServerMessage, { t: T }>> {
    const deadline = Date.now() + timeout;
    for (;;) {
      const i = inbox.findIndex((m) => m.t === t);
      if (i >= 0) return inbox.splice(i, 1)[0] as Extract<ServerMessage, { t: T }>;
      if (Date.now() > deadline) throw new Error(`message « ${t} » non reçu`);
      await new Promise<void>((r) => {
        waiters.push(r);
        setTimeout(r, 50);
      });
    }
  }
  const send = (msg: unknown) => ws.send(JSON.stringify(msg));
  return { ws, next, send, closed };
}

describe('classe en direct', () => {
  it('crée une salle, deux élèves se voient bouger, réaction, défi et résultat', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/live', payload: { title: '4e B' } });
    expect(r.statusCode).toBe(201);
    const { code, teacherKey } = r.json() as { code: string; teacherKey: string };
    expect(code).toMatch(/^[A-Z2-9]{6}$/);

    const info = await app.inject(`/api/live/${code.toLowerCase()}`);
    expect(info.json()).toMatchObject({ code, title: '4e B', students: 0 });

    const prof = connect(`/api/live/${code}/ws?role=teacher&key=${encodeURIComponent(teacherKey)}`);
    expect((await prof.next('welcome')).role).toBe('teacher');

    const ines = connect(`/api/live/${code}/ws?role=student&pseudo=In%C3%A8s`);
    const me = (await ines.next('welcome')).you!;
    const leo = connect(`/api/live/${code}/ws?role=student&pseudo=L%C3%A9o`);
    expect((await leo.next('welcome')).players.map((p) => p.pseudo)).toEqual(['Inès']);
    expect((await prof.next('join')).player.pseudo).toBe('Inès');

    ines.send({ t: 'move', x: 320, y: 480, facing: 'up', moving: true, zone: 'cour' });
    const state = await leo.next('state');
    expect(state.p).toContainEqual([me.id, 320, 480, 3, 1]);

    ines.send({ t: 'emote', emote: 'aide' });
    expect(await prof.next('emote')).toMatchObject({ id: me.id, emote: 'aide' });

    prof.send({ t: 'challenge', minigameId: 'atomes-fondamentaux', target: 'O' });
    const { challenge } = await ines.next('challenge');
    expect(challenge).toMatchObject({ minigameId: 'atomes-fondamentaux', target: 'O' });
    ines.send({ t: 'result', challengeId: challenge!.id, success: true, attempts: 2 });
    expect((await prof.next('result')).result).toMatchObject({ playerId: me.id, success: true, attempts: 2 });

    // cible inexistante dans le contenu
    prof.send({ t: 'challenge', minigameId: 'atomes-fondamentaux', target: 'Uuo' });
    expect((await prof.next('error')).message).toContain('introuvable');

    // un·e élève ne peut pas lancer de défi ; JSON invalide signalé
    leo.send({ t: 'challenge', minigameId: 'atomes-fondamentaux', target: 'O' });
    expect((await leo.next('error')).message).toBe('message invalide');

    ines.ws.close();
    expect((await leo.next('leave')).id).toBe(me.id);

    // fermeture par le prof : tout le monde est prévenu
    expect((await app.inject({ method: 'DELETE', url: `/api/live/${code}` })).statusCode).toBe(403);
    const del = await app.inject({ method: 'DELETE', url: `/api/live/${code}`, headers: { 'x-teacher-key': teacherKey } });
    expect(del.statusCode).toBe(200);
    await leo.next('closed');
    await leo.closed;
    expect((await app.inject(`/api/live/${code}`)).statusCode).toBe(404);
  });

  it('refuse code inconnu, mauvaise clé et pseudo invalide', async () => {
    const unknown = connect('/api/live/ZZZZZZ/ws?role=student&pseudo=Nour');
    expect((await unknown.next('error')).message).toContain('Aucune classe');
    expect(await unknown.closed).toBe(4000);

    const { code } = (await app.inject({ method: 'POST', url: '/api/live', payload: { title: 'Test' } })).json() as { code: string };
    const badKey = connect(`/api/live/${code}/ws?role=teacher&key=nope`);
    expect((await badKey.next('error')).message).toContain('Clé');
    const badPseudo = connect(`/api/live/${code}/ws?role=student&pseudo=%3Cb%3E`);
    expect((await badPseudo.next('error')).message).toContain('lettres');

    expect((await app.inject({ method: 'POST', url: '/api/live', payload: { title: '' } })).statusCode).toBe(400);
  });
});
