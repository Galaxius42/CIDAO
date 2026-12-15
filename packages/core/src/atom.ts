/**
 * Logique pure du mini-jeu « construction atomique ».
 * Aucune dépendance au rendu : utilisée par la scène Phaser, l'UI React et les tests.
 */
import { elementByZ, type ElementInfo } from './elements';
import type { AtomTarget } from './schemas';

export interface AtomState {
  protons: number;
  neutrons: number;
  electrons: number;
}

export const EMPTY_ATOM: AtomState = { protons: 0, neutrons: 0, electrons: 0 };

/** Capacité des couches électroniques K, L, M (modèle simplifié collège / seconde). */
export const SHELL_CAPACITY = [2, 8, 8] as const;
export const SHELL_NAMES = ['K', 'L', 'M'] as const;

/** Répartit les électrons sur les couches K, L, M. Le surplus éventuel est placé sur M. */
export function shellDistribution(electrons: number): number[] {
  const shells: number[] = [];
  let remaining = Math.max(0, electrons);
  SHELL_CAPACITY.forEach((cap, i) => {
    const isLast = i === SHELL_CAPACITY.length - 1;
    const n = isLast ? remaining : Math.min(cap, remaining);
    shells.push(n);
    remaining -= n;
  });
  while (shells.length > 1 && shells[shells.length - 1] === 0) shells.pop();
  return shells;
}

/** Notation de la configuration électronique : « (K)2 (L)4 ». */
export function electronConfigLabel(electrons: number): string {
  if (electrons <= 0) return '—';
  return shellDistribution(electrons)
    .map((n, i) => `(${SHELL_NAMES[i]})${n}`)
    .join(' ');
}

export interface AtomAnalysis {
  element: ElementInfo | undefined;
  /** Nombre de masse A = Z + N. */
  massNumber: number;
  charge: number;
  /** Symbole d'ion éventuel : « Na⁺ », « Cl⁻ ». */
  notation: string;
  shells: number[];
  isotopeOfMostCommon: boolean;
}

const SUPERSCRIPT: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻',
};
const sup = (s: string) => s.split('').map((c) => SUPERSCRIPT[c] ?? c).join('');

export function chargeLabel(charge: number): string {
  if (charge === 0) return '';
  const sign = charge > 0 ? '+' : '-';
  const abs = Math.abs(charge);
  return sup(`${abs === 1 ? '' : abs}${sign}`);
}

export function analyzeAtom(atom: AtomState): AtomAnalysis {
  const element = elementByZ(atom.protons);
  const charge = atom.protons - atom.electrons;
  return {
    element,
    massNumber: atom.protons + atom.neutrons,
    charge,
    notation: element ? `${element.symbol}${chargeLabel(charge)}` : '?',
    shells: shellDistribution(atom.electrons),
    isotopeOfMostCommon: element ? element.neutrons === atom.neutrons : false,
  };
}

export type CheckIssue = 'protons' | 'neutrons' | 'electrons';

export interface CheckResult {
  success: boolean;
  issues: CheckIssue[];
  /** Messages pédagogiques en français, du plus important au moins important. */
  feedback: string[];
}

/**
 * Vérifie un atome construit par l'élève contre une cible.
 * Le retour est pédagogique : il explique *pourquoi* c'est faux sans donner la réponse brute.
 */
export function checkAtom(atom: AtomState, target: AtomTarget, targetZ: number): CheckResult {
  const issues: CheckIssue[] = [];
  const feedback: string[] = [];
  const built = elementByZ(atom.protons);

  if (atom.protons !== targetZ) {
    issues.push('protons');
    if (atom.protons === 0) {
      feedback.push("Le noyau est vide : c'est le nombre de protons (Z) qui définit l'élément.");
    } else {
      feedback.push(
        `Avec ${atom.protons} proton${atom.protons > 1 ? 's' : ''}, tu as construit ${
          built ? `un atome de ${built.name.toLowerCase()}` : 'un élément inconnu'
        }. Le numéro atomique Z de la cible est différent.`,
      );
    }
  }

  if (!target.acceptedNeutrons.includes(atom.neutrons)) {
    issues.push('neutrons');
    const expected = target.acceptedNeutrons[0] ?? 0;
    feedback.push(
      atom.neutrons < expected
        ? 'Il manque des neutrons dans le noyau pour obtenir un isotope stable de cet élément.'
        : 'Il y a trop de neutrons : cet isotope serait instable.',
    );
  }

  const charge = atom.protons - atom.electrons;
  if (charge !== target.charge) {
    issues.push('electrons');
    if (target.charge === 0) {
      feedback.push(
        "L'atome doit être électriquement neutre : autant d'électrons (charges −) que de protons (charges +).",
      );
    } else {
      feedback.push(`La charge attendue est ${target.charge > 0 ? '+' : ''}${target.charge}. Ajuste les électrons.`);
    }
  }

  return { success: issues.length === 0, issues, feedback };
}
