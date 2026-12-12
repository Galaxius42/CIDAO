/**
 * Accès générique aux mini-jeux : clé et libellé des cibles (défis du mode classe, studio),
 * et, pour les « ateliers » (états de la matière, tableau périodique, tests d'ions, pH),
 * réponse initiale et vérification. Le banc atomique et la balance ont leurs propres modules.
 */
import { elementBySymbol } from './elements';
import { checkMatter, matterAt, newMatterAnswer, STATE_LABEL, type MatterAnswer } from './matter';
import { checkPeriodic, type PeriodicAnswer } from './periodic';
import { checkIons, ionById, newIonAnswer, type IonAnswer } from './ions';
import { checkPh, newPhAnswer, type PhAnswer } from './ph';
import type { IonTestsConfig, MinigameConfig, PeriodicTableConfig, PhScaleConfig, StateChangesConfig } from './schemas';

export type LabConfig = StateChangesConfig | PeriodicTableConfig | IonTestsConfig | PhScaleConfig;
export type LabType = LabConfig['type'];

export interface LabAnswers {
  'state-changes': MatterAnswer;
  'periodic-table': PeriodicAnswer;
  'ion-tests': IonAnswer;
  'ph-scale': PhAnswer;
}
export type AnswerOf<C extends LabConfig> = LabAnswers[C['type']];

export const LAB_TYPES: readonly LabType[] = ['state-changes', 'periodic-table', 'ion-tests', 'ph-scale'];

export function isLabConfig(cfg: MinigameConfig): cfg is LabConfig {
  return (LAB_TYPES as readonly string[]).includes(cfg.type);
}

/** Nom lisible du type de mini-jeu. */
export const MINIGAME_KIND_LABEL: Record<MinigameConfig['type'], string> = {
  'atom-builder': 'Construction atomique',
  'equation-balancer': 'Équilibrage d\'équations',
  'state-changes': 'États de la matière',
  'periodic-table': 'Tableau périodique',
  'ion-tests': 'Tests d\'ions',
  'ph-scale': 'pH des solutions',
};

export interface TargetRef {
  key: string;
  label: string;
}

const elementLabel = (symbol: string) => `${elementBySymbol(symbol)?.name ?? 'Élément'} (${symbol})`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Cibles d'un mini-jeu : clé stable (enregistrée dans la sauvegarde et les défis) et libellé. */
export function minigameTargets(cfg: MinigameConfig): TargetRef[] {
  switch (cfg.type) {
    case 'atom-builder':
    case 'periodic-table':
      return cfg.targets.map((t) => ({ key: t.symbol, label: elementLabel(t.symbol) }));
    case 'equation-balancer':
      return cfg.targets.map((t) => ({ key: t.id, label: t.label }));
    case 'state-changes':
      return cfg.targets.map((t) => ({
        key: t.id,
        label: `${cap(t.substance)} : ${STATE_LABEL[matterAt(t.start, t.melting, t.boiling).state]} → ${STATE_LABEL[t.goal]}`,
      }));
    case 'ion-tests':
      return cfg.targets.map((t) => ({ key: t.id, label: `${t.label} (${ionById(t.ion)?.formula ?? t.ion})` }));
    case 'ph-scale':
      return cfg.targets.map((t) => ({ key: t.id, label: t.solution }));
  }
}

export function targetIndexOf(cfg: MinigameConfig, key: string): number {
  return minigameTargets(cfg).findIndex((t) => t.key === key);
}

export function newLabAnswer<C extends LabConfig>(cfg: C, index: number): AnswerOf<C>;
export function newLabAnswer(cfg: LabConfig, index: number): LabAnswers[LabType] {
  switch (cfg.type) {
    case 'state-changes':
      return newMatterAnswer(cfg.targets[index]!);
    case 'periodic-table':
      return null;
    case 'ion-tests':
      return newIonAnswer();
    case 'ph-scale':
      return newPhAnswer();
  }
}

export interface LabCheck {
  ok: boolean;
  feedback: string[];
}

export function checkLabAnswer<C extends LabConfig>(cfg: C, index: number, answer: AnswerOf<C>): LabCheck;
export function checkLabAnswer(cfg: LabConfig, index: number, answer: unknown): LabCheck {
  switch (cfg.type) {
    case 'state-changes':
      return checkMatter(cfg.targets[index]!, answer as MatterAnswer);
    case 'periodic-table':
      return checkPeriodic(cfg.targets[index]!, answer as PeriodicAnswer);
    case 'ion-tests':
      return checkIons(cfg.targets[index]!, answer as IonAnswer);
    case 'ph-scale':
      return checkPh(cfg.targets[index]!, answer as PhAnswer, cfg.tolerance);
  }
}
