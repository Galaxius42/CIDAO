# Créer et modifier du contenu

Le contenu vit dans `content/packs/<pack>/`, jamais dans le code. Un pack est décrit par `pack.json`.

## Sans programmer : le studio

1. Ouvrir le studio (http://localhost:5174) → **Contenus pédagogiques**.
2. **Nouveau à partir d'un modèle** : choisir un modèle (`Question à choix multiple`, `Mini-leçon en trois étapes`,
   `Banc atomique (construction d'atomes)`), remplir les champs, valider. Le serveur crée le fichier, l'ajoute au manifeste et
   incrémente la version du pack.
3. **Modifier un dialogue** : éditeur nodal. Cliquer sur un nœud pour modifier l'orateur·rice, le texte,
   l'humeur, la suite, les choix (avec une condition « Proposé si ») et les **effets** (démarrer une quête,
   valider un objectif, XP, drapeau, mini-jeu, badge) ; sans sélection, le panneau édite les **points
   d'entrée** (condition → réplique de départ, dans l'ordre). Relier deux nœuds en tirant une flèche ;
   supprimer une flèche avec la touche Suppr. **Enregistrer** valide puis crée une nouvelle version.
4. **Modifier un mini-jeu** :
   - banc atomique : atomes cibles (symbole, neutrons acceptés, charge, indice, anecdote, XP) ;
   - balance des réactions : équations en formules brutes (`CH4`, `O2`, `Ca(OH)2`), 1 à 3 réactifs et
     1 à 3 produits ; le studio affiche la solution attendue ou explique pourquoi l'équation est impossible.

