# Pack d'art « lpc » — ressources d'artistes sous licence libre

Pack graphique 32 px, perspective 3/4, utilisé par l'**ELEMENTA Art Benchmark** (`?art=lpc`).
Les fichiers ne sont **pas dessinés par programme** : ils sont découpés, assemblés et recolorés
à partir de planches d'artistes publiées sous licence libre.

| Dossier | Origine | Licence | Crédits |
| --- | --- | --- | --- |
| `characters/` | Universal LPC Spritesheet Character Generator (calques composés, palettes officielles) | CC-BY-SA 3.0 / GPL 3.0 (selon calque, voir crédits) | `credits-characters.json` |
| `tilesets/`, `props/` | LPC Revised (Eliza Wyatt et contributeurs) | OGA-BY 3.0 | `CREDITS-lpc-revised.md` |
| `maps/academie.tmj` | Carte de l'Art Benchmark (projet ELEMENTA) | celle du projet | — |

Les feuilles de personnages sont des œuvres dérivées de calques CC-BY-SA : elles restent sous
CC-BY-SA 3.0 et les crédits doivent accompagner toute redistribution (écran « Crédits » du jeu,
`docs/assets-licenses.md`).

Régénération : `pnpm art:lpc` (clone ciblé des sources dans `.cache/art-sources/`), puis
`pnpm map:benchmark`.
