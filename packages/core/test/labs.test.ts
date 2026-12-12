import { describe, expect, it } from 'vitest';
import {
  cellExists,
  changesBetween,
  checkIons,
  checkLabAnswer,
  checkMatter,
  checkPeriodic,
  checkPh,
  dilutionEffect,
  elementAtCell,
  ionTestsSchema,
  matterAt,
  minigameSchema,
  minigameTargets,
  newLabAnswer,
  observe,
  periodicCell,
  periodicShells,
  periodicTableSchema,
  phColor,
  phNature,
  phScaleSchema,
  stateChangesSchema,
  targetIndexOf,
  type IonTestsTarget,
  type PhScaleTarget,
  type StateChangesTarget,
} from '../src';
import { readPack } from './helpers';

const ice: StateChangesTarget = { id: 'glace', substance: "l'eau", melting: 0, boiling: 100, start: -20, goal: 'gaz', hint: '', xp: 10 };

describe('états de la matière', () => {
  it('donne l\'état et les paliers de changement d\'état', () => {
    expect(matterAt(-5, 0, 100)).toEqual({ state: 'solide', plateau: null });
    expect(matterAt(0, 0, 100)).toEqual({ state: 'solide', plateau: 'fusion' });
    expect(matterAt(50, 0, 100).state).toBe('liquide');
    expect(matterAt(100, 0, 100).plateau).toBe('ebullition');
    expect(matterAt(120, 0, 100).state).toBe('gaz');
  });

  it('nomme les changements d\'état traversés', () => {
    expect(changesBetween('solide', 'liquide')).toEqual(['fusion']);
    expect(changesBetween('solide', 'gaz')).toEqual(['fusion', 'vaporisation']);
    expect(changesBetween('gaz', 'liquide')).toEqual(['liquefaction']);
    expect(changesBetween('gaz', 'solide')).toEqual(['liquefaction', 'solidification']);
  });

  it('vérifie température puis vocabulaire', () => {
    expect(checkMatter(ice, { temperature: 50, changes: [] }).feedback[0]).toContain('liquide');
    expect(checkMatter(ice, { temperature: 100, changes: [] }).feedback[0]).toContain('palier');
    expect(checkMatter(ice, { temperature: 120, changes: [] }).feedback[0]).toContain('La température est bonne');
    const partial = checkMatter(ice, { temperature: 120, changes: ['vaporisation'] });
    expect(partial.ok).toBe(false);
    expect(partial.feedback.join(' ')).toContain('passe d\'abord par l\'état liquide');
    expect(checkMatter(ice, { temperature: 120, changes: ['sublimation'] }).feedback[0]).toContain('« Sublimation » désigne');
    expect(checkMatter(ice, { temperature: 120, changes: ['fusion', 'vaporisation'] }).ok).toBe(true);
  });

  it('refuse un contenu incohérent ou un objectif inatteignable', () => {
    const base = { id: 'x', version: '1.0.0', title: 't', intro: 'i', level: 'college', completionXp: 0, type: 'state-changes' };
    expect(stateChangesSchema.safeParse({ ...base, targets: [ice] }).success).toBe(true);
    const bad = stateChangesSchema.safeParse({ ...base, targets: [{ ...ice, start: 0 }, { ...ice, id: 'y', goal: 'solide' }] });
    expect(bad.success).toBe(false);
    const msgs = bad.error!.issues.map((i) => i.message).join(' | ');
    expect(msgs).toContain('ne doit pas être une température de changement');
    expect(msgs).toContain('déjà à l\'état solide');
    const far = stateChangesSchema.safeParse({ ...base, maxTemperature: 90, targets: [ice] });
    expect(far.error!.issues[0]!.message).toContain('pas atteignable');
  });
});

describe('tableau périodique', () => {
  it('place les 20 premiers éléments par couches et électrons externes', () => {
    expect(periodicShells(20)).toEqual([2, 8, 8, 2]);
    expect(periodicCell('H')).toEqual({ row: 1, column: 1 });
    expect(periodicCell('He')).toEqual({ row: 1, column: 18 });
    expect(periodicCell('C')).toEqual({ row: 2, column: 14 });
    expect(periodicCell('Cl')).toEqual({ row: 3, column: 17 });
    expect(periodicCell('K')).toEqual({ row: 4, column: 1 });
    expect(elementAtCell(3, 2)?.symbol).toBe('Mg');
    expect(cellExists(1, 14)).toBe(false);
    expect(cellExists(4, 13)).toBe(true);
  });

  it('explique une erreur de ligne ou de colonne', () => {
    const t = { symbol: 'Na', hint: '', xp: 10 };
    expect(checkPeriodic(t, null).ok).toBe(false);
    const wrongRow = checkPeriodic(t, { row: 2, column: 1 });
    expect(wrongRow.feedback).toHaveLength(1);
    expect(wrongRow.feedback[0]).toContain('3 couches');
    expect(checkPeriodic(t, { row: 3, column: 2 }).feedback[0]).toContain('1 électron');
    const ok = checkPeriodic(t, { row: 3, column: 1 });
    expect(ok.ok).toBe(true);
    expect(ok.feedback[0]).toContain('alcalins');
    expect(checkPeriodic({ symbol: 'He', hint: '', xp: 0 }, { row: 1, column: 2 }).feedback[0]).toContain('couche K est pleine');
  });

  it('refuse un élément hors programme ou déjà repère', () => {
    const base = { id: 'x', version: '1.0.0', title: 't', intro: 'i', level: 'college', completionXp: 0, type: 'periodic-table' };
    expect(periodicTableSchema.safeParse({ ...base, landmarks: ['H'], targets: [{ symbol: 'Fe', hint: '', xp: 0 }] }).success).toBe(false);
    expect(periodicTableSchema.safeParse({ ...base, landmarks: ['H'], targets: [{ symbol: 'H', hint: '', xp: 0 }] }).success).toBe(false);
  });
});

