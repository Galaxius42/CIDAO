/**
 * Schémas du contenu pédagogique ELEMENTA.
 *
 * Le contenu (cartes, PNJ, dialogues, quêtes, mini-jeux) vit dans `content/`
 * sous forme de JSON versionné, séparé du code du moteur. Ces schémas zod sont
 * la source de vérité : le jeu, le studio et le serveur valident tous avec eux.
 */
import { z } from 'zod';
import { equationIssues } from './equation';
import { matterIssues, MATTER_STATES } from './matter';
import { periodicCell } from './periodic';
import { ionTargetIssues } from './ions';
import { phIssues } from './ph';
import { expertSettingsSchema } from './expert';
import type { Campaign, CodexEntry, Cosmetic, Encounter, Item, Recipe } from './adventure';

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
  | { type: 'minigameCompleted'; minigame: string }
  | { type: 'expertPassed'; minigame: string }
  | { type: 'hasItem'; item: string; count?: number }
  | { type: 'discovered'; entry: string }
  | { type: 'recipeDone'; recipe: string }
  | { type: 'encounterDone'; encounter: string }
  | { type: 'not'; condition: Condition }
  | { type: 'all'; conditions: Condition[] }
  | { type: 'any'; conditions: Condition[] };

export const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object({ type: z.literal('questStatus'), quest: idSchema, status: questStatusSchema }),
    z.object({ type: z.literal('objectiveDone'), quest: idSchema, objective: idSchema }),
    z.object({ type: z.literal('objectiveCurrent'), quest: idSchema, objective: idSchema }),
    z.object({ type: z.literal('flag'), flag: idSchema }),
    z.object({ type: z.literal('minigameCompleted'), minigame: idSchema }),
    z.object({ type: z.literal('expertPassed'), minigame: idSchema }),
    z.object({ type: z.literal('hasItem'), item: idSchema, count: z.number().int().positive().optional() }),
    z.object({ type: z.literal('discovered'), entry: idSchema }),
    z.object({ type: z.literal('recipeDone'), recipe: idSchema }),
    z.object({ type: z.literal('encounterDone'), encounter: idSchema }),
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
  z.object({ type: z.literal('openMinigame'), minigame: idSchema, expert: z.boolean().optional() }),
  z.object({ type: z.literal('giveBadge'), badge: idSchema }),
  /** Inventaire d'aventure : ajoute / retire des objets (jamais en dessous de zéro). */
  z.object({ type: z.literal('giveItem'), item: idSchema, count: z.number().int().positive().default(1) }),
  z.object({ type: z.literal('takeItem'), item: idSchema, count: z.number().int().positive().default(1) }),
  /** Ajoute une fiche au carnet scientifique. */
  z.object({ type: z.literal('discover'), entry: idSchema }),
  /** Débloque une tenue (récompense cosmétique). */
  z.object({ type: z.literal('unlockCosmetic'), cosmetic: idSchema }),
  /** Ouvre une station (établi, paillasse) : liste des recettes réalisables à cet endroit. */
  z.object({ type: z.literal('openStation'), station: idSchema }),
  /** Lance une rencontre (phases, indices, reprise au dernier point de contrôle). */
  z.object({ type: z.literal('startEncounter'), encounter: idSchema }),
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
      /** L'inventaire contient au moins `count` exemplaires (vérifié aussi dès l'activation). */
      z.object({ kind: z.literal('item'), item: idSchema, count: z.number().int().positive().default(1) }),
      z.object({ kind: z.literal('craft'), recipe: idSchema }),
      z.object({ kind: z.literal('discover'), entry: idSchema }),
      z.object({ kind: z.literal('encounter'), encounter: idSchema }),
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
  /** Catégorie du journal (principale, secondaire, personnage…). */
  category: z.enum(['main', 'side', 'character', 'exploration', 'science', 'crafting', 'collection', 'class']).default('main'),
  /** Contexte narratif affiché dans le journal. */
  context: z.string().optional(),
  /** Notions du programme travaillées (référentiel indicatif). */
  curriculum: z.array(z.string()).default([]),
  objectives: z.array(objectiveSchema).min(1),
  rewards: z.object({
    xp: z.number().int().nonnegative(),
    badge: idSchema.optional(),
    items: z.array(z.object({ item: idSchema, count: z.number().int().positive().default(1) })).default([]),
    cosmetic: idSchema.optional(),
  }),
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
  /** Version Expert (rejouable après réussite) : réglages du professeur. */
  expert: expertSettingsSchema.optional(),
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
    /** Version Expert (rejouable après réussite) : réglages du professeur. */
    expert: expertSettingsSchema.optional(),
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

/** Identifiants de cibles uniques dans un mini-jeu. */
function uniqueIds(ids: string[], ctx: z.RefinementCtx, field = 'id') {
  const seen = new Set<string>();
  ids.forEach((id, i) => {
    if (seen.has(id)) ctx.addIssue({ code: 'custom', path: ['targets', i, field], message: `« ${id} » en double` });
    seen.add(id);
  });
}

