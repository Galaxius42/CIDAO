/**
 * Logique pure du mini-jeu « tableau périodique » (cycle 4 / seconde) : la ligne (période)
 * est donnée par le nombre de couches électroniques occupées, la colonne par le nombre
 * d'électrons de la couche externe. Limité aux 20 premiers éléments.
 */
import { elementBySymbol, ELEMENTS } from './elements';
import type { PeriodicTableTarget } from './schemas';

/** Colonnes réelles du tableau à 18 colonnes utilisées pour Z ≤ 20. */
export const PERIODIC_COLUMNS = [1, 2, 13, 14, 15, 16, 17, 18] as const;
export const PERIODIC_ROWS = [1, 2, 3, 4] as const;

export const FAMILY_OF_COLUMN: Partial<Record<number, string>> = {
  1: 'métaux alcalins (sauf l\'hydrogène)',
  2: 'métaux alcalino-terreux',
  17: 'halogènes',
  18: 'gaz nobles',
};

/** Répartition des électrons d'un atome neutre (couches K, L, M, N ; Z ≤ 20). */
export function periodicShells(z: number): number[] {
  const shells: number[] = [];
  let rest = z;
  for (const cap of [2, 8, 8, 2]) {
    if (rest <= 0) break;
    const n = Math.min(cap, rest);
    shells.push(n);
    rest -= n;
  }
  return shells;
}

export interface PeriodicCell {
  row: number;
  column: number;
}

export function periodicCell(symbol: string): PeriodicCell | null {
  const el = elementBySymbol(symbol);
  if (!el) return null;
  const shells = periodicShells(el.z);
  const valence = shells.at(-1)!;
  const column = el.symbol === 'He' ? 18 : valence <= 2 ? valence : valence + 10;
  return { row: shells.length, column };
}

/** Élément (Z ≤ 20) qui occupe une case, s'il y en a un. */
export function elementAtCell(row: number, column: number) {
  return ELEMENTS.find((e) => {
    const c = periodicCell(e.symbol)!;
    return c.row === row && c.column === column;
  });
}

/** La case existe-t-elle dans le tableau (la ligne 1 n'a que les colonnes 1 et 18) ? */
export function cellExists(row: number, column: number): boolean {
  if (!PERIODIC_COLUMNS.includes(column as (typeof PERIODIC_COLUMNS)[number]) || !PERIODIC_ROWS.includes(row as 1)) return false;
  return row !== 1 || column === 1 || column === 18;
}

export type PeriodicAnswer = PeriodicCell | null;

export function checkPeriodic(target: PeriodicTableTarget, answer: PeriodicAnswer): { ok: boolean; feedback: string[] } {
  const el = elementBySymbol(target.symbol)!;
  const cell = periodicCell(target.symbol)!;
  if (!answer) return { ok: false, feedback: ['Choisis une case du tableau.'] };
  const shells = periodicShells(el.z);
  const feedback: string[] = [];
  if (answer.row !== cell.row)
    feedback.push(`Ligne : les ${el.z} électrons de l'atome de ${el.name.toLowerCase()} occupent ${shells.length} couche${shells.length > 1 ? 's' : ''} ; un élément se place sur la ligne (période) qui correspond au nombre de couches occupées.`);
  if (answer.column !== cell.column) {
    if (el.symbol === 'He') feedback.push('Colonne : l\'hélium n\'a que 2 électrons, mais sa couche K est pleine, comme celle des gaz nobles : il se range dans la dernière colonne.');
    else
      feedback.push(`Colonne : la couche externe porte ${shells.at(-1)} électron${shells.at(-1)! > 1 ? 's' : ''} ; les éléments d'une même colonne ont le même nombre d'électrons externes.`);
  }
  if (feedback.length) return { ok: false, feedback };
  const family = FAMILY_OF_COLUMN[cell.column];
  return {
    ok: true,
    feedback: [
      ...(family && !(el.symbol === 'H') ? [`${el.name} appartient à la famille des ${family}.`] : []),
      ...(target.fact ? [target.fact] : []),
    ],
  };
}
