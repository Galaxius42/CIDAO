/**
 * Pack d'art actif (registre graphique, cf. packages/core/src/art.ts).
 * Choix : paramètre d'URL `?art=lpc`, sinon réglage du joueur, sinon le pack par défaut (« lpc » ;
 * `VITE_DEFAULT_ART` le change, ex. les tests e2e historiques en « classic »). Repli ultime : « classic ».
 */
import { artPackChain, artPackSchema, resolveArtAsset, type ArtAsset, type ArtPack, type CharacterAsset, type PropAsset } from '@elementa/core';
import { CONTENT_BASE } from './content';

export const ART_PACKS = [
  { id: 'classic', label: 'Classique (16 px)' },
  { id: 'lpc', label: 'Art Benchmark — LPC (32 px)' },
] as const;
/** Pack racine de la chaîne de replis (toujours présent). */
export const FALLBACK_ART = 'classic';
/** Pack proposé par défaut aux joueurs : les nouvelles régions (rivière d'Argent…) n'existent qu'en LPC. */
export const DEFAULT_ART: string = (import.meta.env.VITE_DEFAULT_ART as string | undefined) || 'lpc';

export function artPackUrl(packId: string, file = ''): string {
  return new URL(file, new URL(`${CONTENT_BASE}/art/${packId}/`, location.href)).toString();
}

export interface ArtState {
  id: string;
  packs: Map<string, ArtPack>;
  chain: ArtPack[];
}

let current: ArtState | null = null;

export function requestedArtPack(saved?: string): string {
  const fromUrl = new URLSearchParams(location.search).get('art');
  const id = fromUrl || saved || DEFAULT_ART;
  return ART_PACKS.some((p) => p.id === id) || /^vendor-[a-z0-9-]+$/.test(id) ? id : DEFAULT_ART;
}

/** Charge le pack demandé et ses replis. Un pack absent (ex. pack commercial non importé) retombe sur « classic ». */
export async function loadArt(id: string): Promise<ArtState> {
  const packs = new Map<string, ArtPack>();
  let next: string | undefined = id;
  while (next && !packs.has(next)) {
    const res: Response = await fetch(artPackUrl(next, 'artpack.json'), { cache: 'no-cache' }).catch(() => new Response(null, { status: 404 }));
    if (!res.ok) {
      console.warn(`Pack d'art « ${next} » introuvable : repli sur « ${FALLBACK_ART} ».`);
      if (next === FALLBACK_ART) throw new Error('Pack d’art « classic » introuvable');
      next = FALLBACK_ART;
      continue;
    }
    const pack = artPackSchema.parse(await res.json());
    packs.set(pack.id, pack);
    next = pack.fallback;
  }
  const first = packs.has(id) ? id : FALLBACK_ART;
  current = { id: first, packs, chain: artPackChain(packs, first) };
  document.documentElement.dataset.art = first;
  // Interface v2 (design system de la refonte) avec tout pack autre que l'art historique.
  document.documentElement.dataset.ui = first === FALLBACK_ART ? 'classic' : 'v2';
  return current;
}

export function art(): ArtState {
  if (!current) throw new Error('Pack d’art non chargé');
  return current;
}

export function artAsset(id: string): { pack: ArtPack; asset: ArtAsset } | null {
  return resolveArtAsset(art().packs, art().id, id);
}

export function characterAsset(id: string): { pack: ArtPack; asset: CharacterAsset } | null {
  const r = artAsset(id);
  return r && r.asset.category === 'character' ? { pack: r.pack, asset: r.asset } : null;
}

export function propAsset(id: string): { pack: ArtPack; asset: PropAsset } | null {
  const r = artAsset(id);
  return r && r.asset.category === 'prop' ? { pack: r.pack, asset: r.asset } : null;
}

/** Carte propre au pack d'art pour un identifiant métier de carte (sinon celle du pack de contenu). */
export function artMap(mapId: string): { pack: ArtPack; file: string } | null {
  for (const pack of art().chain) if (pack.maps[mapId]) return { pack, file: pack.maps[mapId]! };
  return null;
}

/** Taille de tuile de référence du pack actif (16 classique, 32 LPC). */
export function artTileSize(): number {
  return art().chain[0]?.tileSize ?? 16;
}

/** Portrait (URL) d'un personnage, ou null pour le découpage historique de la feuille. */
export function portraitUrl(id: string): string | null {
  const r = characterAsset(id);
  return r?.asset.portrait?.file ? artPackUrl(r.pack.id, r.asset.portrait.file) : null;
}

/**
 * Une carte est-elle jouable avec le pack d'art actif ? Elle l'est si le pack (ou un de ses replis)
 * en fournit une version, ou si le contenu en a une version classique.
 */
export function mapPlayable(map: { id: string; file?: string }): boolean {
  return !!map.file || !!artMap(map.id);
}
