# CLAUDE.md — Règles permanentes du projet ELEMENTA

ELEMENTA est une plateforme RPG 2D éducative pour l'enseignement de la chimie (collège et lycée,
programmes français). Ce fichier fixe les règles que tout contributeur — humain ou agent — doit suivre.

## 1. Carte du dépôt

```
apps/game      RPG joueur + laboratoire (Phaser 4.3 + React 19 + Vite 8)
apps/studio    Studio enseignant (React 19 + MUI 9 + React Flow 13)
apps/server    API (Fastify 5 + Prisma 7 / PostgreSQL 16, ou mémoire en démo)
packages/core  Schémas zod du contenu + moteurs purs (quêtes, dialogues, XP, atome, sauvegarde)
content/       CONTENU PÉDAGOGIQUE versionné (JSON + cartes Tiled .tmj + tilesets PNG)
tools/         Générateurs d'art pixel (PNG) et de carte Tiled ; validation du contenu
e2e/           Tests Playwright (vrai navigateur, WebGL)
docs/          Architecture, décisions (ADR), composants réutilisés, limites
legacy/        Ancien site « guide-touristique » conservé tel quel (hors périmètre)
.claude/skills Skills officielles Phaser (phaserjs/skills, tag v4.3.0 = version de Phaser utilisée)
```

## 2. Règles d'architecture (non négociables)

1. **Le contenu n'est jamais dans le code.** Quêtes, dialogues, PNJ, récompenses, mini-jeux et cartes
   vivent dans `content/packs/<pack>/`. Le moteur ne contient aucun texte pédagogique en dur.
2. **`packages/core` est la source de vérité** des formats (schémas zod) et des règles de jeu.
   Il ne dépend ni de Phaser, ni de React, ni de Node. Toute règle métier y est testée (Vitest).
3. **Un seul moteur de jeu : Phaser 4.** Ne pas ajouter RPG-JS, Pixi, Kaboom, etc. sans ADR.
4. **Pont React ↔ Phaser = `apps/game/src/state/store.ts`** (+ `EventBus` du template officiel).
   Les scènes Phaser rendent et lisent le store ; l'UI (HUD, dialogues, panneau du banc) est en React.
5. **Le serveur valide toute écriture** de contenu avec les schémas de `core` + références croisées,
   puis incrémente la version semver (élément et pack). L'historique fin est porté par git.
6. **Cartes au format Tiled (.tmj)**, tilesets embarqués, calques `Ground`, `Shade`, `Walls`,
   `Decor`, `Above` + calques d'objets `Spawns`, `Lights`, `Zones`, `Interactions` (rectangles nommés comme les
   objets de `interactables.json`). Collision = propriété `collides`.
7. **Art = packs d'art** (`content/art/<pack>/artpack.json`, schéma dans `core/src/art.ts`) : le contenu
   désigne un identifiant graphique, le pack actif le résout (repli `lpc` → `classic`). Les packs
   commerciaux vont dans `content/art/vendor-*` via `pnpm assets:import` et ne sont **jamais** commités.
8. **Données personnelles** : uniquement des données fictives dans ce dépôt. Aucune donnée réelle d'élève.

## 3. Phaser 4 — utiliser les Skills

Avant tout code Phaser, lire `.claude/skills/phaser4-core/SKILL.md`, puis la skill du sujet
(`tilemaps`, `lighting`, `particles`, `physics-arcade`, `cameras`, `scenes`…). Rappels critiques :

- Pas de `preFX`/`postFX`/`setPipeline` (v3) : filtres via `enableFilters()`, lumières via
  `this.lights.enable()` + `obj.setLighting(true)`. Garder un repli Canvas (`renderer.type`).
- Constantes d'événements (`Phaser.Input.Events.POINTER_DOWN`), pas de chaînes.
- Retirer sur `SHUTDOWN` tout listener posé sur `this.scale`, `this.registry`, le store, etc.
- Pixel art : `pixelArt: true`, zoom caméra entier (`integerZoom`), `startFollow(target, true, …)`.
- Si Phaser est mis à jour, mettre à jour les skills au **même tag** (`npx skills add https://phaser.io/skills/vX.Y.Z`
  ou copier `node_modules/phaser/skills`), et vérifier `metadata.phaser-version`.

