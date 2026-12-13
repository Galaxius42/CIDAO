/**
 * Aides à la création de contenu (studio) : opérations pures sur les dialogues.
 */
import type { Dialogue, DialogueNode, Quest } from './schemas';

const line = (speaker: string, text: string, rest: Partial<DialogueNode> = {}): DialogueNode => ({
  speaker,
  text,
  mood: 'neutral',
  effects: [],
  next: null,
  choices: [],
  ...rest,
});

/** Identifiants des répliques générées pour une quête (préfixées par l'identifiant de la quête). */
export const questNodeIds = (questId: string) => ({
  offer: `${questId}-proposition`,
  start: `${questId}-depart`,
  progress: `${questId}-en-cours`,
  report: `${questId}-rapport`,
  done: `${questId}-bravo`,
});

/**
 * Branche une quête dans le dialogue de la personne qui la donne : proposition (démarre la quête),
 * rappel pendant la quête et, si le dernier objectif n'a pas de déclencheur, rapport final qui le
 * valide. Les points d'entrée correspondants sont placés en tête. Relancer l'opération remplace
 * les répliques générées précédemment (les textes peuvent ensuite être réécrits librement).
 */
export function wireQuestIntoDialogue(dialogue: Dialogue, quest: Quest, speaker: string): Dialogue {
  const ids = questNodeIds(quest.id);
  const generated = new Set(Object.values(ids));
  const d: Dialogue = structuredClone(dialogue);
  for (const id of generated) delete d.nodes[id];
  d.entries = d.entries.filter((e) => !generated.has(e.node));
  // Liens d'autres répliques vers des répliques retirées : coupés.
  for (const n of Object.values(d.nodes)) {
    if (n.next && generated.has(n.next)) n.next = null;
    for (const c of n.choices) if (c.next && generated.has(c.next)) c.next = null;
  }

  const first = quest.objectives[0]!;
  const last = quest.objectives.at(-1)!;
  d.nodes[ids.offer] = line(speaker, `${quest.summary} Veux-tu t'en charger ?`, {
    mood: 'happy',
    choices: [
      { text: "J'accepte !", next: ids.start, effects: [{ type: 'startQuest', quest: quest.id }] },
      { text: 'Plus tard.', next: null, effects: [] },
    ],
  });
  d.nodes[ids.start] = line(speaker, `Merci ! Première étape : ${first.description}`, { mood: 'happy' });
  d.nodes[ids.progress] = line(speaker, `Comment avance « ${quest.title} » ? Ton journal de quête, en haut de l'écran, rappelle l'étape en cours.`, { mood: 'thinking' });

  const entries: Dialogue['entries'] = [];
  if (!last.trigger) {
    d.nodes[ids.report] = line(speaker, `Te voilà ! ${last.description} Alors, qu'en retiens-tu ?`, {
      mood: 'thinking',
      choices: [{ text: 'Voici ce que j’ai compris.', next: ids.done, effects: [{ type: 'completeObjective', quest: quest.id, objective: last.id }] }],
    });
    d.nodes[ids.done] = line(speaker, `Bravo, mission « ${quest.title} » accomplie !`, { mood: 'happy' });
    entries.push({ when: { type: 'objectiveCurrent', quest: quest.id, objective: last.id }, node: ids.report });
  }
  entries.push({ when: { type: 'questStatus', quest: quest.id, status: 'active' }, node: ids.progress });
  entries.push({ when: { type: 'questStatus', quest: quest.id, status: 'inactive' }, node: ids.offer });
  d.entries = [...entries, ...d.entries];
  return d;
}
