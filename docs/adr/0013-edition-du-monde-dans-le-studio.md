# 0013 — Édition du monde dans le studio : personnages, quêtes et placement sur les cartes

**Statut** : acceptée (2026-12)

## Contexte
Ajouter un personnage ou une quête demandait d'éditer à la main plusieurs fichiers JSON (`npcs.json`,
`pack.json`, la quête, le dialogue) **et** deux cartes Tiled (classique 16 px, LPC 32 px). Le professeur
doit pouvoir le faire depuis le studio, sans casser les références ni les cartes.

## Décision
- **Un service d'écriture du monde côté serveur** (`apps/server/src/world-store.ts`) : il écrit le PNJ, son
  dialogue (créé vide s'il manque), le manifeste et **les points d'apparition de toutes les cartes** de la
  carte de départ (celle du pack et celles des packs d'art), en une opération validée (schémas +
  références croisées) puis versionnée (mineure à la création ou suppression, correctif sinon).
- **Placement « à côté d'un repère »** : le professeur choisit un repère (point de départ, autre PNJ) et un
  côté ; `core/src/world.ts` cherche la place libre la plus proche (tuiles `collides`, rectangles
  `Collisions`, boîtes de collision du mobilier LPC, autres PNJ). Le placement à la souris viendra avec
  l'éditeur de carte.
- **Brancher une quête à un dialogue** (`core/src/authoring.ts`) : génère les nœuds proposition / départ /
  rappel / rapport / bravo et leurs points d'entrée ; l'opération est idempotente (régénérer remplace les
  nœuds générés, sans toucher aux nœuds écrits à la main).
- **Suppressions protégées** : un PNJ donneur ou cité par une quête, la quête principale ou une quête citée
  par un dialogue ne peuvent pas être supprimés (HTTP 422 avec la liste des problèmes).

## Conséquences
- Relancer `pnpm map:generate` ou `pnpm map:benchmark` régénère les cartes et **efface** les points placés
  depuis le studio : les générateurs restent des outils de développement.
- Les conditions combinées (`all`, `any`, `not`) restent éditables seulement en JSON.
