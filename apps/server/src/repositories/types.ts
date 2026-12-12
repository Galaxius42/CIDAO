import type { SaveData } from '@elementa/core';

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

export interface ClassDetail {
  classroom: ClassSummary;
  students: StudentRow[];
}

/** Accès aux données de personnes et de progression (pas au contenu pédagogique). */
export interface DataRepository {
  readonly kind: 'memory' | 'prisma';
  listClasses(): Promise<ClassSummary[]>;
  getClass(id: string): Promise<ClassDetail | null>;
  getSave(slot: string): Promise<SaveData | null>;
  putSave(slot: string, data: SaveData): Promise<void>;
  close(): Promise<void>;
}
