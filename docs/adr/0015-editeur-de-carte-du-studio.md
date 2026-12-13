# 0015 — Éditeur de carte du studio (placement et objets interactifs)

**Statut** : acceptée (2026-12)

## Contexte
Après les éditeurs de personnages et de quêtes (ADR 0013) et les objets interactifs (ADR 0014), il
fallait encore ouvrir Tiled ou écrire du JSON pour placer précisément un personnage, une lumière, une
pièce (zone) ou un objet, et pour décrire le comportement d'une porte ou d'un interrupteur.

## Décision
- **Le studio dessine la carte elle-même** (canvas : calques de tuiles, tilesets en planche ou en
  collection d'images, mobilier posé en objets) et superpose en SVG les objets modifiables. Pas de
  moteur de jeu dans le studio : un rendu fidèle sans éclairage suffit pour placer.
- **Objets modifiables = calques d'objets existants** : apparitions (`Spawns` / `Entities`), zones
  (`Zones`), lumières (`Lights` / `Lighting`), rectangles (`Interactions`). Les deux familles de cartes
  (16 px et en couches) sont prises en charge par `core/src/map-edit.ts` (pur, testé).
- **Une variante à la fois** : chaque style graphique a sa carte (géométries différentes). Le studio
  envoie des **retouches** (créer, déplacer, redimensionner, renseigner, retirer) ; le serveur les
  applique, vérifie la cohérence contenu ↔ carte (`mapContentIssues`, zones citées par les quêtes)
  et refuse tout ce qui casserait le jeu (retirer l'apparition d'un personnage, une zone de quête…).
- **Un objet interactif existe sur toutes les variantes de sa carte** : à la création, son rectangle
  est posé au point cliqué sur la variante affichée et, sur les autres, à une place libre près du départ
  (à ajuster ensuite). Supprimer l'objet retire tous ses rectangles.
- Les nouveaux objets reprennent les propriétés Tiled de leurs voisins (types, réglages d'ambiance),
  ce qui garde les cartes lisibles dans Tiled.
- Murs, sols et mobilier restent édités dans Tiled (peinture des tuiles : phase suivante).

## Conséquences
- Images des cartes servies en lecture seule par `GET /api/files/*` (PNG du dossier de contenu).
- Relancer `pnpm map:generate` / `pnpm map:benchmark` écrase toujours les retouches faites dans le
  studio (les générateurs restent la source des cartes d'origine).
