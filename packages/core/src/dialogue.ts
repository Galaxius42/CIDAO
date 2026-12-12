/**
 * DialogueRunner : parcourt un graphe de dialogue en appliquant conditions et effets
 * via la GameSession. Ne sait rien de l'affichage.
 */
import type { Dialogue, DialogueChoice, DialogueNode, Effect } from './schemas';
import type { GameSession } from './session';

export interface DialogueView {
  dialogueId: string;
  nodeId: string;
  node: DialogueNode;
  /** Choix visibles (conditions vérifiées), avec leur index d'origine. */
  choices: { index: number; choice: DialogueChoice }[];
}

export class DialogueRunner {
  private nodeId: string | null = null;

  constructor(
    private readonly session: GameSession,
    private readonly dialogue: Dialogue,
  ) {}

  /** Démarre au premier point d'entrée valide. Renvoie la vue du premier nœud ou `null`. */
  start(): DialogueView | null {
    const entry = this.dialogue.entries.find((e) => this.session.evaluate(e.when));
    if (!entry) return null;
    return this.enter(entry.node);
  }

  get current(): DialogueView | null {
    return this.nodeId ? this.view(this.nodeId) : null;
  }

  get finished(): boolean {
    return this.nodeId === null;
  }

  /** Passe au nœud suivant (nœud sans choix). */
  advance(): DialogueView | null {
    const view = this.current;
    if (!view) return null;
    if (view.choices.length > 0) return view;
    return this.enter(view.node.next);
  }

  choose(index: number): DialogueView | null {
    const view = this.current;
    const option = view?.choices.find((c) => c.index === index);
    if (!view || !option) return view;
    this.session.applyEffects(option.choice.effects);
    return this.enter(option.choice.next);
  }

  private enter(nodeId: string | null): DialogueView | null {
    this.nodeId = nodeId;
    if (nodeId === null) return null;
    const node = this.dialogue.nodes[nodeId];
    if (!node) {
      this.nodeId = null;
      return null;
    }
    this.session.applyEffects(node.effects);
    return this.view(nodeId);
  }

  private view(nodeId: string): DialogueView | null {
    const node = this.dialogue.nodes[nodeId];
    if (!node) return null;
    return {
      dialogueId: this.dialogue.id,
      nodeId,
      node,
      choices: node.choices
        .map((choice, index) => ({ index, choice }))
        .filter(({ choice }) => this.session.evaluate(choice.when) && this.expertAvailable(choice.effects)),
    };
  }

  /** Un choix qui ouvre une épreuve expert est masqué si le professeur l'a désactivée. */
  private expertAvailable(effects: readonly Effect[]): boolean {
    return effects.every((e) => e.type !== 'openMinigame' || !e.expert || !!this.session.pack.minigames[e.minigame]?.expert);
  }
}