## 4. Versions

Toutes les dépendances sont **épinglées** (versions exactes, `.npmrc: save-exact=true`, `pnpm-lock.yaml`).
Gestionnaire : `pnpm@10.28.0`. Node ≥ 22.12. Ne jamais passer à une version `rc`/`beta` (ex. Prisma 8 rc)
sans ADR. Toute montée de version majeure = ADR dans `docs/adr/`.

## 5. Commandes

```bash
pnpm install
pnpm dev                 # serveur :3001, jeu :5173, studio :5174
pnpm test                # tests unitaires (core, server)
pnpm typecheck
pnpm test:e2e            # Playwright : lance ses propres serveurs (ports 3101/5183/5184, copie du contenu)
pnpm content:validate    # valide tous les packs de content/
pnpm art:generate        # régénère tileset + sprites + normal maps (_n) + kit artiste (docs/art-kit)
pnpm map:generate        # régénère la carte de départ de l'académie (.tmj)
pnpm art:lpc             # recompose les ressources LPC (personnages ULPC, décors LPC Revised)
pnpm map:benchmark       # régénère la carte de l'Art Benchmark (content/art/lpc/maps)
pnpm assets:import       # importe un pack graphique déposé dans assets-inbox/ (voir docs/asset-pipeline.md)
```

Base de données (facultative ; sans `DATABASE_URL`, le serveur utilise un stockage mémoire) :

```bash
export DATABASE_URL=postgresql://elementa:elementa@localhost:5432/elementa
pnpm --filter @elementa/server prisma:migrate && pnpm --filter @elementa/server db:seed
```

## 6. Définition de « terminé »

Une fonctionnalité n'est **pas** terminée parce qu'elle compile. Elle l'est quand :

1. `pnpm typecheck` et `pnpm test` passent ;
2. elle est **vérifiée dans un vrai navigateur** (Playwright, `pnpm test:e2e`), captures relues ;
3. le contenu reste valide (`pnpm content:validate`) ;
4. la documentation est à jour (`docs/`, ADR si décision structurante, limites connues).

## 7. Conventions

- TypeScript strict partout. Pas de `any` implicite. Identifiants de contenu en kebab-case.
- Textes destinés aux élèves : français, inclusif (point médian accepté), vocabulaire des programmes.
- Les tests e2e pilotent le jeu au clavier ; l'API `window.__ELEMENTA__` (dev ou `?debug`) sert
  uniquement à inspecter l'état et à téléporter le joueur pour raccourcir les trajets.
- Art : ressources **d'artistes** sous licence vérifiée (LPC, packs achetés), déclarées avec leurs
  crédits dans le pack d'art (`docs/assets-licenses.md`). La génération procédurale est réservée au
  placement, aux ombres, particules, lumières et au traitement d'images existantes — jamais aux
  personnages, au mobilier ou au décor. Ne jamais copier de ressources d'Eastward, CrossCode, Sea of
  Stars ou autre jeu. Ne pas compenser un art faible par des shaders, du glow ou des particules.
- UI : thème v2 (`ui/theme-v2.css`, `docs/art-direction.md`) avec les nouveaux packs ; police Inter
  lisible pour les textes pédagogiques.
- Commits en français, petits et thématiques.

## 8. Compte rendu de fin de mise à jour (demande du porteur du projet)

À chaque mise à jour livrée, le message final **doit** se terminer par les commandes exactes pour
récupérer et lancer le jeu sur le poste du porteur (Windows, PowerShell) : `git fetch`, `git switch`
sur la bonne branche, `git pull`, `pnpm install` si les dépendances ont changé, `pnpm dev`, et les
adresses à ouvrir (jeu, studio), avec les options utiles (ex. `?art=lpc`).

**Branches** : ne jamais changer de branche de travail sans le dire. Si le travail est sur une nouvelle
branche, **demander** au porteur s'il faut l'unifier (fusionner) avec la branche habituelle avant de le
faire, et donner les commandes correspondant à son choix.
