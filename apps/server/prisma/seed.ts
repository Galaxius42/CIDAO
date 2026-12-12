/** Peuple la base avec les données FICTIVES de démonstration. `pnpm --filter @elementa/server db:seed` */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { DEMO_CLASSROOMS, DEMO_TEACHER, demoStudents } from '../src/demo-data';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL manquant');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

await prisma.student.deleteMany();
await prisma.classroom.deleteMany();
await prisma.teacher.deleteMany();
await prisma.teacher.create({ data: DEMO_TEACHER });
for (const c of DEMO_CLASSROOMS) await prisma.classroom.create({ data: { ...c, teacherId: DEMO_TEACHER.id } });
const students = demoStudents();
await prisma.student.createMany({ data: students.map((s) => ({ ...s, lastSeenAt: s.lastSeenAt ? new Date(s.lastSeenAt) : null })) });
console.log(`✔ ${DEMO_CLASSROOMS.length} classes, ${students.length} élèves fictifs`);
await prisma.$disconnect();
