/**
 * Mode classe en direct (multijoueur) : protocole et logique d'une salle.
 *
 * Tout est pur et sans E/S : la salle ne connaît que des « pairs » abstraits (`LivePeer`)
 * auxquels elle envoie des messages. Le serveur branche des WebSocket dessus, les tests
 * des faux pairs. Principes de sûreté pour des mineur·es :
 * - pas de discussion libre : seulement des réactions définies dans le contenu (`emotes.json`) ;
 * - un pseudo court, sans données personnelles exigées ;
 * - l'enseignant·e voit tout le monde, lance les défis et peut retirer un·e élève.
 */
import { z } from 'zod';
import { directionSchema, idSchema, type Direction } from './schemas';

export const LIVE = {
  /** Élèves maximum par salle. */
  maxPlayers: 40,
  /** Nombre de tenues d'avatar distinctes (feuilles `classmate-<n>`). */
  looks: 6,
  /** Période d'envoi des positions (ms). */
  tickMs: 100,
  /** Messages par seconde tolérés par pair (seau à jetons). */
  ratePerSecond: 30,
  /** Délai minimal entre deux réactions d'un·e même élève (ms). */
  emoteCooldownMs: 1200,
  /** Taille maximale d'un message (octets). */
  maxMessageBytes: 2048,
} as const;

/** Alphabet des codes de classe : sans 0/O, 1/I/L, pour la dictée au tableau. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const classCodeSchema = z
  .string()
  .trim()
  .transform((s) => s.toUpperCase())
  .pipe(z.string().regex(/^[A-HJKMNP-Z2-9]{6}$/, 'code de classe à 6 caractères attendu'));

export const pseudoSchema = z
  .string()
  .trim()
  .transform((s) => s.replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(2, 'pseudo trop court (2 caractères minimum)')
      .max(16, 'pseudo trop long (16 caractères maximum)')
      .regex(/^[\p{L}\p{N}][\p{L}\p{N} _'·-]*$/u, 'lettres, chiffres, espace, tiret et apostrophe uniquement'),
  );

export const liveTitleSchema = z.string().trim().min(1).max(60);

/** Clé d'une cible de mini-jeu : symbole (banc atomique) ou identifiant (balance). */
const targetKeySchema = z.string().min(1).max(64);
const coord = z.number().finite().min(-64).max(16384);

/* ------------------------------------------------------------------ */
/* Messages                                                            */
/* ------------------------------------------------------------------ */

export const studentMessageSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('move'), x: coord, y: coord, facing: directionSchema, moving: z.boolean(), zone: idSchema.nullable() }),
  z.object({ t: z.literal('emote'), emote: idSchema }),
  z.object({ t: z.literal('result'), challengeId: z.string().max(32), success: z.boolean(), attempts: z.number().int().min(0).max(999) }),
]);
export type StudentMessage = z.infer<typeof studentMessageSchema>;

export const teacherMessageSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('challenge'), minigameId: idSchema, target: targetKeySchema }),
  z.object({ t: z.literal('stop-challenge') }),
  z.object({ t: z.literal('kick'), playerId: z.string().max(32) }),
]);
export type TeacherMessage = z.infer<typeof teacherMessageSchema>;

export interface LivePlayer {
  id: string;
  pseudo: string;
  look: number;
  x: number;
  y: number;
  facing: Direction;
  moving: boolean;
  zone: string | null;
  connected: boolean;
}

export interface LiveChallenge {
  id: string;
  minigameId: string;
  target: string;
  startedAt: number;
}

export interface LiveResult {
  playerId: string;
  challengeId: string;
  success: boolean;
  attempts: number;
  at: number;
}

/** Position compacte : [id, x, y, direction (0 bas, 1 gauche, 2 droite, 3 haut), en mouvement (0/1)]. */
export type PositionTuple = [string, number, number, number, number];
export const DIRECTIONS: Direction[] = ['down', 'left', 'right', 'up'];

