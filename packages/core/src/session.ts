/**
 * GameSession : état d'une partie + règles (conditions, effets, quêtes, XP).
 * Indépendant de Phaser et de React : le jeu, l'UI et les tests s'y abonnent.
 */
import type { Condition, ContentPack, Effect, Objective, Quest, QuestStatus } from './schemas';
import type { SaveData } from './save';
import { levelFromXp } from './xp';
import { applyExpertRun, type ExpertProgress, type ExpertSummary } from './expert';

export interface SessionEvents {
  changed: void;
  xp: { amount: number; total: number; reason?: string };
  levelUp: { level: number; title: string };
  questStarted: { quest: Quest };
  objectiveCompleted: { quest: Quest; objective: Objective; next: Objective | undefined };
  questCompleted: { quest: Quest };
  badge: { badge: string };
  flag: { flag: string };
  openMinigame: { minigame: string; expert?: boolean };
  expertRun: { minigame: string; summary: ExpertSummary; firstPass: boolean; newBest: boolean };
}

type Handler<T> = (payload: T) => void;

export class Emitter<E> {
  private handlers = new Map<keyof E, Set<Handler<never>>>();

  on<K extends keyof E>(event: K, handler: Handler<E[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) this.handlers.set(event, (set = new Set()));
    set.add(handler as Handler<never>);
    return () => this.off(event, handler);
  }

  off<K extends keyof E>(event: K, handler: Handler<E[K]>): void {
    this.handlers.get(event)?.delete(handler as Handler<never>);
  }

  emit<K extends keyof E>(event: K, payload: E[K]): void {
    this.handlers.get(event)?.forEach((h) => (h as Handler<E[K]>)(payload));
  }
}

export type GameEvent =
  | { kind: 'talk'; npc: string }
  | { kind: 'minigame'; minigame: string }
  | { kind: 'flag'; flag: string }
  | { kind: 'zone'; zone: string };

export class GameSession extends Emitter<SessionEvents> {
  constructor(
    public readonly pack: ContentPack,
    private save: SaveData,
  ) {
    super();
  }

  get state(): Readonly<SaveData> {
    return this.save;
  }

  /** Copie profonde de l'état, à persister. */
  snapshot(): SaveData {
    return structuredClone({ ...this.save, savedAt: new Date().toISOString() });
  }

  get level() {
    return levelFromXp(this.save.xp);
  }

  /* ------------------------------ conditions ------------------------------ */

  evaluate(condition: Condition | undefined): boolean {
    if (!condition) return true;
    switch (condition.type) {
      case 'questStatus':
        return this.questStatus(condition.quest) === condition.status;
      case 'objectiveDone':
        return this.save.quests[condition.quest]?.completedObjectives.includes(condition.objective) ?? false;
      case 'objectiveCurrent':
        return this.currentObjective(condition.quest)?.id === condition.objective;
      case 'flag':
        return this.save.flags.includes(condition.flag);
      case 'minigameCompleted':
        return this.save.minigames[condition.minigame]?.completed ?? false;
      case 'expertPassed':
        return this.save.expert[condition.minigame]?.passed ?? false;
      case 'not':
        return !this.evaluate(condition.condition);
      case 'all':
        return condition.conditions.every((c) => this.evaluate(c));
      case 'any':
        return condition.conditions.some((c) => this.evaluate(c));
    }
  }

  /* -------------------------------- quêtes -------------------------------- */

  questStatus(questId: string): QuestStatus {
    return this.save.quests[questId]?.status ?? 'inactive';
  }

