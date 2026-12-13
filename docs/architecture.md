# Architecture d'ELEMENTA

## Vue d'ensemble

```
                    ┌──────────────────────────── content/packs/<pack>/ ───────────────────────────┐
                    │ pack.json · npcs.json · quests/*.json · dialogues/*.json · minigames/*.json   │
                    │ badges.json · maps/*.tmj (Tiled) · tilesets/*.png                             │
                    └───────────────▲───────────────────────────────▲──────────────────────────────┘
                     lecture (HTTP /content)                  écriture validée (PUT/POST /api)
                                    │                               │
 ┌──────────── apps/game ───────────┴──┐            ┌───────────── apps/server ─────────────┐
 │ React 19 : menu, HUD, dialogues,    │  /api/saves │ Fastify 5                             │
 │ panneau du banc, pause, toasts      │◄──────────►│  · contenu : valide (zod + références) │
 │        ▲ store.ts (useSyncExternal) │            │    puis incrémente le semver           │
 │        ▼                            │            │  · sauvegardes, classes fictives       │
 │ Phaser 4 : Boot → World (+AtomLab)  │            │  · dépôt Prisma 7/PostgreSQL ou mémoire│
 └──────────────┬──────────────────────┘            └──────────────▲────────────────────────┘
                │                                                  │ /api
                │            ┌──────────── packages/core ──────────┴──┐
                └───────────►│ schémas zod · GameSession (quêtes, XP,  │◄──── apps/studio
                             │ badges, drapeaux) · DialogueRunner ·    │      React 19 + MUI 9
                             │ atome (Bohr, vérification) · sauvegarde │      React Flow 13
                             └─────────────────────────────────────────┘
```

Trois espaces indépendants mais reliés par le **contenu** et par **`@elementa/core`** :

| Espace | Rôle | Dépend de |
| --- | --- | --- |
| `apps/game` | RPG joueur et laboratoire (mini-jeux) | core, contenu servi en statique, `/api/saves` |
| `apps/studio` | Gestion de classe + création de contenu | core (validation locale), `/api` |
| `apps/server` | Validation/écriture du contenu, sauvegardes, données enseignant | core, système de fichiers, PostgreSQL facultatif |

## `packages/core` — la source de vérité

Aucune dépendance à Phaser, React ou Node : seulement `zod`. Testé avec Vitest.

- `schemas.ts` : format de tout le contenu (conditions, effets, dialogues, quêtes, PNJ, mini-jeux,
  badges, manifeste de pack). Identifiants en kebab-case, versions semver.
- `session.ts` — `GameSession` : état d'une partie (quêtes, objectifs séquentiels, XP, niveaux, badges,
  drapeaux, progression des mini-jeux). Les événements de jeu (`talk`, `minigame`, `zone`, `flag`) font
  avancer les objectifs qui déclarent un `trigger` correspondant. Émet des événements (`xp`, `levelUp`,
  `questCompleted`…) que l'UI transforme en toasts et effets visuels.
- `dialogue.ts` — `DialogueRunner` : graphe de répliques avec points d'entrée conditionnels, choix,
  effets (`startQuest`, `completeObjective`, `giveXp`, `setFlag`, `openMinigame`, `giveBadge`).
- `atom.ts` + `elements.ts` : modèle de Bohr simplifié (K2, L8, M8) conforme aux programmes du collège et
  de seconde, notation des ions, retours pédagogiques en français.
- `equation.ts` : lecture des formules brutes (`Ca(OH)2`), comptage des atomes de chaque côté, masses
  molaires approchées, vérification d'une proposition (atomes conservés, plus petits coefficients) avec
  retours en français, recherche de la solution (sert aussi à valider le contenu et à l'aperçu du studio).
- `xp.ts` : courbe `50·L·(L−1)` et titres de niveau. `save.ts` : format de sauvegarde versionné.
- `pack.ts` : chargement d'un pack + vérification des références croisées (PNJ → dialogue, quête →
  mini-jeu, objectifs, badges…).

## `apps/game`

Structure reprise du template officiel `phaserjs/template-react-ts` : composant `PhaserGame`, `EventBus`.

- **Pont React ↔ Phaser** : `src/state/store.ts` (store minimal + `useSyncExternalStore`). Les scènes
  lisent le store et y écrivent des intentions (`startDialogue`, `openMinigame`) ; React rend toute l'UI.
