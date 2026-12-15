/**
 * Mode Aventure : objets, recettes (fabrication et analyses), carnet scientifique, campagne,
 * rencontres et tenues. Schémas du contenu + règles pures (sans Phaser ni React).
 *
 * Le contenu vit dans `content/packs/<pack>/` (items.json, recipes.json, codex.json, campaign.json,
 * encounters.json, cosmetics.json) ; l'état du joueur dans la sauvegarde (inventaire, découvertes…).
 */
import { z } from 'zod';
import { conditionSchema, effectSchema, idSchema, type Condition } from './schemas';
import type { GameSession } from './session';

/* ------------------------------------------------------------------ */
/* Objets                                                              */
/* ------------------------------------------------------------------ */

export const ITEM_CATEGORIES = {
  ressource: 'Ressources naturelles',
  mineral: 'Minéraux et cristaux',
  vegetal: 'Ressources végétales',
  echantillon: 'Échantillons',
  substance: 'Substances',
  materiel: 'Matériel scientifique',
  outil: 'Outils',
  composant: 'Composants techniques',
  quete: 'Objets de quête',
  document: 'Documents',
  collection: 'Objets de collection',
} as const;
export type ItemCategory = keyof typeof ITEM_CATEGORIES;

export const itemSchema = z.object({
  id: idSchema,
  name: z.string().min(1).max(48),
  description: z.string().min(1).max(400),
  category: z.enum(Object.keys(ITEM_CATEGORIES) as [ItemCategory, ...ItemCategory[]]),
  /** Icône de l'inventaire (emoji) ; `asset` : visuel du pack d'art, facultatif. */
  icon: z.string().min(1).max(8),
  asset: z.string().optional(),
  rarity: z.enum(['commun', 'rare', 'unique']).default('commun'),
  /** Quantité maximale portée. */
  stack: z.number().int().positive().default(99),
  /** Objet important (quête, outil) : ne peut être ni jeté ni consommé hors des recettes prévues. */
  key: z.boolean().default(false),
  /** Propriétés scientifiques réelles (vérifiables). */
  science: z.array(z.string().max(200)).default([]),
  /** Propriété purement fictive (lore), affichée comme telle. */
  fiction: z.string().max(200).optional(),
  /** Origine (lieu de prélèvement, fabrication…). */
  origin: z.string().max(120).optional(),
});
export type Item = z.infer<typeof itemSchema>;

/* ------------------------------------------------------------------ */
/* Recettes : fabrication, analyses, réparations                       */
/* ------------------------------------------------------------------ */

const stackSchema = z.object({ item: idSchema, count: z.number().int().positive().default(1) });

export const RECIPE_KINDS = { fabrication: 'Fabrication', analyse: 'Analyse', reparation: 'Réparation', separation: 'Séparation', preparation: 'Préparation' } as const;

export const recipeSchema = z.object({
  id: idSchema,
  name: z.string().min(1).max(60),
  kind: z.enum(Object.keys(RECIPE_KINDS) as [keyof typeof RECIPE_KINDS, ...(keyof typeof RECIPE_KINDS)[]]),
  /** Station où la recette se réalise (interactable `station`). */
  station: idSchema,
  description: z.string().max(400),
  /** Ingrédients consommés (`keep` : utilisé mais conservé, ex. un échantillon analysé). */
  inputs: z.array(stackSchema.extend({ keep: z.boolean().default(false) })).default([]),
  /** Outils requis (non consommés). */
  tools: z.array(idSchema).default([]),
  requires: conditionSchema.optional(),
  /** Activité scientifique à réussir (mini-jeu existant, cible précise) avant d'obtenir le résultat. */
  activity: z.object({ minigame: idSchema, target: z.string().min(1) }).optional(),
  outputs: z.array(stackSchema).default([]),
  effects: z.array(effectSchema).default([]),
  /** Fiches du carnet ajoutées à la réussite. */
  discover: z.array(idSchema).default([]),
  /** Explication scientifique affichée après la réussite. */
  science: z.string().max(600),
  /** Mise en garde : simulation virtuelle, ne pas reproduire sans encadrement. */
  safety: z.string().max(300).optional(),
  /** Réalisable une seule fois (analyse d'un échantillon unique…). */
  once: z.boolean().default(false),
});
export type Recipe = z.infer<typeof recipeSchema>;

/* ------------------------------------------------------------------ */
/* Carnet scientifique                                                 */
/* ------------------------------------------------------------------ */

export const CODEX_CATEGORIES = {
  substance: 'Substances',
  ion: 'Ions',
  element: 'Éléments',
  materiau: 'Matériaux',
  phenomene: 'Phénomènes',
  technique: 'Techniques',
  observation: 'Observations',
  personnage: 'Personnages',
  region: 'Régions',
  archive: 'Archives',
} as const;
export type CodexCategory = keyof typeof CODEX_CATEGORIES;

export const codexEntrySchema = z.object({
  id: idSchema,
  category: z.enum(Object.keys(CODEX_CATEGORIES) as [CodexCategory, ...CodexCategory[]]),
  title: z.string().min(1).max(60),
  icon: z.string().min(1).max(8),
  summary: z.string().min(1).max(200),
  body: z.string().min(1).max(1500),
  /** Statut du contenu : validé par un enseignant, à vérifier, ou fiction (lore). */
  status: z.enum(['valide', 'a-verifier', 'fiction']).default('a-verifier'),
  /** Numéro atomique : la fiche complète la collection des éléments. */
  element: z.number().int().min(1).max(118).optional(),
});
export type CodexEntry = z.infer<typeof codexEntrySchema>;

