# Créer et modifier du contenu

Le contenu vit dans `content/packs/<pack>/`, jamais dans le code. Un pack est décrit par `pack.json`.

## Sans programmer : le studio

1. Ouvrir le studio (http://localhost:5174) → **Contenus pédagogiques**.
2. **Nouveau à partir d'un modèle** : choisir un modèle (`Question à choix multiple`, `Mini-leçon en trois étapes`,
   `Banc atomique (construction d'atomes)`), remplir les champs, valider. Le serveur crée le fichier, l'ajoute au manifeste et
   incrémente la version du pack.
3. **Modifier un dialogue** : éditeur nodal. Cliquer sur un nœud pour modifier l'orateur·rice, le texte,
   l'humeur, la suite et les choix ; relier deux nœuds en tirant une flèche ; supprimer une flèche avec
   la touche Suppr. **Enregistrer** valide puis crée une nouvelle version.
4. **Modifier un mini-jeu** :
   - banc atomique : atomes cibles (symbole, neutrons acceptés, charge, indice, anecdote, XP) ;
   - balance des réactions : équations en formules brutes (`CH4`, `O2`, `Ca(OH)2`), 1 à 3 réactifs et
     1 à 3 produits ; le studio affiche la solution attendue ou explique pourquoi l'équation est impossible.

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
| `maps/*.tmj` | cartes Tiled (calques `Ground`, `Shade`, `Walls`, `Decor`, `Above`, objets `Spawns`, `Lights`, `Zones`) |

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
