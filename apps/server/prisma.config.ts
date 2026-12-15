import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  datasource: {
    // `prisma generate` n'a pas besoin de base : valeur factice si DATABASE_URL est absente.
    url: process.env.DATABASE_URL ?? 'postgresql://elementa:elementa@localhost:5432/elementa',
  },
});
