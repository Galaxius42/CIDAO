/**
 * Objets interactifs (portes, interrupteurs, panneaux) : règles pures, sans moteur graphique.
 * L'état est porté par des drapeaux de la sauvegarde, donc persistant et visible des conditions.
 */
import type { Interactable } from './schemas';
import type { GameSession } from './session';

/** Drapeau posé quand l'objet a servi (porte ouverte, interrupteur actionné). */
export const usedFlag = (id: string) => `${id}-utilise`;

export function isUsed(session: GameSession, id: string): boolean {
  return session.state.flags.includes(usedFlag(id));
}

/** Une porte sans destination bloque le passage tant qu'elle n'est pas ouverte. */
export function isOpen(session: GameSession, it: Interactable): boolean {
  return it.kind === 'door' && isUsed(session, it.id);
}

export function blocks(session: GameSession, it: Interactable): boolean {
  return it.kind === 'door' && !it.go && !isOpen(session, it);
}

export function isLocked(session: GameSession, it: Interactable): boolean {
  return !session.evaluate(it.when);
}

/** Ce que le moteur doit faire après une interaction. */
export interface InteractionOutcome {
  /** `locked` : rien ne se passe (message de verrouillage). */
  result: 'locked' | 'used' | 'again';
  text?: string;
  /** Portes qui viennent de s'ouvrir (à animer). */
  opened: string[];
  dialogue?: string;
  go?: { map: string; spawn: string };
}

/**
 * Utilise un objet : vérifie la condition, applique effets et ouvertures, renvoie le message,
 * le dialogue et la destination éventuels. Idempotent pour un objet `once` déjà utilisé.
 */
export function interact(session: GameSession, it: Interactable): InteractionOutcome {
  if (isLocked(session, it)) return { result: 'locked', text: it.lockedText ?? 'Rien ne se passe.', opened: [] };
  const already = isUsed(session, it.id);
  if (it.once && already) {
    return { result: 'again', text: it.doneText, opened: [], ...(it.go ? { go: it.go } : {}), ...(it.dialogue ? { dialogue: it.dialogue } : {}) };
  }
  const opened: string[] = [];
  const doors = new Map(session.pack.interactables.map((x) => [x.id, x]));
  const open = (id: string) => {
    if (isUsed(session, id)) return;
    session.setFlag(usedFlag(id));
    opened.push(id);
  };
  // Une porte s'ouvre ; un interrupteur ouvre ses portes ; tout objet garde trace de son usage.
  if (it.kind === 'door') open(it.id);
  else session.setFlag(usedFlag(it.id));
  for (const id of it.opens) if (doors.get(id)?.kind === 'door') open(id);
  // L'XP n'est donnée qu'une fois ; les autres effets sont idempotents ou volontairement répétables (mini-jeu).
  session.applyEffects(already ? it.effects.filter((e) => e.type !== 'giveXp') : it.effects);
  return {
    result: already ? 'again' : 'used',
    text: already && it.doneText ? it.doneText : it.text,
    opened,
    ...(it.dialogue ? { dialogue: it.dialogue } : {}),
    ...(it.go ? { go: it.go } : {}),
  };
}

/** Invite affichée à proximité (« Ouvrir la porte », « Fermée à clé »…). */
export function promptFor(session: GameSession, it: Interactable): string {
  if (it.kind === 'door' && !it.go && isOpen(session, it)) return '';
  return it.label;
}
