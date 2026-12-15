# 0004 — Cartes Tiled et art pixel généré

**Statut** : acceptée (2026-12)

## Contexte
Il faut un décor détaillé et original, sans ressources tierces, et des cartes éditables avec un outil
standard.

## Décision
- Format Tiled `.tmj` (tileset embarqué), calques normalisés `Ground`, `Shade`, `Walls`, `Decor`, `Above`
  et objets `Spawns`, `Lights`, `Zones` ; collision par propriété `collides`.
- La carte de l'académie est générée par `tools/map/generate-academy.ts` (reproductible), mais reste
  modifiable dans Tiled.
- Tuiles, personnages et effets sont dessinés par code (`tools/art`, `pngjs`).

## Conséquences
- Aucun risque de licence sur l'art ; un·e artiste peut remplacer chaque PNG à format identique.
- Le style dépend de la qualité des générateurs : c'est un art de prototype soigné, pas un art final.
