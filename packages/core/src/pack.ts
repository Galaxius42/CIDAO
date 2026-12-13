/**
 * Chargement et validation d'un pack de contenu, indépendamment de la source
 * (fetch HTTP côté navigateur, système de fichiers côté serveur / outils).
 */
import { z } from 'zod';
import {
  badgeSchema,
  dialogueSchema,
  emoteSchema,
  interactableSchema,
  minigameSchema,
  npcSchema,
  packManifestSchema,
  questSchema,
  type Condition,
  type Effect,
  type ContentPack,
} from './schemas';

export type JsonReader = (relativePath: string) => Promise<unknown>;

export class ContentValidationError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Contenu invalide :\n- ${issues.join('\n- ')}`);
    this.name = 'ContentValidationError';
  }
}

function parse<T>(schema: z.ZodType<T>, data: unknown, file: string, issues: string[]): T | undefined {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  for (const issue of r.error.issues) issues.push(`${file} › ${issue.path.join('.') || '(racine)'} : ${issue.message}`);
  return undefined;
}

/** Charge `pack.json` puis tous les fichiers référencés, valide, et vérifie les références croisées. */
export async function loadPack(read: JsonReader): Promise<ContentPack> {
  const issues: string[] = [];
  const manifest = parse(packManifestSchema, await read('pack.json'), 'pack.json', issues);
  if (!manifest) throw new ContentValidationError(issues);

  const npcs = parse(z.array(npcSchema), await read(manifest.npcs), manifest.npcs, issues) ?? [];
  const badgesList = parse(z.array(badgeSchema), await read(manifest.badges), manifest.badges, issues) ?? [];

  const emotes = manifest.emotes ? (parse(z.array(emoteSchema).max(9), await read(manifest.emotes), manifest.emotes, issues) ?? []) : [];
  const emoteIds = new Set<string>();
  for (const e of emotes) {
    if (emoteIds.has(e.id)) issues.push(`${manifest.emotes} › réaction « ${e.id} » en double`);
    emoteIds.add(e.id);
  }

  const interactables = manifest.interactables
    ? (parse(z.array(interactableSchema), await read(manifest.interactables), manifest.interactables, issues) ?? [])
    : [];

  const pack: ContentPack = { manifest, npcs, dialogues: {}, quests: {}, minigames: {}, badges: {}, emotes, interactables };
  for (const b of badgesList) pack.badges[b.id] = b;

  for (const file of manifest.dialogues) {
    const d = parse(dialogueSchema, await read(file), file, issues);
    if (d) pack.dialogues[d.id] = d;
  }
  for (const file of manifest.quests) {
    const q = parse(questSchema, await read(file), file, issues);
    if (q) pack.quests[q.id] = q;
  }
  for (const file of manifest.minigames) {
    const m = parse(minigameSchema, await read(file), file, issues);
    if (m) pack.minigames[m.id] = m;
  }

  issues.push(...crossReferenceIssues(pack));
  if (issues.length) throw new ContentValidationError(issues);
  return pack;
}

/** Vérifie que chaque identifiant cité existe (PNJ, quêtes, objectifs, mini-jeux, badges). */
export function crossReferenceIssues(pack: ContentPack): string[] {
  const issues: string[] = [];
  const npcIds = new Set(pack.npcs.map((n) => n.id));
  const mapIds = new Set(pack.manifest.maps.map((m) => m.id));
  const hasQuest = (id: string) => id in pack.quests;
  const hasObjective = (q: string, o: string) => pack.quests[q]?.objectives.some((x) => x.id === o) ?? false;

  if (!hasQuest(pack.manifest.mainQuest)) issues.push(`pack.json › mainQuest « ${pack.manifest.mainQuest} » introuvable`);
  if (!mapIds.has(pack.manifest.start.map)) issues.push(`pack.json › start.map « ${pack.manifest.start.map} » introuvable`);

  const seenNpc = new Set<string>();
  for (const npc of pack.npcs) {
    if (seenNpc.has(npc.id)) issues.push(`PNJ ${npc.id} › identifiant en double`);
    seenNpc.add(npc.id);
    if (!(npc.dialogue in pack.dialogues)) issues.push(`PNJ ${npc.id} › dialogue « ${npc.dialogue} » introuvable`);
    if (!mapIds.has(npc.map)) issues.push(`PNJ ${npc.id} › carte « ${npc.map} » introuvable`);
  }
  for (const quest of Object.values(pack.quests)) {
    if (!npcIds.has(quest.giver)) issues.push(`Quête ${quest.id} › giver « ${quest.giver} » introuvable`);
    if (quest.rewards.badge && !(quest.rewards.badge in pack.badges))
      issues.push(`Quête ${quest.id} › badge « ${quest.rewards.badge} » introuvable`);
    const seenObj = new Set<string>();
    for (const o of quest.objectives) {
      if (seenObj.has(o.id)) issues.push(`Quête ${quest.id} › objectif « ${o.id} » en double`);
      seenObj.add(o.id);
      if (o.marker?.npc && !npcIds.has(o.marker.npc)) issues.push(`Quête ${quest.id} › objectif ${o.id} › repère : PNJ « ${o.marker.npc} » introuvable`);
      if (o.trigger?.kind === 'talk' && !npcIds.has(o.trigger.npc))
        issues.push(`Quête ${quest.id} › objectif ${o.id} › PNJ « ${o.trigger.npc} » introuvable`);
      if (o.trigger?.kind === 'minigame' && !(o.trigger.minigame in pack.minigames))
        issues.push(`Quête ${quest.id} › objectif ${o.id} › mini-jeu « ${o.trigger.minigame} » introuvable`);
    }
  }
  const checkEffects = (effects: readonly Effect[], where: string) => {
    for (const e of effects) {
      if ((e.type === 'startQuest' || e.type === 'completeObjective') && !hasQuest(e.quest))
        issues.push(`${where} › quête « ${e.quest} » introuvable`);
      if (e.type === 'completeObjective' && hasQuest(e.quest) && !hasObjective(e.quest, e.objective))
        issues.push(`${where} › objectif « ${e.objective} » introuvable`);
      if (e.type === 'openMinigame' && !(e.minigame in pack.minigames))
        issues.push(`${where} › mini-jeu « ${e.minigame} » introuvable`);
      // Une épreuve expert désactivée n'est pas une erreur : le choix qui l'ouvre est masqué en jeu.
      if (e.type === 'giveBadge' && !(e.badge in pack.badges)) issues.push(`${where} › badge « ${e.badge} » introuvable`);
    }
  };
  for (const d of Object.values(pack.dialogues))
    for (const [nodeId, node] of Object.entries(d.nodes))
      checkEffects([...node.effects, ...node.choices.flatMap((c) => c.effects)], `Dialogue ${d.id} › nœud ${nodeId}`);
  // Conditions des dialogues : mini-jeux, quêtes et objectifs cités.
  const walk = (c: Condition | undefined, where: string) => {
    if (!c) return;
    if ((c.type === 'minigameCompleted' || c.type === 'expertPassed') && !(c.minigame in pack.minigames)) issues.push(`${where} › mini-jeu « ${c.minigame} » introuvable`);
    if ((c.type === 'questStatus' || c.type === 'objectiveDone' || c.type === 'objectiveCurrent') && !hasQuest(c.quest)) issues.push(`${where} › quête « ${c.quest} » introuvable`);
    if ((c.type === 'objectiveDone' || c.type === 'objectiveCurrent') && hasQuest(c.quest) && !hasObjective(c.quest, c.objective))
      issues.push(`${where} › objectif « ${c.objective} » introuvable dans la quête ${c.quest}`);
    if (c.type === 'not') walk(c.condition, where);
    if (c.type === 'all' || c.type === 'any') c.conditions.forEach((x) => walk(x, where));
  };
  for (const d of Object.values(pack.dialogues)) {
    d.entries.forEach((e, i) => walk(e.when, `Dialogue ${d.id} › entrée ${i + 1}`));
    for (const [nodeId, node] of Object.entries(d.nodes)) for (const c of node.choices) walk(c.when, `Dialogue ${d.id} › nœud ${nodeId}`);
  }
  // Objets interactifs : carte, destination, dialogue, portes commandées, conditions et effets.
  const doors = new Set(pack.interactables.filter((i) => i.kind === 'door').map((i) => i.id));
  const seenIt = new Set<string>();
  for (const it of pack.interactables) {
    const where = `Objet ${it.id}`;
    if (seenIt.has(it.id)) issues.push(`${where} › identifiant en double`);
    seenIt.add(it.id);
    if (!mapIds.has(it.map)) issues.push(`${where} › carte « ${it.map} » introuvable`);
    if (it.go && !mapIds.has(it.go.map)) issues.push(`${where} › destination : carte « ${it.go.map} » introuvable`);
    if (it.dialogue && !(it.dialogue in pack.dialogues)) issues.push(`${where} › dialogue « ${it.dialogue} » introuvable`);
    for (const d of it.opens) if (!doors.has(d)) issues.push(`${where} › ouvre « ${d} », qui n'est pas une porte du pack`);
    walk(it.when, where);
    checkEffects(it.effects, where);
  }
  // Versions expert : nombre de questions possible, badge existant.
  for (const m of Object.values(pack.minigames)) {
    if (!m.expert) continue;
    if (m.expert.questions > m.targets.length)
      issues.push(`Mini-jeu ${m.id} › expert : ${m.expert.questions} questions demandées pour ${m.targets.length} cible(s)`);
    if (m.expert.badge && !(m.expert.badge in pack.badges)) issues.push(`Mini-jeu ${m.id} › expert : badge « ${m.expert.badge} » introuvable`);
  }
  return issues;
}
