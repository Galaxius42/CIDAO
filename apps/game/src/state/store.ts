/**
 * Store applicatif minimal (compatible `useSyncExternalStore`).
 * C'est le seul pont entre React (UI) et Phaser (rendu) : les scènes lisent et
 * déclenchent des actions ici, l'UI s'y abonne. La logique métier reste dans @elementa/core.
 */
import {
  DialogueRunner,
  EMPTY_ATOM,
  GameSession,
  isLabConfig,
  minigameTargets,
  newLabAnswer,
  targetIndexOf,
  newSave,
  type AnswerOf,
  type LabConfig,
  type AtomBuilderConfig,
  type EquationBalancerConfig,
  type AtomState,
  type ContentPack,
  type DialogueView,
  type SaveData,
} from '@elementa/core';
import { persistSave } from './saves';
import type { LiveState } from './live';

export type Screen = 'loading' | 'menu' | 'playing';

export interface Toast {
  id: number;
  kind: 'quest' | 'objective' | 'xp' | 'level' | 'badge' | 'info' | 'save';
  title: string;
  body?: string;
}

/** Mini-jeu ouvert pour un défi de la classe : on compte les essais. */
export interface ChallengeRun {
  id: string;
  attempts: number;
}

export interface MinigameState {
  challenge?: ChallengeRun;
  config: AtomBuilderConfig;
  targetIndex: number;
  atom: AtomState;
  feedback: string[];
  status: 'building' | 'success' | 'error' | 'complete';
}

/** Mini-jeu « balance des réactions » : coefficients = réactifs puis produits. */
export interface ReactionState {
  challenge?: ChallengeRun;
  config: EquationBalancerConfig;
  targetIndex: number;
  coefficients: number[];
  feedback: string[];
  status: 'building' | 'success' | 'error' | 'complete';
}

/**
 * Ateliers (états de la matière, tableau périodique, tests d'ions, pH) : un état commun,
 * la réponse en cours ayant la forme propre à chaque type (voir @elementa/core/labs).
 */
export interface LabState<C extends LabConfig = LabConfig> {
  challenge?: ChallengeRun;
  config: C;
  targetIndex: number;
  answer: AnswerOf<C>;
  feedback: string[];
  status: 'building' | 'success' | 'error' | 'complete';
}

export interface Settings {
  effects: boolean;
  textSpeed: 'slow' | 'normal' | 'fast';
}

export interface AppState {
  screen: Screen;
  pack: ContentPack | null;
  loadError: string | null;
  session: GameSession | null;
  /** Incrémenté à chaque changement de session : déclenche le rendu React. */
  revision: number;
  dialogue: (DialogueView & { npcId: string }) | null;
  minigame: MinigameState | null;
  reaction: ReactionState | null;
  lab: LabState | null;
  paused: boolean;
  toasts: Toast[];
  area: string | null;
  prompt: string | null;
  settings: Settings;
  /** Mode classe en direct (null = partie solo). */
  live: LiveState | null;
}

type Listener = () => void;

let state: AppState = {
  screen: 'loading',
  pack: null,
  loadError: null,
  session: null,
  revision: 0,
  dialogue: null,
  minigame: null,
  reaction: null,
  lab: null,
  paused: false,
  toasts: [],
  area: null,
  prompt: null,
  settings: loadSettings(),
  live: null,
};

const listeners = new Set<Listener>();
let runner: DialogueRunner | null = null;
let toastId = 0;
let unbindSession: (() => void) | null = null;

function loadSettings(): Settings {
  try {
    return { effects: true, textSpeed: 'normal', ...JSON.parse(localStorage.getItem('elementa:settings') ?? '{}') };
  } catch {
    return { effects: true, textSpeed: 'normal' };
  }
}

