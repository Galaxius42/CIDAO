# ELEMENTA — plateforme RPG éducative de chimie

ELEMENTA est un RPG 2D en pixel art (vue de dessus) pour apprendre la chimie au collège et au lycée,
avec un **laboratoire de mini-jeux** et un **studio enseignant** qui permet de créer et de modifier le
contenu pédagogique sans programmer.

Cette première livraison est une *tranche verticale* jouable : menu principal, Académie des sciences
explorable (éclairage dynamique, particules, collisions), personnage animé, 3 PNJ, système de dialogues,
quête principale « L'Éveil de l'Atome », mini-jeu de construction d'atomes, seconde quête « Rien ne se perd »
avec la **balance des réactions** (équilibrage d'équations chimiques, 4e), XP et niveaux, sauvegarde de
démonstration, et un studio enseignant (tableau de bord sur données fictives, éditeur nodal de dialogues,
éditeurs des mini-jeux, création à partir de modèles).

| Jeu | Banc atomique | Studio enseignant |
| --- | --- | --- |
| ![Dialogue avec la Pr Ionis](docs/images/jeu-dialogue.png) | ![Banc atomique](docs/images/banc-atomique.png) | ![Éditeur nodal de dialogues](docs/images/studio-editeur.png) |

![Balance des réactions : la balance s'équilibre quand les atomes se conservent](docs/images/balance-reactions.png)

![Avant / après : relief (normal maps), halos et ambiance par zone](docs/images/graphismes-avant-apres.jpg)

Pour remplacer l'art généré par de l'art fait main : [`docs/art-kit.md`](docs/art-kit.md).

## Démarrage rapide

Prérequis : Node ≥ 22.12 et pnpm 10.28.0 (`corepack enable`).

```bash
pnpm install
```

```bash
pnpm dev
```

- Jeu : http://localhost:5173 (ajouter `?debug` pour l'API d'inspection `window.__ELEMENTA__`)
- Studio enseignant : http://localhost:5174
- API : http://localhost:3001/api/health

Sans base de données, le serveur stocke les sauvegardes et les classes fictives **en mémoire**.
Pour PostgreSQL, voir [docs/deployment.md](docs/deployment.md).

Commandes de vérification :

```bash
pnpm typecheck && pnpm test && pnpm content:validate
```

```bash
pnpm test:e2e
```

## Commandes de jeu

| Action | Touches |
| --- | --- |
| Se déplacer | ZQSD, WASD ou flèches |
| Parler / interagir | E, Espace ou Entrée |
| Choisir une réponse | 1–9 ou flèches + Entrée |
| Banc atomique | P / N / E ajoutent un proton / neutron / électron (Maj + touche pour retirer) |
| Menu pause, journal, sauvegarde | Échap |

Sur téléphone ou tablette, un joystick tactile, un bouton d'action (« Parler ») et un bouton menu
apparaissent automatiquement ; dialogues, menus et banc atomique se jouent au toucher.

## Organisation

```
apps/game      RPG + laboratoire (Phaser 4.3, React 19, Vite 8)
apps/studio    Studio enseignant (React 19, MUI 9, React Flow 13)
apps/server    API Fastify 5 (Prisma 7 / PostgreSQL 16, ou mémoire)
packages/core  Schémas zod du contenu + moteurs purs (quêtes, dialogues, XP, atome, sauvegarde)
content/       Contenu pédagogique versionné (JSON, cartes Tiled, tilesets) + modèles
tools/         Générateurs d'art pixel et de carte, validation du contenu
e2e/           Tests Playwright en vrai navigateur
docs/          Architecture, ADR, composants réutilisés, limites, déploiement
legacy/        Ancien site présent dans le dépôt avant ELEMENTA (conservé, hors périmètre)
```

## Documentation

- [Architecture](docs/architecture.md)
- [Créer du contenu](docs/content.md)
- [Composants open source étudiés et réutilisés](docs/reused-components.md)
- [Décisions d'architecture (ADR)](docs/adr/)
- [Déploiement Docker + Caddy](docs/deployment.md)
- [Limites connues et suite](docs/limits.md)
- [CLAUDE.md](CLAUDE.md) — règles permanentes pour les contributeur·rices et les agents

Toutes les données d'élèves de ce dépôt sont **fictives**. Tout l'art est **original**, généré par
`tools/art` ; ELEMENTA s'inspire de la qualité de jeux comme Eastward, CrossCode ou Sea of Stars sans
reprendre leurs ressources ni leurs univers.