/* ------------------------------------------------------------------ */
/* Campagne                                                            */
/* ------------------------------------------------------------------ */

export const campaignSchema = z.object({
  id: idSchema,
  title: z.string().min(1),
  /** Niveau indicatif (« 3e ») — pas une répartition officielle du programme. */
  level: z.string().min(1).max(16),
  summary: z.string(),
  chapters: z
    .array(
      z.object({
        id: idSchema,
        title: z.string().min(1),
        summary: z.string(),
        /** Quêtes du chapitre : terminé quand les quêtes principales (category main) le sont. */
        quests: z.array(idSchema).min(1),
        /** Disponible si la condition est vraie (sinon : chapitre précédent terminé). */
        unlock: conditionSchema.optional(),
        /** Cartes accessibles à partir de ce chapitre (informatif). */
        regions: z.array(idSchema).default([]),
      }),
    )
    .min(1),
  ending: z.string().optional(),
});
export type Campaign = z.infer<typeof campaignSchema>;
export type ChapterState = 'locked' | 'available' | 'active' | 'completed';

/** État de chaque chapitre : verrouillé, disponible, en cours, terminé. */
export function chapterStates(session: GameSession, campaign: Campaign): { id: string; title: string; state: ChapterState }[] {
  const pack = session.pack;
  let previousDone = true;
  return campaign.chapters.map((ch) => {
    const main = ch.quests.filter((q) => pack.quests[q]?.category === 'main');
    const required = main.length ? main : ch.quests;
    const done = required.every((q) => session.questStatus(q) === 'completed');
    const started = ch.quests.some((q) => session.questStatus(q) !== 'inactive');
    const open = ch.unlock ? session.evaluate(ch.unlock) : previousDone;
    const state: ChapterState = done ? 'completed' : started ? 'active' : open ? 'available' : 'locked';
    previousDone = done;
    return { id: ch.id, title: ch.title, state };
  });
}

/** Chapitre en cours (le premier non terminé), ou le dernier si la campagne est finie. */
export function currentChapter(session: GameSession, campaign: Campaign) {
  const states = chapterStates(session, campaign);
  const i = states.findIndex((c) => c.state !== 'completed');
  const index = i === -1 ? states.length - 1 : i;
  return { index, chapter: campaign.chapters[index]!, state: states[index]!.state, finished: i === -1 };
}

/* ------------------------------------------------------------------ */
/* Rencontres                                                          */
/* ------------------------------------------------------------------ */

export const encounterPhaseSchema = z.object({
  id: idSchema,
  title: z.string().min(1).max(60),
  /** Situation décrite au joueur (observations, indices). */
  text: z.string().min(1).max(800),
  hint: z.string().max(300),
  /** Comment résoudre la phase : un choix argumenté, un objet de l'inventaire, ou un atelier. */
  solve: z.discriminatedUnion('type', [
    z.object({
      type: z.literal('choice'),
      options: z.array(z.object({ text: z.string().min(1).max(160), correct: z.boolean().default(false), feedback: z.string().max(300) })).min(2).max(5),
    }),
    z.object({ type: z.literal('item'), item: idSchema, consume: z.boolean().default(true), prompt: z.string().max(120) }),
    z.object({ type: z.literal('minigame'), minigame: idSchema, target: z.string().min(1), prompt: z.string().max(120) }),
  ]),
  success: z.string().min(1).max(400),
});
export type EncounterPhase = z.infer<typeof encounterPhaseSchema>;

export const encounterSchema = z.object({
  id: idSchema,
  title: z.string().min(1),
  intro: z.string().min(1).max(800),
  /** Libellé de la jauge (« Instabilité de la cuve ») : monte à chaque erreur, sans rien faire perdre. */
  gauge: z.string().min(1).max(40),
  phases: z.array(encounterPhaseSchema).min(1),
  outro: z.string().min(1).max(800),
  rewards: z.array(effectSchema).default([]),
});
export type Encounter = z.infer<typeof encounterSchema>;

export interface EncounterProgress {
  /** Phase en cours (point de contrôle : on reprend ici). */
  phase: number;
  done: boolean;
  mistakes: number;
}

/* ------------------------------------------------------------------ */
/* Tenues (récompenses cosmétiques)                                    */
/* ------------------------------------------------------------------ */

export const cosmeticSchema = z.object({
  id: idSchema,
  name: z.string().min(1).max(48),
  description: z.string().max(200),
  /** Personnage du registre graphique (feuille du joueur). */
  sprite: z.string().min(1),
});
export type Cosmetic = z.infer<typeof cosmeticSchema>;

/* ------------------------------------------------------------------ */
/* Références croisées                                                 */
/* ------------------------------------------------------------------ */

/** Identifiants cités par une condition (objets, fiches, recettes, rencontres). */
export function conditionRefs(c: Condition | undefined, out: { items: string[]; entries: string[]; recipes: string[]; encounters: string[] } = { items: [], entries: [], recipes: [], encounters: [] }) {
  if (!c) return out;
  if (c.type === 'hasItem') out.items.push(c.item);
  if (c.type === 'discovered') out.entries.push(c.entry);
  if (c.type === 'recipeDone') out.recipes.push(c.recipe);
  if (c.type === 'encounterDone') out.encounters.push(c.encounter);
  if (c.type === 'not') conditionRefs(c.condition, out);
  if (c.type === 'all' || c.type === 'any') c.conditions.forEach((x) => conditionRefs(x, out));
  return out;
}
