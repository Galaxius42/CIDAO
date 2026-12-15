/**
 * Registre graphique (« art pack ») : décrit, pour un pack de ressources graphiques, chaque
 * ressource utilisable par le moteur, sa provenance et sa licence.
 *
 * Les identifiants MÉTIER (PNJ `npc-ionis`, carte `academie`…) restent dans le contenu
 * pédagogique ; le pack d'art associe à chacun une ressource graphique. Changer de pack
 * (`?art=lpc`, ou un pack commercial importé localement) ne touche ni aux quêtes ni aux sauvegardes.
 */
import { z } from 'zod';

const kebab = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'identifiant kebab-case attendu');

/** Licences reconnues. `commercial` = pack acheté : jamais publié dans le dépôt. */
export const ART_LICENSES = ['CC0-1.0', 'CC-BY-3.0', 'CC-BY-4.0', 'CC-BY-SA-3.0', 'CC-BY-SA-4.0', 'OGA-BY-3.0', 'GPL-3.0', 'project-original', 'commercial'] as const;
export type ArtLicense = (typeof ART_LICENSES)[number];

/** Licences qui autorisent la publication du fichier dans un dépôt public (avec crédits). */
export const REDISTRIBUTABLE_LICENSES: readonly ArtLicense[] = ['CC0-1.0', 'CC-BY-3.0', 'CC-BY-4.0', 'CC-BY-SA-3.0', 'CC-BY-SA-4.0', 'OGA-BY-3.0', 'GPL-3.0', 'project-original'];

export const artSourceSchema = z.object({
  id: kebab,
  title: z.string().min(1),
  authors: z.array(z.string().min(1)).min(1),
  /** Toutes les licences proposées (l'utilisateur en choisit une compatible). */
  licenses: z.array(z.enum(ART_LICENSES)).min(1),
  urls: z.array(z.string().url()).default([]),
  /** Fichier de crédits détaillé (relatif au pack), à distribuer avec le jeu. */
  credits: z.string().optional(),
  /** `false` : fichiers à garder hors de git (dossier vendor ignoré). Calculé si absent. */
  redistributable: z.boolean().optional(),
  notes: z.string().optional(),
});
export type ArtSource = z.infer<typeof artSourceSchema>;

const point = z.object({ x: z.number(), y: z.number() });
const box = z.object({ x: z.number(), y: z.number(), w: z.number().positive(), h: z.number().positive() });

export const animationSchema = z.object({
  /** Indices de frames dans la feuille (ligne × colonnes + colonne). */
  frames: z.array(z.number().int().nonnegative()).min(1),
  fps: z.number().positive().default(8),
  repeat: z.number().int().default(-1),
  yoyo: z.boolean().default(false),
});
export type ArtAnimation = z.infer<typeof animationSchema>;

export const lightSchema = z.object({
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  radius: z.number().positive(),
  intensity: z.number().positive().default(1),
  /** Position de la source par rapport à l'ancre (px). */
  offset: point.default({ x: 0, y: 0 }),
  flicker: z.boolean().default(false),
});

const assetBase = z.object({
  id: kebab,
  /** Source (crédits / licence) : identifiant d'une entrée de `sources`. */
  source: kebab,
  file: z.string().min(1),
  normalMap: z.string().optional(),
  description: z.string().optional(),
});

/** Feuille de personnage : frames de taille fixe + animations nommées (`walk-down`, `idle-left`…). */
export const characterAssetSchema = assetBase.extend({
  category: z.literal('character'),
  frame: z.object({ width: z.number().int().positive(), height: z.number().int().positive() }),
  /** Point des pieds dans la frame (sert au tri en profondeur et à l'ombre). */
  anchor: point,
  /** Hauteur visible au-dessus de l'ancre (px de la frame) : place bulles et marqueurs. */
  visibleHeight: z.number().positive().optional(),
  /** Boîte de collision aux pieds, relative à l'ancre. */
  body: box,
  animations: z.record(z.string(), animationSchema),
  /** Portrait (fichier séparé ou découpe de la feuille). */
  portrait: z.object({ file: z.string().optional(), crop: box.optional() }).optional(),
  /** Mise à l'échelle d'affichage (pack à résolution différente). */
  scale: z.number().positive().default(1),
});

