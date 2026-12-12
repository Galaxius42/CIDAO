# 0005 — Fastify 5 + Prisma 7, repli en mémoire

**Statut** : acceptée (2026-12)

## Décision
- Fastify 5 (schémas, `inject` pour les tests).
- Prisma 7.10.1 (générateur `prisma-client`, sortie dans `src/generated/prisma`, adaptateur
  `@prisma/adapter-pg`). La « latest » de Prisma était une 8.0.0-rc : refusée (pas de `rc` sans ADR).
- Interface `Repository` avec une implémentation mémoire (données fictives déterministes) utilisée quand
  `DATABASE_URL` est absente : le projet démarre sans PostgreSQL.

## Conséquences
- Développement et tests e2e sans base ; vérifié aussi contre PostgreSQL 16 (migration, seed, API).
- Le serveur est exécuté avec `tsx` (pas d'étape de transpilation) — simple, un peu plus lent au démarrage.
