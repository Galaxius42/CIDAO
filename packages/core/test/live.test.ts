import { describe, expect, it } from 'vitest';
import { LIVE, LiveRoom, classCodeSchema, pseudoSchema, randomClassCode, type LivePeer, type ServerMessage } from '../src';
import { readPack } from './helpers';

class FakePeer implements LivePeer {
  inbox: ServerMessage[] = [];
  closed = false;
  constructor(
    readonly id: string,
    readonly role: 'student' | 'teacher' = 'student',
  ) {}
  send(msg: ServerMessage) {
    this.inbox.push(msg);
  }
  close() {
    this.closed = true;
  }
  last<T extends ServerMessage['t']>(t: T): Extract<ServerMessage, { t: T }> | undefined {
    return [...this.inbox].reverse().find((m) => m.t === t) as Extract<ServerMessage, { t: T }> | undefined;
  }
}

function makeRoom() {
  let clock = 1_000;
  let ids = 0;
  const room = new LiveRoom({
    code: 'ABC234',
    title: '4e B — atomes',
    isValidEmote: (id) => ['salut', 'aide'].includes(id),
    isValidChallenge: (mg, target) => mg === 'banc-atomique' && target === 'O',
    now: () => clock,
    randomId: () => `id${++ids}`,
  });
  return { room, advance: (ms: number) => (clock += ms) };
}

describe('mode classe — validation', () => {
  it('codes de classe : 6 caractères sans ambiguïté, saisie tolérante', () => {
    expect(classCodeSchema.parse(' abc234 ')).toBe('ABC234');
    expect(classCodeSchema.safeParse('ABC10O').success).toBe(false); // 1, 0 et O exclus
    for (let i = 0; i < 50; i++) expect(classCodeSchema.safeParse(randomClassCode()).success).toBe(true);
  });

  it('pseudos : courts, sans caractères de contrôle ni balises', () => {
    expect(pseudoSchema.parse('  Inès   B ')).toBe('Inès B');
    expect(pseudoSchema.safeParse('A').success).toBe(false);
    expect(pseudoSchema.safeParse('<script>').success).toBe(false);
    expect(pseudoSchema.safeParse('Un pseudo beaucoup trop long').success).toBe(false);
  });

  it('les réactions du pack sont valides', async () => {
    const pack = await readPack();
    expect(pack.emotes.map((e) => e.id)).toContain('aide');
  });
});

