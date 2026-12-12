/**
 * Données FICTIVES pour la démonstration de l'interface enseignant.
 * Générées de façon déterministe : mêmes valeurs à chaque démarrage et dans la base seedée.
 */
import { levelFromXp } from '@elementa/core';

export interface DemoClassroom {
  id: string;
  name: string;
  level: string;
  school: string;
}

export interface DemoStudent {
  id: string;
  firstName: string;
  lastInitial: string;
  classroomId: string;
  xp: number;
  questStatus: 'inactive' | 'active' | 'completed';
  objectivesDone: number;
  atomsBuilt: number;
  attempts: number;
  playTimeMin: number;
  lastSeenAt: string | null;
  difficulties: string[];
}

export const DEMO_TEACHER = { id: 'demo-teacher', displayName: 'M. Martin (démo)', email: 'enseignant.demo@elementa.invalid' };

export const DEMO_CLASSROOMS: DemoClassroom[] = [
  { id: '4e-b', name: '4e B', level: '4e', school: 'Collège Marie-Curie (fictif)' },
  { id: '2nde-3', name: '2nde 3', level: '2nde', school: 'Lycée Antoine-Lavoisier (fictif)' },
];

const FIRST_NAMES = [
  'Inès', 'Lucas', 'Chloé', 'Nathan', 'Léa', 'Hugo', 'Manon', 'Adam', 'Jade', 'Louis', 'Camille', 'Yanis', 'Sarah', 'Noah',
  'Lina', 'Ethan', 'Zoé', 'Rayan', 'Emma', 'Tom', 'Maëlys', 'Sacha', 'Alice', 'Mohamed', 'Lou', 'Gabriel', 'Nina', 'Arthur',
  'Romane', 'Théo', 'Anaïs', 'Mathis', 'Elsa', 'Kylian', 'Rose', 'Enzo', 'Juliette', 'Ilyes', 'Margaux', 'Paul',
];
const INITIALS = 'ABCDEFGHJKLMNOPRSTVW';
const DIFFICULTIES = ['neutrons', 'électrons', 'couches', 'numéro atomique'];

function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function demoStudents(): DemoStudent[] {
  const r = rand(42);
  const now = Date.UTC(2026, 11, 11, 16, 0, 0);
  const students: DemoStudent[] = [];
  let n = 0;
  for (const [ci, classroom] of DEMO_CLASSROOMS.entries()) {
    const count = ci === 0 ? 26 : 22;
    for (let i = 0; i < count; i++) {
      const engagement = r();
      const objectivesDone = engagement < 0.1 ? 0 : engagement < 0.25 ? 1 : engagement < 0.4 ? 2 : engagement < 0.62 ? 3 : 4;
      const questStatus = objectivesDone === 0 && engagement < 0.05 ? 'inactive' : objectivesDone === 4 ? 'completed' : 'active';
      const atomsBuilt = objectivesDone >= 3 ? 3 : objectivesDone === 2 ? Math.floor(r() * 3) : 0;
      const attempts = atomsBuilt === 0 ? (objectivesDone === 2 ? Math.floor(r() * 3) : 0) : atomsBuilt + Math.floor(r() * 5);
      let xp = (objectivesDone >= 1 ? 20 : 0) + [0, 30, 70, 120][atomsBuilt]! + (objectivesDone >= 3 ? 60 : 0) + (questStatus === 'completed' ? 150 : 0);
      if (questStatus === 'completed' && r() < 0.4) xp += 30 + Math.floor(r() * 6) * 10; // rejoue le banc
      const difficulties = attempts - atomsBuilt >= 3 ? [DIFFICULTIES[Math.floor(r() * DIFFICULTIES.length)]!] : [];
      if (attempts - atomsBuilt >= 5) difficulties.push(DIFFICULTIES[Math.floor(r() * DIFFICULTIES.length)]!);
      students.push({
        id: `eleve-${String(++n).padStart(3, '0')}`,
        firstName: FIRST_NAMES[(i * 7 + ci * 13) % FIRST_NAMES.length]!,
        lastInitial: INITIALS[Math.floor(r() * INITIALS.length)]!,
        classroomId: classroom.id,
        xp,
        questStatus,
        objectivesDone,
        atomsBuilt,
        attempts,
        playTimeMin: questStatus === 'inactive' ? 0 : 6 + Math.floor(engagement * 40 + r() * 10),
        lastSeenAt: questStatus === 'inactive' ? null : new Date(now - Math.floor(r() * 9 * 24) * 3600_000).toISOString(),
        difficulties: [...new Set(difficulties)],
      });
    }
  }
  return students;
}

export function levelOf(xp: number): number {
  return levelFromXp(xp).level;
}
