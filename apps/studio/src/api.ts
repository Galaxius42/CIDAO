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
  const res = await fetch(`${BASE}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } });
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
  fromTemplate: (packId: string, templateId: string, newId: string, values: Record<string, string>) =>
    request<{ kind: string; item: { id: string } }>(`/packs/${packId}/from-template`, {
      method: 'POST',
      body: JSON.stringify({ templateId, newId, values }),
    }),
};
export const PACK_ID = 'academie-elementa';
