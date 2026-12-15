/**
 * Système d'expérience. Courbe : passer du niveau L au niveau L+1 coûte 100 × L XP.
 * XP cumulée pour atteindre le niveau L : 50 × L × (L − 1).
 */
export const MAX_LEVEL = 30;

export const LEVEL_TITLES: readonly string[] = [
  'Curieux·se',
  'Apprenti·e',
  'Préparateur·rice',
  'Expérimentateur·rice',
  'Analyste',
  'Chimiste',
  'Chercheur·se',
  'Maître·sse des éléments',
];

export function xpForLevel(level: number): number {
  const l = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return 50 * l * (l - 1);
}

export interface LevelInfo {
  level: number;
  title: string;
  /** XP acquise dans le niveau courant. */
  current: number;
  /** XP nécessaire pour passer au niveau suivant (0 au niveau max). */
  needed: number;
  progress: number;
}

export function levelFromXp(totalXp: number): LevelInfo {
  const xp = Math.max(0, Math.floor(totalXp));
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level++;
  const base = xpForLevel(level);
  const nextAt = level < MAX_LEVEL ? xpForLevel(level + 1) : base;
  const needed = nextAt - base;
  const current = xp - base;
  return {
    level,
    title: LEVEL_TITLES[Math.min(LEVEL_TITLES.length - 1, Math.floor((level - 1) / 2))] ?? LEVEL_TITLES[0]!,
    current,
    needed,
    progress: needed === 0 ? 1 : current / needed,
  };
}