export type ServerMessage =
  | {
      t: 'welcome';
      role: 'student' | 'teacher';
      you: LivePlayer | null;
      /** Secret de reprise (élève) : permet de retrouver sa place après une coupure réseau. */
      resume: string | null;
      room: { code: string; title: string };
      players: LivePlayer[];
      challenge: LiveChallenge | null;
      results: LiveResult[];
    }
  | { t: 'join'; player: LivePlayer }
  /** `removed` : retiré·e par l'enseignant·e (sinon simple déconnexion, la place est gardée). */
  | { t: 'leave'; id: string; removed?: boolean }
  | { t: 'state'; p: PositionTuple[] }
  | { t: 'zone'; id: string; zone: string | null }
  | { t: 'emote'; id: string; emote: string }
  | { t: 'challenge'; challenge: LiveChallenge | null }
  | { t: 'result'; result: LiveResult }
  | { t: 'kicked' }
  | { t: 'closed' }
  | { t: 'error'; message: string };

/* ------------------------------------------------------------------ */
/* Salle                                                               */
/* ------------------------------------------------------------------ */

export interface LivePeer {
  readonly id: string;
  readonly role: 'student' | 'teacher';
  send(msg: ServerMessage): void;
  close(): void;
}

export interface LiveRoomOptions {
  code: string;
  title: string;
  /** Réaction autorisée par le contenu ? */
  isValidEmote: (id: string) => boolean;
  /** Cible de mini-jeu existante dans le contenu ? */
  isValidChallenge: (minigameId: string, target: string) => boolean;
  now?: () => number;
  randomId?: () => string;
}

interface Seat {
  player: LivePlayer;
  resume: string;
  peer: LivePeer | null;
  dirty: boolean;
  lastEmote: number;
}

interface Bucket {
  tokens: number;
  last: number;
}

export type JoinResult = { ok: true; player: LivePlayer | null } | { ok: false; reason: string };

export function randomToken(length = 16): string {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('');
}

