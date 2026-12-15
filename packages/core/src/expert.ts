/**
 * Mode Expert des mini-jeux : rejouer un atelier déjà réussi, avec les difficultés choisies par
 * le professeur (chronomètre, essais limités, indices pénalisés ou masqués, retours différés,
 * questions tirées au hasard). Module pur : tirage, chronomètre, score, bilan.
 *
 * L'apprentissage se fait par la répétition et la réflexion : le score récompense la réussite du
 * premier coup, sans indice et dans le temps, et le record personnel donne envie de recommencer.
 */
import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'identifiant kebab-case attendu');

export const EXPERT_TIMER_MODES = ['none', 'total', 'per-question'] as const;

export const expertTimerSchema = z.object({
  /** Aucun chronomètre, un temps pour toute l'épreuve, ou un temps par question. */
  mode: z.enum(EXPERT_TIMER_MODES).default('none'),
  /** Durée en secondes (de l'épreuve ou de chaque question). */
  seconds: z.number().int().min(5).max(3600).default(60),
  /** Temps écoulé : la question (ou l'épreuve) échoue, ou le temps est seulement mesuré. */
  onTimeout: z.enum(['fail', 'measure']).default('fail'),
});
export type ExpertTimer = z.infer<typeof expertTimerSchema>;

export const expertSettingsSchema = z.object({
  /** Nombre de questions tirées parmi les cibles du mini-jeu. */
  questions: z.number().int().min(1).max(50).default(5),
  /** Ordre aléatoire (sinon l'ordre du contenu). */
  shuffle: z.boolean().default(true),
  timer: expertTimerSchema.default({ mode: 'none', seconds: 60, onTimeout: 'fail' }),
  /** Essais par question ; `null` = illimité. */
  attempts: z.number().int().min(1).max(10).nullable().default(2),
  /** Indices autorisés, autorisés avec pénalité de points, ou masqués. */
  hints: z.enum(['allowed', 'penalty', 'hidden']).default('penalty'),
  /** Explications tout de suite, ou seulement « juste / faux » puis explications une fois la question finie. */
  feedback: z.enum(['immediate', 'deferred']).default('deferred'),
  /** Pourcentage de points à atteindre pour valider l'épreuve. */
  passPercent: z.number().int().min(0).max(100).default(60),
  /** XP et badge accordés à la première validation de l'épreuve. */
  xp: z.number().int().nonnegative().default(0),
  badge: id.optional(),
});
export type ExpertSettings = z.infer<typeof expertSettingsSchema>;

/** Réglages par défaut proposés par le studio. */
export const DEFAULT_EXPERT: ExpertSettings = expertSettingsSchema.parse({});

/* ------------------------------------------------------------------ */
/* Tirage                                                              */
/* ------------------------------------------------------------------ */

/** Indices des cibles de l'épreuve (sans doublon), mélangés si demandé. */
export function drawExpertQuestions(targetCount: number, settings: Pick<ExpertSettings, 'questions' | 'shuffle'>, random: () => number = Math.random): number[] {
  const all = Array.from({ length: targetCount }, (_, i) => i);
  if (settings.shuffle) {
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [all[i], all[j]] = [all[j]!, all[i]!];
    }
  }
  return all.slice(0, Math.min(settings.questions, targetCount));
}

/* ------------------------------------------------------------------ */
/* Chronomètre et essais                                               */
/* ------------------------------------------------------------------ */

export interface ExpertClock {
  /** Durée allouée (s). */
  limit: number;
  /** Temps écoulé sur la période chronométrée (s). */
  elapsed: number;
  /** Temps restant (s), jamais négatif. */
  remaining: number;
  /** Temps écoulé ET l'épreuve fait échouer au temps. */
  expired: boolean;
  /** Temps dépassé (mode « mesure »). */
  overtime: boolean;
}

/** État du chronomètre à partir des temps écoulés de l'épreuve et de la question en cours. */
export function expertClock(timer: ExpertTimer, runElapsed: number, questionElapsed: number): ExpertClock | null {
  if (timer.mode === 'none') return null;
  const elapsed = timer.mode === 'total' ? runElapsed : questionElapsed;
  const over = elapsed >= timer.seconds;
  return {
    limit: timer.seconds,
    elapsed,
    remaining: Math.max(0, timer.seconds - elapsed),
    expired: over && timer.onTimeout === 'fail',
    overtime: over && timer.onTimeout === 'measure',
  };
}

/** Essais restants (Infinity si illimité). */
export function attemptsLeft(settings: Pick<ExpertSettings, 'attempts'>, used: number): number {
  return settings.attempts === null ? Infinity : Math.max(0, settings.attempts - used);
}

