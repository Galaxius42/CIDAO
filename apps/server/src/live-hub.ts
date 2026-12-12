/**
 * Salles de classe en direct (mode multijoueur), en mémoire.
 *
 * Une salle est éphémère, comme une séance de cours : créée depuis le studio, rejointe avec un
 * code à 6 caractères, fermée par l'enseignant·e ou après inactivité. La logique (validation,
 * diffusion, défis) est dans `LiveRoom` de @elementa/core ; ici on ne fait que brancher des WebSocket.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import websocket from '@fastify/websocket';
import type { WebSocket } from 'ws';
import { z } from 'zod';
import {
  LIVE,
  LiveRoom,
  classCodeSchema,
  idSchema,
  liveTitleSchema,
  randomClassCode,
  type ContentPack,
  type LivePeer,
  type ServerMessage,
} from '@elementa/core';
import type { ContentStore } from './content-store';

/** Salle sans personne depuis ce délai : fermée. */
const IDLE_MS = 30 * 60_000;
/** Durée de vie maximale d'une salle (une journée de cours). */
const MAX_AGE_MS = 10 * 60 * 60_000;
const MAX_ROOMS = 200;

interface Entry {
  room: LiveRoom;
  teacherKey: string;
  packId: string;
}

function challengeValidator(pack: ContentPack) {
  return (minigameId: string, target: string) => {
    const mg = pack.minigames[minigameId];
    if (!mg) return false;
    return mg.type === 'atom-builder' ? mg.targets.some((t) => t.symbol === target) : mg.targets.some((t) => t.id === target);
  };
}

class SocketPeer implements LivePeer {
  constructor(
    readonly id: string,
    readonly role: 'student' | 'teacher',
    private readonly socket: WebSocket,
  ) {}
  send(msg: ServerMessage) {
    if (this.socket.readyState === this.socket.OPEN) this.socket.send(JSON.stringify(msg));
  }
  close() {
    if (this.socket.readyState === this.socket.OPEN) this.socket.close(1000, 'fin');
  }
}

export class LiveHub {
  private rooms = new Map<string, Entry>();
  private timers: NodeJS.Timeout[] = [];
  private peerSeq = 0;

  constructor(private readonly content: ContentStore) {}

  start() {
    this.timers.push(setInterval(() => this.rooms.forEach((e) => e.room.tick()), LIVE.tickMs));
    this.timers.push(setInterval(() => this.sweep(), 60_000));
  }

  stop() {
    this.timers.forEach(clearInterval);
    this.timers = [];
    this.rooms.forEach((e) => e.room.close());
    this.rooms.clear();
  }

  async create(packId: string, title: string) {
    if (this.rooms.size >= MAX_ROOMS) this.sweep();
    if (this.rooms.size >= MAX_ROOMS) throw Object.assign(new Error('Trop de classes ouvertes sur ce serveur'), { statusCode: 503 });
    const pack = await this.content.getPack(packId);
    let code = randomClassCode();
    while (this.rooms.has(code)) code = randomClassCode();
    const emotes = new Set(pack.emotes.map((e) => e.id));
    const room = new LiveRoom({ code, title, isValidEmote: (id) => emotes.has(id), isValidChallenge: challengeValidator(pack) });
    const teacherKey = randomBytes(18).toString('base64url');
    this.rooms.set(code, { room, teacherKey, packId });
    return { code, title, packId, teacherKey };
  }

  get(code: string): Entry | undefined {
    return this.rooms.get(code);
  }

  checkKey(entry: Entry, key: unknown): boolean {
    if (typeof key !== 'string') return false;
    const a = Buffer.from(key);
    const b = Buffer.from(entry.teacherKey);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  closeRoom(code: string) {
    this.rooms.get(code)?.room.close();
    this.rooms.delete(code);
  }

  nextPeerId() {
    return `peer-${++this.peerSeq}`;
  }

  private sweep() {
    const now = Date.now();
    for (const [code, { room }] of this.rooms) {
      const empty = room.connectedStudents === 0 && room.teacherCount === 0;
      if ((empty && now - room.lastActivity > IDLE_MS) || now - room.createdAt > MAX_AGE_MS) this.closeRoom(code);
    }
  }
}

const createBody = z.object({ packId: idSchema.default('academie-elementa'), title: liveTitleSchema });
const wsQuery = z.discriminatedUnion('role', [
  z.object({ role: z.literal('teacher'), key: z.string().max(64) }),
  z.object({ role: z.literal('student'), pseudo: z.string().max(64), resume: z.string().max(64).optional() }),
]);

export async function registerLive(app: FastifyInstance, content: ContentStore) {
  const hub = new LiveHub(content);
  hub.start();
  app.addHook('onClose', async () => hub.stop());
  await app.register(websocket, { options: { maxPayload: LIVE.maxMessageBytes } });

  app.post('/api/live', async (req, reply) => {
    const { packId, title } = createBody.parse(req.body);
    return reply.status(201).send(await hub.create(packId, title));
  });

  app.get<{ Params: { code: string } }>('/api/live/:code', async (req, reply) => {
    const code = classCodeSchema.safeParse(req.params.code);
    const entry = code.success ? hub.get(code.data) : undefined;
    if (!entry) return reply.status(404).send({ error: 'not-found', message: 'Aucune classe ouverte avec ce code.' });
    return { code: entry.room.code, title: entry.room.title, packId: entry.packId, students: entry.room.connectedStudents };
  });

  app.delete<{ Params: { code: string } }>('/api/live/:code', async (req, reply) => {
    const code = classCodeSchema.safeParse(req.params.code);
    const entry = code.success ? hub.get(code.data) : undefined;
    if (!entry) return reply.status(404).send({ error: 'not-found' });
    if (!hub.checkKey(entry, req.headers['x-teacher-key'])) return reply.status(403).send({ error: 'forbidden' });
    hub.closeRoom(entry.room.code);
    return { ok: true };
  });

  app.get<{ Params: { code: string } }>('/api/live/:code/ws', { websocket: true }, (socket, req) => {
    const refuse = (message: string) => {
      socket.send(JSON.stringify({ t: 'error', message } satisfies ServerMessage));
      socket.close(4000, 'refusé');
    };
    const code = classCodeSchema.safeParse(req.params.code);
    const entry = code.success ? hub.get(code.data) : undefined;
    if (!entry) return refuse('Aucune classe ouverte avec ce code.');
    const query = wsQuery.safeParse(req.query);
    if (!query.success) return refuse('Paramètres de connexion invalides.');

    const { room } = entry;
    const peer = new SocketPeer(hub.nextPeerId(), query.data.role, socket);
    if (query.data.role === 'teacher') {
      if (!hub.checkKey(entry, query.data.key)) return refuse('Clé enseignant·e invalide.');
      room.joinTeacher(peer);
    } else {
      const joined = room.joinStudent(peer, query.data.pseudo, query.data.resume);
      if (!joined.ok) return refuse(joined.reason);
    }

    socket.on('message', (data, isBinary) => {
      if (isBinary) return;
      let raw: unknown;
      try {
        raw = JSON.parse(data.toString());
      } catch {
        return peer.send({ t: 'error', message: 'JSON invalide' });
      }
      const error = room.handle(peer.id, raw);
      if (error && error !== 'trop de messages') peer.send({ t: 'error', message: error });
    });
    socket.on('close', () => room.leave(peer.id));
    socket.on('error', () => room.leave(peer.id));
  });

  return hub;
}
