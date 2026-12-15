/**
 * Édition du « monde » d'un pack depuis le studio : PNJ (avec placement sur toutes les cartes du
 * jeu, une par style graphique) et quêtes (création, modification, ordre, suppression).
 * Chaque écriture est validée (schémas + références croisées) avant d'être écrite.
 */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  APPEARANCE_LICENSES,
  applyMapEdits,
  defaultInteractionRect,
  editableObjects,
  interactableSchema,
  interactionRects,
  mapContentIssues,
  roleLayer,
  zonesInUse,
  appearanceAsset,
  appearanceHome,
  appearanceSource,
  artPackSchema,
  detectSheet,
  pngSize,
  besidePoint,
  ContentValidationError,
  crossReferenceIssues,
  dialogueSchema,
  findFreeSpot,
  idSchema,
  mapObstacles,
  npcSchema,
  packManifestSchema,
  questSchema,
  removeSpawn,
  resolveArtAsset,
  spawnPoints,
  upsertSpawn,
  type ArtLicense,
  type ArtPack,
  type ContentPack,
  type Dialogue,
  type Interactable,
  type MapEdit,
  type Npc,
  type Quest,
  type Side,
  type TiledMap,
} from '@elementa/core';
import { bumpVersion, NotFoundError, type ContentStore } from './content-store';

export interface Placement {
  /** Point existant (apparition du joueur ou d'un PNJ) près duquel placer le PNJ. */
  near: string;
  side: Side;
}

interface MapFile {
  file: string;
  /** Variante : `classic` (carte du pack de contenu) ou identifiant du pack d'art. */
  variant?: string;
  /** Pack d'art propriétaire (cartes en couches), ou null pour la carte du pack de contenu. */
  art: string | null;
}

export interface WorldInfo {
  /** Points d'apparition présents sur toutes les cartes de la carte de départ. */
  spawns: string[];
  /** Apparences disponibles (registre graphique, repli `classic`). */
  sprites: { id: string; description: string; preview: Preview }[];
  /** Zones (pièces) de chaque carte : déclencheurs de quête « zone » et repères. */
  zones: { id: string; title: string }[];
  /** Objets des packs d'art (visuels possibles d'un objet interactif) et packs qui les fournissent. */
  props: { id: string; description: string; packs: string[] }[];
}

/** Aperçu d'image : servie par l'API (packs d'art) ou par le jeu (feuilles historiques `assets/`). */
export interface Preview {
  origin: 'api' | 'game';
  src: string;
  frame?: { w: number; h: number };
}

/** Apparence envoyée par le studio (images PNG encodées en base64). */
export interface AppearanceUpload {
  id: string;
  name: string;
  authors: string[];
  license: string;
  url?: string;
  sheet: string;
  portrait?: string;
}

const MAX_SHEET_BYTES = 8 * 1024 * 1024;
const MAX_PORTRAIT_PX = 512;

const issuesOf = (e: { issues: { path: PropertyKey[]; message: string }[] }) => e.issues.map((i) => `${i.path.map(String).join('.')} : ${i.message}`);

export class WorldStore {
  constructor(
    private readonly content: ContentStore,
    private readonly root: string,
  ) {}

  private packDir(id: string) {
    return path.join(this.root, 'packs', idSchema.parse(id));
  }

  private async read<T>(file: string): Promise<T> {
    try {
      return JSON.parse(await readFile(file, 'utf8')) as T;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw new NotFoundError(path.basename(file));
      throw e;
    }
  }

