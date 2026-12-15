/**
 * Client du mode classe en direct (WebSocket).
 *
 * - L'état « lisible par l'UI » (statut, code, défi…) vit dans le store (`store.get().live`).
 * - Les positions des camarades, mises à jour 10 fois par seconde, vivent dans `classmates`
 *   (Map mutable lue par la scène World à chaque image, sans re-rendu React).
 */
import { DIRECTIONS, minigameTargets, type Direction, type LiveChallenge, type LivePlayer, type ServerMessage } from '@elementa/core';
import { store } from './store';

export interface Classmate {
  player: LivePlayer;
  /** Position cible (la scène interpole jusqu'à elle). */
  tx: number;
  ty: number;
  facing: Direction;
  moving: boolean;
  /** Dernière réaction reçue (horodatage local) : la scène l'affiche au-dessus de l'avatar. */
  emote: { id: string; at: number } | null;
}

export type LiveStatus = 'connecting' | 'online' | 'reconnecting' | 'ended';

export interface LiveState {
  status: LiveStatus;
  code: string;
  title: string;
  me: LivePlayer | null;
  online: number;
  challenge: LiveChallenge | null;
  /** Identifiant du dernier défi réussi par l'élève. */
  challengeDone: string | null;
  /** Raison de fin (retiré·e, classe fermée, refus…). */
  ended: string | null;
}

export const classmates = new Map<string, Classmate>();
/** Ma dernière réaction (affichée au-dessus de mon avatar). */
export const myEmote: { current: { id: string; at: number } | null } = { current: null };

let socket: WebSocket | null = null;
let pseudo = '';
let retries = 0;
let retryTimer: number | undefined;
let lastSent = '';

const resumeKey = (code: string) => `elementa:live:${code}`;

function wsUrl(code: string, resume: string | null) {
  const base = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
  const origin = base ? new URL(base, location.href) : new URL(location.href);
  const proto = origin.protocol === 'https:' ? 'wss:' : 'ws:';
  const q = new URLSearchParams({ role: 'student', pseudo });
  if (resume) q.set('resume', resume);
  return `${proto}//${origin.host}/api/live/${code}/ws?${q}`;
}

function patch(p: Partial<LiveState>) {
  const cur = store.get().live;
  if (cur) store.setLive({ ...cur, ...p });
}

function countOnline() {
  let n = 1;
  for (const c of classmates.values()) if (c.player.connected) n++;
  return n;
}

function upsert(player: LivePlayer) {
  const existing = classmates.get(player.id);
  if (existing) {
    existing.player = player;
    existing.tx = player.x;
    existing.ty = player.y;
    return;
  }
  classmates.set(player.id, { player, tx: player.x, ty: player.y, facing: player.facing, moving: player.moving, emote: null });
}

function onMessage(msg: ServerMessage) {
  const live = store.get().live;
  if (!live) return;
  switch (msg.t) {
    case 'welcome': {
      retries = 0;
      classmates.clear();
      msg.players.forEach(upsert);
      if (msg.resume) sessionStorage.setItem(resumeKey(live.code), msg.resume);
      patch({ status: 'online', title: msg.room.title, me: msg.you, challenge: msg.challenge, online: countOnline() });
      break;
    }
    case 'join':
      if (msg.player.id === live.me?.id) break;
      upsert(msg.player);
      patch({ online: countOnline() });
      break;
    case 'leave':
      classmates.delete(msg.id);
      patch({ online: countOnline() });
      break;
    case 'state':
      for (const [id, x, y, dir, moving] of msg.p) {
        const c = classmates.get(id);
        if (!c) continue;
        c.tx = x;
        c.ty = y;
        c.facing = DIRECTIONS[dir] ?? 'down';
        c.moving = moving === 1;
      }
      break;
    case 'zone': {
      const c = classmates.get(msg.id);
      if (c) c.player.zone = msg.zone;
      break;
    }
    case 'emote': {
      const c = classmates.get(msg.id);
      if (c) c.emote = { id: msg.emote, at: performance.now() };
      break;
    }
    case 'challenge': {
      patch({ challenge: msg.challenge });
      if (msg.challenge && msg.challenge.id !== live.challengeDone) {
        store.toast('quest', 'Défi de la classe', challengeInfo(msg.challenge)?.title);
      }
      break;
    }
    case 'kicked':
      end('Tu as été retiré·e de la classe par ton enseignant·e.');
      break;
    case 'closed':
      end('La classe est terminée. Ta partie continue en solo.');
      break;
    case 'error':
      if (store.get().live?.status === 'connecting') end(msg.message);
      break;
    case 'result':
      break;
  }
}

