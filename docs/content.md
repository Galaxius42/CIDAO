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
4. **Modifier un mini-jeu** : formulaire des atomes cibles (symbole, neutrons acceptés, charge, indice,
   anecdote, XP).

Le jeu charge le contenu à l'ouverture de la page : recharger l'onglet du jeu pour voir les modifications.

## À la main (JSON)

| Fichier | Rôle |
| --- | --- |
| `pack.json` | manifeste : cartes, point de départ, listes des dialogues/quêtes/mini-jeux, quête principale |
| `npcs.json` | PNJ : sprite, carte, point d'apparition (calque `Spawns`), dialogue, animation d'attente |
| `quests/*.json` | objectifs séquentiels avec `trigger` (`talk`, `minigame`, `flag`, `zone`) et récompenses |
| `dialogues/*.json` | points d'entrée conditionnels (`entries`) et nœuds (texte, choix, effets, suite) |
| `minigames/*.json` | configuration d'un mini-jeu (`atom-builder` pour l'instant) |
| `badges.json` | badges attribuables |
| `maps/*.tmj` | cartes Tiled (calques `Ground`, `Shade`, `Walls`, `Decor`, `Above`, objets `Spawns`, `Lights`, `Zones`) |

Après toute modification manuelle :

```bash
pnpm content:validate
```

### Conditions et effets

Conditions : `questStatus`, `objectiveDone`, `objectiveCurrent`, `flag`, `not`, `all`, `any`.
Effets : `startQuest`, `completeObjective`, `giveXp`, `setFlag`, `openMinigame`, `giveBadge`.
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