/** Objet posé (mobilier, équipement) : découpe d'une planche, ancrée aux pieds, triée en Y. */
export const propAssetSchema = assetBase.extend({
  category: z.literal('prop'),
  /** Découpe dans la planche (px). Absente = image entière. */
  crop: box.optional(),
  /** Frames supplémentaires (même taille que `crop`) pour un objet animé. */
  frames: z.array(point).optional(),
  fps: z.number().positive().default(6),
  /** Ancre (pieds de l'objet) dans la découpe ; défaut : milieu du bas. */
  anchor: point.optional(),
  /** Emprise au sol bloquante, relative au coin haut-gauche de la découpe. Absente = traversable. */
  collision: box.optional(),
  /** Décalage de tri en profondeur (px) : objets plaqués au mur, tapis (-∞ → sol). */
  sortOffset: z.number().default(0),
  /** `floor` : toujours sous les personnages (tapis) ; `wall` : accroché au mur. */
  layer: z.enum(['floor', 'object', 'wall']).default('object'),
  /** Devient translucide quand un personnage passe derrière. */
  occludes: z.boolean().default(true),
  light: lightSchema.optional(),
  /** Échelle d'affichage (objet partagé avec un pack d'une autre taille de tuile). */
  scale: z.number().positive().default(1),
});

/** Tileset Tiled (image + grille). */
export const tilesetAssetSchema = assetBase.extend({
  category: z.literal('tileset'),
  tileWidth: z.number().int().positive(),
  tileHeight: z.number().int().positive(),
});

export const imageAssetSchema = assetBase.extend({
  category: z.enum(['portrait', 'ui', 'fx', 'image']),
});

export const artAssetSchema = z.discriminatedUnion('category', [characterAssetSchema, propAssetSchema, tilesetAssetSchema, imageAssetSchema]);
export type ArtAsset = z.infer<typeof artAssetSchema>;
export type CharacterAsset = z.infer<typeof characterAssetSchema>;
export type PropAsset = z.infer<typeof propAssetSchema>;

export const artPackSchema = z
  .object({
    id: kebab,
    title: z.string().min(1),
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
    /** Taille de tuile de référence (16, 32, 48). */
    tileSize: z.union([z.literal(16), z.literal(32), z.literal(48)]),
    /** Pack de repli pour toute ressource absente (ex. `classic`). */
    fallback: kebab.optional(),
    /** Cartes propres à ce pack, par identifiant métier de carte (chemin relatif au pack). */
    maps: z.record(z.string(), z.string()).default({}),
    sources: z.array(artSourceSchema).min(1),
    assets: z.array(artAssetSchema),
  })
  .superRefine((pack, ctx) => {
    const sources = new Set(pack.sources.map((s) => s.id));
    const seen = new Set<string>();
    pack.assets.forEach((a, i) => {
      if (seen.has(a.id)) ctx.addIssue({ code: 'custom', path: ['assets', i, 'id'], message: `ressource « ${a.id} » en double` });
      seen.add(a.id);
      if (!sources.has(a.source)) ctx.addIssue({ code: 'custom', path: ['assets', i, 'source'], message: `source « ${a.source} » inconnue` });
    });
  });
export type ArtPack = z.infer<typeof artPackSchema>;

export function isRedistributable(source: ArtSource): boolean {
  return source.redistributable ?? source.licenses.some((l) => REDISTRIBUTABLE_LICENSES.includes(l));
}

/** Licences qui imposent de citer les auteurs. */
export function requiresAttribution(source: ArtSource): boolean {
  return !source.licenses.includes('CC0-1.0') && !source.licenses.includes('project-original');
}

/**
 * Résout une ressource dans une chaîne de packs (pack choisi → repli → …).
 * Renvoie la ressource et le pack qui la fournit, ou `null`.
 */
export function resolveArtAsset(packs: ReadonlyMap<string, ArtPack>, packId: string, assetId: string): { pack: ArtPack; asset: ArtAsset } | null {
  const visited = new Set<string>();
  let id: string | undefined = packId;
  while (id && !visited.has(id)) {
    visited.add(id);
    const pack = packs.get(id);
    if (!pack) return null;
    const asset = pack.assets.find((a) => a.id === assetId);
    if (asset) return { pack, asset };
    id = pack.fallback;
  }
  return null;
}

/** Chaîne des packs (choisi puis replis), sans boucle. */
export function artPackChain(packs: ReadonlyMap<string, ArtPack>, packId: string): ArtPack[] {
  const chain: ArtPack[] = [];
  let id: string | undefined = packId;
  while (id && !chain.some((p) => p.id === id)) {
    const pack = packs.get(id);
    if (!pack) break;
    chain.push(pack);
    id = pack.fallback;
  }
  return chain;
}

/** Problèmes de licence : source non redistribuable référencée par un pack destiné à git. */
export function licenseIssues(pack: ArtPack, committed: boolean): string[] {
  const issues: string[] = [];
  for (const s of pack.sources) {
    if (committed && !isRedistributable(s)) issues.push(`${pack.id} : la source « ${s.id} » (${s.licenses.join(', ')}) ne doit pas être publiée dans le dépôt`);
    if (requiresAttribution(s) && !s.credits && s.authors.length === 0) issues.push(`${pack.id} : la source « ${s.id} » exige des crédits`);
  }
  return issues;
}