const minigameBase = {
  id: idSchema,
  version: semverSchema,
  title: z.string(),
  intro: z.string(),
  level: z.enum(['college', 'lycee']),
  completionXp: z.number().int().nonnegative(),
  /** Version Expert (rejouable après réussite) : réglages du professeur. */
  expert: expertSettingsSchema.optional(),
};

/* --- États de la matière ------------------------------------------- */

export const stateChangesTargetSchema = z.object({
  id: idSchema,
  /** Nom de la substance avec son article : « l'eau », « le diazote ». */
  substance: z.string().min(1).max(40),
  /** Températures de changement d'état (°C, pression atmosphérique). */
  melting: z.number(),
  boiling: z.number(),
  /** Température de départ (°C). */
  start: z.number(),
  goal: z.enum(MATTER_STATES),
  /** Couleur des particules (facultative). */
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  hint: z.string(),
  fact: z.string().optional(),
  xp: z.number().int().nonnegative(),
});
export type StateChangesTarget = z.infer<typeof stateChangesTargetSchema>;

export const stateChangesSchema = z
  .object({
    ...minigameBase,
    type: z.literal('state-changes'),
    /** Plage et pas du thermostat (°C). */
    minTemperature: z.number().default(-100),
    maxTemperature: z.number().default(200),
    step: z.number().int().min(1).max(50).default(10),
    targets: z.array(stateChangesTargetSchema).min(1),
  })
  .superRefine((cfg, ctx) => {
    uniqueIds(cfg.targets.map((t) => t.id), ctx);
    if (cfg.minTemperature >= cfg.maxTemperature) ctx.addIssue({ code: 'custom', path: ['maxTemperature'], message: 'plage de températures vide' });
    cfg.targets.forEach((t, i) => {
      for (const message of matterIssues(t, cfg)) ctx.addIssue({ code: 'custom', path: ['targets', i], message });
    });
  });
export type StateChangesConfig = z.infer<typeof stateChangesSchema>;

/* --- Tableau périodique --------------------------------------------- */

const elementSymbolSchema = z.string().refine((s) => periodicCell(s) !== null, 'élément inconnu (Z de 1 à 20)');

export const periodicTableTargetSchema = z.object({
  symbol: elementSymbolSchema,
  hint: z.string(),
  fact: z.string().optional(),
  xp: z.number().int().nonnegative(),
});
export type PeriodicTableTarget = z.infer<typeof periodicTableTargetSchema>;

export const periodicTableSchema = z
  .object({
    ...minigameBase,
    type: z.literal('periodic-table'),
    /** Afficher la répartition des électrons de l'élément à placer (sinon : seulement Z). */
    showConfiguration: z.boolean().default(true),
    /** Éléments déjà placés au départ, pour se repérer. */
    landmarks: z.array(elementSymbolSchema).default([]),
    targets: z.array(periodicTableTargetSchema).min(1),
  })
  .superRefine((cfg, ctx) => {
    uniqueIds(cfg.targets.map((t) => t.symbol), ctx, 'symbol');
    cfg.targets.forEach((t, i) => {
      if (cfg.landmarks.includes(t.symbol))
        ctx.addIssue({ code: 'custom', path: ['targets', i, 'symbol'], message: `« ${t.symbol} » est déjà placé comme repère` });
    });
  });
export type PeriodicTableConfig = z.infer<typeof periodicTableSchema>;

/* --- Tests d'ions ------------------------------------------------- */

export const ionTestsTargetSchema = z.object({
  id: idSchema,
  /** Nom du flacon : « Flacon A ». */
  label: z.string().min(1).max(40),
  /** Ion présent (voir IONS dans ions.ts). */
  ion: idSchema,
  /** Ions proposés à l'élève (dont le bon). */
  choices: z.array(idSchema).min(2).max(6),
  hint: z.string(),
  fact: z.string().optional(),
  xp: z.number().int().nonnegative(),
});
export type IonTestsTarget = z.infer<typeof ionTestsTargetSchema>;

export const ionTestsSchema = z
  .object({
    ...minigameBase,
    type: z.literal('ion-tests'),
    /** Réactifs disponibles sur la paillasse (voir REAGENTS dans ions.ts). */
    reagents: z.array(idSchema).min(1),
    targets: z.array(ionTestsTargetSchema).min(1),
  })
  .superRefine((cfg, ctx) => {
    uniqueIds(cfg.targets.map((t) => t.id), ctx);
    cfg.targets.forEach((t, i) => {
      for (const message of ionTargetIssues(t, cfg.reagents)) ctx.addIssue({ code: 'custom', path: ['targets', i], message });
    });
  });
export type IonTestsConfig = z.infer<typeof ionTestsSchema>;

/* --- pH ------------------------------------------------------------- */

export const phScaleTargetSchema = z.object({
  id: idSchema,
  /** Nom de la solution : « Jus de citron ». */
  solution: z.string().min(1).max(40),
  ph: z.number().min(0).max(14),
  /** « nature » : acide / neutre / basique ; « dilution » : en plus, effet d'une dilution sur le pH. */
  question: z.enum(['nature', 'dilution']).default('nature'),
  hint: z.string(),
  fact: z.string().optional(),
  xp: z.number().int().nonnegative(),
});
export type PhScaleTarget = z.infer<typeof phScaleTargetSchema>;

