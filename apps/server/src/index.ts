import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app';
import { MemoryRepository } from './repositories/memory';
import type { DataRepository } from './repositories/types';

const here = path.dirname(fileURLToPath(import.meta.url));
const contentDir = process.env.CONTENT_DIR ?? path.resolve(here, '../../../content');
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '127.0.0.1';

async function makeRepo(): Promise<DataRepository> {
  if (!process.env.DATABASE_URL) return new MemoryRepository();
  const { PrismaRepository } = await import('./repositories/prisma');
  return new PrismaRepository(process.env.DATABASE_URL);
}

const repo = await makeRepo();
const app = await buildApp({ contentDir, repo, logger: true, corsOrigins: process.env.CORS_ORIGINS?.split(',') });
await app.listen({ port, host });
app.log.info(`Contenu : ${contentDir} — stockage : ${repo.kind}`);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => void app.close().then(() => process.exit(0)));
}
