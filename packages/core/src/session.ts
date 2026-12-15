/**
 * GameSession : état d'une partie + règles (conditions, effets, quêtes, XP).
 * Indépendant de Phaser et de React : le jeu, l'UI et les tests s'y abonnent.
 */
import type { Condition, ContentPack, Effect, Objective, Quest, QuestStatus } from './schemas';
import type { SaveData } from './save';
import { levelFromXp } from './xp';
import { applyExpertRun, type ExpertProgress, type ExpertSummary } from './expert';
import type { Recipe } from './adventure';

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
  itemAdded: { item: string; count: number; total: number };
  itemRemoved: { item: string; count: number; total: number };
  discovered: { entry: string };
  crafted: { recipe: Recipe };
  cosmetic: { cosmetic: string };
  openStation: { station: string };
  startEncounter: { encounter: string };
}

/** Raison d'un refus de fabrication (affichée telle quelle). */
export interface CraftCheck {
  ok: boolean;
  missing: string[];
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
  | { kind: 'zone'; zone: string }
  | { kind: 'item' }
  | { kind: 'craft'; recipe: string }
  | { kind: 'discover'; entry: string }
  | { kind: 'encounter'; encounter: string };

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
      case 'hasItem':
        return this.count(condition.item) >= (condition.count ?? 1);
      case 'discovered':
        return this.save.discoveries.includes(condition.entry);
      case 'recipeDone':
        return (this.save.recipes[condition.recipe] ?? 0) > 0;
      case 'encounterDone':
        return this.save.encounters[condition.encounter]?.done ?? false;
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
    this.checkPassive();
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
    else this.checkPassive();
    this.emit('changed', undefined);
    return true;
  }

  private finishQuest(quest: Quest): void {
    this.save.quests[quest.id]!.status = 'completed';
    this.emit('questCompleted', { quest });
    if (quest.rewards.xp > 0) this.giveXp(quest.rewards.xp, `Quête : ${quest.title}`);
    if (quest.rewards.badge) this.giveBadge(quest.rewards.badge);
    for (const r of quest.rewards.items) this.addItem(r.item, r.count);
    if (quest.rewards.cosmetic) this.unlockCosmetic(quest.rewards.cosmetic);
  }

  /**
   * Objectifs « d'état » (posséder un objet, fiche découverte, recette faite, rencontre finie) :
   * validés dès qu'ils deviennent courants si la condition est déjà remplie.
   */
  private checkPassive(): void {
    for (let guard = 0; guard < 20; guard++) {
      let progressed = false;
      for (const quest of this.activeQuests()) {
        const t = this.currentObjective(quest.id)?.trigger;
        const ok =
          (t?.kind === 'item' && this.count(t.item) >= t.count) ||
          (t?.kind === 'discover' && this.save.discoveries.includes(t.entry)) ||
          (t?.kind === 'craft' && (this.save.recipes[t.recipe] ?? 0) > 0) ||
          (t?.kind === 'encounter' && !!this.save.encounters[t.encounter]?.done);
        if (ok && this.completeObjective(quest.id, this.currentObjective(quest.id)!.id)) progressed = true;
      }
      if (!progressed) return;
    }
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
    this.checkPassive();
  }

  /* ------------------------------ inventaire ------------------------------ */

  count(item: string): number {
    return this.save.inventory[item] ?? 0;
  }

  /** Ajoute des objets (plafonnés à la pile maximale). Renvoie la quantité réellement ajoutée. */
  addItem(item: string, n = 1): number {
    const def = this.pack.items[item];
    if (!def || n <= 0) return 0;
    const before = this.count(item);
    const total = Math.min(def.stack, before + n);
    const added = total - before;
    if (added <= 0) return 0;
    this.save.inventory[item] = total;
    this.emit('itemAdded', { item, count: added, total });
    this.notify({ kind: 'item' });
    this.emit('changed', undefined);
    return added;
  }

  /** Retire des objets ; refuse (false) s'il n'y en a pas assez. */
  removeItem(item: string, n = 1): boolean {
    const before = this.count(item);
    if (n <= 0 || before < n) return false;
    const total = before - n;
    if (total === 0) delete this.save.inventory[item];
    else this.save.inventory[item] = total;
    this.emit('itemRemoved', { item, count: n, total });
    this.emit('changed', undefined);
    return true;
  }

  /** Ce qui manque pour réaliser une recette (ingrédients, outils, condition, recette unique déjà faite). */
  canCraft(recipe: Recipe): CraftCheck {
    const missing: string[] = [];
    const name = (id: string) => this.pack.items[id]?.name ?? id;
    if (recipe.once && (this.save.recipes[recipe.id] ?? 0) > 0) missing.push('déjà réalisé');
    for (const i of recipe.inputs) if (this.count(i.item) < i.count) missing.push(`${name(i.item)} ×${i.count} (tu en as ${this.count(i.item)})`);
    for (const t of recipe.tools) if (this.count(t) < 1) missing.push(`outil : ${name(t)}`);
    if (!this.evaluate(recipe.requires)) {
      const r = recipe.requires;
      const before = r?.type === 'recipeDone' ? this.pack.recipes[r.recipe]?.name : undefined;
      missing.push(before ? `d'abord : ${before}` : 'une étape précédente');
    }
    return { ok: missing.length === 0, missing };
  }

  /**
   * Réalise une recette, de façon atomique : tout est revérifié, puis ingrédients consommés,
   * résultats donnés, fiches découvertes et effets appliqués. Rien n'est fait si un élément manque
   * (pas de duplication possible par double clic ou double validation).
   */
  craft(recipe: Recipe): CraftCheck {
    const check = this.canCraft(recipe);
    if (!check.ok) return check;
    for (const i of recipe.inputs) if (!i.keep) this.removeItem(i.item, i.count);
    this.save.recipes[recipe.id] = (this.save.recipes[recipe.id] ?? 0) + 1;
    for (const o of recipe.outputs) this.addItem(o.item, o.count);
    for (const e of recipe.discover) this.discover(e);
    this.emit('crafted', { recipe });
    this.applyEffects(recipe.effects);
    this.notify({ kind: 'craft', recipe: recipe.id });
    this.emit('changed', undefined);
    return check;
  }

  /* -------------------------- carnet et tenues -------------------------- */

  discover(entry: string): boolean {
    if (!this.pack.codex[entry] || this.save.discoveries.includes(entry)) return false;
    this.save.discoveries.push(entry);
    this.emit('discovered', { entry });
    this.notify({ kind: 'discover', entry });
    this.emit('changed', undefined);
    return true;
  }

  unlockCosmetic(id: string): boolean {
    if (!this.pack.cosmetics[id] || this.save.cosmetics.unlocked.includes(id)) return false;
    this.save.cosmetics.unlocked.push(id);
    this.emit('cosmetic', { cosmetic: id });
    this.emit('changed', undefined);
    return true;
  }

  /** Porte une tenue débloquée (null : tenue de départ). */
  wear(id: string | null): boolean {
    if (id !== null && !this.save.cosmetics.unlocked.includes(id)) return false;
    this.save.cosmetics.outfit = id;
    this.emit('changed', undefined);
    return true;
  }

  /** Feuille de personnage du joueur (tenue portée ou « player »). */
  playerSprite(): string {
    const id = this.save.cosmetics.outfit;
    return (id && this.pack.cosmetics[id]?.sprite) || 'player';
  }

  /* ------------------------------ rencontres ------------------------------ */

  encounterProgress(id: string) {
    return (this.save.encounters[id] ??= { phase: 0, done: false, mistakes: 0 });
  }

  /**
   * Résout la phase courante d'une rencontre. Une erreur fait monter la jauge mais ne fait rien
   * perdre ; une phase réussie devient un point de contrôle. Renvoie le nouvel état.
   */
  encounterAnswer(id: string, ok: boolean) {
    const enc = this.pack.encounters[id];
    const p = this.encounterProgress(id);
    if (!enc || p.done) return p;
    if (!ok) p.mistakes++;
    else {
      p.phase++;
      if (p.phase >= enc.phases.length) {
        p.done = true;
        this.applyEffects(enc.rewards);
        this.notify({ kind: 'encounter', encounter: id });
      }
    }
    this.emit('changed', undefined);
    return p;
  }

  /**
   * Phase « objet » d'une rencontre : vérifie que le joueur possède l'objet demandé, le consomme
   * si la phase le prévoit, puis valide la phase. Sans l'objet, rien ne change (renvoie `false`).
   */
  encounterUseItem(id: string): boolean {
    const enc = this.pack.encounters[id];
    const p = this.encounterProgress(id);
    const phase = enc?.phases[p.phase];
    if (!enc || p.done || phase?.solve.type !== 'item') return false;
    const { item, consume } = phase.solve;
    if (this.count(item) < 1) return false;
    if (consume) this.removeItem(item, 1);
    this.encounterAnswer(id, true);
    return true;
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
        case 'giveItem':
          this.addItem(effect.item, effect.count);
          break;
        case 'takeItem':
          this.removeItem(effect.item, Math.min(effect.count, this.count(effect.item)));
          break;
        case 'discover':
          this.discover(effect.entry);
          break;
        case 'unlockCosmetic':
          this.unlockCosmetic(effect.cosmetic);
          break;
        case 'openStation':
          this.emit('openStation', { station: effect.station });
          break;
        case 'startEncounter':
          this.emit('startEncounter', { encounter: effect.encounter });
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