describe('tests d\'ions', () => {
  const flacon: IonTestsTarget = { id: 'a', label: 'Flacon A', ion: 'cuivre-ii', choices: ['cuivre-ii', 'fer-ii', 'fer-iii'], hint: '', xp: 10 };

  it('donne le précipité attendu', () => {
    expect(observe('cuivre-ii', 'soude')?.label).toBe('précipité bleu');
    expect(observe('chlorure', 'soude')).toBeNull();
    expect(observe('chlorure', 'nitrate-argent')?.label).toContain('noircit');
  });

  it('exige un test, puis explique une mauvaise conclusion', () => {
    expect(checkIons(flacon, { tests: [], ion: 'cuivre-ii' }).feedback[0]).toContain('au moins un test');
    const wrong = checkIons(flacon, { tests: ['soude'], ion: 'fer-ii' });
    expect(wrong.ok).toBe(false);
    expect(wrong.feedback.join(' ')).toContain('précipité bleu');
    expect(wrong.feedback.join(' ')).toContain('Fe²⁺');
    expect(checkIons(flacon, { tests: ['soude'], ion: 'cuivre-ii' }).ok).toBe(true);
  });

  it('refuse un flacon impossible à identifier avec les réactifs fournis', () => {
    const base = { id: 'x', version: '1.0.0', title: 't', intro: 'i', level: 'college', completionXp: 0, type: 'ion-tests' };
    expect(ionTestsSchema.safeParse({ ...base, reagents: ['soude'], targets: [flacon] }).success).toBe(true);
    const r = ionTestsSchema.safeParse({ ...base, reagents: ['soude'], targets: [{ ...flacon, ion: 'chlorure', choices: ['chlorure', 'sulfate'] }] });
    expect(r.error!.issues[0]!.message).toContain('impossible de distinguer');
  });
});

describe('pH', () => {
  const citron: PhScaleTarget = { id: 'citron', solution: 'Jus de citron', ph: 2, question: 'dilution', hint: '', xp: 10 };

  it('classe et prévoit l\'effet d\'une dilution', () => {
    expect(phNature(3)).toBe('acide');
    expect(phNature(7)).toBe('neutre');
    expect(dilutionEffect(12)).toBe('diminue');
    expect(phColor(1)).not.toBe(phColor(13));
  });

  it('vérifie mesure, lecture, nature et dilution', () => {
    const empty = { dipped: false, ph: null, nature: null, dilution: null };
    expect(checkPh(citron, empty, 1).feedback[0]).toContain('Trempe');
    expect(checkPh(citron, { ...empty, dipped: true, ph: 5, nature: 'acide', dilution: 'augmente' }, 1).ok).toBe(false);
    const nature = checkPh(citron, { dipped: true, ph: 3, nature: 'basique', dilution: 'augmente' }, 1);
    expect(nature.feedback[0]).toContain('inférieur à 7');
    expect(checkPh(citron, { dipped: true, ph: 2, nature: 'acide', dilution: 'diminue' }, 1).feedback[0]).toContain('se rapproche de 7');
    expect(checkPh(citron, { dipped: true, ph: 2, nature: 'acide', dilution: 'augmente' }, 1).ok).toBe(true);
  });

  it('refuse un pH illisible au papier', () => {
    const base = { id: 'x', version: '1.0.0', title: 't', intro: 'i', level: 'college', completionXp: 0, type: 'ph-scale' };
    expect(phScaleSchema.safeParse({ ...base, targets: [{ ...citron, ph: 7.4 }] }).success).toBe(false);
  });
});

describe('accès générique aux mini-jeux du pack', () => {
  it('chaque mini-jeu du pack a des cibles adressables et se vérifie', async () => {
    const pack = await readPack();
    const types = new Set(Object.values(pack.minigames).map((m) => m.type));
    expect(types).toEqual(new Set(['atom-builder', 'equation-balancer', 'state-changes', 'periodic-table', 'ion-tests', 'ph-scale']));
    for (const mg of Object.values(pack.minigames)) {
      const targets = minigameTargets(mg);
      expect(targets.length).toBeGreaterThan(0);
      expect(new Set(targets.map((t) => t.key)).size).toBe(targets.length);
      expect(targetIndexOf(mg, targets.at(-1)!.key)).toBe(targets.length - 1);
      expect(minigameSchema.parse(mg)).toBeTruthy();
      if (mg.type !== 'atom-builder' && mg.type !== 'equation-balancer') {
        // La réponse initiale n'est jamais juste.
        expect(checkLabAnswer(mg, 0, newLabAnswer(mg, 0)).ok).toBe(false);
      }
    }
  });
});
