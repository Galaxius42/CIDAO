# 0014 — Cartes multiples, portes et objets interactifs

**Statut** : acceptée (2026-12)

## Contexte
Le jeu ne chargeait que la carte de départ. Le porteur du projet veut des portes, des interrupteurs et
des objets qu'on actionne (au clavier ou en cliquant), et plusieurs cartes reliées par des passages.

## Décision
- **Comportement dans le contenu, emplacement dans la carte.** `interactables.json` (schéma zod dans
  `core`) décrit chaque objet : type, invite, condition et message de verrouillage, effets (ceux des
  dialogues), portes ouvertes, dialogue, passage `go { map, spawn }`, usage unique. La carte Tiled porte un
  rectangle du même nom dans le calque d'objets `Interactions` — un par rendu (classique, LPC).
- **État dans la sauvegarde** : une porte ouverte ou un objet utilisé pose le drapeau `<id>-utilise`.
  Pas de nouveau champ de sauvegarde ; les conditions existantes (`flag`) peuvent s'en servir.
- **Règles pures** (`core/src/interactions.ts`) testées en Vitest ; le moteur ne fait qu'afficher, bloquer
  et animer. L'XP d'un objet n'est donnée qu'une fois.
- **Changement de carte = relance de la scène `World`** avec `{ map, spawn }`, après un fondu et une
  sauvegarde. Plus simple et plus sûr qu'un chargement à chaud (listeners, physique, lumières repartent à zéro).
- **Visuel des portes** : porte animée LPC Revised (Lanea Zimmerman, Eliza Wyatt, OGA-BY 3.0) extraite par
  `pnpm art:lpc`, déclarée aussi dans le pack classique (échelle 1/2). Les autres objets s'appuient sur le
  mobilier existant de la carte (pas d'art procédural).
- **Validation** : références croisées (`crossReferenceIssues`) et cohérence carte ↔ contenu
  (`mapContentIssues`) dans `pnpm content:validate`.

## Conséquences
- Une nouvelle carte doit exister pour chaque rendu (pack de contenu en 16 px, pack d'art LPC en 32 px) ;
  l'éditeur de cartes du studio (phases suivantes) devra écrire les deux.
- Le mode classe ne transmet pas la carte : les avatars d'une autre carte sont masqués d'après leur zone.
