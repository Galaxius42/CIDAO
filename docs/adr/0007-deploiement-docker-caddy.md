# 0007 — Déploiement Docker Compose + Caddy

**Statut** : acceptée (2026-12)

## Décision
Un `Dockerfile` multi-étapes produit deux images : `server` (API Fastify, migrations Prisma au démarrage)
et `web` (Caddy servant le jeu sur `/`, le studio sur `/studio/`, le contenu sur `/content/` depuis le
même volume que le serveur, et proxy `/api`). `docker-compose.yml` ajoute PostgreSQL 16. Caddy fournit
le HTTPS automatique dès que `SITE_ADDRESS` est un nom de domaine.

## Conséquences
- Les modifications faites dans le studio sont visibles par le jeu sans rebuild (volume partagé).
- Pas d'orchestrateur, pas de CDN : dimensionné pour un établissement, pas pour une académie entière.