/* ------------------------------------------------------------------ */
/* Score                                                               */
/* ------------------------------------------------------------------ */

export interface ExpertQuestionResult {
  /** Index de la cible dans le mini-jeu. */
  target: number;
  solved: boolean;
  /** Essais utilisés (≥ 1 si une réponse a été proposée). */
  attempts: number;
  hintUsed: boolean;
  /** Temps passé sur la question (s). */
  seconds: number;
  /** Échec dû au chronomètre. */
  timedOut?: boolean;
}

const BASE = 100;
const PER_EXTRA_ATTEMPT = 25;
const HINT_PENALTY = 25;
const TIME_BONUS = 50;

/** Points d'une question : réussite du premier coup, sans indice et rapide = maximum. */
export function expertQuestionScore(r: ExpertQuestionResult, settings: ExpertSettings): number {
  if (!r.solved) return 0;
  let score = BASE - PER_EXTRA_ATTEMPT * Math.max(0, r.attempts - 1);
  if (r.hintUsed && settings.hints === 'penalty') score -= HINT_PENALTY;
  score = Math.max(10, score);
  if (settings.timer.mode === 'per-question') score += Math.round(TIME_BONUS * Math.max(0, 1 - r.seconds / settings.timer.seconds));
  return score;
}

/** Points maximum d'une épreuve. */
export function expertMaxScore(settings: ExpertSettings, questions: number): number {
  const perQuestion = BASE + (settings.timer.mode === 'per-question' ? TIME_BONUS : 0);
  return questions * perQuestion + (settings.timer.mode === 'total' ? (TIME_BONUS / 2) * questions : 0);
}

export interface ExpertSummary {
  score: number;
  max: number;
  percent: number;
  solved: number;
  questions: number;
  seconds: number;
  passed: boolean;
  /** 0 à 3 étoiles (1 = épreuve validée, 2 ≥ 75 %, 3 ≥ 90 %). */
  stars: 0 | 1 | 2 | 3;
}

/** Bilan de l'épreuve. `runSeconds` sert au bonus de temps du chronomètre global. */
export function expertSummary(results: readonly ExpertQuestionResult[], settings: ExpertSettings, questions: number, runSeconds: number): ExpertSummary {
  let score = results.reduce((s, r) => s + expertQuestionScore(r, settings), 0);
  if (settings.timer.mode === 'total' && results.some((r) => r.solved)) {
    const solvedShare = results.filter((r) => r.solved).length / questions;
    score += Math.round((TIME_BONUS / 2) * questions * solvedShare * Math.max(0, 1 - runSeconds / settings.timer.seconds));
  }
  const max = expertMaxScore(settings, questions);
  const percent = max ? Math.round((score / max) * 100) : 0;
  const passed = percent >= settings.passPercent;
  const stars = !passed ? 0 : percent >= 90 ? 3 : percent >= 75 ? 2 : 1;
  return { score, max, percent, solved: results.filter((r) => r.solved).length, questions, seconds: Math.round(runSeconds), passed, stars };
}

/* ------------------------------------------------------------------ */
/* Progression sauvegardée                                             */
/* ------------------------------------------------------------------ */

export const expertProgressSchema = z.object({
  runs: z.number().int().nonnegative(),
  bestScore: z.number().int().nonnegative(),
  bestPercent: z.number().int().min(0).max(100),
  /** Meilleur temps d'une épreuve validée (s). */
  bestTimeSec: z.number().nonnegative().nullable(),
  bestStars: z.number().int().min(0).max(3),
  passed: z.boolean(),
  lastPercent: z.number().int().min(0).max(100),
});
export type ExpertProgress = z.infer<typeof expertProgressSchema>;

/** Met à jour la progression ; indique s'il s'agit de la première validation et d'un nouveau record. */
export function applyExpertRun(previous: ExpertProgress | undefined, s: ExpertSummary): { progress: ExpertProgress; firstPass: boolean; newBest: boolean } {
  const p: ExpertProgress = previous ?? { runs: 0, bestScore: 0, bestPercent: 0, bestTimeSec: null, bestStars: 0, passed: false, lastPercent: 0 };
  const newBest = p.runs > 0 ? s.score > p.bestScore : s.score > 0;
  const progress: ExpertProgress = {
    runs: p.runs + 1,
    bestScore: Math.max(p.bestScore, s.score),
    bestPercent: Math.max(p.bestPercent, s.percent),
    bestTimeSec: s.passed ? Math.min(p.bestTimeSec ?? Infinity, s.seconds) : p.bestTimeSec,
    bestStars: Math.max(p.bestStars, s.stars),
    passed: p.passed || s.passed,
    lastPercent: s.percent,
  };
  return { progress, firstPass: s.passed && !p.passed, newBest };
}
