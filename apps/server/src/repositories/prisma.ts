import { PrismaPg } from '@prisma/adapter-pg';
import { parseSave, type SaveData } from '@elementa/core';
import { PrismaClient } from '../generated/prisma/client';
import { summarize, toRow } from './stats';
import type { DataRepository } from './types';

/** Stockage PostgreSQL via Prisma 7 (adaptateur pg). Activé quand DATABASE_URL est défini. */
export class PrismaRepository implements DataRepository {
  readonly kind = 'prisma' as const;
  private prisma: PrismaClient;

  constructor(connectionString: string) {
    this.prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  }

  async listClasses() {
    const classes = await this.prisma.classroom.findMany({ include: { students: true }, orderBy: { name: 'asc' } });
    return classes.map((c) => summarize(c, c.students.map(toRow)));
  }

  async getClass(id: string) {
    const c = await this.prisma.classroom.findUnique({ where: { id }, include: { students: { orderBy: { firstName: 'asc' } } } });
    if (!c) return null;
    const students = c.students.map(toRow);
    return { classroom: summarize(c, students), students };
  }

  async getSave(slot: string) {
    const row = await this.prisma.saveSlot.findUnique({ where: { slot } });
    return row ? parseSave(row.data) : null;
  }

  async putSave(slot: string, data: SaveData) {
    const json = JSON.parse(JSON.stringify(data));
    await this.prisma.saveSlot.upsert({ where: { slot }, create: { slot, data: json }, update: { data: json } });
  }

  async close() {
    await this.prisma.$disconnect();
  }
}
