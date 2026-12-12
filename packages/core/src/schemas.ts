/**
 * Schémas du contenu pédagogique ELEMENTA.
 *
 * Le contenu (cartes, PNJ, dialogues, quêtes, mini-jeux) vit dans `content/`
 * sous forme de JSON versionné, séparé du code du moteur. Ces schémas zod sont
 * la source de vérité : le jeu, le studio et le serveur valident tous avec eux.
 */
import { z } from 'zod';
import { equationIssues } from './equation';

export const idSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9-]*$/, 'identifiant en kebab-case attendu (a-z, 0-9, -)');

export const semverSchema = z.string().regex(/^\d+\.\d+\.\d+$/, 'version semver attendue (ex. 1.0.0)');

export const directionSchema = z.enum(['down', 'up', 'left', 'right']);
export type Direction = z.infer<typeof directionSchema>;

/* ------------------------------------------------------------------ */
/* Conditions & effets                                                 */
/* ------------------------------------------------------------------ */

export const questStatusSchema = z.enum(['inactive', 'active', 'completed']);
export type QuestStatus = z.infer<typeof questStatusSchema>;

export type Condition =
  | { type: 'questStatus'; quest: string; status: QuestStatus }
  | { type: 'objectiveDone'; quest: string; objective: string }
  | { type: 'objectiveCurrent'; quest: string; objective: string }
  | { type: 'flag'; flag: string }
  | { type: 'not'; condition: Condition }
  | { type: 'all'; conditions: Condition[] }
  | { type: 'any'; conditions: Condition[] };

export const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object({ type: z.literal('questStatus'), quest: idSchema, status: questStatusSchema }),
    z.object({ type: z.literal('objectiveDone'), quest: idSchema, objective: idSchema }),
    z.object({ type: z.literal('objectiveCurrent'), quest: idSchema, objective: idSchema }),
    z.object({ type: z.literal('flag'), flag: idSchema }),
    z.object({ type: z.literal('not'), condition: conditionSchema }),
    z.object({ type: z.literal('all'), conditions: z.array(conditionSchema) }),
    z.object({ type: z.literal('any'), conditions: z.array(conditionSchema) }),
  ]),
);

export const effectSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('startQuest'), quest: idSchema }),
  z.object({ type: z.literal('completeObjective'), quest: idSchema, objective: idSchema }),
  z.object({ type: z.literal('giveXp'), amount: z.number().int().positive(), reason: z.string().optional() }),
  z.object({ type: z.literal('setFlag'), flag: idSchema }),
  z.object({ type: z.literal('openMinigame'), minigame: idSchema }),
  z.object({ type: z.literal('giveBadge'), badge: idSchema }),
]);
export type Effect = z.infer<typeof effectSchema>;

/* ------------------------------------------------------------------ */
/* Dialogues                                                           */
/* ------------------------------------------------------------------ */

export const dialogueChoiceSchema = z.object({
  text: z.string().min(1),
  next: idSchema.nullable(),
  when: conditionSchema.optional(),
  effects: z.array(effectSchema).default([]),
});
export type DialogueChoice = z.infer<typeof dialogueChoiceSchema>;

export const dialogueNodeSchema = z.object({
  speaker: z.string().min(1),
  text: z.string().min(1),
  /** Émotion / variante de portrait (purement visuel). */
  mood: z.enum(['neutral', 'happy', 'thinking', 'surprised']).default('neutral'),
  effects: z.array(effectSchema).default([]),
  /** Nœud suivant (si pas de choix). `null` termine le dialogue. */
  next: idSchema.nullable().default(null),
  choices: z.array(dialogueChoiceSchema).default([]),
  /** Position dans l'éditeur nodal du studio (facultatif). */
  editor: z.object({ x: z.number(), y: z.number() }).optional(),
});
export type DialogueNode = z.infer<typeof dialogueNodeSchema>;

