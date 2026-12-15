# 0008 — Relief (normal maps), post-traitement caméra et tuiles animées

**Statut** : acceptée (2026-12)

## Contexte
L'art généré était propre mais plat. On veut se rapprocher de l'ambiance des RPG pixel art modernes
(lumière qui « accroche » les reliefs, halos, ambiance colorée par lieu) sans art tiers, sans nouveau
moteur et sans pénaliser le matériel scolaire modeste.

## Décision
- **Normal maps générées** (`tools/art/painter.ts → normalMap`) pour le tileset et chaque feuille de
  personnage, même disposition que l'image (`_n.png`). Chargées par Phaser en `[diffuse, normal]`.
  Calcul borné à la tuile, avec bouclage pour les sols et sur le dessin complet pour les objets
  multi-tuiles (pas de couture). Champ de manifeste facultatif `maps[].tilesetNormal`.
- **Post-traitement caméra Phaser 4** (filtres, WebGL uniquement) : `ColorMatrix` (étalonnage par zone,
  lu dans les propriétés Tiled `grade-*`, transition douce), `AddEffectBloom` (seuil haut) et
  `Vignette` (force très faible : le shader mélange linéairement depuis le centre).
- **Tuiles animées** au format standard Tiled (`tiles[].animation`), jouées par `World.animateTiles`
  (échange d'index de tuile, horloge commune) : fontaine, lampadaires, station atomique.

## Conséquences
- Tout reste désactivable : réglage « Effets visuels » ou rendu Canvas → ni lumières, ni filtres
  (vérifié : Canvas à 60 i/s, sans erreur). Les tuiles animées fonctionnent partout.
- Le contenu (ambiances, animations) reste dans la carte, éditable dans Tiled, pas dans le code.
- Coût GPU : bloom = quelques passes de flou plein écran ; à profiler sur matériel scolaire réel.
- Un·e artiste peut fournir ses propres `_n.png` (voir `docs/art-kit.md`).