export const phScaleSchema = z
  .object({
    ...minigameBase,
    type: z.literal('ph-scale'),
    /** Écart toléré (en unités de pH) dans la lecture du papier. */
    tolerance: z.number().int().min(0).max(2).default(1),
    targets: z.array(phScaleTargetSchema).min(1),
  })
  .superRefine((cfg, ctx) => {
    uniqueIds(cfg.targets.map((t) => t.id), ctx);
    cfg.targets.forEach((t, i) => {
      for (const message of phIssues(t)) ctx.addIssue({ code: 'custom', path: ['targets', i, 'ph'], message });
    });
  });
export type PhScaleConfig = z.infer<typeof phScaleSchema>;

export const minigameSchema = z.discriminatedUnion('type', [
  atomBuilderSchema,
  equationBalancerSchema,
  stateChangesSchema,
  periodicTableSchema,
  ionTestsSchema,
  phScaleSchema,
]);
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

/**
 * Objet interactif d'une carte : porte, interrupteur, panneau, objet. Le contenu décrit le comportement ;
 * la carte Tiled place un rectangle du même nom dans le calque d'objets `Interactions`.
 */
export const interactableSchema = z.object({
  id: idSchema,
  /** Carte où se trouve l'objet. */
  map: idSchema,
  /** `resource` : point de récolte ; `station` : établi / paillasse ; `encounter` : rencontre. */
  kind: z.enum(['door', 'switch', 'sign', 'object', 'resource', 'station', 'encounter']),
  /** Verbe affiché dans l'invite (« E : Ouvrir la porte »). */
  label: z.string().min(1).max(40),
  /** Utilisable seulement si la condition est vraie ; sinon `lockedText` s'affiche. */
  when: conditionSchema.optional(),
  lockedText: z.string().max(240).optional(),
  /** Message affiché après utilisation. */
  text: z.string().max(400).optional(),
  effects: z.array(effectSchema).default([]),
  /** Portes ouvertes par cet objet (interrupteur, levier…). */
  opens: z.array(idSchema).default([]),
  /** Dialogue lancé après utilisation (ex. une affiche commentée). */
  dialogue: idSchema.optional(),
  /** Passage vers une autre carte (ou un autre point de la même carte). */
  go: z.object({ map: idSchema, spawn: z.string().min(1) }).optional(),
  /** Effets et message une seule fois ; ensuite `doneText` (ou rien). */
  once: z.boolean().default(false),
  doneText: z.string().max(240).optional(),
  /** Visuel facultatif : ressource du pack d'art (les portes ont un visuel par défaut). */
  asset: z.string().optional(),
  /** Point de récolte : objet obtenu, outil nécessaire ; épuisé après usage sauf `renew`. */
  gather: z
    .object({
      item: idSchema,
      count: z.number().int().positive().default(1),
      tool: idSchema.optional(),
      renew: z.boolean().default(false),
    })
    .optional(),
  /** Station de travail : identifiant cité par les recettes (`recipes.json › station`). */
  station: idSchema.optional(),
  /** Rencontre lancée par l'objet (`encounters.json`). */
  encounter: idSchema.optional(),
});
export type Interactable = z.infer<typeof interactableSchema>;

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
    z
      .object({
        id: idSchema,
        title: z.string(),
        /** Carte classique (16 px). Absente : la carte n'existe que dans un pack d'art (`art`). */
        file: z.string().optional(),
        tileset: z.string().optional(),
        /** Carte de normales du tileset (même disposition), facultative : relief sous l'éclairage dynamique. */
        tilesetNormal: z.string().optional(),
        tilesetName: z.string().optional(),
        /** Pack d'art qui fournit la carte quand il n'y a pas de version classique (ex. « lpc »). */
        art: z.string().optional(),
        /** Région du monde (registre des régions : académie, rivière…). */
        region: z.string().optional(),
      })
      .refine((m) => (m.file ? !!m.tileset && !!m.tilesetName : !!m.art), {
        message: 'carte : `file` + `tileset` + `tilesetName`, ou `art` (carte propre à un pack d’art)',
      }),
  ),
  npcs: z.string(),
  dialogues: z.array(z.string()),
  quests: z.array(z.string()),
  minigames: z.array(z.string()),
  badges: z.string(),
  /** Réactions du mode classe (fichier JSON, facultatif). */
  emotes: z.string().optional(),
  /** Portes, interrupteurs et objets interactifs (fichier JSON, facultatif). */
  interactables: z.string().optional(),
  /** Mode Aventure (fichiers facultatifs) : objets, recettes, carnet, campagne, rencontres, tenues. */
  items: z.string().optional(),
  recipes: z.string().optional(),
  codex: z.string().optional(),
  campaign: z.string().optional(),
  encounters: z.string().optional(),
  cosmetics: z.string().optional(),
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
  interactables: Interactable[];
  items: Record<string, Item>;
  recipes: Record<string, Recipe>;
  codex: Record<string, CodexEntry>;
  campaign: Campaign | null;
  encounters: Record<string, Encounter>;
  cosmetics: Record<string, Cosmetic>;
}