  private write(file: string, data: unknown) {
    return writeFile(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
  }

  /** Packs d'art présents (y compris achetés, s'ils sont installés localement). */
  async artPacks(): Promise<Map<string, ArtPack>> {
    const dir = path.join(this.root, 'art');
    const packs = new Map<string, ArtPack>();
    for (const d of await readdir(dir).catch(() => [] as string[])) {
      const parsed = artPackSchema.safeParse(await this.read(path.join(dir, d, 'artpack.json')).catch(() => null));
      if (parsed.success) packs.set(parsed.data.id, parsed.data);
    }
    return packs;
  }

  /** Toutes les cartes d'un identifiant métier : celle du pack de contenu + celles des packs d'art. */
  private mapFiles(packId: string, pack: ContentPack, mapId: string, art: Map<string, ArtPack>): MapFile[] {
    const def = pack.manifest.maps.find((m) => m.id === mapId);
    if (!def) throw new ContentValidationError([`carte « ${mapId} » introuvable`]);
    // Carte classique facultative : une région peut n'exister que dans un pack d'art (ex. lpc).
    const out: MapFile[] = def.file ? [{ file: path.join(this.packDir(packId), def.file), art: null, variant: 'classic' }] : [];
    for (const a of [...art.values()].sort((x, y) => x.id.localeCompare(y.id)))
      if (a.maps[mapId]) out.push({ file: path.join(this.root, 'art', a.id, a.maps[mapId]!), art: a.id, variant: a.id });
    return out;
  }

  async info(packId: string): Promise<WorldInfo> {
    const pack = await this.content.getPack(packId);
    const art = await this.artPacks();
    const maps = await Promise.all(this.mapFiles(packId, pack, pack.manifest.start.map, art).map((m) => this.read<TiledMap>(m.file)));
    const names = maps.map((m) => new Set(spawnPoints(m).map((o) => o.name)));
    const spawns = [...names[0]!].filter((n) => names.every((s) => s.has(n)));
    const zones = new Map<string, string>();
    for (const m of maps)
      for (const l of m.layers.flatMap(function flat(x): typeof m.layers { return x.type === 'group' ? (x.layers ?? []).flatMap(flat) : [x]; }))
        if (l.name === 'Zones') for (const o of l.objects ?? []) if (!zones.has(o.name)) zones.set(o.name, String(o.properties?.find((p) => p.name === 'title')?.value ?? o.name));
    const sprites: WorldInfo['sprites'] = [];
    const classic = art.get('classic');
    const artRoot = path.join(this.root, 'art');
    const preview = (packId: string, file: string, frame?: { w: number; h: number }): Preview => {
      const abs = path.resolve(artRoot, packId, file);
      if (abs.startsWith(artRoot + path.sep)) return { origin: 'api', src: `/api/art/${path.relative(artRoot, abs).split(path.sep).join('/')}`, frame };
      // Feuilles historiques du jeu (`../../../assets/…`, servies par le jeu à sa racine).
      return { origin: 'game', src: path.posix.normalize(`content/art/${packId}/${file}`), frame };
    };
    const characters = (classic?.assets ?? []).filter((a) => a.category === 'character' && a.id !== 'player');
    // PNJ d'abord, puis les élèves (apparences de repli).
    characters.sort((a, b) => Number(a.id.startsWith('classmate-')) - Number(b.id.startsWith('classmate-')));
    for (const a of characters) {
      if (a.category !== 'character') continue;
      const rich = resolveArtAsset(art, art.has('lpc') ? 'lpc' : 'classic', a.id);
      const portrait = rich?.asset.category === 'character' ? rich.asset.portrait?.file : undefined;
      sprites.push({
        id: a.id,
        description: a.id.startsWith('classmate-') ? `Élève (${a.id})` : (a.description ?? a.id),
        preview: portrait && rich ? preview(rich.pack.id, portrait) : preview('classic', a.file, { w: a.frame.width, h: a.frame.height }),
      });
    }
    const props = new Map<string, { id: string; description: string; packs: string[] }>();
    for (const a of art.values())
      for (const x of a.assets)
        if (x.category === 'prop') {
          const p = props.get(x.id) ?? { id: x.id, description: x.description ?? x.id, packs: [] };
          p.packs.push(a.id);
          props.set(x.id, p);
        }
    return { spawns, sprites, zones: [...zones].map(([id, title]) => ({ id, title })), props: [...props.values()].sort((a, b) => a.description.localeCompare(b.description, 'fr')) };
  }

  /**
   * Importe une apparence (feuille de personnage + portrait facultatif) : le fichier est écrit dans
   * le pack d'art de son format (`lpc` ou `classic`) et déclaré dans LES DEUX registres, pour que
   * le personnage existe dans les deux styles graphiques. Réimporter la même apparence la remplace.
   */
  async importAppearance(input: AppearanceUpload) {
    const id = idSchema.parse(input.id);
    const name = input.name.trim() || id;
    const authors = input.authors.map((a) => a.trim()).filter(Boolean);
    const issues: string[] = [];
    if (!APPEARANCE_LICENSES.includes(input.license as ArtLicense))
      issues.push('Licence non publiable : un pack acheté s’importe hors du dépôt avec « pnpm assets:import » (docs/asset-pipeline.md).');
    if (input.license !== 'CC0-1.0' && input.license !== 'project-original' && authors.length === 0) issues.push('Indiquer le ou les auteur·rices (crédits exigés par la licence).');
    const sheet = Buffer.from(input.sheet, 'base64');
    if (sheet.length > MAX_SHEET_BYTES) issues.push('Feuille trop lourde (8 Mo au plus).');
    const size = pngSize(sheet);
    if (!size) issues.push('La feuille doit être une image PNG.');
    const layout = size ? detectSheet(size.width, size.height) : null;
    if (layout && 'error' in layout) issues.push(layout.error);
    const portrait = input.portrait ? Buffer.from(input.portrait, 'base64') : null;
    if (portrait) {
      const p = pngSize(portrait);
      if (!p) issues.push('Le portrait doit être une image PNG.');
      else if (p.width > MAX_PORTRAIT_PX || p.height > MAX_PORTRAIT_PX) issues.push(`Portrait trop grand (${MAX_PORTRAIT_PX} px de côté au plus).`);
    }
    const art = await this.artPacks();
    const lpc = art.get('lpc');
    const classic = art.get('classic');
    if (!lpc || !classic) issues.push('Packs d’art « lpc » et « classic » introuvables.');
    // Un identifiant déjà pris par une ressource qui ne vient pas du studio est refusé.
    const source = `studio-${id}`;
    for (const p of [lpc, classic]) {
      const taken = p?.assets.find((a) => a.id === id);
      if (taken && taken.source !== source) issues.push(`L'apparence « ${id} » existe déjà dans le pack « ${p!.id} » : choisir un autre nom.`);
    }
    if (issues.length || !layout || 'error' in layout || !lpc || !classic) throw new ContentValidationError(issues);

    const home = appearanceHome(layout.format);
    const files = { sheet: `characters/${id}.png`, portrait: `characters/${id}-portrait.png` };
    const packs = { lpc, classic };
    const credit = appearanceSource(id, name, authors.length ? authors : ['Équipe ELEMENTA'], input.license as ArtLicense, input.url || undefined);
    const description = name;
    const next = (packId: 'lpc' | 'classic') => {
      const pack = packs[packId];
      const prefix = packId === home.native ? '' : `../${home.native}/`;
      const asset = appearanceAsset({
        id,
        description,
        layout,
        file: prefix + files.sheet,
        portrait: portrait ? prefix + files.portrait : undefined,
        source,
        scale: packId === home.native ? 1 : home.otherScale,
      });
      const parsed = artPackSchema.safeParse({
        ...pack,
        sources: [...pack.sources.filter((s) => s.id !== source), credit],
        assets: [...pack.assets.filter((a) => a.id !== id), asset],
      });
      if (!parsed.success) throw new ContentValidationError(issuesOf(parsed.error));
      return parsed.data;
    };
    const updated = { lpc: next('lpc'), classic: next('classic') };

    // Écritures : anciens fichiers de cette apparence (autre format éventuel), nouveaux fichiers, registres.
    const artRoot = path.join(this.root, 'art');
    for (const p of ['lpc', 'classic'] as const) for (const f of Object.values(files)) await rm(path.join(artRoot, p, f), { force: true });
    await mkdir(path.join(artRoot, home.native, 'characters'), { recursive: true });
    await writeFile(path.join(artRoot, home.native, files.sheet), sheet);
    if (portrait) await writeFile(path.join(artRoot, home.native, files.portrait), portrait);
    for (const p of ['lpc', 'classic'] as const) await this.write(path.join(artRoot, p, 'artpack.json'), updated[p]);
    return {
      id,
      format: layout.format,
      label: layout.label,
      animations: Object.keys(appearanceAsset({ id, description, layout, file: files.sheet, source, scale: 1 }).animations),
      files: [`content/art/${home.native}/${files.sheet}`, ...(portrait ? [`content/art/${home.native}/${files.portrait}`] : []), 'content/art/lpc/artpack.json', 'content/art/classic/artpack.json'],
    };
  }

  /** Vérifie le pack modifié en mémoire ; lève une erreur lisible sinon. */
  private check(pack: ContentPack, art: Map<string, ArtPack>) {
    const issues = crossReferenceIssues(pack);
    for (const npc of pack.npcs) {
      // Carte classique : l'apparence doit exister en « classic » ; carte propre à un pack d'art : dans ce pack.
      const def = pack.manifest.maps.find((m) => m.id === npc.map);
      const artId = def && !def.file && def.art ? def.art : 'classic';
      if (art.has(artId) && !resolveArtAsset(art, artId, npc.sprite)) issues.push(`PNJ ${npc.id} › apparence « ${npc.sprite} » inconnue`);
    }
    if (issues.length) throw new ContentValidationError(issues);
  }

  private async bumpPack(packId: string, part: 'patch' | 'minor') {
    const file = path.join(this.packDir(packId), 'pack.json');
    const manifest = packManifestSchema.parse(await this.read(file));
    manifest.version = bumpVersion(manifest.version, part);
    await this.write(file, manifest);
    return manifest;
  }

  /* -------------------------------- PNJ -------------------------------- */

  /**
   * Crée ou modifie un PNJ. À la création (ou si `placement` est donné), un point d'apparition est
   * posé sur chaque carte, à la place libre la plus proche du repère choisi. Un dialogue vierge est
   * créé si le PNJ en cite un qui n'existe pas encore.
   */
  async saveNpc(packId: string, input: unknown, placement?: Placement) {
    const parsed = npcSchema.safeParse(input);
    if (!parsed.success) throw new ContentValidationError(issuesOf(parsed.error));
    const npc: Npc = parsed.data;
    const pack = await this.content.getPack(packId);
    const art = await this.artPacks();
    const isNew = !pack.npcs.some((n) => n.id === npc.id);
    const npcs = isNew ? [...pack.npcs, npc] : pack.npcs.map((n) => (n.id === npc.id ? npc : n));

    let newDialogue: Dialogue | null = null;
    if (!(npc.dialogue in pack.dialogues)) {
      newDialogue = dialogueSchema.parse({
        id: npc.dialogue,
        version: '1.0.0',
        title: npc.name,
        entries: [{ node: 'accueil' }],
        nodes: { accueil: { speaker: npc.name, text: `Bonjour, je suis ${npc.name}.`, mood: 'neutral', effects: [], next: null, choices: [] } },
      });
    }
    const next: ContentPack = { ...pack, npcs, dialogues: newDialogue ? { ...pack.dialogues, [newDialogue.id]: newDialogue } : pack.dialogues };
    this.check(next, art);

    // Placement sur toutes les cartes (en mémoire d'abord : rien n'est écrit si une carte échoue).
    const maps = this.mapFiles(packId, pack, npc.map, art);
    const loaded = await Promise.all(maps.map(async (m) => ({ ...m, tmj: await this.read<TiledMap>(m.file) })));
    const missing = loaded.filter((m) => !spawnPoints(m.tmj).some((o) => o.name === npc.spawn));
    if (isNew || placement || missing.length) {
      if (!placement) throw new ContentValidationError([`PNJ ${npc.id} › choisir où le placer`]);
      for (const m of loaded) {
        const ref = spawnPoints(m.tmj).find((o) => o.name === placement.near);
        if (!ref) throw new ContentValidationError([`repère « ${placement.near} » absent de ${path.relative(this.root, m.file)}`]);
        const props = m.art ? art.get(m.art) : null;
        const obstacles = mapObstacles(m.tmj, (id) => {
          const a = props ? resolveArtAsset(art, props.id, id)?.asset : null;
          return a?.category === 'prop' && a.collision ? a.collision : null;
        });
        const start = besidePoint(m.tmj, ref, placement.side);
        const spot = findFreeSpot(m.tmj, obstacles, start.x, start.y, [npc.spawn]);
        if (!spot) throw new ContentValidationError([`aucune place libre près de « ${placement.near} » (${path.relative(this.root, m.file)})`]);
        upsertSpawn(m.tmj, npc.spawn, spot.x, spot.y);
      }
    }

    // Écritures.
    const dir = this.packDir(packId);
    const manifest = packManifestSchema.parse(await this.read(path.join(dir, 'pack.json')));
    await this.write(path.join(dir, manifest.npcs), npcs);
    if (newDialogue) {
      const rel = `dialogues/${newDialogue.id}.json`;
      await this.write(path.join(dir, rel), newDialogue);
      manifest.dialogues = [...manifest.dialogues, rel];
      await this.write(path.join(dir, 'pack.json'), manifest);
    }
    for (const m of loaded) if (isNew || placement || missing.length) await this.write(m.file, m.tmj);
    const bumped = await this.bumpPack(packId, isNew ? 'minor' : 'patch');
    return { npc, created: isNew, dialogueCreated: !!newDialogue, packVersion: bumped.version };
  }

  /** Supprime un PNJ et ses points d'apparition (refusé s'il est encore cité par une quête). Son dialogue est gardé. */
  async deleteNpc(packId: string, npcId: string) {
    const pack = await this.content.getPack(packId);
    const npc = pack.npcs.find((n) => n.id === npcId);
    if (!npc) throw new NotFoundError(`npc/${npcId}`);
    const art = await this.artPacks();
    this.check({ ...pack, npcs: pack.npcs.filter((n) => n.id !== npcId) }, art);
    const dir = this.packDir(packId);
    const manifest = packManifestSchema.parse(await this.read(path.join(dir, 'pack.json')));
    await this.write(path.join(dir, manifest.npcs), pack.npcs.filter((n) => n.id !== npcId));
    const shared = pack.npcs.some((n) => n.id !== npcId && n.spawn === npc.spawn) || pack.manifest.start.spawn === npc.spawn;
    if (!shared)
      for (const m of this.mapFiles(packId, pack, npc.map, art)) {
        const tmj = await this.read<TiledMap>(m.file);
        if (removeSpawn(tmj, npc.spawn)) await this.write(m.file, tmj);
      }
    return { packVersion: (await this.bumpPack(packId, 'minor')).version };
  }

  /* ------------------------------- cartes ------------------------------- */

  /** URL d'une image du contenu (tileset, objet) citée par une carte, servie par `/api/files/`. */
  private fileUrl(from: string, rel: string): string {
    const abs = path.resolve(path.dirname(from), rel);
    return `/api/files/${path.relative(this.root, abs).split(path.sep).join('/')}`;
  }

  /** Cartes du pack et leurs variantes (classique + une par pack d'art qui la redessine). */
  async maps(packId: string) {
    const pack = await this.content.getPack(packId);
    const art = await this.artPacks();
    return Promise.all(
      pack.manifest.maps.map(async (m) => ({
        id: m.id,
        title: m.title,
        variants: await Promise.all(
          this.mapFiles(packId, pack, m.id, art).map(async (f) => {
            const tmj = await this.read<TiledMap>(f.file);
            return { id: f.variant!, label: f.art ? `${f.art.toUpperCase()} (${tmj.tilewidth} px)` : `Classique (${tmj.tilewidth} px)`, width: tmj.width, height: tmj.height, tile: tmj.tilewidth };
          }),
        ),
      })),
    );
  }

  private mapFile(packId: string, pack: ContentPack, mapId: string, variant: string, art: Map<string, ArtPack>): MapFile {
    const f = this.mapFiles(packId, pack, mapId, art).find((m) => m.variant === variant);
    if (!f) throw new NotFoundError(`carte ${mapId} (${variant})`);
    return f;
  }

  /** Carte prête à dessiner (images en URL de l'API) et objets modifiables. */
  async mapView(packId: string, mapId: string, variant: string) {
    const pack = await this.content.getPack(packId);
    const f = this.mapFile(packId, pack, mapId, variant, await this.artPacks());
    const tmj = await this.read<TiledMap>(f.file);
    for (const t of tmj.tilesets) {
      if (t.image) t.image = this.fileUrl(f.file, t.image);
      for (const tile of t.tiles ?? []) if (tile.image) tile.image = this.fileUrl(f.file, tile.image);
    }
    return { map: tmj, objects: editableObjects(tmj), file: path.relative(this.root, f.file).split(path.sep).join('/') };
  }

  /** Vérifie la cohérence contenu ↔ carte et les zones citées par les quêtes. */
  private mapIssues(pack: ContentPack, mapId: string, tmj: TiledMap, before: TiledMap, file: string): string[] {
    const issues = mapContentIssues(pack, mapId, tmj, path.relative(this.root, file));
    const zones = new Set((roleLayer(tmj, 'zone')?.objects ?? []).map((o) => o.name));
    const used = zonesInUse(pack);
    for (const o of roleLayer(before, 'zone')?.objects ?? []) if (used.has(o.name) && !zones.has(o.name)) issues.push(`zone « ${o.name} » utilisée par une quête : la garder`);
    return issues;
  }

  /** Applique les retouches de l'éditeur de carte à une variante, après vérification. */
  async saveMapObjects(packId: string, mapId: string, variant: string, edits: MapEdit[]) {
    const pack = await this.content.getPack(packId);
    const f = this.mapFile(packId, pack, mapId, variant, await this.artPacks());
    const before = await this.read<TiledMap>(f.file);
    const tmj = structuredClone(before);
    try {
      applyMapEdits(tmj, edits);
    } catch (e) {
      throw new ContentValidationError([(e as Error).message]);
    }
    const issues = this.mapIssues(pack, mapId, tmj, before, f.file);
    if (issues.length) throw new ContentValidationError(issues);
    await this.write(f.file, tmj);
    return { objects: editableObjects(tmj), packVersion: (await this.bumpPack(packId, 'patch')).version };
  }

  /* -------------------------- objets interactifs -------------------------- */

  private async writeInteractables(packId: string, list: Interactable[]) {
    const dir = this.packDir(packId);
    const manifest = packManifestSchema.parse(await this.read(path.join(dir, 'pack.json')));
    if (!manifest.interactables) {
      manifest.interactables = 'interactables.json';
      await this.write(path.join(dir, 'pack.json'), manifest);
    }
    await this.write(path.join(dir, manifest.interactables), list);
  }

  /**
   * Crée ou modifie un objet interactif. Sur chaque variante de sa carte, un rectangle du calque
   * `Interactions` est posé s'il manque : au point cliqué (`place`) pour la variante affichée, sinon
   * près du départ de l'élève (ou du premier point de la carte), à ajuster ensuite à la souris.
   */
  async saveInteractable(packId: string, input: unknown, place?: { variant: string; x: number; y: number }) {
    const parsed = interactableSchema.safeParse(input);
    if (!parsed.success) throw new ContentValidationError(issuesOf(parsed.error));
    const it = parsed.data;
    const pack = await this.content.getPack(packId);
    const art = await this.artPacks();
    const old = pack.interactables.find((i) => i.id === it.id);
    const list = old ? pack.interactables.map((i) => (i.id === it.id ? it : i)) : [...pack.interactables, it];
    const next: ContentPack = { ...pack, interactables: list };
    this.check(next, art);

    // Cartes concernées : la nouvelle (rectangles à poser) et l'ancienne si l'objet a changé de carte.
    const touched = new Map<string, { mapId: string; file: MapFile; before: TiledMap; tmj: TiledMap }>();
    const load = async (mapId: string) => {
      for (const file of this.mapFiles(packId, pack, mapId, art)) {
        const before = await this.read<TiledMap>(file.file);
        touched.set(file.file, { mapId, file, before, tmj: structuredClone(before) });
      }
    };
    await load(it.map);
    if (old && old.map !== it.map) await load(old.map);
    for (const t of touched.values()) {
      const rects = interactionRects(t.tmj);
      if (t.mapId !== it.map) {
        if (rects.has(it.id)) applyMapEdits(t.tmj, [{ role: 'interaction', name: it.id, remove: true }]);
        continue;
      }
      if (rects.has(it.id)) continue;
      if (!roleLayer(t.tmj, 'interaction')) throw new ContentValidationError([`${path.relative(this.root, t.file.file)} : calque Interactions absent`]);
      let at = place && place.variant === t.file.variant ? { x: place.x, y: place.y } : null;
      if (!at) {
        const ref = spawnPoints(t.tmj).find((o) => o.name === pack.manifest.start.spawn) ?? spawnPoints(t.tmj)[0];
        const start = ref ? besidePoint(t.tmj, ref, 'right') : { x: (t.tmj.width * t.tmj.tilewidth) / 2, y: (t.tmj.height * t.tmj.tileheight) / 2 };
        const props = t.file.art ? art.get(t.file.art) : null;
        const obstacles = mapObstacles(t.tmj, (id) => {
          const a = props ? resolveArtAsset(art, props.id, id)?.asset : null;
          return a?.category === 'prop' && a.collision ? a.collision : null;
        });
        at = findFreeSpot(t.tmj, obstacles, start.x, start.y) ?? start;
      }
      const r = defaultInteractionRect(t.tmj, at.x, at.y, it.kind);
      const W = t.tmj.width * t.tmj.tilewidth;
      const H = t.tmj.height * t.tmj.tileheight;
      applyMapEdits(t.tmj, [{ role: 'interaction', name: it.id, x: Math.min(Math.max(0, r.x), W - r.w), y: Math.min(Math.max(0, r.y), H - r.h), w: r.w, h: r.h }]);
    }
    const issues = [...touched.values()].flatMap((t) => this.mapIssues(next, t.mapId, t.tmj, t.before, t.file.file));
    if (issues.length) throw new ContentValidationError(issues);

    await this.writeInteractables(packId, list);
    for (const t of touched.values()) if (JSON.stringify(t.tmj) !== JSON.stringify(t.before)) await this.write(t.file.file, t.tmj);
    return { interactable: it, created: !old, packVersion: (await this.bumpPack(packId, old ? 'patch' : 'minor')).version };
  }

  /** Supprime un objet interactif et ses rectangles (refusé si un interrupteur l'ouvre encore). */
  async deleteInteractable(packId: string, id: string) {
    const pack = await this.content.getPack(packId);
    const it = pack.interactables.find((i) => i.id === id);
    if (!it) throw new NotFoundError(`interactable/${id}`);
    const list = pack.interactables.filter((i) => i.id !== id);
    const art = await this.artPacks();
    this.check({ ...pack, interactables: list }, art);
    await this.writeInteractables(packId, list);
    for (const f of this.mapFiles(packId, pack, it.map, art)) {
      const tmj = await this.read<TiledMap>(f.file);
      if (interactionRects(tmj).has(id)) {
        applyMapEdits(tmj, [{ role: 'interaction', name: id, remove: true }]);
        await this.write(f.file, tmj);
      }
    }
    return { packVersion: (await this.bumpPack(packId, 'minor')).version };
  }

  /* ------------------------------- quêtes ------------------------------- */

  async saveQuest(packId: string, input: unknown) {
    const parsed = questSchema.safeParse(input);
    if (!parsed.success) throw new ContentValidationError(issuesOf(parsed.error));
    const pack = await this.content.getPack(packId);
    const current = pack.quests[parsed.data.id];
    const quest: Quest = { ...parsed.data, version: current ? bumpVersion(current.version) : '1.0.0' };
    this.check({ ...pack, quests: { ...pack.quests, [quest.id]: quest } }, await this.artPacks());
    const dir = this.packDir(packId);
    const manifest = packManifestSchema.parse(await this.read(path.join(dir, 'pack.json')));
    let rel = manifest.quests.find((f) => path.basename(f, '.json') === quest.id);
    if (!rel) {
      rel = `quests/${quest.id}.json`;
      manifest.quests = [...manifest.quests, rel];
      await this.write(path.join(dir, 'pack.json'), manifest);
    }
    await this.write(path.join(dir, rel), quest);
    return { quest, created: !current, packVersion: (await this.bumpPack(packId, current ? 'patch' : 'minor')).version };
  }

  /** Réordonne les quêtes (ordre de progression). La liste doit contenir exactement les quêtes du pack. */
  async reorderQuests(packId: string, order: string[]) {
    const dir = this.packDir(packId);
    const manifest = packManifestSchema.parse(await this.read(path.join(dir, 'pack.json')));
    const byId = new Map(manifest.quests.map((f) => [path.basename(f, '.json'), f]));
    if (order.length !== byId.size || !order.every((id) => byId.has(id)) || new Set(order).size !== order.length)
      throw new ContentValidationError(['ordre des quêtes : chaque quête du pack doit apparaître une seule fois']);
    manifest.quests = order.map((id) => byId.get(id)!);
    await this.write(path.join(dir, 'pack.json'), manifest);
    return { packVersion: (await this.bumpPack(packId, 'patch')).version };
  }

  /** Supprime une quête (refusé si c'est la quête principale ou si un dialogue la cite encore). */
  async deleteQuest(packId: string, questId: string) {
    const pack = await this.content.getPack(packId);
    if (!pack.quests[questId]) throw new NotFoundError(`quest/${questId}`);
    if (pack.manifest.mainQuest === questId) throw new ContentValidationError([`« ${questId} » est la quête principale du pack`]);
    const quests = { ...pack.quests };
    delete quests[questId];
    this.check({ ...pack, quests }, await this.artPacks());
    const dir = this.packDir(packId);
    const manifest = packManifestSchema.parse(await this.read(path.join(dir, 'pack.json')));
    const rel = manifest.quests.find((f) => path.basename(f, '.json') === questId)!;
    manifest.quests = manifest.quests.filter((f) => f !== rel);
    await this.write(path.join(dir, 'pack.json'), manifest);
    await rm(path.join(dir, rel), { force: true });
    return { packVersion: (await this.bumpPack(packId, 'minor')).version };
  }
}