- **Scènes** : `Boot` (chargement du pack, des sprites, de la carte Tiled), `World` (exploration, mode
  « attract » derrière le menu et mode jeu), `AtomLab` (hologramme de l'atome, lancée par-dessus `World`).
- **Rendu** : `pixelArt`, zoom entier selon la fenêtre, calques Tiled `Ground/Shade/Walls/Decor/Above`,
  collisions par propriété `collides`, lumières Phaser 4 (`lights.enable()` + `setLighting(true)`) lues
  depuis le calque d'objets `Lights` avec halos additifs et scintillement, particules (poussière, lucioles,
  fontaine, étincelles du banc, bulles). Tileset et sprites chargés avec leur carte de normales (`_n.png`)
  pour le relief. Post-traitement caméra (filtres Phaser 4) : étalonnage par zone (`ColorMatrix`, propriétés
  Tiled `grade-*` du calque `Zones`), halo lumineux (`AddEffectBloom`) et vignettage léger. Tuiles animées
  au format Tiled (`animation`) jouées par `World.animateTiles`. Repli Canvas ou « Effets visuels » coupés :
  ni lumières ni filtres, l'ambiance reste lisible (ADR 0008).
- **Tactile** : sur écran tactile (`pointer: coarse`, ou `?touch`), `ui/TouchControls.tsx` affiche un
  joystick et des boutons ; ils écrivent dans `state/touch.ts`, lu à chaque frame par `World`. Le banc
  atomique se place à droite (paysage) ou en bas (portrait) ; `AtomLab.panelRect()` suit le même découpage.
- **Sauvegarde** : `localStorage` + copie best-effort sur `/api/saves/demo` (autosave toutes les 15 s).

## `apps/studio`

