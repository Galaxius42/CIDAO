# ELEMENTA — plateforme RPG éducative de chimie

ELEMENTA est un RPG 2D en pixel art (vue de dessus) pour apprendre la chimie au collège et au lycée,
avec un **laboratoire de mini-jeux** et un **studio enseignant** qui permet de créer et de modifier le
contenu pédagogique sans programmer.

Cette première livraison est une *tranche verticale* jouable : menu principal, Académie des sciences
explorable (éclairage dynamique, particules, collisions), personnage animé, 3 PNJ, système de dialogues,
quête principale « L'Éveil de l'Atome », mini-jeu de construction d'atomes, seconde quête « Rien ne se perd »
avec la **balance des réactions** (équilibrage d'équations chimiques, 4e), troisième quête « Les ateliers
de Bécher » avec **quatre ateliers** (changements d'état, tableau périodique, tests d'ions, pH), XP et niveaux, sauvegarde de
démonstration, et un studio enseignant (tableau de bord sur données fictives, éditeur nodal de dialogues,
éditeurs des mini-jeux, création à partir de modèles).

| Jeu | Banc atomique | Studio enseignant |
| --- | --- | --- |
| ![Dialogue avec la Pr Ionis](docs/images/jeu-dialogue.png) | ![Banc atomique](docs/images/banc-atomique.png) | ![Éditeur nodal de dialogues](docs/images/studio-editeur.png) |

![Balance des réactions : la balance s'équilibre quand les atomes se conservent](docs/images/balance-reactions.png)

![Avant / après : relief (normal maps), halos et ambiance par zone](docs/images/graphismes-avant-apres.jpg)

Pour remplacer l'art généré par de l'art fait main : [`docs/art-kit.md`](docs/art-kit.md).
Pour créer un personnage importable depuis le studio (formats, poses, cadre des frames, gabarits) :
[`docs/personnages.md`](docs/personnages.md).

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

| Réaction (mode classe) | 1–9 (ou la barre de réactions) |

Sur téléphone ou tablette, un joystick tactile, un bouton d'action (« Parler ») et un bouton menu
apparaissent automatiquement ; dialogues, menus et banc atomique se jouent au toucher.

## Les ateliers de Bécher

Après « Rien ne se perd », la Pr Ionis confie la quête « Les ateliers de Bécher » : quatre mini-jeux,
à faire dans l'ordre auprès de Bécher au laboratoire (puis rejouables librement).

| Atelier | L'élève… | Notions (cycle 4) |
| --- | --- | --- |
| Thermostat des états | chauffe / refroidit un échantillon en observant ses particules, puis nomme le ou les changements d'état | états, températures de changement d'état, palier |
| Grand tableau | range un élément d'après son atome (couches occupées → ligne, électrons externes → colonne) | tableau périodique, familles |
| Flacons sans étiquette | verse des réactifs sur des échantillons, observe les précipités, conclut | tests de Cu²⁺, Fe²⁺, Fe³⁺, Zn²⁺, Cl⁻, SO₄²⁻ |
| Nuancier du pH | trempe le papier pH, lit la teinte, classe la solution, prévoit l'effet d'une dilution | acide / neutre / basique, dilution |

Chaque erreur est commentée (« À 0 °C, l'eau est en plein changement d'état… »). Tout le contenu
(substances, éléments, flacons, solutions, indices) se modifie dans le studio ; les ateliers peuvent
aussi être lancés comme **défis** en mode classe. Formats : [docs/content.md](docs/content.md#types-de-mini-jeux).

| États de la matière | Tableau périodique |
| --- | --- |
| ![Thermostat des états](docs/images/atelier-etats.png) | ![Grand tableau](docs/images/atelier-tableau.png) |
| **Tests d'ions** | **pH** |
| ![Flacons sans étiquette](docs/images/atelier-ions.png) | ![Nuancier du pH](docs/images/atelier-ph.png) |

## Mode Aventure : « Le mystère de la rivière d'Argent »

Premier chapitre de la campagne « L'équilibre brisé » (3e). Depuis l'académie, le **tableau des
missions** au fond du couloir mène à la rivière d'Argent : prélèvements, mesure du pH et test des ions
à la station de terrain, poudre de calcaire, exploration du complexe abandonné et **rencontre-énigme**
de la cuve instable (sans combat). Sac (**I**), journal (**J**), carnet scientifique (**C**) et tenues.
La Résonance est une **fiction** signalée comme telle. Conception : [docs/game-design.md](docs/game-design.md),
univers : [docs/lore.md](docs/lore.md), formats : [docs/content.md](docs/content.md#mode-aventure).
La rivière et le complexe existent en style LPC (style par défaut).

| | |
| --- | --- |
| ![Rivière d'Argent](docs/images/aventure/70-riviere-arrivee.png) | ![Station de terrain](docs/images/aventure/72-kit-terrain.png) |
| ![Rencontre : la cuve instable](docs/images/aventure/75-rencontre-cuve.png) | ![Carnet scientifique](docs/images/aventure/78-carnet.png) |

## Jouer en classe (multijoueur)

1. Dans le studio, menu **Classe en direct** : nommer la séance puis **Ouvrir la classe**. Un code à
   6 caractères s'affiche (et un lien d'invitation `…/?classe=CODE`).
2. Les élèves choisissent **Jouer avec ma classe** dans le jeu, saisissent le code et un pseudo
   (pas de nom de famille). Ils se voient dans l'académie et communiquent par **réactions**
   prédéfinies (« Salut ! », « J'ai besoin d'aide »…), jamais par messages libres.
3. L'enseignant·e voit qui est connecté, où, la dernière réaction de chacun·e, et lance un **défi**
   (un atome à construire, une équation à équilibrer) : résultats et nombre d'essais en direct.
   **Retirer** exclut un·e élève ; **Fermer la classe** termine la séance (les parties continuent en solo).

En salle informatique, lancer `pnpm dev:share` sur le poste enseignant : les élèves ouvrent
`http://<IP-du-poste>:5173` puis entrent le code. Choix techniques : [ADR 0009](docs/adr/0009-mode-classe-websocket.md).

![Deux élèves dans l'académie, réactions et défi en cours](docs/images/classe-eleve.png)
![Studio : classe en direct, résultats du défi](docs/images/studio-classe-en-direct.png)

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
- [Conception du jeu (GDD)](docs/game-design.md)
- [Bible de l'univers](docs/lore.md)
- [Créer du contenu](docs/content.md)
- [Composants open source étudiés et réutilisés](docs/reused-components.md)
- [Décisions d'architecture (ADR)](docs/adr/)
- [Déploiement Docker + Caddy](docs/deployment.md)
- [Limites connues et suite](docs/limits.md)
- [CLAUDE.md](CLAUDE.md) — règles permanentes pour les contributeur·rices et les agents

Toutes les données d'élèves de ce dépôt sont **fictives**. Tout l'art est **original**, généré par
`tools/art` ; ELEMENTA s'inspire de la qualité de jeux comme Eastward, CrossCode ou Sea of Stars sans
reprendre leurs ressources ni leurs univers.
