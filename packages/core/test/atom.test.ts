import { describe, expect, it } from 'vitest';
import { analyzeAtom, checkAtom, electronConfigLabel, shellDistribution } from '../src';

const helium = { symbol: 'He', acceptedNeutrons: [2], charge: 0, hint: '', xp: 10 };

describe('atom builder', () => {
  it('distribue les électrons sur K, L, M', () => {
    expect(shellDistribution(0)).toEqual([0]);
    expect(shellDistribution(2)).toEqual([2]);
    expect(shellDistribution(6)).toEqual([2, 4]);
    expect(shellDistribution(11)).toEqual([2, 8, 1]);
    expect(electronConfigLabel(8)).toBe('(K)2 (L)6');
  });

  it('identifie l’élément, A et la charge', () => {
    const a = analyzeAtom({ protons: 11, neutrons: 12, electrons: 10 });
    expect(a.element?.name).toBe('Sodium');
    expect(a.massNumber).toBe(23);
    expect(a.charge).toBe(1);
    expect(a.notation).toBe('Na⁺');
    expect(analyzeAtom({ protons: 17, neutrons: 18, electrons: 18 }).notation).toBe('Cl⁻');
  });

  it('valide un atome correct', () => {
    expect(checkAtom({ protons: 2, neutrons: 2, electrons: 2 }, helium, 2)).toEqual({ success: true, issues: [], feedback: [] });
  });

  it('explique chaque erreur', () => {
    const r = checkAtom({ protons: 3, neutrons: 1, electrons: 2 }, helium, 2);
    expect(r.success).toBe(false);
    expect(r.issues).toEqual(['protons', 'neutrons', 'electrons']);
    expect(r.feedback[0]).toContain('lithium');
  });
});
