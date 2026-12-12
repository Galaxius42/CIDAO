/**
 * Sauvegarde de démonstration : localStorage (source de vérité locale) + copie
 * « best effort » sur le serveur (`PUT /api/saves/:slot`) quand il est disponible.
 */
import { parseSave, type SaveData } from '@elementa/core';

const KEY = 'elementa:save:demo';
const API = import.meta.env.VITE_API_BASE ?? '/api';

export function loadLocalSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? parseSave(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function persistSave(save: SaveData): void {
  localStorage.setItem(KEY, JSON.stringify(save));
  void fetch(`${API}/saves/demo`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(save),
  }).catch(() => {
    /* serveur absent : la sauvegarde locale suffit en démo */
  });
}

export function deleteLocalSave(): void {
  localStorage.removeItem(KEY);
}
