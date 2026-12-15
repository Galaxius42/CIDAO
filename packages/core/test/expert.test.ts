import { describe, expect, it } from 'vitest';
import {
  applyExpertRun,
  attemptsLeft,
  crossReferenceIssues,
  DialogueRunner,
  drawExpertQuestions,
  expertClock,
  expertQuestionScore,
  expertSettingsSchema,
  expertSummary,
  parseSave,
  type ExpertQuestionResult,
} from '../src';
import { newSession, readPack } from './helpers';

const settings = (over: object = {}) => expertSettingsSchema.parse(over);
const ok = (target: number, over: Partial<ExpertQuestionResult> = {}): ExpertQuestionResult => ({ target, solved: true, attempts: 1, hintUsed: false, seconds: 10, ...over });

describe('mode expert — tirage, chronomètre, essais', () => {
  it('tire des questions distinctes, mélangées ou dans l’ordre', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const q = drawExpertQuestions(8, { questions: 5, shuffle: true }, rnd);
    expect(q).toHaveLength(5);
    expect(new Set(q).size).toBe(5);
    expect(q.every((i) => i >= 0 && i < 8)).toBe(true);
    expect(drawExpertQuestions(3, { questions: 5, shuffle: false })).toEqual([0, 1, 2]);
  });

  it('chronomètre global ou par question, échec ou simple mesure', () => {
    expect(expertClock(settings().timer, 100, 100)).toBeNull();
    const perQ = settings({ timer: { mode: 'per-question', seconds: 30 } }).timer;
    expect(expertClock(perQ, 200, 12)).toMatchObject({ remaining: 18, expired: false });
    expect(expertClock(perQ, 200, 31)).toMatchObject({ remaining: 0, expired: true, overtime: false });
    const total = settings({ timer: { mode: 'total', seconds: 60, onTimeout: 'measure' } }).timer;
    expect(expertClock(total, 75, 5)).toMatchObject({ remaining: 0, expired: false, overtime: true });
  });

  it('essais limités ou illimités', () => {
    expect(attemptsLeft({ attempts: 2 }, 1)).toBe(1);
    expect(attemptsLeft({ attempts: 2 }, 3)).toBe(0);
    expect(attemptsLeft({ attempts: null }, 9)).toBe(Infinity);
  });
});

describe('mode expert — score et bilan', () => {
  it('récompense la réussite du premier coup, sans indice, rapide', () => {
    const s = settings({ timer: { mode: 'per-question', seconds: 40 } });
    expect(expertQuestionScore(ok(0, { seconds: 0 }), s)).toBe(150);
    expect(expertQuestionScore(ok(0, { seconds: 20 }), s)).toBe(125);
    expect(expertQuestionScore(ok(0, { seconds: 40, attempts: 2 }), s)).toBe(75);
    expect(expertQuestionScore(ok(0, { seconds: 40, hintUsed: true }), s)).toBe(75);
    expect(expertQuestionScore(ok(0, { seconds: 40, hintUsed: true }), settings({ hints: 'allowed' }))).toBe(100);
    expect(expertQuestionScore({ ...ok(0), solved: false }, s)).toBe(0);
  });

  it('bilan : pourcentage, validation, étoiles', () => {
    const s = settings({ passPercent: 60 });
    const all = expertSummary([ok(0), ok(1), ok(2)], s, 3, 30);
    expect(all).toMatchObject({ score: 300, max: 300, percent: 100, passed: true, stars: 3, solved: 3 });
    const half = expertSummary([ok(0), { ...ok(1), solved: false }], s, 2, 30);
    expect(half).toMatchObject({ percent: 50, passed: false, stars: 0 });
  });

  it('records : première validation et nouveau record', () => {
    const s = settings();
    const fail = expertSummary([{ ...ok(0), solved: false }], s, 1, 10);
    const r1 = applyExpertRun(undefined, fail);
    expect(r1).toMatchObject({ firstPass: false, newBest: false });
    const win = expertSummary([ok(0)], s, 1, 20);
    const r2 = applyExpertRun(r1.progress, win);
    expect(r2).toMatchObject({ firstPass: true, newBest: true });
    expect(r2.progress).toMatchObject({ runs: 2, passed: true, bestPercent: 100, bestTimeSec: 20 });
    const r3 = applyExpertRun(r2.progress, win);
    expect(r3).toMatchObject({ firstPass: false, newBest: false });
  });
});

describe('mode expert — session et contenu', () => {
  it('les anciennes sauvegardes restent valides (records vides)', () => {
    const save = parseSave({ schemaVersion: 1, packId: 'p', packVersion: '1.0.0', savedAt: 'x', playTimeSec: 0, player: { name: 'A', map: 'academie', x: 0, y: 0, facing: 'up' }, xp: 0, flags: [], badges: [], quests: {}, minigames: {} });
    expect(save?.expert).toEqual({});
  });

  it('conditions « mini-jeu réussi » / « épreuve validée » et XP à la première validation seulement', async () => {
    const session = await newSession();
    const id = Object.values(session.pack.minigames).find((m) => m.expert)!.id;
    expect(session.evaluate({ type: 'minigameCompleted', minigame: id })).toBe(false);
    session.completeMinigame(id, 0);
    expect(session.evaluate({ type: 'minigameCompleted', minigame: id })).toBe(true);
    const s = session.pack.minigames[id]!.expert!;
    const xp0 = session.state.xp;
    session.recordExpertRun(id, expertSummary([ok(0)], s, 1, 5));
    expect(session.evaluate({ type: 'expertPassed', minigame: id })).toBe(true);
    expect(session.state.xp - xp0).toBe(s.xp);
    session.recordExpertRun(id, expertSummary([ok(0)], s, 1, 5));
    expect(session.state.xp - xp0).toBe(s.xp);
    expect(session.expertProgress(id)?.runs).toBe(2);
  });

  it('refuse une version expert impossible (trop de questions, badge inconnu)', async () => {
    const pack = await readPack();
    const m = Object.values(pack.minigames).find((x) => x.expert)!;
    m.expert = { ...m.expert!, questions: m.targets.length + 1, badge: 'badge-inexistant' };
    const issues = crossReferenceIssues(pack);
    expect(issues.some((i) => i.includes('questions demandées'))).toBe(true);
    expect(issues.some((i) => i.includes('badge-inexistant'))).toBe(true);
  });

  it('Dr Kelvin ne propose que les épreuves des ateliers réussis et encore actives', async () => {
    const session = await newSession();
    const offered = () => {
      const view = new DialogueRunner(session, session.pack.dialogues['dr-kelvin']!).start()!;
      return view.choices.filter((c) => c.choice.text.startsWith('Épreuve expert')).length;
    };
    expect(offered()).toBe(0);
    session.completeMinigame('atomes-fondamentaux', 0);
    session.completeMinigame('echelle-ph', 0);
    expect(offered()).toBe(2);
    // Le professeur désactive une épreuve : le choix disparaît, le contenu reste valide.
    delete session.pack.minigames['echelle-ph']!.expert;
    expect(offered()).toBe(1);
    expect(crossReferenceIssues(session.pack)).toEqual([]);
  });
});