describe('mode classe — salle', () => {
  it('élèves qui se voient, positions diffusées, pseudos dédoublonnés', () => {
    const { room } = makeRoom();
    const prof = new FakePeer('p0', 'teacher');
    const a = new FakePeer('a');
    const b = new FakePeer('b');
    room.joinTeacher(prof);
    expect(room.joinStudent(a, 'Inès')).toMatchObject({ ok: true });
    const jb = room.joinStudent(b, 'inès');
    expect(jb.ok && jb.player?.pseudo).toBe('inès 2');

    // b voit a à l'arrivée, a est prévenu de b, le prof aussi
    expect(b.last('welcome')!.players.map((p) => p.pseudo)).toEqual(['Inès']);
    expect(a.last('join')!.player.pseudo).toBe('inès 2');
    expect(prof.last('join')).toBeDefined();
    expect(a.last('welcome')!.you!.look).not.toBe(b.last('welcome')!.you!.look);

    room.handle('a', { t: 'move', x: 100.4, y: 50, facing: 'left', moving: true, zone: 'cour' });
    room.tick();
    expect(b.last('state')!.p).toEqual([[a.last('welcome')!.you!.id, 100, 50, 1, 1]]);
    expect(prof.last('zone')).toMatchObject({ zone: 'cour' });
    // rien n'a bougé : pas de nouvel envoi
    b.inbox = [];
    room.tick();
    expect(b.inbox).toEqual([]);
  });

  it('messages invalides refusés, débit limité', () => {
    const { room, advance } = makeRoom();
    const a = new FakePeer('a');
    room.joinStudent(a, 'Léo');
    expect(room.handle('a', { t: 'move', x: 'beaucoup', y: 0 })).toBe('message invalide');
    expect(room.handle('a', { t: 'challenge', minigameId: 'banc-atomique', target: 'O' })).toBe('message invalide'); // élève ≠ prof
    expect(room.handle('a', { t: 'emote', emote: 'insulte' })).toBe('réaction inconnue');
    let refused = 0;
    for (let i = 0; i < 100; i++) if (room.handle('a', { t: 'move', x: i, y: 0, facing: 'down', moving: true, zone: null }) === 'trop de messages') refused++;
    expect(refused).toBeGreaterThan(60);
    advance(1000);
    expect(room.handle('a', { t: 'move', x: 1, y: 0, facing: 'down', moving: false, zone: null })).toBeNull();
  });

  it('réactions : diffusées à tous, avec un délai anti-spam', () => {
    const { room, advance } = makeRoom();
    const prof = new FakePeer('p0', 'teacher');
    const a = new FakePeer('a');
    const b = new FakePeer('b');
    room.joinTeacher(prof);
    room.joinStudent(a, 'Léo');
    room.joinStudent(b, 'Nour');
    room.handle('a', { t: 'emote', emote: 'aide' });
    room.handle('a', { t: 'emote', emote: 'aide' });
    expect(b.inbox.filter((m) => m.t === 'emote')).toHaveLength(1);
    expect(prof.last('emote')).toMatchObject({ emote: 'aide' });
    advance(LIVE.emoteCooldownMs);
    room.handle('a', { t: 'emote', emote: 'salut' });
    expect(b.inbox.filter((m) => m.t === 'emote')).toHaveLength(2);
  });

  it('défi de classe : lancé par le prof, résultats remontés, réussite définitive', () => {
    const { room } = makeRoom();
    const prof = new FakePeer('p0', 'teacher');
    const a = new FakePeer('a');
    room.joinTeacher(prof);
    room.joinStudent(a, 'Léo');
    expect(room.handle('p0', { t: 'challenge', minigameId: 'banc-atomique', target: 'Xx' })).toBe('cible de mini-jeu introuvable');
    expect(room.handle('p0', { t: 'challenge', minigameId: 'banc-atomique', target: 'O' })).toBeNull();
    const challenge = a.last('challenge')!.challenge!;
    expect(challenge.target).toBe('O');

    expect(room.handle('a', { t: 'result', challengeId: 'ancien', success: true, attempts: 1 })).toBe('aucun défi en cours');
    room.handle('a', { t: 'result', challengeId: challenge.id, success: false, attempts: 1 });
    room.handle('a', { t: 'result', challengeId: challenge.id, success: true, attempts: 2 });
    room.handle('a', { t: 'result', challengeId: challenge.id, success: false, attempts: 3 });
    expect(prof.inbox.filter((m) => m.t === 'result')).toHaveLength(2);
    expect(prof.last('result')!.result).toMatchObject({ success: true, attempts: 2 });

    // un prof qui rouvre le studio retrouve les résultats
    const prof2 = new FakePeer('p1', 'teacher');
    room.joinTeacher(prof2);
    expect(prof2.last('welcome')!.results).toHaveLength(1);

    room.handle('p0', { t: 'stop-challenge' });
    expect(a.last('challenge')!.challenge).toBeNull();
  });

  it('reprise après coupure réseau et retrait par le prof', () => {
    const { room } = makeRoom();
    const prof = new FakePeer('p0', 'teacher');
    const a = new FakePeer('a');
    const b = new FakePeer('b');
    room.joinTeacher(prof);
    room.joinStudent(a, 'Léo');
    room.joinStudent(b, 'Nour');
    const { you, resume } = a.last('welcome')!;

    room.leave('a');
    expect(b.last('leave')).toEqual({ t: 'leave', id: you!.id });
    expect(room.connectedStudents).toBe(1);

    const a2 = new FakePeer('a2');
    room.joinStudent(a2, 'peu importe', resume);
    expect(a2.last('welcome')!.you).toMatchObject({ id: you!.id, pseudo: 'Léo', connected: true });
    expect(room.connectedStudents).toBe(2);

    room.handle('p0', { t: 'kick', playerId: you!.id });
    expect(a2.last('kicked')).toBeDefined();
    expect(a2.closed).toBe(true);
    expect(b.last('leave')).toMatchObject({ id: you!.id, removed: true });
    // le secret de reprise ne permet plus de revenir à cette place
    const a3 = new FakePeer('a3');
    const again = room.joinStudent(a3, 'Léo', resume);
    expect(again.ok && again.player?.id).not.toBe(you!.id);
  });

  it('classe complète', () => {
    const { room } = makeRoom();
    for (let i = 0; i < LIVE.maxPlayers; i++) expect(room.joinStudent(new FakePeer(`s${i}`), `Élève ${i}`).ok).toBe(true);
    expect(room.joinStudent(new FakePeer('x'), 'Retard')).toEqual({ ok: false, reason: 'La classe est complète.' });
  });
});