export function randomClassCode(): string {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

export class LiveRoom {
  readonly code: string;
  readonly title: string;
  readonly createdAt: number;
  private seats = new Map<string, Seat>();
  private teachers = new Map<string, LivePeer>();
  private peerSeat = new Map<string, string>();
  private buckets = new Map<string, Bucket>();
  private challenge: LiveChallenge | null = null;
  private results = new Map<string, LiveResult>();
  private lookCursor = 0;
  /** Dernière activité (connexion, message) : sert à fermer les salles abandonnées. */
  lastActivity: number;
  private readonly now: () => number;
  private readonly randomId: () => string;

  constructor(private readonly opts: LiveRoomOptions) {
    this.code = opts.code;
    this.title = opts.title;
    this.now = opts.now ?? (() => Date.now());
    this.randomId = opts.randomId ?? (() => randomToken(10));
    this.createdAt = this.now();
    this.lastActivity = this.createdAt;
  }

  get connectedStudents(): number {
    let n = 0;
    for (const s of this.seats.values()) if (s.peer) n++;
    return n;
  }

  get teacherCount(): number {
    return this.teachers.size;
  }

  /** Élève : nouvelle place, ou reprise de sa place avec le secret `resume`. */
  joinStudent(peer: LivePeer, rawPseudo: unknown, resume?: string | null): JoinResult {
    this.lastActivity = this.now();
    let seat = resume ? [...this.seats.values()].find((s) => s.resume === resume) : undefined;
    if (seat?.peer) {
      // Même élève, nouvel onglet ou reconnexion avant la détection de coupure : l'ancien pair s'efface.
      const old = seat.peer;
      this.peerSeat.delete(old.id);
      seat.peer = null;
      old.close();
    }
    if (!seat) {
      const parsed = pseudoSchema.safeParse(rawPseudo);
      if (!parsed.success) return { ok: false, reason: parsed.error.issues[0]?.message ?? 'pseudo invalide' };
      if (this.seats.size >= LIVE.maxPlayers) return { ok: false, reason: 'La classe est complète.' };
      const player: LivePlayer = {
        id: this.randomId(),
        pseudo: this.uniquePseudo(parsed.data),
        look: this.lookCursor++ % LIVE.looks,
        x: -1,
        y: -1,
        facing: 'down',
        moving: false,
        zone: null,
        connected: true,
      };
      seat = { player, resume: randomToken(), peer: null, dirty: false, lastEmote: -Infinity };
      this.seats.set(player.id, seat);
    }
    seat.peer = peer;
    seat.player.connected = true;
    this.peerSeat.set(peer.id, seat.player.id);
    peer.send({
      t: 'welcome',
      role: 'student',
      you: seat.player,
      resume: seat.resume,
      room: { code: this.code, title: this.title },
      players: this.visiblePlayers().filter((p) => p.id !== seat!.player.id),
      challenge: this.challenge,
      results: [],
    });
    this.broadcast({ t: 'join', player: seat.player }, peer.id);
    return { ok: true, player: seat.player };
  }

  joinTeacher(peer: LivePeer): JoinResult {
    this.lastActivity = this.now();
    this.teachers.set(peer.id, peer);
    peer.send({
      t: 'welcome',
      role: 'teacher',
      you: null,
      resume: null,
      room: { code: this.code, title: this.title },
      players: [...this.seats.values()].map((s) => s.player),
      challenge: this.challenge,
      results: [...this.results.values()],
    });
    return { ok: true, player: null };
  }

  /** Déconnexion d'un pair : l'élève garde sa place (et ses résultats) pour une éventuelle reprise. */
  leave(peerId: string): void {
    if (this.teachers.delete(peerId)) return;
    this.buckets.delete(peerId);
    const seatId = this.peerSeat.get(peerId);
    if (!seatId) return;
    this.peerSeat.delete(peerId);
    const seat = this.seats.get(seatId);
    if (!seat || seat.peer?.id !== peerId) return;
    seat.peer = null;
    seat.player.connected = false;
    seat.player.moving = false;
    this.broadcast({ t: 'leave', id: seatId });
  }

  /** Message brut reçu d'un pair (déjà décodé du JSON). Retourne une erreur lisible ou null. */
  handle(peerId: string, raw: unknown): string | null {
    if (!this.allow(peerId)) return 'trop de messages';
    this.lastActivity = this.now();
    const teacher = this.teachers.get(peerId);
    if (teacher) {
      const parsed = teacherMessageSchema.safeParse(raw);
      if (!parsed.success) return 'message invalide';
      return this.handleTeacher(parsed.data);
    }
    const seat = this.seats.get(this.peerSeat.get(peerId) ?? '');
    if (!seat) return 'inconnu·e dans cette classe';
    const parsed = studentMessageSchema.safeParse(raw);
    if (!parsed.success) return 'message invalide';
    return this.handleStudent(seat, parsed.data);
  }

  /** À appeler toutes les `LIVE.tickMs` : diffuse les positions qui ont changé. */
  tick(): void {
    const p: PositionTuple[] = [];
    for (const seat of this.seats.values()) {
      if (!seat.dirty || !seat.peer) continue;
      seat.dirty = false;
      const { id, x, y, facing, moving } = seat.player;
      p.push([id, Math.round(x), Math.round(y), DIRECTIONS.indexOf(facing), moving ? 1 : 0]);
    }
    if (p.length) this.broadcast({ t: 'state', p });
  }

  /** Ferme la salle : tout le monde est prévenu puis déconnecté. */
  close(): void {
    for (const peer of this.allPeers()) {
      peer.send({ t: 'closed' });
      peer.close();
    }
    this.teachers.clear();
    this.peerSeat.clear();
    for (const s of this.seats.values()) s.peer = null;
  }

  /* ------------------------------------------------------------------ */

  private handleStudent(seat: Seat, msg: StudentMessage): string | null {
    const p = seat.player;
    switch (msg.t) {
      case 'move': {
        if (p.x !== msg.x || p.y !== msg.y || p.facing !== msg.facing || p.moving !== msg.moving) seat.dirty = true;
        Object.assign(p, { x: msg.x, y: msg.y, facing: msg.facing, moving: msg.moving });
        if (p.zone !== msg.zone) {
          p.zone = msg.zone;
          this.broadcast({ t: 'zone', id: p.id, zone: p.zone });
        }
        return null;
      }
      case 'emote': {
        if (!this.opts.isValidEmote(msg.emote)) return 'réaction inconnue';
        const t = this.now();
        if (t - seat.lastEmote < LIVE.emoteCooldownMs) return null; // ignoré silencieusement
        seat.lastEmote = t;
        this.broadcast({ t: 'emote', id: p.id, emote: msg.emote });
        return null;
      }
      case 'result': {
        if (!this.challenge || msg.challengeId !== this.challenge.id) return 'aucun défi en cours';
        const key = `${p.id}:${this.challenge.id}`;
        const prev = this.results.get(key);
        if (prev?.success) return null; // un défi réussi le reste
        const result: LiveResult = { playerId: p.id, challengeId: this.challenge.id, success: msg.success, attempts: msg.attempts, at: this.now() };
        this.results.set(key, result);
        this.toTeachers({ t: 'result', result });
        return null;
      }
    }
  }

  private handleTeacher(msg: TeacherMessage): string | null {
    switch (msg.t) {
      case 'challenge': {
        if (!this.opts.isValidChallenge(msg.minigameId, msg.target)) return 'cible de mini-jeu introuvable';
        this.challenge = { id: this.randomId(), minigameId: msg.minigameId, target: msg.target, startedAt: this.now() };
        this.broadcast({ t: 'challenge', challenge: this.challenge });
        return null;
      }
      case 'stop-challenge': {
        this.challenge = null;
        this.broadcast({ t: 'challenge', challenge: null });
        return null;
      }
      case 'kick': {
        const seat = this.seats.get(msg.playerId);
        if (!seat) return 'élève introuvable';
        this.seats.delete(msg.playerId);
        for (const key of [...this.results.keys()]) if (key.startsWith(`${msg.playerId}:`)) this.results.delete(key);
        if (seat.peer) {
          this.peerSeat.delete(seat.peer.id);
          seat.peer.send({ t: 'kicked' });
          seat.peer.close();
        }
        this.broadcast({ t: 'leave', id: msg.playerId, removed: true });
        return null;
      }
    }
  }

  private uniquePseudo(pseudo: string): string {
    const taken = new Set([...this.seats.values()].map((s) => s.player.pseudo.toLowerCase()));
    if (!taken.has(pseudo.toLowerCase())) return pseudo;
    for (let n = 2; ; n++) {
      const candidate = `${pseudo.slice(0, 13)} ${n}`;
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
  }

  private visiblePlayers(): LivePlayer[] {
    return [...this.seats.values()].filter((s) => s.peer).map((s) => s.player);
  }

  private allow(peerId: string): boolean {
    const t = this.now();
    const b = this.buckets.get(peerId) ?? { tokens: LIVE.ratePerSecond, last: t };
    b.tokens = Math.min(LIVE.ratePerSecond, b.tokens + ((t - b.last) / 1000) * LIVE.ratePerSecond);
    b.last = t;
    this.buckets.set(peerId, b);
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }

  private *allPeers(): Iterable<LivePeer> {
    yield* this.teachers.values();
    for (const s of this.seats.values()) if (s.peer) yield s.peer;
  }

  private toTeachers(msg: ServerMessage): void {
    for (const t of this.teachers.values()) t.send(msg);
  }

  /** Envoie à tout le monde (enseignant·es compris), sauf éventuellement un pair. */
  private broadcast(msg: ServerMessage, exceptPeerId?: string): void {
    for (const peer of this.allPeers()) if (peer.id !== exceptPeerId) peer.send(msg);
  }
}
