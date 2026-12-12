# Direction artistique (v2) et design system de l'interface

![Ancien rendu](images/art-v2/01-ancien-rendu.png)
![Art Benchmark](images/art-v2/03-nouveau-avec-effets.png)

## Principes

1. **Des ressources d'artistes, pas des textures générées.** Personnages, mobilier et décors viennent de
   planches dessinées par des artistes (licences libres ou packs achetés). Le code se limite aux
   traitements : découpe, assemblage, recoloration avec les palettes d'origine, placement, ombres de
   contact, lumières et particules d'ambiance.
2. **Une seule échelle, une seule perspective.** Tuiles de 32 px, vue 3/4. Les murs montrent une façade
   de 3 tuiles de haut et un dessus sombre. Les personnages mesurent environ 1,5 tuile.
   On ne mélange jamais des ressources d'échelles différentes dans une même pièce.
3. **Profondeur par la construction, pas par les effets.** Les personnages sont triés par les pieds, le
   mobilier haut s'efface quand on passe derrière, chaque meuble a une ombre de contact et les murs
   projettent une ombre au sol. Les calques `Foreground` et `Ceiling` passent devant les personnages.
4. **Lumière motivée.** Chaque lumière vient d'un objet visible : fenêtre, lampadaire, lampe de bureau,
   applique, écran, plafonnier. Chaque pièce a sa teinte ambiante : bibliothèque chaude, hall neutre,
   labo froid. Pas de halo ajouté sans source. Le bloom et le vignettage ne s'activent qu'en qualité
   « élevée », et restent discrets.
5. **Lisibilité d'abord.** Le joueur, les PNJ et les objets interactifs se détachent du sol. L'interface
   ne recouvre pas l'action ; les textes pédagogiques sont dans une police lisible.

## Lieux de l'Art Benchmark

| Pièce | Ambiance | Éléments |
| --- | --- | --- |
| Bibliothèque | bois, lumière chaude des fenêtres et des lampes | rayonnages, tables de lecture, fauteuils, horloge, tapis |
| Grand hall | carrelage beige, lumière du jour | accueil, canapés, plantes, distributeurs, fontaine à eau, tableaux |
| Laboratoire | carrelage blanc, plafonniers froids | paillasses avec éviers, armoires vitrées, verrerie, établi, frigo, ordinateurs |
| Couloir des sciences | parquet en chevrons, appliques murales | bancs, plantes, poubelles, tableaux |

## Design system de l'interface (thème v2)

Activé par `<html data-ui="v2">` dès qu'un pack d'art autre que `classic` est chargé
(`apps/game/src/ui/theme-v2.css`). L'interface classique n'est pas modifiée.

| Jeton | Valeur | Usage |
| --- | --- | --- |
| `--bg` | `#101B23` | fond, champs, pistes de barres |
| `--surface` | `#1C2D35` | panneaux (HUD, dialogue, ateliers, toasts) |
| `--teal` | `#7CD5C4` | action principale, focus, progression, sélection |
| `--blue` | `#62A8E5` | information, badges |
| `--sand` | `#D9BA78` | quêtes, niveau, récompenses |
| `--ink` | `#EDF5F3` | texte |

- **Typographie** : Inter partout (`--font-pixel` pointe aussi vers Inter), avec `font-feature-settings`
  `zero` (0 barré), `cv05` (l à queue) et `cv08` (I à empattements). Ainsi Z/2, O/0 et I/l/1 ne se
  confondent pas dans les formules. Chiffres tabulaires pour les valeurs.
- **Surfaces** : aplats opaques, bordure de 1 px, rayon de 8 à 10 px, ombre courte. Pas de flou
  d'arrière-plan, pas de dégradé violet, pas de lueur.
- **États** : la couleur n'est jamais le seul indice. L'étape courante d'une quête est soulignée,
  l'élément sélectionné porte une barre latérale et le focus clavier un contour de 2 px.
- **Ateliers** : les panneaux React et les scènes Phaser (fond, paillasse, textes) utilisent les mêmes
  jetons (`labColors()`, `labFont()` dans `LabScene.ts`).

## Accessibilité

Réglages (menu principal et pause) :

- taille du texte : 100, 115 ou 130 % ; toutes les tailles en `rem` suivent ;
- **mouvements réduits** : coupe les animations CSS, les particules, les scintillements et les fondus.
  Il est activé d'office si le système le demande ;
- qualité : économie, standard ou élevée ;
- quatre volumes : musique, ambiance, effets, interface.

Le jeu se joue au clavier ou au toucher, en paysage comme en portrait (captures 08 et 09).
Les tests d'ions affichent l'aspect de la solution et les observations, jamais l'ion attendu, en jeu
comme dans les défis de classe.

## Captures de référence

`docs/images/art-v2/` est produit par `e2e/art-benchmark.spec.ts` :

1. ancien rendu
2. nouveau rendu sans effets
3. nouveau rendu avec effets
4. HUD
5. dialogue
6. laboratoire
7. atelier modernisé
8. mobile en paysage
9. mobile en portrait