function set(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

/** Horodatage de la dernière fermeture d'un dialogue / mini-jeu (anti-rebond clavier côté Phaser). */
export let lastModalClose = 0;

export const store = {
  get: () => state,
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  /* --------------------------- cycle de vie --------------------------- */

  packLoaded(pack: ContentPack) {
    set({ pack, screen: 'menu' });
  },

  packFailed(message: string) {
    set({ loadError: message });
  },

  startSession(save: SaveData | null, playerName?: string) {
    const pack = state.pack;
    if (!pack) return;
    unbindSession?.();
    const fresh = !save;
    const data = save ?? newSave(pack.manifest.id, pack.manifest.version, pack.manifest.start.map, -1, -1, playerName);
    const session = new GameSession(pack, data);
    unbindSession = bindSessionToasts(session);
    set({ session, screen: 'playing', dialogue: null, minigame: null, reaction: null, lab: null, paused: false, toasts: [], revision: state.revision + 1 });
    if (fresh) {
      store.toast('info', `Bienvenue, ${data.player.name} !`, 'Explore l\'académie et parle à la Pr Ionis, au nord du grand hall.');
    }
  },

  quitToMenu() {
    store.save();
    unbindSession?.();
    unbindSession = null;
    runner = null;
    set({ session: null, screen: 'menu', dialogue: null, minigame: null, reaction: null, lab: null, paused: false, toasts: [], area: null, prompt: null });
  },

  save(silent = true) {
    const session = state.session;
    if (!session) return;
    persistSave(session.snapshot());
    if (!silent) store.toast('save', 'Partie sauvegardée');
  },

  setPaused(paused: boolean) {
    set({ paused });
  },

  updateSettings(patch: Partial<Settings>) {
    const settings = { ...state.settings, ...patch };
    localStorage.setItem('elementa:settings', JSON.stringify(settings));
    set({ settings });
  },

  /* ------------------------------ HUD -------------------------------- */

  toast(kind: Toast['kind'], title: string, body?: string) {
    const toast = { id: ++toastId, kind, title, body };
    set({ toasts: [...state.toasts, toast].slice(-4) });
    setTimeout(() => set({ toasts: state.toasts.filter((t) => t.id !== toast.id) }), kind === 'info' ? 7000 : 4500);
  },

  showArea(area: string | null) {
    if (area !== state.area) set({ area });
  },

  setPrompt(prompt: string | null) {
    if (prompt !== state.prompt) set({ prompt });
  },

  /* ---------------------------- dialogues ---------------------------- */

  startDialogue(npcId: string) {
    const session = state.session;
    const npc = session?.pack.npcs.find((n) => n.id === npcId);
    const dialogue = npc && session?.pack.dialogues[npc.dialogue];
    if (!session || !dialogue) return;
    session.notify({ kind: 'talk', npc: npcId });
    runner = new DialogueRunner(session, dialogue);
    const view = runner.start();
    set({ dialogue: view ? { ...view, npcId } : null, prompt: null });
  },

  advanceDialogue() {
    if (!runner || !state.dialogue) return;
    const view = runner.advance();
    store.afterDialogueStep(view);
  },

  chooseDialogue(index: number) {
    if (!runner || !state.dialogue) return;
    const view = runner.choose(index);
    store.afterDialogueStep(view);
  },

  afterDialogueStep(view: DialogueView | null) {
    const npcId = state.dialogue?.npcId ?? '';
    set({ dialogue: view ? { ...view, npcId } : null });
    if (!view) {
      runner = null;
      lastModalClose = performance.now();
      store.save();
      const pending = pendingMinigame;
      pendingMinigame = null;
      if (pending) store.openMinigame(pending);
    }
  },

  /* ---------------------------- mini-jeu ----------------------------- */

  setLive(live: LiveState | null) {
    set({ live });
  },

  /** Ouvre un mini-jeu ; avec `challenge`, directement sur la cible du défi de la classe. */
  openMinigame(minigameId: string, challenge?: { id: string; target: string }) {
    const config = state.session?.pack.minigames[minigameId];
    if (!config) return;
    const progress = state.session!.minigameProgress(minigameId);
    const run = challenge ? { id: challenge.id, attempts: 0 } : undefined;
    if (isLabConfig(config)) {
      const keys = minigameTargets(config).map((t) => t.key);
      const todo = challenge ? targetIndexOf(config, challenge.target) : keys.findIndex((k) => !progress.completedTargets.includes(k));
      const targetIndex = todo === -1 ? 0 : todo;
      const lab: LabState = { challenge: run, config, targetIndex, answer: newLabAnswer(config, targetIndex), feedback: [], status: 'building' };
      set({ minigame: null, reaction: null, lab });
      return;
    }
    if (config.type === 'equation-balancer') {
      const todo = challenge
        ? config.targets.findIndex((t) => t.id === challenge.target)
        : config.targets.findIndex((t) => !progress.completedTargets.includes(t.id));
      const targetIndex = todo === -1 ? 0 : todo;
      set({ minigame: null, lab: null, reaction: { challenge: run, config, targetIndex, coefficients: freshCoefficients(config, targetIndex), feedback: [], status: 'building' } });
      return;
    }
    const firstTodo = challenge
      ? config.targets.findIndex((t) => t.symbol === challenge.target)
      : config.targets.findIndex((t) => !progress.completedTargets.includes(t.symbol));
    set({
      reaction: null,
      lab: null,
      minigame: {
        challenge: run,
        config,
        targetIndex: firstTodo === -1 ? 0 : firstTodo,
        atom: { ...EMPTY_ATOM },
        feedback: [],
        status: 'building',
      },
    });
  },

  setAtom(atom: AtomState) {
    if (!state.minigame) return;
    set({ minigame: { ...state.minigame, atom, status: 'building', feedback: [] } });
  },

  minigameResult(success: boolean, feedback: string[]) {
    if (!state.minigame) return;
    set({ minigame: { ...state.minigame, status: success ? 'success' : 'error', feedback } });
  },

  nextTarget() {
    const mg = state.minigame;
    if (!mg) return;
    const next = mg.targetIndex + 1;
    if (next >= mg.config.targets.length) {
      set({ minigame: { ...mg, status: 'complete' } });
      return;
    }
    set({ minigame: { ...mg, targetIndex: next, atom: { ...EMPTY_ATOM }, feedback: [], status: 'building' } });
  },

  setCoefficients(coefficients: number[]) {
    if (!state.reaction) return;
    set({ reaction: { ...state.reaction, coefficients, status: 'building', feedback: [] } });
  },

  reactionResult(success: boolean, feedback: string[]) {
    if (!state.reaction) return;
    set({ reaction: { ...state.reaction, status: success ? 'success' : 'error', feedback } });
  },

  nextReaction() {
    const r = state.reaction;
    if (!r) return;
    const next = r.targetIndex + 1;
    if (next >= r.config.targets.length) {
      set({ reaction: { ...r, status: 'complete' } });
      return;
    }
    set({ reaction: { ...r, targetIndex: next, coefficients: freshCoefficients(r.config, next), feedback: [], status: 'building' } });
  },

  /** Met à jour la réponse en cours d'un atelier (efface le dernier retour). */
  setLabAnswer<C extends LabConfig>(answer: AnswerOf<C>) {
    if (!state.lab) return;
    set({ lab: { ...state.lab, answer, status: 'building', feedback: [] } as LabState });
  },

  labResult(success: boolean, feedback: string[]) {
    if (!state.lab) return;
    set({ lab: { ...state.lab, status: success ? 'success' : 'error', feedback } });
  },

  nextLab() {
    const lab = state.lab;
    if (!lab) return;
    const next = lab.targetIndex + 1;
    if (next >= lab.config.targets.length) {
      set({ lab: { ...lab, status: 'complete' } });
      return;
    }
    set({ lab: { ...lab, targetIndex: next, answer: newLabAnswer(lab.config, next), feedback: [], status: 'building' } as LabState });
  },

  closeMinigame() {
    lastModalClose = performance.now();
    set({ minigame: null, reaction: null, lab: null });
    store.save();
  },
};

function freshCoefficients(config: EquationBalancerConfig, index: number): number[] {
  const t = config.targets[index]!;
  return new Array<number>(t.reactants.length + t.products.length).fill(1);
}

/** Une fenêtre (dialogue ou mini-jeu) bloque-t-elle l'exploration ? */
export function isModalOpen(s: AppState): boolean {
  return !!(s.dialogue || s.minigame || s.reaction || s.lab);
}

/** Un mini-jeu demandé pendant un dialogue s'ouvre à la fin de celui-ci. */
let pendingMinigame: string | null = null;

function bindSessionToasts(session: GameSession): () => void {
  const offs = [
    session.on('changed', () => set({ revision: state.revision + 1 })),
    session.on('questStarted', ({ quest }) => store.toast('quest', 'Nouvelle quête', quest.title)),
    session.on('objectiveCompleted', ({ objective, next }) =>
      store.toast('objective', 'Objectif accompli', next ? `Suivant : ${next.description}` : objective.description),
    ),
    session.on('questCompleted', ({ quest }) => store.toast('quest', 'Quête terminée !', quest.title)),
    session.on('xp', ({ amount, reason }) => store.toast('xp', `+${amount} XP`, reason)),
    session.on('levelUp', ({ level, title }) => store.toast('level', `Niveau ${level} !`, title)),
    session.on('badge', ({ badge }) => store.toast('badge', 'Badge obtenu', session.pack.badges[badge]?.name ?? badge)),
    session.on('openMinigame', ({ minigame }) => {
      if (state.dialogue) pendingMinigame = minigame;
      else store.openMinigame(minigame);
    }),
  ];
  return () => offs.forEach((off) => off());
}
