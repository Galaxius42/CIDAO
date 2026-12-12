import type { ContentPack, Dialogue, MinigameConfig, PackManifest } from '@elementa/core';

const BASE: string = import.meta.env.VITE_API_BASE ?? '/api';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly issues: string[] = [],
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  // Content-Type JSON seulement avec un corps : Fastify refuse un corps JSON vide (DELETE).
  const headers = { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers };
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body.message ?? `Erreur ${res.status}`, res.status, body.issues ?? []);
  return body as T;
}

export interface ClassSummary {
  id: string;
  name: string;
  level: string;
  school: string;
  studentCount: number;
  averageXp: number;
  completionRate: number;
  activeLast7Days: number;
  atomsBuilt: number;
  accuracy: number;
}

export interface StudentRow {
  id: string;
  firstName: string;
  lastInitial: string;
  xp: number;
  level: number;
  questStatus: 'inactive' | 'active' | 'completed';
  objectivesDone: number;
  atomsBuilt: number;
  attempts: number;
  accuracy: number | null;
  playTimeMin: number;
  lastSeenAt: string | null;
  difficulties: string[];
}

export interface Template {
  id: string;
  kind: 'dialogue' | 'minigame';
  title: string;
  description: string;
  fields: { key: string; label: string; default: string }[];
}

export interface LiveSession {
  code: string;
  title: string;
  packId: string;
  teacherKey: string;
}

/** URL WebSocket d'une classe en direct (même hôte que l'API, ws:// ou wss://). */
export function liveSocketUrl(code: string, query: Record<string, string>): string {
  const base = new URL(BASE, location.href);
  base.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
  base.pathname = `${base.pathname.replace(/\/$/, '')}/live/${code}/ws`;
  base.search = new URLSearchParams(query).toString();
  return base.toString();
}

export const api = {
  health: () => request<{ ok: boolean; storage: string }>('/health'),
  classes: () => request<ClassSummary[]>('/teacher/classes'),
  classDetail: (id: string) => request<{ classroom: ClassSummary; students: StudentRow[] }>(`/teacher/classes/${id}`),
  packs: () => request<PackManifest[]>('/packs'),
  pack: (id: string) => request<ContentPack>(`/packs/${id}`),
  saveDialogue: (packId: string, d: Dialogue) =>
    request<Dialogue>(`/packs/${packId}/dialogues/${d.id}`, { method: 'PUT', body: JSON.stringify(d) }),
  saveMinigame: (packId: string, m: MinigameConfig) =>
    request<MinigameConfig>(`/packs/${packId}/minigames/${m.id}`, { method: 'PUT', body: JSON.stringify(m) }),
  templates: () => request<Template[]>('/templates'),
  createLive: (packId: string, title: string) =>
    request<LiveSession>('/live', { method: 'POST', body: JSON.stringify({ packId, title }) }),
  closeLive: (code: string, teacherKey: string) =>
    request<{ ok: boolean }>(`/live/${code}`, { method: 'DELETE', headers: { 'x-teacher-key': teacherKey } }),
  fromTemplate: (packId: string, templateId: string, newId: string, values: Record<string, string>) =>
    request<{ kind: string; item: { id: string } }>(`/packs/${packId}/from-template`, {
      method: 'POST',
      body: JSON.stringify({ templateId, newId, values }),
    }),
};
export const PACK_ID = 'academie-elementa';
