import { levelFromXp } from '@elementa/core';
import type { ClassSummary, StudentRow } from './types';

interface RawStudent {
  id: string;
  firstName: string;
  lastInitial: string;
  xp: number;
  questStatus: string;
  objectivesDone: number;
  atomsBuilt: number;
  attempts: number;
  playTimeMin: number;
  lastSeenAt: Date | string | null;
  difficulties: string[];
}

/** Date de référence des données fictives (évite que la démo « vieillisse »). */
export const DEMO_NOW = Date.UTC(2026, 11, 12, 9, 0, 0);

export function toRow(s: RawStudent): StudentRow {
  return {
    id: s.id,
    firstName: s.firstName,
    lastInitial: s.lastInitial,
    xp: s.xp,
    level: levelFromXp(s.xp).level,
    questStatus: s.questStatus as StudentRow['questStatus'],
    objectivesDone: s.objectivesDone,
    atomsBuilt: s.atomsBuilt,
    attempts: s.attempts,
    accuracy: s.attempts > 0 ? Math.round((s.atomsBuilt / s.attempts) * 100) / 100 : null,
    playTimeMin: s.playTimeMin,
    lastSeenAt: s.lastSeenAt ? new Date(s.lastSeenAt).toISOString() : null,
    difficulties: s.difficulties,
  };
}

export function summarize(c: { id: string; name: string; level: string; school: string }, rows: StudentRow[]): ClassSummary {
  const n = rows.length || 1;
  const attempts = rows.reduce((a, s) => a + s.attempts, 0);
  const atoms = rows.reduce((a, s) => a + s.atomsBuilt, 0);
  return {
    id: c.id,
    name: c.name,
    level: c.level,
    school: c.school,
    studentCount: rows.length,
    averageXp: Math.round(rows.reduce((a, s) => a + s.xp, 0) / n),
    completionRate: Math.round((rows.filter((s) => s.questStatus === 'completed').length / n) * 100) / 100,
    activeLast7Days: rows.filter((s) => s.lastSeenAt && DEMO_NOW - Date.parse(s.lastSeenAt) < 7 * 86400_000).length,
    atomsBuilt: atoms,
    accuracy: attempts ? Math.round((atoms / attempts) * 100) / 100 : 0,
  };
}
