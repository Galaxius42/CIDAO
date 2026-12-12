/**
 * Format de sauvegarde. Versionné (`schemaVersion`) pour permettre des migrations.
 */
import { z } from 'zod';
import { directionSchema, questStatusSchema } from './schemas';
import { expertProgressSchema } from './expert';

export const SAVE_SCHEMA_VERSION = 1;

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
  };
}

/** Valide (et migrerait) une sauvegarde inconnue. Renvoie `null` si inutilisable. */
export function parseSave(raw: unknown): SaveData | null {
  const result = saveSchema.safeParse(raw);
  return result.success ? result.data : null;
}
