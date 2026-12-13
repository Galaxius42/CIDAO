/**
 * Édition du « monde » d'un pack depuis le studio : PNJ (avec placement sur toutes les cartes du
 * jeu, une par style graphique) et quêtes (création, modification, ordre, suppression).
 * Chaque écriture est validée (schémas + références croisées) avant d'être écrite.
 */
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  artPackSchema,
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
  type ArtPack,
  type ContentPack,
  type Dialogue,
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
}

/** Aperçu d'image : servie par l'API (packs d'art) ou par le jeu (feuilles historiques `assets/`). */
export interface Preview {
  origin: 'api' | 'game';
  src: string;
  frame?: { w: number; h: number };
}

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
    const out: MapFile[] = [{ file: path.join(this.packDir(packId), def.file), art: null }];
    for (const a of art.values()) if (a.maps[mapId]) out.push({ file: path.join(this.root, 'art', a.id, a.maps[mapId]!), art: a.id });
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
    return { spawns, sprites, zones: [...zones].map(([id, title]) => ({ id, title })) };
  }

  /** Vérifie le pack modifié en mémoire ; lève une erreur lisible sinon. */
  private check(pack: ContentPack, art: Map<string, ArtPack>) {
    const issues = crossReferenceIssues(pack);
    for (const npc of pack.npcs) if (art.has('classic') && !resolveArtAsset(art, 'classic', npc.sprite)) issues.push(`PNJ ${npc.id} › apparence « ${npc.sprite} » inconnue`);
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