export const dialogueSchema = z
  .object({
    id: idSchema,
    version: semverSchema,
    title: z.string(),
    /** Points d'entrée évalués dans l'ordre : le premier dont la condition est vraie gagne. */
    entries: z.array(z.object({ when: conditionSchema.optional(), node: idSchema })).min(1),
    nodes: z.record(idSchema, dialogueNodeSchema),
  })
  .superRefine((d, ctx) => {
    const ids = new Set(Object.keys(d.nodes));
    const check = (target: string | null, path: (string | number)[]) => {
      if (target !== null && !ids.has(target)) {
        ctx.addIssue({ code: 'custom', message: `nœud inconnu « ${target} »`, path });
      }
    };
    d.entries.forEach((e, i) => check(e.node, ['entries', i, 'node']));
    for (const [id, node] of Object.entries(d.nodes)) {
      check(node.next, ['nodes', id, 'next']);
      node.choices.forEach((c, i) => check(c.next, ['nodes', id, 'choices', i, 'next']));
    }
  });
export type Dialogue = z.infer<typeof dialogueSchema>;

/* ------------------------------------------------------------------ */
/* Quêtes                                                              */
/* ------------------------------------------------------------------ */

export const objectiveSchema = z.object({
  id: idSchema,
  description: z.string().min(1),
  hint: z.string().optional(),
  /** Déclencheur automatique facultatif. Sinon l'objectif est validé par un effet de dialogue. */
  trigger: z
    .discriminatedUnion('kind', [
      z.object({ kind: z.literal('talk'), npc: idSchema }),
      z.object({ kind: z.literal('minigame'), minigame: idSchema }),
      z.object({ kind: z.literal('flag'), flag: idSchema }),
      z.object({ kind: z.literal('zone'), zone: idSchema }),
    ])
    .optional(),
  /** PNJ ou zone à mettre en évidence sur la carte. */
  marker: z.object({ npc: idSchema.optional(), zone: idSchema.optional() }).optional(),
});
export type Objective = z.infer<typeof objectiveSchema>;

export const questSchema = z.object({
  id: idSchema,
  version: semverSchema,
  title: z.string().min(1),
  summary: z.string(),
  giver: idSchema,
  /** Notions du programme travaillées (référentiel indicatif). */
  curriculum: z.array(z.string()).default([]),
  objectives: z.array(objectiveSchema).min(1),
  rewards: z.object({ xp: z.number().int().nonnegative(), badge: idSchema.optional() }),
});
export type Quest = z.infer<typeof questSchema>;

/* ------------------------------------------------------------------ */
/* PNJ                                                                 */
/* ------------------------------------------------------------------ */

export const npcSchema = z.object({
  id: idSchema,
  name: z.string().min(1),
  role: z.string(),
  /** Clé de la feuille de sprites (assets du moteur). */
  sprite: z.string(),
  map: idSchema,
  /** Nom de l'objet « spawn » dans le calque d'objets Tiled. */
  spawn: z.string(),
  facing: directionSchema.default('down'),
  dialogue: idSchema,
  idle: z.enum(['breathe', 'hover', 'look-around']).default('breathe'),
  /** Couleur d'accent du portrait et de la bulle. */
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});
export type Npc = z.infer<typeof npcSchema>;

/* ------------------------------------------------------------------ */
/* Mini-jeux                                                           */
/* ------------------------------------------------------------------ */

export const atomTargetSchema = z.object({
  symbol: z.string().min(1).max(3),
  /** Nombres de neutrons acceptés (isotopes admis pour l'exercice). */
  acceptedNeutrons: z.array(z.number().int().nonnegative()).min(1),
  /** Charge électrique attendue (0 = atome neutre, +1 = cation…). */
  charge: z.number().int().default(0),
  hint: z.string(),
  fact: z.string().optional(),
  xp: z.number().int().nonnegative(),
});
export type AtomTarget = z.infer<typeof atomTargetSchema>;

export const atomBuilderSchema = z.object({
  id: idSchema,
  type: z.literal('atom-builder'),
  version: semverSchema,
  title: z.string(),
  intro: z.string(),
  level: z.enum(['college', 'lycee']),
  showShells: z.boolean().default(true),
  maxParticles: z.object({
    protons: z.number().int().positive(),
    neutrons: z.number().int().positive(),
    electrons: z.number().int().positive(),
  }),
  targets: z.array(atomTargetSchema).min(1),
  completionXp: z.number().int().nonnegative(),
});
export type AtomBuilderConfig = z.infer<typeof atomBuilderSchema>;

