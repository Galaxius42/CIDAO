# Kit artiste — remplacer l'art généré par de l'art fait main

Tout l'art d'ELEMENTA est généré par `tools/art` (`pnpm art:generate`). Chaque fichier peut être
remplacé par un PNG dessiné à la main **au même format** : le moteur ne fait aucune différence.
Ce dossier sert de cahier des charges pour un·e artiste (pixel art original uniquement : ne jamais
reprendre de ressources d'Eastward, CrossCode, Sea of Stars ou d'un autre jeu).

## Planches de référence (régénérées par `pnpm art:generate`)

| Fichier | Contenu |
| --- | --- |
| [`art-kit/tileset-guide.png`](art-kit/tileset-guide.png) | Tileset agrandi ×4, grille et index de chaque tuile |
| [`art-kit/tiles-index.md`](art-kit/tiles-index.md) | Index → nom → collision → animation, pour chaque tuile |
| [`art-kit/character-template.png`](art-kit/character-template.png) | Feuille du joueur agrandie ×6, grille des 16 frames (lignes = direction, colonnes = pas) |

## Formats

### Tileset — `content/packs/academie-elementa/tilesets/academie.png`

- Tuiles **16×16 px**, **8 colonnes**, sans marge ni espacement ; l'ordre est celui de `tiles-index.md`.
- Les cartes référencent les tuiles **par nom** (`academie.tiles.json`) au moment de la génération :
  garder la position de chaque tuile, ou ajouter les nouvelles **en fin de planche**.
- Objets multi-tuiles (fontaine 4×3, arbre 2×2, lampadaire 1×2, station 2×2…) : dessiner l'objet entier
  puis le découper sur la grille ; leurs noms (`fountain-0-0` … `fountain-3-2`) donnent la position.
- **Tuiles animées** : les frames suivantes portent le suffixe `~1`, `~2`… (ex. `lamp-top~2`).
  Durées dans `tiles-index.md` ; elles sont écrites dans le tileset Tiled (`animation`) et jouées par
  le moteur. On peut en ajouter dans Tiled (éditeur d'animation de tuile) sans toucher au code.
- Palette : libre, mais contraste suffisant (texte et repères lisibles sur projecteur de classe).

### Personnages — `apps/game/public/assets/sprites/<clé>.png`

Nouveau personnage (format ULPC, LPC ou classique, importé depuis le studio) : cahier des charges complet
et gabarits dans [`personnages.md`](personnages.md).


- Feuille **64×96 px** = 4×4 frames de **16×24 px**, fond transparent.
- Lignes : 0 = bas, 1 = gauche, 2 = droite, 3 = haut. Colonnes : cycle de marche (0 et 2 = appui).
- Les pieds touchent le bas de la frame (origine du sprite au milieu en bas ; une ombre est ajoutée par le moteur).
- Clés actuelles : `player`, `npc-ionis`, `npc-leo`, `npc-becher`.

### Cartes de normales (relief sous l'éclairage) — suffixe `_n`

- `academie_n.png` (déclarée dans `pack.json` → `maps[].tilesetNormal`, facultative) et
  `sprites/<clé>_n.png` : **même taille et même disposition** que l'image de couleur.
- Encodage « OpenGL » : R = X vers la droite, G = Y vers le **haut**, B = Z vers l'écran ; plat = `#8080FF`.
- Les générateurs les déduisent de la luminance (`normalMap` dans `tools/art/painter.ts`) ; un·e artiste
  peut les peindre à la main ou les produire avec un outil dédié (Laigter, SpriteIlluminator…).
- Sans carte de normales pour un sprite, fournir un PNG uni `#8080FF` de même taille (le jeu la charge).

### Effets — `apps/game/public/assets/fx/*.png`

Petites textures en niveaux de gris ou blanches (teintées par le moteur) : `soft-dot` 32 px, `glow`
128 px, `sparkle`, `pixel`, `proton`, `neutron`, `electron`, `quest-marker`, `talk-bubble`.

## Ambiance (sans dessiner)

Dans Tiled, chaque zone du calque `Zones` porte un étalonnage appliqué par la caméra (WebGL) :
`grade-tint` (couleur multipliée), `grade-saturation` (−1…1), `grade-brightness` (≈ 0,9…1,1).
Les lumières (calque `Lights`) ont `color`, `radius`, `intensity`, `flicker`.

## Procédure de remplacement

1. Dessiner au format ci-dessus (Aseprite, LibreSprite, Pixelorama…), exporter en PNG 32 bits.
2. Remplacer le fichier (et son `_n` si besoin). Ne **pas** relancer `pnpm art:generate` ensuite :
   il réécrirait les PNG générés (le retirer de la chaîne ou ne générer que ce qui manque).
3. `pnpm content:validate`, puis vérifier en jeu (`pnpm dev`) et `pnpm test:e2e`.
