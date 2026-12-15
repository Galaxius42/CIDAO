/**
 * Format de sauvegarde. Versionné (`schemaVersion`) pour permettre des migrations.
 */
import { z } from 'zod';
import { directionSchema, questStatusSchema } from './schemas';
import { expertProgressSchema } from './expert';

/** v2 : mode Aventure (inventaire, carnet, recettes, rencontres, tenues). Les sauvegardes v1 sont migrées. */
export const SAVE_SCHEMA_VERSION = 2;

export const questProgressSchema = z.object({
  status: questStatusSchema,
  completedObjectives: z.array(z.string()),
});
export type QuestProgress = z.infer<typeof questProgressSchema>;

export const saveSchema = z.object({
  schemaVersion: z.literal(SAVE_SCHEMA_VERSION),
  packId: z.string(),
  packVersion: z.string(),
  savedAt: z.string(),
  playTimeSec: z.number().nonnegative(),
  player: z.object({
    name: z.string().min(1).max(24),
    map: z.string(),
    x: z.number(),
    y: z.number(),
    facing: directionSchema,
  }),
  xp: z.number().int().nonnegative(),
  flags: z.array(z.string()),
  badges: z.array(z.string()),
  quests: z.record(z.string(), questProgressSchema),
  minigames: z.record(
    z.string(),
    z.object({ completedTargets: z.array(z.string()), attempts: z.number().int().nonnegative(), completed: z.boolean() }),
  ),
  /** Épreuves Expert : records par mini-jeu (absent des anciennes sauvegardes). */
  expert: z.record(z.string(), expertProgressSchema).default({}),
  /** Inventaire d'aventure : quantité par objet. */
  inventory: z.record(z.string(), z.number().int().positive()).default({}),
  /** Fiches du carnet scientifique découvertes (dans l'ordre). */
  discoveries: z.array(z.string()).default([]),
  /** Recettes réalisées (nombre de fois). */
  recipes: z.record(z.string(), z.number().int().positive()).default({}),
  /** Rencontres : phase atteinte (point de contrôle), terminée, erreurs. */
  encounters: z.record(z.string(), z.object({ phase: z.number().int().nonnegative(), done: z.boolean(), mistakes: z.number().int().nonnegative() })).default({}),
  /** Apparence : tenues débloquées, tenue portée (null = tenue de départ). */
  cosmetics: z.object({ unlocked: z.array(z.string()), outfit: z.string().nullable() }).default({ unlocked: [], outfit: null }),
});
export type SaveData = z.infer<typeof saveSchema>;

export function newSave(packId: string, packVersion: string, map: string, x: number, y: number, name = 'Élève'): SaveData {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    packId,
    packVersion,
    savedAt: new Date().toISOString(),
    playTimeSec: 0,
    player: { name, map, x, y, facing: 'up' },
    xp: 0,
    flags: [],
    badges: [],
    quests: {},
    minigames: {},
    expert: {},
    inventory: {},
    discoveries: [],
    recipes: {},
    encounters: {},
    cosmetics: { unlocked: [], outfit: null },
  };
}

/** Migrations successives : v1 (avant le mode Aventure) → v2 (champs ajoutés avec leurs valeurs par défaut). */
export function migrateSave(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const data = { ...(raw as Record<string, unknown>) };
  if (data.schemaVersion === 1) data.schemaVersion = 2;
  return data;
}

/** Valide et migre une sauvegarde inconnue. Renvoie `null` si inutilisable. */
export function parseSave(raw: unknown): SaveData | null {
  const result = saveSchema.safeParse(migrateSave(raw));
  return result.success ? result.data : null;
}
