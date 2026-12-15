/**
 * Accès au contenu pédagogique sur disque (`content/`).
 * Toute écriture est validée (schémas zod + références croisées) AVANT d'être
 * écrite ; la version (semver) de l'élément et du pack est incrémentée.
 * Les fichiers restant du JSON lisible, l'historique complet est porté par git.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import {
  ContentValidationError,
  crossReferenceIssues,
  dialogueSchema,
  idSchema,
  loadPack,
  minigameSchema,
  packManifestSchema,
  type ContentPack,
  type Dialogue,
  type MinigameConfig,
} from '@elementa/core';

export const templateSchema = z.object({
  id: idSchema,
  kind: z.enum(['dialogue', 'minigame']),
  title: z.string(),
  description: z.string(),
  /** Champs que l'enseignant renseigne ; `{{clé}}` est remplacé dans `data`. */
  fields: z.array(z.object({ key: z.string(), label: z.string(), default: z.string() })).default([]),
  data: z.unknown(),
});
export type Template = z.infer<typeof templateSchema>;

export class NotFoundError extends Error {}

export function bumpVersion(v: string, part: 'patch' | 'minor' = 'patch'): string {
  const [maj = 0, min = 0, pat = 0] = v.split('.').map(Number);
  return part === 'minor' ? `${maj}.${min + 1}.0` : `${maj}.${min}.${pat + 1}`;
}

export class ContentStore {
  constructor(readonly root: string) {}

  private packDir(id: string) {
    idSchema.parse(id); // empêche toute traversée de chemin
    return path.join(this.root, 'packs', id);
  }

  private async readJson(file: string): Promise<unknown> {
    try {
      return JSON.parse(await readFile(file, 'utf8'));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw new NotFoundError(path.basename(file));
      throw e;
    }
  }

  private async writeJson(file: string, data: unknown) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
  }

  async listPacks() {
    const dirs = await readdir(path.join(this.root, 'packs'), { withFileTypes: true });
    const packs = [];
    for (const d of dirs.filter((x) => x.isDirectory())) {
      const m = packManifestSchema.safeParse(await this.readJson(path.join(this.root, 'packs', d.name, 'pack.json')).catch(() => null));
      if (m.success) packs.push(m.data);
    }
    return packs;
  }

  async getPack(id: string): Promise<ContentPack> {
    const dir = this.packDir(id);
    return loadPack((rel) => this.readJson(path.join(dir, rel)));
  }

  /** Trouve le fichier d'un élément (dialogue / mini-jeu) d'après son identifiant. */
  private async locate(packId: string, kind: 'dialogues' | 'minigames', id: string) {
    const pack = await this.getPack(packId);
    for (const rel of pack.manifest[kind]) {
      const json = (await this.readJson(path.join(this.packDir(packId), rel))) as { id?: string };
      if (json.id === id) return { pack, rel };
    }
    throw new NotFoundError(`${kind}/${id}`);
  }

  async saveDialogue(packId: string, input: unknown): Promise<Dialogue> {
    const parsed = dialogueSchema.safeParse(input);
    if (!parsed.success) throw new ContentValidationError(parsed.error.issues.map((i) => `${i.path.join('.')} : ${i.message}`));
    const { pack, rel } = await this.locate(packId, 'dialogues', parsed.data.id);
    const current = pack.dialogues[parsed.data.id]!;
    const next: Dialogue = { ...parsed.data, version: bumpVersion(current.version) };
    const issues = crossReferenceIssues({ ...pack, dialogues: { ...pack.dialogues, [next.id]: next } });
    if (issues.length) throw new ContentValidationError(issues);
    await this.writeJson(path.join(this.packDir(packId), rel), next);
    await this.bumpPack(packId);
    return next;
  }

  async saveMinigame(packId: string, input: unknown): Promise<MinigameConfig> {
    const parsed = minigameSchema.safeParse(input);
    if (!parsed.success) throw new ContentValidationError(parsed.error.issues.map((i) => `${i.path.join('.')} : ${i.message}`));
    const { pack, rel } = await this.locate(packId, 'minigames', parsed.data.id);
    const next = { ...parsed.data, version: bumpVersion(pack.minigames[parsed.data.id]!.version) };
    const issues = crossReferenceIssues({ ...pack, minigames: { ...pack.minigames, [next.id]: next } });
    if (issues.length) throw new ContentValidationError(issues);
    await this.writeJson(path.join(this.packDir(packId), rel), next);
    await this.bumpPack(packId);
    return next;
  }

  private async bumpPack(packId: string, part: 'patch' | 'minor' = 'patch') {
    const file = path.join(this.packDir(packId), 'pack.json');
    const manifest = packManifestSchema.parse(await this.readJson(file));
    manifest.version = bumpVersion(manifest.version, part);
    await this.writeJson(file, manifest);
    return manifest;
  }

  async listTemplates(): Promise<Template[]> {
    const dir = path.join(this.root, 'templates');
    const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
    return Promise.all(files.map(async (f) => templateSchema.parse(await this.readJson(path.join(dir, f)))));
  }

  /** Crée un nouvel élément de contenu à partir d'un modèle, sans programmation. */
  async createFromTemplate(packId: string, templateId: string, newId: string, values: Record<string, string>) {
    idSchema.parse(newId);
    const template = (await this.listTemplates()).find((t) => t.id === templateId);
    if (!template) throw new NotFoundError(`template/${templateId}`);
    const fill = (s: string) =>
      template.fields.reduce((acc, f) => acc.replaceAll(`{{${f.key}}}`, (values[f.key] ?? f.default).replaceAll('"', '\\"')), s);
    const data = JSON.parse(fill(JSON.stringify(template.data).replaceAll('{{id}}', newId))) as Record<string, unknown>;
    data.id = newId;
    data.version = '1.0.0';

    const pack = await this.getPack(packId);
    const kind = template.kind === 'dialogue' ? 'dialogues' : 'minigames';
    if (newId in pack[kind]) throw new ContentValidationError([`« ${newId} » existe déjà dans ${kind}`]);
    const schema = template.kind === 'dialogue' ? dialogueSchema : minigameSchema;
    const parsed = schema.safeParse(data);
    if (!parsed.success) throw new ContentValidationError(parsed.error.issues.map((i) => `${i.path.join('.')} : ${i.message}`));

    const rel = `${kind}/${newId}.json`;
    await this.writeJson(path.join(this.packDir(packId), rel), parsed.data);
    const file = path.join(this.packDir(packId), 'pack.json');
    const manifest = packManifestSchema.parse(await this.readJson(file));
    manifest[kind] = [...manifest[kind], rel];
    manifest.version = bumpVersion(manifest.version, 'minor');
    await this.writeJson(file, manifest);
    return { kind: template.kind, item: parsed.data, packVersion: manifest.version };
  }
}
