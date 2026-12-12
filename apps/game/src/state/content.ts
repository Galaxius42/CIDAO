import { loadPack, type ContentPack } from '@elementa/core';

/** Base des fichiers de contenu (servis statiquement, cf. vite.config.ts / Caddyfile). */
export const CONTENT_BASE: string = import.meta.env.VITE_CONTENT_BASE ?? './content';
export const DEFAULT_PACK: string = import.meta.env.VITE_PACK ?? 'academie-elementa';

export function packUrl(packId: string, file = ''): string {
  return `${CONTENT_BASE}/packs/${packId}/${file}`;
}

export async function fetchPack(packId = DEFAULT_PACK): Promise<ContentPack> {
  return loadPack(async (rel) => {
    const res = await fetch(packUrl(packId, rel), { cache: 'no-cache' });
    if (!res.ok) throw new Error(`Impossible de charger ${rel} (${res.status})`);
    return res.json();
  });
}
