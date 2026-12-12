import type { SaveData } from '@elementa/core';
import { DEMO_CLASSROOMS, demoStudents } from '../demo-data';
import { summarize, toRow } from './stats';
import type { DataRepository } from './types';

/** Stockage en mémoire (démo sans base de données). Les données sont perdues à l'arrêt. */
export class MemoryRepository implements DataRepository {
  readonly kind = 'memory' as const;
  private students = demoStudents();
  private saves = new Map<string, SaveData>();

  async listClasses() {
    return DEMO_CLASSROOMS.map((c) => summarize(c, this.students.filter((s) => s.classroomId === c.id).map(toRow)));
  }

  async getClass(id: string) {
    const c = DEMO_CLASSROOMS.find((x) => x.id === id);
    if (!c) return null;
    const students = this.students.filter((s) => s.classroomId === id).map(toRow);
    return { classroom: summarize(c, students), students };
  }

  async getSave(slot: string) {
    return this.saves.get(slot) ?? null;
  }

  async putSave(slot: string, data: SaveData) {
    this.saves.set(slot, data);
  }

  async close() {}
}