export const equationSpeciesSchema = z.object({
  /** Formule brute sans indices typographiques : « H2O », « CO2 », « Ca(OH)2 ». */
  formula: z.string().min(1).max(24).regex(/^[A-Za-z0-9()]+$/, 'formule brute attendue (ex. H2O)'),
  name: z.string().min(1),
});
export type EquationSpecies = z.infer<typeof equationSpeciesSchema>;

export const equationTargetSchema = z.object({
  id: idSchema,
  /** Nom de la transformation : « Combustion du méthane ». */
  label: z.string().min(1),
  reactants: z.array(equationSpeciesSchema).min(1).max(3),
  products: z.array(equationSpeciesSchema).min(1).max(3),
  hint: z.string(),
  fact: z.string().optional(),
  xp: z.number().int().nonnegative(),
});
export type EquationTarget = z.infer<typeof equationTargetSchema>;

export const equationBalancerSchema = z
  .object({
    id: idSchema,
    type: z.literal('equation-balancer'),
    version: semverSchema,
    title: z.string(),
    intro: z.string(),
    level: z.enum(['college', 'lycee']),
    /** Coefficient maximal proposé par les boutons (la solution doit être atteignable). */
    maxCoefficient: z.number().int().min(2).max(12).default(9),
    targets: z.array(equationTargetSchema).min(1),
    completionXp: z.number().int().nonnegative(),
  })
  .superRefine((cfg, ctx) => {
    const ids = new Set<string>();
    cfg.targets.forEach((t, i) => {
      if (ids.has(t.id)) ctx.addIssue({ code: 'custom', path: ['targets', i, 'id'], message: `identifiant « ${t.id} » en double` });
      ids.add(t.id);
      for (const message of equationIssues(t, cfg.maxCoefficient)) ctx.addIssue({ code: 'custom', path: ['targets', i], message });
    });
  });
export type EquationBalancerConfig = z.infer<typeof equationBalancerSchema>;

export const minigameSchema = z.discriminatedUnion('type', [atomBuilderSchema, equationBalancerSchema]);
export type MinigameConfig = z.infer<typeof minigameSchema>;

/* ------------------------------------------------------------------ */
/* Badges & pack                                                       */
/* ------------------------------------------------------------------ */

export const badgeSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: z.string(),
  icon: z.string(),
});
export type Badge = z.infer<typeof badgeSchema>;

/** Réaction rapide du mode classe (pas de discussion libre) : icône emoji + libellé court. */
export const emoteSchema = z.object({
  id: idSchema,
  icon: z.string().min(1).max(8),
  label: z.string().min(1).max(32),
});
export type Emote = z.infer<typeof emoteSchema>;

export const packManifestSchema = z.object({
  id: idSchema,
  version: semverSchema,
  title: z.string(),
  description: z.string(),
  level: z.enum(['college', 'lycee']),
  author: z.string(),
  /** Carte de départ + nom de l'objet spawn du joueur. */
  start: z.object({ map: idSchema, spawn: z.string() }),
  maps: z.array(
    z.object({
      id: idSchema,
      title: z.string(),
      file: z.string(),
      tileset: z.string(),
      /** Carte de normales du tileset (même disposition), facultative : relief sous l'éclairage dynamique. */
      tilesetNormal: z.string().optional(),
      tilesetName: z.string(),
    }),
  ),
  npcs: z.string(),
  dialogues: z.array(z.string()),
  quests: z.array(z.string()),
  minigames: z.array(z.string()),
  badges: z.string(),
  /** Réactions du mode classe (fichier JSON, facultatif). */
  emotes: z.string().optional(),
  /** Quête principale suivie par le HUD. */
  mainQuest: idSchema,
});
export type PackManifest = z.infer<typeof packManifestSchema>;

/** Pack entièrement chargé et validé, prêt à être consommé par le moteur. */
export interface ContentPack {
  manifest: PackManifest;
  npcs: Npc[];
  dialogues: Record<string, Dialogue>;
  quests: Record<string, Quest>;
  minigames: Record<string, MinigameConfig>;
  badges: Record<string, Badge>;
  emotes: Emote[];
}
