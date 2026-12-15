/**
 * Logique pure du mini-jeu « équilibrer une équation chimique » (conservation des atomes, 4e).
 * Aucune dépendance au rendu : utilisée par la scène Phaser, l'UI React, le studio et les tests.
 */
import { ELEMENTS } from './elements';
import type { EquationSpecies, EquationTarget } from './schemas';

export type AtomCounts = Record<string, number>;

const SYMBOLS = new Set(ELEMENTS.map((e) => e.symbol));

/** Masse molaire approchée (g/mol) d'un élément : A = Z + N de l'isotope le plus abondant. */
export function atomicMass(symbol: string): number {
  const e = ELEMENTS.find((x) => x.symbol === symbol);
  return e ? e.z + e.neutrons : 0;
}

export class FormulaError extends Error {}

/**
 * Lit une formule brute (« H2O », « CO2 », « Ca(OH)2 ») et renvoie le nombre d'atomes de chaque élément.
 * Seuls les éléments 1 à 20 du programme sont reconnus.
 */
export function parseFormula(formula: string): AtomCounts {
  let i = 0;
  const readNumber = (): number => {
    const start = i;
    while (i < formula.length && /[0-9]/.test(formula[i]!)) i++;
    return i > start ? Number(formula.slice(start, i)) : 1;
  };
  const merge = (into: AtomCounts, from: AtomCounts, factor: number) => {
    for (const [k, v] of Object.entries(from)) into[k] = (into[k] ?? 0) + v * factor;
  };
  const group = (closing: boolean): AtomCounts => {
    const counts: AtomCounts = {};
    while (i < formula.length) {
      const ch = formula[i]!;
      if (ch === '(') {
        i++;
        const inner = group(true);
        merge(counts, inner, readNumber());
      } else if (ch === ')') {
        if (!closing) throw new FormulaError(`Parenthèse fermante inattendue dans « ${formula} »`);
        i++;
        return counts;
      } else if (/[A-Z]/.test(ch)) {
        let symbol = ch;
        i++;
        if (i < formula.length && /[a-z]/.test(formula[i]!)) symbol += formula[i++];
        if (!SYMBOLS.has(symbol)) throw new FormulaError(`Élément « ${symbol} » inconnu dans « ${formula} »`);
        counts[symbol] = (counts[symbol] ?? 0) + readNumber();
      } else {
        throw new FormulaError(`Caractère « ${ch} » invalide dans « ${formula} »`);
      }
    }
    if (closing) throw new FormulaError(`Parenthèse non fermée dans « ${formula} »`);
    return counts;
  };
  if (!formula) throw new FormulaError('Formule vide');
  const counts = group(false);
  if (Object.keys(counts).length === 0) throw new FormulaError(`Formule vide « ${formula} »`);
  return counts;
}

const SUBSCRIPTS = '₀₁₂₃₄₅₆₇₈₉';
/** « H2O » → « H₂O » pour l'affichage. */
export function formatFormula(formula: string): string {
  return formula.replace(/[0-9]/g, (d) => SUBSCRIPTS[Number(d)]!);
}

export function molarMass(formula: string): number {
  return Object.entries(parseFormula(formula)).reduce((m, [s, n]) => m + atomicMass(s) * n, 0);
}

function sideCounts(species: EquationSpecies[], coefficients: number[]): AtomCounts {
  const total: AtomCounts = {};
  species.forEach((sp, i) => {
    const c = coefficients[i] ?? 0;
    for (const [s, n] of Object.entries(parseFormula(sp.formula))) total[s] = (total[s] ?? 0) + n * c;
  });
  return total;
}

/** Coefficients : d'abord les réactifs, puis les produits (même ordre que dans le contenu). */
export interface EquationAnalysis {
  elements: string[];
  left: AtomCounts;
  right: AtomCounts;
  leftMass: number;
  rightMass: number;
  balanced: boolean;
}

