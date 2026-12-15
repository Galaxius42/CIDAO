import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { ContentValidationError, parseSave, idSchema } from '@elementa/core';
import { z } from 'zod';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ContentStore, NotFoundError } from './content-store';
import { WorldStore } from './world-store';
import type { DataRepository } from './repositories/types';
import { registerLive } from './live-hub';

export interface AppOptions {
  contentDir: string;
  repo: DataRepository;
  logger?: boolean;
  corsOrigins?: string[];
}

export async function buildApp({ contentDir, repo, logger = false, corsOrigins }: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger, bodyLimit: 2 * 1024 * 1024 });
  await app.register(cors, { origin: corsOrigins ?? true });
  const content = new ContentStore(contentDir);
  const world = new WorldStore(content, contentDir);

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ContentValidationError) return reply.status(422).send({ error: 'validation', issues: err.issues });
    if (err instanceof z.ZodError) return reply.status(400).send({ error: 'bad-request', issues: err.issues.map((i) => i.message) });
    if (err instanceof NotFoundError) return reply.status(404).send({ error: 'not-found', message: err.message });
    app.log.error(err);
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    return reply.status(status).send({ error: 'internal', message: status < 500 ? (err as Error).message : 'Erreur interne' });
  });

  app.get('/api/health', async () => ({ ok: true, storage: repo.kind, version: '0.1.0' }));

  /* ------------------------------ contenu ------------------------------ */
  app.get('/api/packs', async () => content.listPacks());
  app.get<{ Params: { id: string } }>('/api/packs/:id', async (req) => content.getPack(idSchema.parse(req.params.id)));

  app.put<{ Params: { id: string; dialogueId: string } }>('/api/packs/:id/dialogues/:dialogueId', async (req) => {
    const body = req.body as { id?: string };
    if (body?.id !== req.params.dialogueId) throw new ContentValidationError(["L'identifiant du corps ne correspond pas à l'URL"]);
    return content.saveDialogue(idSchema.parse(req.params.id), body);
  });

  app.put<{ Params: { id: string; minigameId: string } }>('/api/packs/:id/minigames/:minigameId', async (req) => {
    const body = req.body as { id?: string };
    if (body?.id !== req.params.minigameId) throw new ContentValidationError(["L'identifiant du corps ne correspond pas à l'URL"]);
    return content.saveMinigame(idSchema.parse(req.params.id), body);
  });

  /* ------------------------- monde : PNJ et quêtes ------------------------- */
  const placementSchema = z.object({ near: z.string().min(1), side: z.enum(['left', 'right', 'above', 'below']) });
  app.get<{ Params: { id: string } }>('/api/packs/:id/world', async (req) => world.info(idSchema.parse(req.params.id)));

  app.put<{ Params: { id: string; npcId: string } }>('/api/packs/:id/npcs/:npcId', async (req) => {
    const body = z.object({ npc: z.object({ id: z.string() }).passthrough(), placement: placementSchema.optional() }).parse(req.body);
    if (body.npc.id !== req.params.npcId) throw new ContentValidationError(["L'identifiant du corps ne correspond pas à l'URL"]);
    return world.saveNpc(idSchema.parse(req.params.id), body.npc, body.placement);
  });
  app.delete<{ Params: { id: string; npcId: string } }>('/api/packs/:id/npcs/:npcId', async (req) =>
    world.deleteNpc(idSchema.parse(req.params.id), idSchema.parse(req.params.npcId)),
  );

  app.put<{ Params: { id: string; questId: string } }>('/api/packs/:id/quests/:questId', async (req) => {
    const body = req.body as { id?: string };
    if (body?.id !== req.params.questId) throw new ContentValidationError(["L'identifiant du corps ne correspond pas à l'URL"]);
    return world.saveQuest(idSchema.parse(req.params.id), body);
  });
  app.delete<{ Params: { id: string; questId: string } }>('/api/packs/:id/quests/:questId', async (req) =>
    world.deleteQuest(idSchema.parse(req.params.id), idSchema.parse(req.params.questId)),
  );
  app.put<{ Params: { id: string } }>('/api/packs/:id/quest-order', async (req) =>
    world.reorderQuests(idSchema.parse(req.params.id), z.object({ order: z.array(idSchema) }).parse(req.body).order),
  );

  /* ------------------- cartes : placement et objets interactifs ------------------- */
  type MapParams = { id: string; mapId: string; variant: string };
  app.get<{ Params: { id: string } }>('/api/packs/:id/maps', async (req) => world.maps(idSchema.parse(req.params.id)));
  app.get<{ Params: MapParams }>('/api/packs/:id/maps/:mapId/:variant', async (req) =>
    world.mapView(idSchema.parse(req.params.id), idSchema.parse(req.params.mapId), idSchema.parse(req.params.variant)),
  );
  const editSchema = z.object({
    role: z.enum(['spawn', 'zone', 'light', 'interaction']),
    name: z.string().min(1).max(64),
    x: z.number().finite().optional(),
    y: z.number().finite().optional(),
    w: z.number().finite().optional(),
    h: z.number().finite().optional(),
    props: z.record(z.string(), z.union([z.string().max(200), z.number().finite(), z.boolean()])).optional(),
    remove: z.boolean().optional(),
  });
  app.put<{ Params: MapParams }>('/api/packs/:id/maps/:mapId/:variant', async (req) =>
    world.saveMapObjects(
      idSchema.parse(req.params.id),
      idSchema.parse(req.params.mapId),
      idSchema.parse(req.params.variant),
      z.object({ edits: z.array(editSchema).max(500) }).parse(req.body).edits,
    ),
  );
  app.put<{ Params: { id: string; objId: string } }>('/api/packs/:id/interactables/:objId', async (req) => {
    const body = z
      .object({ interactable: z.object({ id: z.string() }).passthrough(), place: z.object({ variant: idSchema, x: z.number().finite(), y: z.number().finite() }).optional() })
      .parse(req.body);
    if (body.interactable.id !== req.params.objId) throw new ContentValidationError(["L'identifiant du corps ne correspond pas à l'URL"]);
    return world.saveInteractable(idSchema.parse(req.params.id), body.interactable, body.place);
  });
  app.delete<{ Params: { id: string; objId: string } }>('/api/packs/:id/interactables/:objId', async (req) =>
    world.deleteInteractable(idSchema.parse(req.params.id), idSchema.parse(req.params.objId)),
  );
  /** Images du contenu (tilesets, objets) citées par les cartes, en lecture seule. */
  const contentRoot = path.resolve(contentDir);
  app.get<{ Params: { '*': string } }>('/api/files/*', async (req, reply) => {
    const file = path.resolve(contentRoot, req.params['*']);
    if (!file.startsWith(contentRoot + path.sep) || !file.endsWith('.png')) return reply.status(404).send({ error: 'not-found' });
    const data = await readFile(file).catch(() => null);
    if (!data) return reply.status(404).send({ error: 'not-found' });
    return reply.type('image/png').header('cache-control', 'no-cache').send(data);
  });

  /** Import d'une apparence (feuille + portrait PNG en base64) : écrit les fichiers et les deux registres. */
  const appearanceBody = z.object({
    id: idSchema,
    name: z.string().max(80),
    authors: z.array(z.string().max(120)).max(40).default([]),
    license: z.string(),
    url: z.string().url().optional().or(z.literal('')),
    sheet: z.string().min(1),
    portrait: z.string().optional(),
  });
  app.post('/api/art/appearances', { bodyLimit: 16 * 1024 * 1024 }, async (req, reply) =>
    reply.status(201).send(await world.importAppearance(appearanceBody.parse(req.body))),
  );

  /** Images des packs d'art (aperçus du studio), en lecture seule. */
  const artRoot = path.resolve(contentDir, 'art');
  app.get<{ Params: { pack: string; '*': string } }>('/api/art/:pack/*', async (req, reply) => {
    const file = path.resolve(artRoot, idSchema.parse(req.params.pack), req.params['*']);
    if (!file.startsWith(artRoot + path.sep) || !file.endsWith('.png')) return reply.status(404).send({ error: 'not-found' });
    const data = await readFile(file).catch(() => null);
    if (!data) return reply.status(404).send({ error: 'not-found' });
    return reply.type('image/png').header('cache-control', 'no-cache').send(data);
  });

  app.get('/api/templates', async () => content.listTemplates());

  const fromTemplate = z.object({ templateId: idSchema, newId: idSchema, values: z.record(z.string(), z.string()).default({}) });
  app.post<{ Params: { id: string } }>('/api/packs/:id/from-template', async (req, reply) => {
    const { templateId, newId, values } = fromTemplate.parse(req.body);
    const created = await content.createFromTemplate(idSchema.parse(req.params.id), templateId, newId, values);
    return reply.status(201).send(created);
  });

  /* ---------------------------- sauvegardes ---------------------------- */
  app.get<{ Params: { slot: string } }>('/api/saves/:slot', async (req, reply) => {
    const save = await repo.getSave(idSchema.parse(req.params.slot));
    return save ?? reply.status(404).send({ error: 'not-found' });
  });

  app.put<{ Params: { slot: string } }>('/api/saves/:slot', async (req) => {
    const save = parseSave(req.body);
    if (!save) throw new ContentValidationError(['Sauvegarde invalide']);
    await repo.putSave(idSchema.parse(req.params.slot), save);
    return { ok: true, savedAt: save.savedAt };
  });

  /* ------------------------ espace enseignant ------------------------ */
  app.get('/api/teacher/classes', async () => repo.listClasses());
  app.get<{ Params: { id: string } }>('/api/teacher/classes/:id', async (req, reply) => {
    const c = await repo.getClass(idSchema.parse(req.params.id));
    return c ?? reply.status(404).send({ error: 'not-found' });
  });

  /* ----------------------- classe en direct (multi) ----------------------- */
  await registerLive(app, content);

  app.addHook('onClose', async () => repo.close());
  return app;
}
