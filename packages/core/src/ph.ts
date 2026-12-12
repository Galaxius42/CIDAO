/**
 * Logique pure du mini-jeu « pH des solutions » (cycle 4) : lecture au papier pH, caractère
 * acide / neutre / basique, effet d'une dilution.
 */
import type { PhScaleTarget } from './schemas';

export type PhNature = 'acide' | 'neutre' | 'basique';
export type Dilution = 'augmente' | 'diminue' | 'ne-change-pas';

/** Teintes (approchées) du papier pH universel, de 0 à 14. */
export const PH_PAPER: readonly string[] = [
  '#c8102e', '#e0262b', '#ef4b2a', '#f47c20', '#f9a51b', '#f6d10f', '#c9d82a', '#6fbf3a',
  '#2fa84f', '#1f9a8a', '#1d7fb8', '#2a5ea8', '#3b4799', '#4a3a8c', '#3a2870',
];

export function phColor(ph: number): string {
  return PH_PAPER[Math.max(0, Math.min(14, Math.round(ph)))]!;
}

export function phNature(ph: number): PhNature {
  return ph < 7 ? 'acide' : ph > 7 ? 'basique' : 'neutre';
}

export function dilutionEffect(ph: number): Dilution {
  const n = phNature(ph);
  return n === 'acide' ? 'augmente' : n === 'basique' ? 'diminue' : 'ne-change-pas';
}

export const NATURE_LABEL: Record<PhNature, string> = { acide: 'acide', neutre: 'neutre', basique: 'basique' };
export const DILUTION_LABEL: Record<Dilution, string> = { augmente: 'augmente', diminue: 'diminue', 'ne-change-pas': 'ne change pas' };

export interface PhAnswer {
  dipped: boolean;
  ph: number | null;
  nature: PhNature | null;
  dilution: Dilution | null;
}

export function newPhAnswer(): PhAnswer {
  return { dipped: false, ph: null, nature: null, dilution: null };
}

export function checkPh(target: PhScaleTarget, answer: PhAnswer, tolerance: number): { ok: boolean; feedback: string[] } {
  if (!answer.dipped) return { ok: false, feedback: ['Trempe d\'abord le papier pH dans la solution pour mesurer son pH.'] };
  if (answer.ph === null) return { ok: false, feedback: ['Compare la couleur du papier à l\'échelle de teintes et choisis la valeur du pH.'] };
  const feedback: string[] = [];
  const expected = Math.round(target.ph);
  if (Math.abs(answer.ph - expected) > tolerance)
    feedback.push(`Le papier ne correspond pas à pH = ${answer.ph} : compare à nouveau sa couleur avec l'échelle de teintes.`);
  const nature = phNature(target.ph);
  if (!answer.nature) feedback.push('Indique si la solution est acide, neutre ou basique.');
  else if (answer.nature !== nature)
    feedback.push('Une solution est acide si son pH est inférieur à 7, neutre s\'il vaut 7, basique s\'il est supérieur à 7.');
  if (target.question === 'dilution') {
    const effect = dilutionEffect(target.ph);
    if (!answer.dilution) feedback.push('Indique comment évolue le pH quand on dilue la solution.');
    else if (answer.dilution !== effect)
      feedback.push('Quand on dilue une solution avec de l\'eau, son pH se rapproche de 7 (celui de l\'eau pure).');
  }
  if (feedback.length) return { ok: false, feedback };
  return {
    ok: true,
    feedback: [`${target.solution} : pH ≈ ${expected}, solution ${NATURE_LABEL[nature]}.`, ...(target.fact ? [target.fact] : [])],
  };
}

export function phIssues(target: PhScaleTarget): string[] {
  const issues: string[] = [];
  if (target.ph !== 7 && Math.abs(target.ph - 7) < 1) issues.push('Un pH trop proche de 7 (sans être 7) n\'est pas lisible au papier pH : choisir 7 ou un écart d\'au moins 1');
  return issues;
}