function end(reason: string) {
  window.clearTimeout(retryTimer);
  const code = store.get().live?.code;
  if (code) sessionStorage.removeItem(resumeKey(code));
  const s = socket;
  socket = null;
  s?.close();
  classmates.clear();
  patch({ status: 'ended', ended: reason, online: 0, challenge: null });
  store.toast('info', 'Mode classe', reason);
}

function open() {
  const live = store.get().live;
  if (!live) return;
  const ws = new WebSocket(wsUrl(live.code, sessionStorage.getItem(resumeKey(live.code))));
  socket = ws;
  ws.addEventListener('message', (e) => {
    try {
      onMessage(JSON.parse(String(e.data)) as ServerMessage);
    } catch {
      /* message illisible : ignoré */
    }
  });
  ws.addEventListener('close', () => {
    if (socket !== ws) return; // fermeture volontaire
    socket = null;
    const cur = store.get().live;
    if (!cur || cur.status === 'ended') return;
    // Coupure réseau : on retente avec le secret de reprise (même place, mêmes résultats).
    if (retries >= 8) return end('Connexion à la classe perdue.');
    patch({ status: 'reconnecting' });
    retryTimer = window.setTimeout(open, Math.min(8000, 500 * 2 ** retries++));
  });
}

/** Vérifie le code auprès du serveur (message d'erreur lisible) avant de lancer la partie. */
export async function checkClass(code: string): Promise<{ title: string } | { error: string }> {
  try {
    const r = await fetch(`${(import.meta.env.VITE_API_URL as string | undefined) ?? ''}/api/live/${encodeURIComponent(code)}`);
    if (r.status === 404) return { error: 'Aucune classe ouverte avec ce code. Vérifie-le avec ton enseignant·e.' };
    if (!r.ok) return { error: 'Le serveur de la classe ne répond pas.' };
    return (await r.json()) as { title: string };
  } catch {
    return { error: 'Le serveur de la classe est injoignable.' };
  }
}

export const live = {
  join(code: string, name: string, title = '') {
    live.leave();
    pseudo = name;
    retries = 0;
    lastSent = '';
    store.setLive({ status: 'connecting', code, title, me: null, online: 0, challenge: null, challengeDone: null, ended: null });
    open();
  },

  leave() {
    window.clearTimeout(retryTimer);
    const s = socket;
    socket = null;
    s?.close();
    classmates.clear();
    myEmote.current = null;
    store.setLive(null);
  },

  get online() {
    return store.get().live?.status === 'online' && socket?.readyState === WebSocket.OPEN;
  },

  /** Envoyé par World à 10 Hz ; rien n'est envoyé si rien n'a changé. */
  sendMove(x: number, y: number, facing: Direction, moving: boolean, zone: string | null) {
    if (!live.online) return;
    const msg = JSON.stringify({ t: 'move', x: Math.round(x), y: Math.round(y), facing, moving, zone });
    if (msg === lastSent) return;
    lastSent = msg;
    socket!.send(msg);
  },

  sendEmote(id: string) {
    if (!live.online) return;
    const now = performance.now();
    if (myEmote.current && now - myEmote.current.at < 1200) return;
    myEmote.current = { id, at: now };
    socket!.send(JSON.stringify({ t: 'emote', emote: id }));
  },

  sendResult(challengeId: string, success: boolean, attempts: number) {
    if (success) patch({ challengeDone: challengeId });
    if (!live.online) return;
    socket!.send(JSON.stringify({ t: 'result', challengeId, success, attempts }));
  },
};

/** Intitulé d'un défi, tiré du contenu : la cible (élément, équation, flacon…) et le mini-jeu. */
export function challengeInfo(ch: LiveChallenge): { title: string; minigame: string } | null {
  const mg = store.get().pack?.minigames[ch.minigameId];
  if (!mg) return null;
  const t = minigameTargets(mg).find((x) => x.key === ch.target);
  if (!t) return null;
  // Tests d'ions : on ne dévoile pas l'ion à trouver.
  const title = mg.type === 'ion-tests' ? mg.targets.find((x) => x.id === ch.target)!.label : t.label;
  return { title, minigame: mg.title };
}

/** À appeler après chaque vérification dans un mini-jeu ouvert en mode défi. */
export function reportChallengeAttempt(success: boolean) {
  const s = store.get();
  const ch = s.minigame?.challenge ?? s.reaction?.challenge ?? s.lab?.challenge;
  if (!ch) return;
  ch.attempts++;
  // Activité d'aventure (analyse, rencontre) : résultat traité localement, rien n'est envoyé à la classe.
  if (ch.purpose) return store.activityResult(ch.purpose, success);
  live.sendResult(ch.id, success, ch.attempts);
}

// Retour au menu : on quitte la classe.
store.subscribe(() => {
  const s = store.get();
  if (!s.session && s.live) live.leave();
});