5. **Monde : personnages et quêtes** (menu de gauche) :
   - **Nouveau personnage** : nom, rôle, apparence (vignettes des packs d'art), regard, animation,
     couleur, dialogue (existant ou créé vide), et place : « à droite de / à gauche de / devant /
     derrière » un repère (départ de l'élève, autre personnage). Le serveur pose le personnage à la place
     libre la plus proche (ni mur, ni meuble, ni personnage) sur **chaque** carte (classique et LPC).
   - **Importer une apparence…** (carte « Apparence » de l'éditeur de personnage) : choisir la feuille
     PNG du personnage et, si on en a un, son portrait PNG, puis la provenance (licence) et les
     auteur·rices. Le studio reconnaît le format (voir ci-dessous), montre l'image de face et, sans
     portrait, découpe le visage dans la feuille. À l'import, le serveur **écrit tout seul** :
     - la feuille (et le portrait) dans `content/art/lpc/characters/<id>.png` (`content/art/classic/…`
       pour une feuille classique) ;
     - l'entrée du personnage (cadre, ancre, animations, portrait) **dans les deux registres**
       `content/art/lpc/artpack.json` et `content/art/classic/artpack.json` (échelle ½ en classique,
       ×2 en LPC pour une feuille 16 px) ;
     - une source de crédits `studio-<id>` (licence, auteur·rices, lien).
     La nouvelle vignette est sélectionnée : il reste à **Enregistrer** le personnage (ce qui écrit
     `npcs.json`, le dialogue d'accueil et les points d'apparition des cartes). Réimporter le même
     identifiant remplace l'image.

     | Format | Dimensions | Animations reprises |
     | --- | --- | --- |
     | Générateur ULPC, export « universel » | 832 px de large, ≥ 1344 px de haut (frames 64 px) | marche ; attente, assis, émotion si la feuille complète (3456 px) les contient |
     | Feuille LPC ELEMENTA (`pnpm art:lpc`) | 576 × 1024 | marche, attente, émotion, assis |
     | Feuille classique | 64 × 96 (4 × 4 frames 16 × 24) | marche |

     Cahier des charges des feuilles (poses, ordre des lignes, cadre des frames, portrait, gabarits) :
     [`personnages.md`](personnages.md).

     Licences acceptées : création personnelle, CC0, CC-BY, CC-BY-SA, OGA-BY, GPL (crédits exigés sauf
     CC0 et création personnelle). Un pack **acheté** ne passe pas par le studio (`pnpm assets:import`,
     dossier `vendor-*` hors Git).
   - **Nouvelle quête** : titre, personne qui la donne, résumé, notions du programme, objectifs dans
     l'ordre (validés par un dialogue, en parlant à quelqu'un, en réussissant un mini-jeu, en entrant
     dans une pièce ou par un drapeau ; repère sur la carte ; indice), récompense (XP, badge).
   - **Brancher au dialogue** (dans la quête enregistrée) : ajoute au dialogue de la personne qui la
     donne une proposition (« J'accepte ! » démarre la quête), un rappel pendant la quête et, si le
     dernier objectif n'a pas de déclencheur, le rapport final qui le valide. Les textes se réécrivent
     ensuite dans l'éditeur nodal.
   - Ordre des quêtes (flèches) et suppression. Le serveur refuse ce qui casserait le jeu : retirer un
     personnage qui donne une quête, supprimer la quête principale ou une quête encore citée.

6. **Carte : placement** (menu de gauche) : la carte telle qu'en jeu, pour chaque style graphique
   (bouton « Classique (16 px) » / « LPC (32 px) » : chaque style a sa propre carte).
   - **Déplacer** à la souris : personnages et départ de l'élève (points), zones / pièces et objets
     interactifs (rectangles, coin bas-droit pour redimensionner), lumières. Aimantation sur la grille
     (maintenir Alt pour placer librement).
   - **+ Lumière** (couleur, rayon, intensité, vacillement), **+ Zone** (nom de la pièce affiché en jeu),
     **+ Objet** : cliquer sur la carte, puis remplir le formulaire de l'objet interactif — type (porte,
     interrupteur, panneau, objet), invite, texte, « Utilisable si » (condition) et texte si verrouillé,
     effets, portes ouvertes, dialogue lancé, passage vers une autre carte (point d'arrivée), usage
     unique, visuel (meuble du pack d'art). L'objet est créé sur **toutes** les cartes de ce lieu :
     vérifier sa position dans l'autre style.
   - Sélectionner un rectangle existant ouvre le même formulaire (modifier, supprimer).
   - **Enregistrer la carte** envoie les déplacements ; le serveur refuse ce qui casserait le jeu (retirer
     le point d'un personnage, une zone utilisée par une quête, un objet hors de la carte).
   - Murs, sols et meubles se modifient dans Tiled (peinture des tuiles : phase suivante).

   Captures (test e2e `world-map.spec.ts`) : `docs/images/editeurs/22` à `25`.

   ![Éditeur de carte](images/editeurs/23-studio-carte-objet.png)

   Captures (test e2e `world.spec.ts`) : `docs/images/editeurs/` — nouveau personnage, quête, page Monde
   (suppression refusée), la quête créée jouée dans le jeu, puis l'import d'une apparence ULPC (18-19)
   et le personnage obtenu en LPC et en classique (20-21).

   ![Importer une apparence](images/editeurs/18-studio-import-apparence.png)

Le jeu charge le contenu à l'ouverture de la page : recharger l'onglet du jeu pour voir les modifications.

## À la main (JSON)

| Fichier | Rôle |
| --- | --- |
| `pack.json` | manifeste : cartes, point de départ, listes des dialogues/quêtes/mini-jeux, quête principale |
| `npcs.json` | PNJ : sprite, carte, point d'apparition (calque `Spawns`), dialogue, animation d'attente |
| `quests/*.json` | objectifs séquentiels avec `trigger` (`talk`, `minigame`, `flag`, `zone`) et récompenses |
| `dialogues/*.json` | points d'entrée conditionnels (`entries`) et nœuds (texte, choix, effets, suite) |
| `minigames/*.json` | configuration d'un mini-jeu, selon `type` (voir ci-dessous) |
| `badges.json` | badges attribuables |
| `emotes.json` | réactions du mode classe (9 au plus) : `id`, `icon` (emoji), `label` ; l'ordre donne les touches 1–9 |
| `interactables.json` | portes, interrupteurs, panneaux et objets : comportement (voir « Objets interactifs ») |
| `maps/*.tmj` | cartes Tiled (calques `Ground`, `Shade`, `Walls`, `Decor`, `Above`, objets `Spawns`, `Lights`, `Zones`, `Interactions`) |

Après toute modification manuelle :

```bash
pnpm content:validate
```

### Ordre des quêtes

L'ordre des quêtes dans `pack.json` est l'ordre de progression : quand aucune quête n'est en cours, le HUD
et le marqueur au-dessus des personnages indiquent la prochaine quête dont toutes les précédentes sont
terminées. Une quête démarre par un effet `startQuest` dans un dialogue (souvent conditionné par
`questStatus` de la quête précédente).

### Balance des réactions

Chaque équation est vérifiée à l'enregistrement et par `pnpm content:validate` : formules lisibles
(éléments 1 à 20), mêmes éléments des deux côtés, solution atteignable avec `maxCoefficient`.

### Conditions et effets

Conditions : `questStatus`, `objectiveDone`, `objectiveCurrent`, `flag`, `minigameCompleted`,
`expertPassed`, `not`, `all`, `any`.
Effets : `startQuest`, `completeObjective`, `giveXp`, `setFlag`, `openMinigame` (avec `"expert": true`
pour l'épreuve expert), `giveBadge`.
Voir `packages/core/src/schemas.ts` pour le détail exact (c'est la référence).

### Cartes

La carte de l'académie est générée par `pnpm map:generate` (`tools/map/generate-academy.ts`) mais reste
un fichier Tiled standard : on peut l'ouvrir et la retoucher dans [Tiled](https://www.mapeditor.org/).
Une tuile bloque le passage si elle porte la propriété booléenne `collides`. Les lumières sont des points
du calque `Lights` (propriétés `color`, `radius`, `intensity`, `flicker`).

### Plusieurs cartes

Chaque carte est déclarée dans `pack.json › maps` (fichier `.tmj` classique 16 px, tileset) et, pour le
rendu LPC, dans `content/art/lpc/artpack.json › maps` (même identifiant). Un PNJ vit sur la carte de son
champ `map`. On passe d'une carte à l'autre par un objet interactif muni de `go` (porte de passage).
Le pack d'exemple contient l'académie et la **réserve de chimie** (`reserve`), générées par
`pnpm map:generate` et `pnpm map:benchmark`.

### Objets interactifs

Le plus simple : **Carte : placement → + Objet** dans le studio (voir plus haut). À la main :
`interactables.json` décrit le **comportement** ; la carte place un **rectangle du même nom** dans le calque
d'objets `Interactions` (sur chaque rendu : carte classique et carte du pack d'art). L'élève utilise un
objet en s'en approchant (touche E, Espace, Entrée, bouton tactile) ou en **cliquant dessus** à portée.

| Champ | Rôle |
| --- | --- |
| `id`, `map` | identifiant (= nom du rectangle) et carte |
| `kind` | `door` (porte animée), `switch` (interrupteur, console), `sign` (affiche, fiche), `object` |
| `label` | invite affichée (« Ouvrir la porte du stockage ») |
| `when`, `lockedText` | condition d'usage ; sinon le message de verrouillage s'affiche |
| `text`, `effects` | message et effets (mêmes effets que les dialogues ; l'XP n'est donnée qu'une fois) |
| `opens` | portes que l'objet ouvre (interrupteur, levier) |
| `go` | passage : `{ "map": "reserve", "spawn": "entree" }` (point d'arrivée du calque `Spawns`/`Entities`) |
| `dialogue` | dialogue lancé à l'usage |
| `once`, `doneText` | effets une seule fois, puis message de rappel |
| `asset` | visuel facultatif (ressource du pack d'art) ; une porte a la porte LPC animée par défaut |

Une porte **sans** `go` bloque le passage tant qu'elle est fermée ; l'utiliser (si `when` est vraie) ou
actionner un objet qui la cite dans `opens` l'ouvre définitivement. L'état est gardé dans la sauvegarde
(drapeau `<id>-utilise`, utilisable dans les conditions). Exemple livré : la clé de la réserve dans
l'armoire à réactifs du laboratoire, la console de ventilation qui autorise l'ouverture du stockage, la
fiche des pictogrammes de danger et les flacons rangés par compatibilité.

`pnpm content:validate` vérifie les références (carte, destination, dialogue, portes ouvertes, conditions,
effets) et la présence de chaque rectangle et de chaque point d'arrivée sur toutes les cartes.

Captures (test e2e `interactions.spec.ts`) : `docs/images/interactions/` — porte verrouillée, réserve,
porte du stockage ouverte, fiche lue, réserve en rendu classique.

### Mode Aventure

Fichiers du dossier `aventure/` du pack, déclarés dans `pack.json` (`items`, `recipes`, `codex`,
`campaign`, `encounters`, `cosmetics`). Conception : [`game-design.md`](game-design.md) ; univers :
[`lore.md`](lore.md) ; décision : ADR 0016. Ces fichiers s'écrivent en JSON (validé par
`pnpm content:validate` et par le serveur) ; le studio propose ensuite objets, fiches, recettes et
rencontres dans les listes des effets, conditions, objectifs et objets interactifs.

| Fichier | Contenu | Champs principaux |
| --- | --- | --- |
| `items.json` | objets | `id`, `name`, `description`, `category` (ressource, mineral, vegetal, echantillon, substance, materiel, outil, composant, quete, document, collection), `icon` (emoji), `rarity`, `stack`, `key` (objet-clé), `science[]`, `fiction`, `origin` |
| `recipes.json` | fabrication et analyses | `id`, `name`, `kind` (fabrication, analyse, reparation, separation, preparation), `station`, `inputs[{item,count,keep}]`, `tools[]`, `requires` (condition), `activity {minigame,target}`, `outputs[]`, `effects[]`, `discover[]`, `science`, `safety`, `once` |
| `codex.json` | carnet scientifique | `id`, `category`, `title`, `icon`, `summary`, `body`, `status` (`valide`, `a-verifier`, `fiction`), `element` |
| `campaign.json` | campagne | `title`, `level`, `summary`, `chapters[{id,title,summary,quests[],unlock,regions[]}]`, `ending` |
| `encounters.json` | rencontres-énigmes | `id`, `title`, `intro`, `gauge`, `phases[{id,title,text,hint,solve,success}]`, `outro`, `rewards[]` ; `solve` = `choice` (options avec `correct` et `feedback`), `item` (`item`, `consume`) ou `minigame` (`minigame`, `target`) |
| `cosmetics.json` | tenues | `id`, `name`, `description`, `sprite` (personnage du pack d'art) |

Objets interactifs propres à l'aventure (`interactables.json`) :

- `resource` + `gather: { item, count, tool?, renew? }` — collecte ; sans `renew`, le gisement s'épuise.
- `station` + `station: "<id>"` — ouvre la station (recettes dont `station` vaut cet identifiant).
- `encounter` + `encounter: "<id>"` — lance (ou reprend) la rencontre ; masqué une fois réussie.

Effets ajoutés : `giveItem`, `takeItem`, `discover`, `unlockCosmetic`, `openStation`, `startEncounter`,
`startQuest`. Conditions ajoutées : `hasItem`, `discovered`, `recipeDone`, `encounterDone`.
Déclencheurs d'objectifs ajoutés : `item` (posséder N objets), `craft`, `discover`, `encounter` ; ils se
valident aussi d'eux-mêmes si l'état est déjà atteint. Une recette avec `activity` ouvre le mini-jeu
indiqué sur la seule cible `target` ; sa réussite réalise la recette (pas d'XP de mini-jeu en double :
`completionXp: 0` pour les mini-jeux dédiés).

**Cartes réservées à un pack d'art** : `maps[]` accepte `art: "lpc"` sans `file` ; la carte n'existe
alors que dans ce pack (générée par `pnpm map:benchmark` : `riviere-argent`, `complexe`). En style
classique, la porte qui y mène affiche un avis. Les personnages de ces cartes n'ont besoin d'apparence
que dans ce pack.

**Astuce** : une étape validée par un dialogue (« parler à X » suivi d'un choix) se règle par un effet
`completeObjective` dans le nœud de dialogue plutôt que par un déclencheur `talk` (qui se valide dès
l'ouverture du dialogue).

### Art

`pnpm art:generate` régénère le tileset et les sprites. Un PNG d'artiste peut remplacer un PNG généré à
format identique (personnages 16×24, feuille 4×4 : bas, gauche, droite, haut ; tuiles 16×16 de mêmes noms,
cf. `academie.tiles.json`).

## Types de mini-jeux

| `type` | Atelier | Une cible = | Contrôles automatiques |
| --- | --- | --- | --- |
| `atom-builder` | Banc atomique | un élément (`symbol`) à construire | élément connu |
| `equation-balancer` | Balance des réactions | une équation (`reactants`, `products`) | formules, solution ≤ `maxCoefficient` |
| `state-changes` | Thermostat des états | une substance (`substance`, `melting`, `boiling`, `start`, `goal`) | fusion < ébullition, départ hors palier, état visé atteignable avec `minTemperature`/`maxTemperature`/`step` |
| `periodic-table` | Grand tableau | un élément (`symbol`, Z ≤ 20) à ranger ; `landmarks` déjà placés | élément connu, pas déjà repère |
| `ion-tests` | Flacons sans étiquette | un flacon (`label`, `ion`, `choices`) ; `reagents` disponibles | ions et réactifs connus, ion distinguable des autres propositions avec ces réactifs |
| `ph-scale` | Nuancier du pH | une solution (`solution`, `ph`, `question` : `nature` ou `dilution`) | pH = 7 ou écart ≥ 1 avec 7 (lisible au papier) |

Ions disponibles (`ion`, `choices`) : `cuivre-ii`, `fer-ii`, `fer-iii`, `zinc`, `chlorure`, `sulfate`.
Réactifs (`reagents`) : `soude`, `nitrate-argent`, `chlorure-baryum`. Les résultats des tests et les
teintes du papier pH sont des données de référence de `packages/core` (`ions.ts`, `ph.ts`).
Chaque cible a aussi `hint` (indice), `fact` (anecdote après réussite, facultative) et `xp`.

## Épreuves expertes

Chaque mini-jeu peut porter un bloc `expert` (réglable dans le studio, carte « Épreuve expert ») :
l'élève le rejoue auprès de Dr Kelvin une fois le mini-jeu réussi (ADR 0012).

```json
"expert": {
  "questions": 4, "shuffle": true,
  "timer": { "mode": "per-question", "seconds": 60, "onTimeout": "fail" },
  "attempts": 2, "hints": "penalty", "feedback": "deferred",
  "passPercent": 60, "xp": 40, "badge": "esprit-expert"
}
```

| Champ | Valeurs | Effet |
| --- | --- | --- |
| `questions` | 1 à 50, ≤ nombre de cibles | questions tirées parmi les cibles |
| `shuffle` | booléen | ordre au hasard |
| `timer.mode` | `none`, `total`, `per-question` | chronomètre de l'épreuve ou de chaque question |
| `timer.seconds` | 5 à 3600 | durée |
| `timer.onTimeout` | `fail`, `measure` | question perdue (ou fin de l'épreuve en `total`), ou temps seulement mesuré |
| `attempts` | 1 à 10, ou `null` (illimités) | essais par question |
| `hints` | `allowed`, `penalty`, `hidden` | indice libre, à −25 pts, ou masqué |
| `feedback` | `immediate`, `deferred` | explication à chaque erreur, ou seulement quand la question est terminée |
| `passPercent` | 0 à 100 | seuil de réussite |
| `xp`, `badge` | entier, identifiant de badge | récompense de la **première** réussite seulement |

Score : 100 pts par question réussie, −25 par essai supplémentaire, −25 si l'indice pénalisé est
affiché (minimum 10), plus un bonus de rapidité avec chronomètre. Étoiles : 1 si réussie, 2 à 75 %,
3 à 90 %. Le meilleur score, le meilleur temps et le nombre d'essais sont gardés dans la sauvegarde.

Captures (relues, tests e2e `expert.spec.ts` et `studio.spec.ts`) : `docs/images/expert/` — dialogue de
Kelvin, question en cours, échec, réussite, chrono dépassé, Kelvin en style LPC, réglages du studio.
