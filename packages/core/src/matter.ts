/**
 * Logique pure du mini-jeu « états de la matière » (cycle 4 : changements d'état, températures
 * de changement d'état, palier). Les données des substances viennent du contenu.
 */
import type { StateChangesTarget } from './schemas';

export const MATTER_STATES = ['solide', 'liquide', 'gaz'] as const;
export type MatterState = (typeof MATTER_STATES)[number];

export const STATE_CHANGES = ['fusion', 'solidification', 'vaporisation', 'liquefaction', 'sublimation', 'condensation'] as const;
export type StateChange = (typeof STATE_CHANGES)[number];

/** Passage décrit par chaque changement d'état (vocabulaire du programme). */
export const STATE_CHANGE_INFO: Record<StateChange, { label: string; from: MatterState; to: MatterState }> = {
  fusion: { label: 'Fusion', from: 'solide', to: 'liquide' },
  solidification: { label: 'Solidification', from: 'liquide', to: 'solide' },
  vaporisation: { label: 'Vaporisation', from: 'liquide', to: 'gaz' },
  liquefaction: { label: 'Liquéfaction', from: 'gaz', to: 'liquide' },
  sublimation: { label: 'Sublimation', from: 'solide', to: 'gaz' },
  condensation: { label: 'Condensation', from: 'gaz', to: 'solide' },
};

export const STATE_LABEL: Record<MatterState, string> = { solide: 'solide', liquide: 'liquide', gaz: 'gazeux' };

export interface MatterReading {
  state: MatterState;
  /** Température d'un changement d'état : les deux états coexistent (palier). */
  plateau: 'fusion' | 'ebullition' | null;
}

/** État d'une substance pure à la pression atmosphérique. */
export function matterAt(t: number, melting: number, boiling: number): MatterReading {
  if (t < melting) return { state: 'solide', plateau: null };
  if (t === melting) return { state: 'solide', plateau: 'fusion' };
  if (t < boiling) return { state: 'liquide', plateau: null };
  if (t === boiling) return { state: 'liquide', plateau: 'ebullition' };
  return { state: 'gaz', plateau: null };
}

/** Changements d'état traversés en chauffant ou en refroidissant de `from` à `to` (pression atmosphérique). */
export function changesBetween(from: MatterState, to: MatterState): StateChange[] {
  const order = MATTER_STATES.indexOf(from);
  const goal = MATTER_STATES.indexOf(to);
  const out: StateChange[] = [];
  if (goal > order) {
    if (order <= 0 && goal >= 1) out.push('fusion');
    if (goal === 2) out.push('vaporisation');
  } else if (goal < order) {
    if (order === 2) out.push('liquefaction');
    if (goal === 0) out.push('solidification');
  }
  return out;
}

export interface MatterAnswer {
  temperature: number;
  changes: StateChange[];
}

export function newMatterAnswer(target: StateChangesTarget): MatterAnswer {
  return { temperature: target.start, changes: [] };
}

const fmt = (t: number) => `${t.toLocaleString('fr-FR')} °C`;

export function checkMatter(target: StateChangesTarget, answer: MatterAnswer): { ok: boolean; feedback: string[] } {
  const start = matterAt(target.start, target.melting, target.boiling).state;
  const now = matterAt(answer.temperature, target.melting, target.boiling);
  const goal = target.goal;
  const data = `Données : fusion à ${fmt(target.melting)}, ébullition à ${fmt(target.boiling)}.`;
  if (now.plateau) {
    return {
      ok: false,
      feedback: [
        `À ${fmt(answer.temperature)}, ${target.substance} est en plein changement d'état : ${now.plateau === 'fusion' ? 'solide et liquide' : 'liquide et gaz'} coexistent et la température reste constante (palier).`,
        `Continue à ${MATTER_STATES.indexOf(goal) > MATTER_STATES.indexOf(now.state) ? 'chauffer' : 'refroidir'} pour terminer le changement d'état.`,
      ],
    };
  }
  if (now.state !== goal) {
    const heat = MATTER_STATES.indexOf(goal) > MATTER_STATES.indexOf(now.state);
    return {
      ok: false,
      feedback: [
        `À ${fmt(answer.temperature)}, ${target.substance} est à l'état ${STATE_LABEL[now.state]}, pas ${STATE_LABEL[goal]}.`,
        `Il faut ${heat ? 'chauffer' : 'refroidir'} davantage. ${data}`,
      ],
    };
  }
  const expected = changesBetween(start, goal);
  const chosen = [...new Set(answer.changes)];
  if (chosen.length === 0) return { ok: false, feedback: ['La température est bonne ! Indique maintenant le ou les changements d\'état observés.'] };
  const wrong = chosen.filter((c) => !expected.includes(c));
  const missing = expected.filter((c) => !chosen.includes(c));
  if (wrong.length || missing.length) {
    const feedback = wrong.map((c) => {
      const i = STATE_CHANGE_INFO[c];
      return `« ${i.label} » désigne le passage de l'état ${STATE_LABEL[i.from]} à l'état ${STATE_LABEL[i.to]}.`;
    });
    if (missing.length)
      feedback.push(
        missing.length === expected.length
          ? `Tu es passé·e de l'état ${STATE_LABEL[start]} à l'état ${STATE_LABEL[goal]} : quel nom porte ce passage ?`
          : `Il manque un changement d'état : pour aller de l'état ${STATE_LABEL[start]} à l'état ${STATE_LABEL[goal]}, la substance passe d'abord par l'état liquide.`,
      );
    return { ok: false, feedback };
  }
  return { ok: true, feedback: target.fact ? [target.fact] : [] };
}

/** Problèmes de contenu d'une cible (cohérence des températures, objectif atteignable). */
export function matterIssues(target: StateChangesTarget, cfg: { minTemperature: number; maxTemperature: number; step: number }): string[] {
  const issues: string[] = [];
  if (target.melting >= target.boiling) issues.push('La température de fusion doit être inférieure à la température d\'ébullition');
  if (target.start < cfg.minTemperature || target.start > cfg.maxTemperature) issues.push('La température de départ sort de la plage du thermostat');
  if (issues.length) return issues;
  const start = matterAt(target.start, target.melting, target.boiling);
  if (start.plateau) issues.push('La température de départ ne doit pas être une température de changement d\'état');
  if (start.state === target.goal) issues.push(`La substance est déjà à l'état ${STATE_LABEL[target.goal]} au départ`);
  let reachable = false;
  for (let t = target.start - Math.floor((target.start - cfg.minTemperature) / cfg.step) * cfg.step; t <= cfg.maxTemperature; t += cfg.step) {
    const r = matterAt(t, target.melting, target.boiling);
    if (!r.plateau && r.state === target.goal) reachable = true;
  }
  if (!reachable) issues.push(`L'état ${STATE_LABEL[target.goal]} n'est pas atteignable avec le thermostat (pas de ${cfg.step} °C entre ${cfg.minTemperature} et ${cfg.maxTemperature} °C)`);
  return issues;
}