export function analyzeEquation(target: EquationTarget, coefficients: number[]): EquationAnalysis {
  const nr = target.reactants.length;
  const left = sideCounts(target.reactants, coefficients.slice(0, nr));
  const right = sideCounts(target.products, coefficients.slice(nr));
  const elements: string[] = [];
  for (const sp of [...target.reactants, ...target.products])
    for (const s of Object.keys(parseFormula(sp.formula))) if (!elements.includes(s)) elements.push(s);
  const mass = (c: AtomCounts) => Object.entries(c).reduce((m, [s, n]) => m + atomicMass(s) * n, 0);
  const balanced = elements.every((s) => (left[s] ?? 0) === (right[s] ?? 0));
  return { elements, left, right, leftMass: mass(left), rightMass: mass(right), balanced };
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

export interface EquationCheck {
  ok: boolean;
  feedback: string[];
}

/** Vérifie une proposition de coefficients et produit des retours pédagogiques en français. */
export function checkEquation(target: EquationTarget, coefficients: number[]): EquationCheck {
  const all = [...target.reactants, ...target.products];
  if (coefficients.length !== all.length || coefficients.some((c) => !Number.isInteger(c) || c < 1)) {
    return { ok: false, feedback: ['Chaque réactif et chaque produit doit avoir un coefficient au moins égal à 1.'] };
  }
  const a = analyzeEquation(target, coefficients);
  if (!a.balanced) {
    const feedback = a.elements
      .filter((s) => (a.left[s] ?? 0) !== (a.right[s] ?? 0))
      .map((s) => {
        const l = a.left[s] ?? 0;
        const r = a.right[s] ?? 0;
        const name = ELEMENTS.find((e) => e.symbol === s)?.name.toLowerCase() ?? s;
        return `Atomes ${s} (${name}) : ${l} dans les réactifs, ${r} dans les produits.`;
      });
    feedback.push('Au cours d’une transformation chimique, les atomes se conservent : il doit y en avoir autant de chaque sorte des deux côtés.');
    return { ok: false, feedback };
  }
  const g = coefficients.reduce(gcd);
  if (g > 1) {
    return {
      ok: false,
      feedback: [
        `L’équation est équilibrée, mais on écrit les plus petits coefficients entiers possibles : divise-les tous par ${g}.`,
      ],
    };
  }
  return { ok: true, feedback: target.fact ? [target.fact] : [] };
}

/**
 * Cherche les plus petits coefficients (≤ max) qui équilibrent l'équation, ou `null`.
 * Recherche exhaustive : suffisante pour les équations du collège / lycée (≤ 5 espèces).
 */
export function solveEquation(target: EquationTarget, max: number): number[] | null {
  const n = target.reactants.length + target.products.length;
  const coeffs = new Array<number>(n).fill(1);
  const total = Math.pow(max, n);
  if (total > 2_000_000) return null;
  for (let k = 0; k < total; k++) {
    let x = k;
    for (let i = 0; i < n; i++) {
      coeffs[i] = (x % max) + 1;
      x = Math.floor(x / max);
    }
    if (coeffs.reduce(gcd) === 1 && analyzeEquation(target, coeffs).balanced) return [...coeffs];
  }
  return null;
}

/** Problèmes de contenu d'une équation (formules, éléments présents des deux côtés, solution ≤ max). */
export function equationIssues(target: EquationTarget, max: number): string[] {
  const issues: string[] = [];
  const sides: AtomCounts[] = [{}, {}];
  [target.reactants, target.products].forEach((list, side) =>
    list.forEach((sp) => {
      try {
        Object.assign(sides[side]!, parseFormula(sp.formula));
      } catch (e) {
        issues.push((e as Error).message);
      }
    }),
  );
  if (issues.length) return issues;
  const l = Object.keys(sides[0]!).sort().join(',');
  const r = Object.keys(sides[1]!).sort().join(',');
  if (l !== r) issues.push(`Les mêmes éléments doivent apparaître des deux côtés (réactifs : ${l} ; produits : ${r})`);
  else if (!solveEquation(target, max)) issues.push(`Aucune solution avec des coefficients ≤ ${max}`);
  return issues;
}
