/**
 * Logique pure du mini-jeu « tests d'identification des ions » (cycle 4, 3e).
 * Les réactifs et leurs résultats sont des données de référence de la chimie (comme la liste
 * des éléments) ; le contenu choisit les flacons, les ions à trouver et les réactifs disponibles.
 */
import type { IonTestsTarget } from './schemas';

export interface Reagent {
  id: string;
  name: string;
  /** Ions apportés par la solution réactive. */
  formula: string;
}

export const REAGENTS: readonly Reagent[] = [
  { id: 'soude', name: 'Soude (hydroxyde de sodium)', formula: 'Na⁺ + HO⁻' },
  { id: 'nitrate-argent', name: 'Nitrate d\'argent', formula: 'Ag⁺ + NO₃⁻' },
  { id: 'chlorure-baryum', name: 'Chlorure de baryum', formula: 'Ba²⁺ + 2 Cl⁻' },
];

export interface Precipitate {
  color: string;
  label: string;
  /** Couleur prise à la lumière après quelques instants (chlorure d'argent). */
  darkensTo?: string;
}

export interface IonInfo {
  id: string;
  name: string;
  formula: string;
  /** Couleur de la solution (incolore = null) et sa description. */
  solution: string | null;
  appearance: string;
  tests: Partial<Record<string, Precipitate>>;
}

export const IONS: readonly IonInfo[] = [
  { id: 'cuivre-ii', name: 'ion cuivre II', formula: 'Cu²⁺', solution: '#5aa9e6', appearance: 'bleue', tests: { soude: { color: '#2f7fd8', label: 'précipité bleu' } } },
  { id: 'fer-ii', name: 'ion fer II', formula: 'Fe²⁺', solution: '#b8d8a0', appearance: 'vert pâle', tests: { soude: { color: '#4f7a3a', label: 'précipité vert' } } },
  { id: 'fer-iii', name: 'ion fer III', formula: 'Fe³⁺', solution: '#e8b04c', appearance: 'jaune orangé', tests: { soude: { color: '#b5562a', label: 'précipité rouille' } } },
  { id: 'zinc', name: 'ion zinc', formula: 'Zn²⁺', solution: null, appearance: 'incolore', tests: { soude: { color: '#eef1f4', label: 'précipité blanc' } } },
  {
    id: 'chlorure',
    name: 'ion chlorure',
    formula: 'Cl⁻',
    solution: null, appearance: 'incolore',
    tests: { 'nitrate-argent': { color: '#e6e8ec', label: 'précipité blanc qui noircit à la lumière', darkensTo: '#6f737c' } },
  },
  { id: 'sulfate', name: 'ion sulfate', formula: 'SO₄²⁻', solution: null, appearance: 'incolore', tests: { 'chlorure-baryum': { color: '#f4f5f7', label: 'précipité blanc' } } },
];

export const ionById = (id: string) => IONS.find((i) => i.id === id);
export const reagentById = (id: string) => REAGENTS.find((r) => r.id === id);

/** Ce qu'on observe en versant quelques gouttes de réactif dans un échantillon. */
export function observe(ionId: string, reagentId: string): Precipitate | null {
  return ionById(ionId)?.tests[reagentId] ?? null;
}

export function observationLabel(ionId: string, reagentId: string): string {
  return observe(ionId, reagentId)?.label ?? 'aucun précipité';
}

export interface IonAnswer {
  /** Réactifs déjà essayés, dans l'ordre. */
  tests: string[];
  ion: string | null;
}

export function newIonAnswer(): IonAnswer {
  return { tests: [], ion: null };
}

/** Test caractéristique d'un ion (premier réactif qui donne un précipité). */
function characteristic(ion: IonInfo): string {
  const [reagent, p] = Object.entries(ion.tests)[0]!;
  return `${reagentById(reagent)?.name.toLowerCase() ?? reagent} → ${p!.label}`;
}

export function checkIons(target: IonTestsTarget, answer: IonAnswer): { ok: boolean; feedback: string[] } {
  if (answer.tests.length === 0) return { ok: false, feedback: ['Réalise au moins un test sur un échantillon avant de conclure.'] };
  if (!answer.ion) return { ok: false, feedback: ['Choisis l\'ion présent dans le flacon.'] };
  const seen = answer.tests.map((r) => `Avec ${reagentById(r)?.name.toLowerCase() ?? r} : ${observationLabel(target.ion, r)}.`);
  if (answer.ion !== target.ion) {
    const chosen = ionById(answer.ion)!;
    return {
      ok: false,
      feedback: [
        ...seen,
        `Ces observations ne correspondent pas à ${chosen.formula} : son test caractéristique est ${characteristic(chosen)}.`,
      ],
    };
  }
  const ion = ionById(target.ion)!;
  return { ok: true, feedback: [`${ion.formula} identifié : ${characteristic(ion)}.`, ...(target.fact ? [target.fact] : [])] };
}

/** Problèmes de contenu : ions et réactifs connus, ion à trouver identifiable avec les réactifs fournis. */
export function ionTargetIssues(target: IonTestsTarget, reagents: string[]): string[] {
  const issues: string[] = [];
  for (const r of reagents) if (!reagentById(r)) issues.push(`Réactif « ${r} » inconnu`);
  for (const c of target.choices) if (!ionById(c)) issues.push(`Ion « ${c} » inconnu`);
  if (!ionById(target.ion)) issues.push(`Ion « ${target.ion} » inconnu`);
  if (issues.length) return issues;
  if (!target.choices.includes(target.ion)) issues.push('L\'ion à trouver doit faire partie des propositions');
  if (new Set(target.choices).size !== target.choices.length) issues.push('Propositions en double');
  const signature = (ion: string) => reagents.map((r) => observationLabel(ion, r)).join('|');
  const twins = target.choices.filter((c) => c !== target.ion && signature(c) === signature(target.ion));
  if (twins.length)
    issues.push(`Avec ces réactifs, impossible de distinguer ${ionById(target.ion)!.formula} de ${twins.map((t) => ionById(t)!.formula).join(', ')}`);
  return issues;
}
