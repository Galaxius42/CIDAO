# syntax=docker/dockerfile:1.7
# ELEMENTA — image multi-étapes : build des fronts (jeu, studio) + image serveur.

FROM node:22.23.5-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
WORKDIR /app

FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
COPY apps/game/package.json apps/game/
COPY apps/studio/package.json apps/studio/
COPY apps/server/package.json apps/server/
COPY packages/core/package.json packages/core/
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
ARG VITE_STUDIO_URL=/studio/
ARG VITE_GAME_URL=/
ENV VITE_STUDIO_URL=$VITE_STUDIO_URL VITE_GAME_URL=$VITE_GAME_URL
RUN pnpm --filter @elementa/server prisma:generate \
 && pnpm --filter @elementa/game build \
 && pnpm --filter @elementa/studio build

# Fichiers statiques servis par Caddy
FROM caddy:2.10-alpine AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/game/dist /srv/game
COPY --from=build /app/apps/studio/dist /srv/studio

# API Fastify (exécutée avec tsx : pas d'étape de transpilation séparée)
FROM build AS server
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001 CONTENT_DIR=/app/content
EXPOSE 3001
CMD ["sh", "-c", "if [ -n \"$DATABASE_URL\" ]; then pnpm --filter @elementa/server prisma:migrate; fi && pnpm --filter @elementa/server start"]
