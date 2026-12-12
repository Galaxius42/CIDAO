import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { ContentValidationError, parseSave, idSchema } from '@elementa/core';
import { z } from 'zod';
import { ContentStore, NotFoundError } from './content-store';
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
