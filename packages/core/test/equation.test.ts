import { describe, expect, it } from 'vitest';
import {
  analyzeEquation,
  checkEquation,
  equationBalancerSchema,
  formatFormula,
  molarMass,
  parseFormula,
  solveEquation,
  type EquationTarget,
} from '../src';

const methane: EquationTarget = {
  id: 'methane',
  label: 'Combustion du méthane',
  reactants: [
    { formula: 'CH4', name: 'méthane' },
    { formula: 'O2', name: 'dioxygène' },
  ],
  products: [
    { formula: 'CO2', name: 'dioxyde de carbone' },
    { formula: 'H2O', name: 'eau' },
  ],
  hint: '',
  fact: 'Le méthane est le principal constituant du gaz naturel.',
  xp: 40,
};

describe('formules chimiques', () => {
  it('compte les atomes, parenthèses comprises', () => {
    expect(parseFormula('H2O')).toEqual({ H: 2, O: 1 });
    expect(parseFormula('CO2')).toEqual({ C: 1, O: 2 });
    expect(parseFormula('Ca(OH)2')).toEqual({ Ca: 1, O: 2, H: 2 });
    expect(parseFormula('Al2O3')).toEqual({ Al: 2, O: 3 });
  });
  it('refuse les formules invalides', () => {
    expect(() => parseFormula('Xy2')).toThrow(/inconnu/);
    expect(() => parseFormula('H2(O')).toThrow(/non fermée/);
    expect(() => parseFormula('h2o')).toThrow();
  });
  it('affiche les indices et calcule la masse molaire', () => {
    expect(formatFormula('C4H10')).toBe('C₄H₁₀');
    expect(molarMass('H2O')).toBe(18);
    expect(molarMass('CO2')).toBe(44);
  });
});

describe('équilibrage', () => {
  it('trouve les plus petits coefficients', () => {
    expect(solveEquation(methane, 9)).toEqual([1, 2, 1, 2]);
  });
  it('conservation de la masse quand l’équation est équilibrée', () => {
    const a = analyzeEquation(methane, [1, 2, 1, 2]);
    expect(a.balanced).toBe(true);
    expect(a.leftMass).toBe(a.rightMass);
    expect(a.left).toEqual({ C: 1, H: 4, O: 4 });
  });
  it('explique les atomes manquants', () => {
    const r = checkEquation(methane, [1, 1, 1, 1]);
    expect(r.ok).toBe(false);
    expect(r.feedback.join(' ')).toContain('Atomes H (hydrogène) : 4 dans les réactifs, 2 dans les produits');
    expect(r.feedback.join(' ')).toContain('Atomes O (oxygène) : 2 dans les réactifs, 3 dans les produits');
  });
  it('exige les plus petits coefficients', () => {
    const r = checkEquation(methane, [2, 4, 2, 4]);
    expect(r.ok).toBe(false);
    expect(r.feedback[0]).toContain('divise-les tous par 2');
  });
  it('valide et donne l’anecdote', () => {
    expect(checkEquation(methane, [1, 2, 1, 2])).toEqual({ ok: true, feedback: [methane.fact] });
    expect(checkEquation(methane, [0, 2, 1, 2]).ok).toBe(false);
  });
});

describe('schéma du mini-jeu', () => {
  const base = { id: 'eq', type: 'equation-balancer', version: '1.0.0', title: 't', intro: 'i', level: 'college', completionXp: 10 };
  it('accepte une équation équilibrable', () => {
    expect(equationBalancerSchema.safeParse({ ...base, targets: [methane] }).success).toBe(true);
  });
  it('refuse une équation impossible ou hors de portée', () => {
    const wrong = { ...methane, products: [{ formula: 'CO2', name: 'x' }] };
    const r = equationBalancerSchema.safeParse({ ...base, targets: [wrong] });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toContain('mêmes éléments');
    const butane: EquationTarget = {
      ...methane,
      reactants: [{ formula: 'C4H10', name: 'butane' }, { formula: 'O2', name: 'dioxygène' }],
    };
    const r2 = equationBalancerSchema.safeParse({ ...base, maxCoefficient: 9, targets: [butane] });
    expect(JSON.stringify(r2.error?.issues)).toContain('Aucune solution avec des coefficients ≤ 9');
    expect(equationBalancerSchema.safeParse({ ...base, maxCoefficient: 12, targets: [butane] }).success).toBe(false);
  });
});