- Tableau de bord de classe (KPI, entonnoir de quête, notions à retravailler, tableau d'élèves triable).
- Bibliothèque de contenu, création à partir de modèles (`content/templates`, champs à remplir, sans code).
- Éditeur nodal de dialogues (React Flow) : nœuds = répliques, arêtes = `next` / choix ; validation zod
  locale avant envoi, puis validation serveur. Les positions des nœuds sont stockées dans `editor`.
- Éditeurs des mini-jeux (formulaires) : banc atomique, balance des réactions avec aperçu de la
  solution calculée à chaque frappe (une équation impossible est signalée avant l'enregistrement),
  et les quatre ateliers (`LabForms.tsx`) avec un aperçu de validation par cible.

## `apps/server`

- `content-store.ts` : lecture/écriture des JSON du pack. Toute écriture passe par le schéma zod **et**
  par `crossReferenceIssues`, puis incrémente la version de l'élément et du pack (patch pour une
  modification, minor pour une création). Les identifiants sont validés (pas de traversée de chemin).
- `repositories/` : interface `Repository` avec deux implémentations — mémoire (démo, données fictives
  déterministes) et Prisma 7 (`@prisma/adapter-pg`).

## Éditeurs du monde (studio)

- `packages/core/src/world.ts` : lecture des cartes Tiled (calques à plat, points d'apparition),
  obstacles (tuiles `collides`, rectangles `Collisions`, mobilier du registre graphique), recherche de
  place libre, ajout / retrait d'un point. `authoring.ts` : `wireQuestIntoDialogue` (proposition,
  rappel, rapport d'une quête dans le dialogue de son donneur).
- `apps/server/src/world-store.ts` : PNJ (création avec placement sur toutes les cartes de l'identifiant :
  pack de contenu + packs d'art, dialogue vierge), quêtes (création, version, ordre, suppression),
  `GET /api/packs/:id/world` (repères, apparences, pièces) et `GET /api/art/:pack/*` (aperçus PNG).
  Toute écriture passe par les références croisées (ex. PNJ cité par une quête, objectif cité par un dialogue).
- `apps/studio` : `WorldPage`, `NpcEditor`, `QuestEditor`, `RuleEditors` (effets et conditions dans
  l'éditeur nodal).

## Cartes multiples et objets interactifs (ADR 0014)

- **Core** : `interactableSchema` (`schemas.ts`), règles pures dans `interactions.ts` (`interact` : condition,
  ouverture de portes, effets, message, dialogue, passage ; état = drapeau `<id>-utilise`),
  `mapContentIssues` (`world.ts`) qui vérifie rectangles et points d'arrivée sur chaque carte.
- **Jeu** : la scène `World` reçoit `{ map, spawn }` ; un passage fait un fondu, sauvegarde
  (`player.map` = carte, suffixée du pack d'art si elle en dépend) puis relance la scène sur la nouvelle
  carte. Les portes sont des sprites animés (frames de la ressource `door-panel`), les portes fermées un
  corps statique Arcade ; chaque objet est cliquable (zone interactive) et utilisable au clavier.
- **Contenu** : `interactables.json`, calque `Interactions` dans les cartes classiques et LPC ; les
  générateurs (`tools/map/generate-academy.ts`, `tools/map/generate-benchmark.ts` + `lpc-map.ts`) produisent
  les deux cartes de chaque rendu.

## Épreuves expertes (ADR 0012)

- `packages/core/src/expert.ts` : réglages (`expertSettingsSchema`), tirage, horloge, score, bilan, records
  (`save.expert`) ; `GameSession.recordExpertRun` donne XP et badge à la première réussite.
- `apps/game` : état `expert` du store (déroulé question par question au-dessus du mini-jeu ouvert),
  `ui/expert/ExpertHud.tsx` (question, chrono, essais), `ExpertResult.tsx` (bilan, record, rejouer).
- `apps/studio` : `pages/ExpertForm.tsx`, carte commune à tous les types de mini-jeux.
- Accès : dialogue de Dr Kelvin, conditions `minigameCompleted` / `expertPassed`.

## Ateliers (mini-jeux à socle commun)

- `packages/core` : `matter.ts` (états de la matière), `periodic.ts` (tableau périodique), `ions.ts`
  (tests d'ions, réactifs et précipités de référence), `ph.ts` (papier pH, nature, dilution) ; `labs.ts`
  pour l'accès générique (`minigameTargets`, `newLabAnswer`, `checkLabAnswer`).
- `apps/game` : état `lab` du store ; `ui/labs/LabPanel.tsx` (panneau commun) + un corps par atelier ;
  scènes `MatterLab` (modèle particulaire, thermomètre), `PeriodicLab` (atome en couches), `IonLab`
  (flacon, tubes, précipités), `PhLab` (papier pH, échelle de teintes), toutes dérivées de `LabScene`.
- Choix et justification : ADR 0010.

## Mode classe en direct (multijoueur)

```
 Studio (enseignant·e)            Serveur Fastify                       Jeu (élèves)
 POST /api/live  ───────────────▶ LiveHub : code + clé enseignant·e
 WS ?role=teacher&key=… ◀──────▶ LiveRoom (core, pure)  ◀──────────▶ WS ?role=student&pseudo=…
   défi, retrait                   valide, diffuse (10 Hz)               positions, réactions, résultats
```

- `packages/core/src/live.ts` : schémas des messages (zod), `LiveRoom` (pairs abstraits, sans E/S).
- `apps/server/src/live-hub.ts` : salles en mémoire, routes `POST/GET/DELETE /api/live/:code`,
  WebSocket `/api/live/:code/ws`, nettoyage des salles abandonnées.
- `apps/game/src/state/live.ts` : client (reconnexion avec secret de reprise) ; `classmates` (Map lue
  par `World` à chaque image : avatars interpolés, pseudo, bulle de réaction) ; `ui/LiveHud.tsx`
  (statut, défi, barre de réactions, touches 1–9). Un défi ouvre le mini-jeu directement sur la cible,
  compte les essais et renvoie le résultat.
- `apps/studio/src/pages/LiveClass.tsx` : ouverture de séance, code et lien d'invitation
  (`?classe=CODE`), élèves (lieu, dernière réaction, résultat), lancement/arrêt d'un défi, retrait.
- Les réactions sont du **contenu** (`emotes.json`), pas du code. Choix et justification : ADR 0009.

## Versionnement du contenu

1. **semver par élément et par pack**, géré par le serveur (le jeu affiche la version du pack) ;
2. **git** pour l'historique fin et la revue (le contenu est du JSON lisible, diffable) ;
3. le format de sauvegarde porte son propre numéro de version (`save.version`).

## Tests

| Niveau | Outil | Contenu |
| --- | --- | --- |
| Règles de jeu | Vitest (`packages/core`) | atome, équations, ateliers (états, tableau, ions, pH), XP, chargement de pack, trois quêtes complètes |
| Mode classe | Vitest (`core`, faux pairs) + vrais WebSocket (`server`) | salle, débit, défis, reprise, retrait, refus |
| API | Vitest + `fastify.inject` | lecture/écriture validée, semver, modèles, sauvegardes |
| Contenu | `pnpm content:validate` | schémas + références + calques/spawns des cartes |
| Navigateur | Playwright (WebGL SwiftShader) | menu, déplacements/collisions, quête complète au clavier, sauvegarde/reprise, téléphone (paysage et portrait) au toucher, studio, quatre ateliers joués avec erreurs commentées, classe en direct (enseignant·e + 2 élèves dans 3 navigateurs, défis atome et pH) |
