import type { ContentPack, Dialogue, Interactable, MapEdit, MapObjectView, MinigameConfig, Npc, PackManifest, Quest, Side, TiledMap } from '@elementa/core';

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

export interface Preview {
  origin: 'api' | 'game';
  src: string;
  frame?: { w: number; h: number };
}

export interface WorldInfo {
  spawns: string[];
  sprites: { id: string; description: string; preview: Preview }[];
  zones: { id: string; title: string }[];
  props: { id: string; description: string; packs: string[] }[];
}

export interface AppearanceUpload {
  id: string;
  name: string;
  authors: string[];
  license: string;
  url?: string;
  /** PNG encodés en base64. */
  sheet: string;
  portrait?: string;
}

export interface AppearanceResult {
  id: string;
  format: 'ulpc' | 'lpc' | 'classic';
  label: string;
  animations: string[];
  files: string[];
}

export interface MapVariant {
  id: string;
  label: string;
  width: number;
  height: number;
  tile: number;
}

export interface MapSummary {
  id: string;
  title: string;
  variants: MapVariant[];
}

/** Carte Tiled telle que servie au studio : images des tilesets en URL de l'API. */
export type StudioMap = TiledMap;

export interface MapView {
  map: StudioMap;
  objects: MapObjectView[];
  file: string;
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
  world: (packId: string) => request<WorldInfo>(`/packs/${packId}/world`),
  saveNpc: (packId: string, npc: Npc, placement?: { near: string; side: Side }) =>
    request<{ npc: Npc; created: boolean; dialogueCreated: boolean; packVersion: string }>(`/packs/${packId}/npcs/${npc.id}`, {
      method: 'PUT',
      body: JSON.stringify({ npc, placement }),
    }),
  deleteNpc: (packId: string, id: string) => request<{ packVersion: string }>(`/packs/${packId}/npcs/${id}`, { method: 'DELETE' }),
  saveQuest: (packId: string, q: Quest) =>
    request<{ quest: Quest; created: boolean; packVersion: string }>(`/packs/${packId}/quests/${q.id}`, { method: 'PUT', body: JSON.stringify(q) }),
  deleteQuest: (packId: string, id: string) => request<{ packVersion: string }>(`/packs/${packId}/quests/${id}`, { method: 'DELETE' }),
  reorderQuests: (packId: string, order: string[]) =>
    request<{ packVersion: string }>(`/packs/${packId}/quest-order`, { method: 'PUT', body: JSON.stringify({ order }) }),
  importAppearance: (body: AppearanceUpload) => request<AppearanceResult>('/art/appearances', { method: 'POST', body: JSON.stringify(body) }),
  maps: (packId: string) => request<MapSummary[]>(`/packs/${packId}/maps`),
  mapView: (packId: string, mapId: string, variant: string) => request<MapView>(`/packs/${packId}/maps/${mapId}/${variant}`),
  saveMap: (packId: string, mapId: string, variant: string, edits: MapEdit[]) =>
    request<{ objects: MapObjectView[]; packVersion: string }>(`/packs/${packId}/maps/${mapId}/${variant}`, { method: 'PUT', body: JSON.stringify({ edits }) }),
  saveInteractable: (packId: string, it: Interactable, place?: { variant: string; x: number; y: number }) =>
    request<{ interactable: Interactable; created: boolean; packVersion: string }>(`/packs/${packId}/interactables/${it.id}`, {
      method: 'PUT',
      body: JSON.stringify({ interactable: it, place }),
    }),
  deleteInteractable: (packId: string, id: string) => request<{ packVersion: string }>(`/packs/${packId}/interactables/${id}`, { method: 'DELETE' }),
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

export const GAME_URL: string = import.meta.env.VITE_GAME_URL ?? 'http://localhost:5173';

/** URL d'un aperçu : image servie par l'API (packs d'art) ou par le jeu (feuilles historiques). */
/** URL d'une image servie par l'API (chemins `/api/...` renvoyés par le serveur). */
export const apiUrl = (src: string) => src.replace(/^\/api/, BASE);

export const previewUrl = (p: Preview) => (p.origin === 'api' ? p.src.replace(/^\/api/, BASE) : `${GAME_URL.replace(/\/$/, '')}/${p.src}`);