  /**
   * Quête à suivre dans le HUD : la quête active (la principale d'abord), sinon la prochaine
   * quête disponible — l'ordre des quêtes dans pack.json est l'ordre de progression —, sinon la dernière.
   */
  trackedQuest(): string | null {
    const ids = this.pack.manifest.quests.map((f) => f.replace(/^.*\//, '').replace(/\.json$/, '')).filter((id) => id in this.pack.quests);
    const main = this.pack.manifest.mainQuest;
    if (this.questStatus(main) === 'active') return main;
    const active = ids.find((id) => this.questStatus(id) === 'active');
    if (active) return active;
    const next = ids.find((id, i) => this.questStatus(id) === 'inactive' && ids.slice(0, i).every((p) => this.questStatus(p) === 'completed'));
    return next ?? ids.at(-1) ?? null;
  }

  /** Premier objectif non terminé d'une quête active (les objectifs sont séquentiels). */
  currentObjective(questId: string): Objective | undefined {
    const quest = this.pack.quests[questId];
    const progress = this.save.quests[questId];
    if (!quest || progress?.status !== 'active') return undefined;
    return quest.objectives.find((o) => !progress.completedObjectives.includes(o.id));
  }

  activeQuests(): Quest[] {
    return Object.values(this.pack.quests).filter((q) => this.questStatus(q.id) === 'active');
  }

  startQuest(questId: string): boolean {
    const quest = this.pack.quests[questId];
    if (!quest || this.questStatus(questId) !== 'inactive') return false;
    this.save.quests[questId] = { status: 'active', completedObjectives: [] };
    this.emit('questStarted', { quest });
    this.emit('changed', undefined);
    return true;
  }

  completeObjective(questId: string, objectiveId: string): boolean {
    const quest = this.pack.quests[questId];
    const current = this.currentObjective(questId);
    if (!quest || !current || current.id !== objectiveId) return false;
    const progress = this.save.quests[questId]!;
    progress.completedObjectives.push(objectiveId);
    const next = this.currentObjective(questId);
    this.emit('objectiveCompleted', { quest, objective: current, next });
    if (!next) this.finishQuest(quest);
    this.emit('changed', undefined);
    return true;
  }

  private finishQuest(quest: Quest): void {
    this.save.quests[quest.id]!.status = 'completed';
    this.emit('questCompleted', { quest });
    if (quest.rewards.xp > 0) this.giveXp(quest.rewards.xp, `Quête : ${quest.title}`);
    if (quest.rewards.badge) this.giveBadge(quest.rewards.badge);
  }

  /** Fait progresser les objectifs dont le déclencheur correspond à l'événement. */
  notify(event: GameEvent): void {
    for (const quest of this.activeQuests()) {
      const objective = this.currentObjective(quest.id);
      const t = objective?.trigger;
      if (!objective || !t) continue;
      const match =
        (t.kind === 'talk' && event.kind === 'talk' && t.npc === event.npc) ||
        (t.kind === 'minigame' && event.kind === 'minigame' && t.minigame === event.minigame) ||
        (t.kind === 'flag' && event.kind === 'flag' && t.flag === event.flag) ||
        (t.kind === 'zone' && event.kind === 'zone' && t.zone === event.zone);
      if (match) this.completeObjective(quest.id, objective.id);
    }
  }

  /* --------------------------- XP, drapeaux, badges ------------------------ */

  giveXp(amount: number, reason?: string): void {
    if (amount <= 0) return;
    const before = this.level.level;
    this.save.xp += amount;
    this.emit('xp', { amount, total: this.save.xp, reason });
    const after = this.level;
    if (after.level > before) this.emit('levelUp', { level: after.level, title: after.title });
    this.emit('changed', undefined);
  }

  setFlag(flag: string): void {
    if (this.save.flags.includes(flag)) return;
    this.save.flags.push(flag);
    this.emit('flag', { flag });
    this.notify({ kind: 'flag', flag });
    this.emit('changed', undefined);
  }

  giveBadge(badge: string): void {
    if (this.save.badges.includes(badge)) return;
    this.save.badges.push(badge);
    this.emit('badge', { badge });
    this.emit('changed', undefined);
  }

  applyEffects(effects: readonly Effect[]): void {
    for (const effect of effects) {
      switch (effect.type) {
        case 'startQuest':
          this.startQuest(effect.quest);
          break;
        case 'completeObjective':
          this.completeObjective(effect.quest, effect.objective);
          break;
        case 'giveXp':
          this.giveXp(effect.amount, effect.reason);
          break;
        case 'setFlag':
          this.setFlag(effect.flag);
          break;
        case 'giveBadge':
          this.giveBadge(effect.badge);
          break;
        case 'openMinigame':
          this.emit('openMinigame', { minigame: effect.minigame, ...(effect.expert ? { expert: true } : {}) });
          break;
      }
    }
  }

  /* -------------------------------- mini-jeux ------------------------------ */

  minigameProgress(minigameId: string) {
    return (this.save.minigames[minigameId] ??= { completedTargets: [], attempts: 0, completed: false });
  }

  recordAttempt(minigameId: string): void {
    this.minigameProgress(minigameId).attempts++;
  }

  /** Enregistre une cible réussie. Renvoie l'XP gagnée (0 si déjà réussie). */
  completeTarget(minigameId: string, target: string, xp: number, reason = `Atome construit : ${target}`): number {
    const progress = this.minigameProgress(minigameId);
    if (progress.completedTargets.includes(target)) return 0;
    progress.completedTargets.push(target);
    this.giveXp(xp, reason);
    return xp;
  }

  /** Records de l'épreuve Expert d'un mini-jeu (undefined si jamais jouée). */
  expertProgress(minigameId: string): ExpertProgress | undefined {
    return this.save.expert[minigameId];
  }

  /**
   * Enregistre une épreuve Expert terminée : record, et à la première validation l'XP et le badge
   * prévus par le professeur. Les cibles ne redonnent pas d'XP (déjà acquise en mode normal).
   */
  recordExpertRun(minigameId: string, summary: ExpertSummary): { firstPass: boolean; newBest: boolean } {
    const { progress, firstPass, newBest } = applyExpertRun(this.save.expert[minigameId], summary);
    this.save.expert[minigameId] = progress;
    const expert = this.pack.minigames[minigameId]?.expert;
    if (firstPass && expert) {
      if (expert.xp > 0) this.giveXp(expert.xp, `Épreuve expert validée : ${this.pack.minigames[minigameId]!.title}`);
      if (expert.badge) this.giveBadge(expert.badge);
    }
    this.emit('expertRun', { minigame: minigameId, summary, firstPass, newBest });
    this.emit('changed', undefined);
    return { firstPass, newBest };
  }

  completeMinigame(minigameId: string, bonusXp: number): void {
    const progress = this.minigameProgress(minigameId);
    const first = !progress.completed;
    progress.completed = true;
    if (first && bonusXp > 0) this.giveXp(bonusXp, 'Mini-jeu terminé');
    this.notify({ kind: 'minigame', minigame: minigameId });
    this.emit('changed', undefined);
  }

  /* ------------------------------- position -------------------------------- */

  updatePlayer(p: Partial<SaveData['player']>): void {
    Object.assign(this.save.player, p);
  }

  addPlayTime(seconds: number): void {
    this.save.playTimeSec += seconds;
  }
}
