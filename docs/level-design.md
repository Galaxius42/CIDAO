# Level design : cartes en couches (packs d'art v2)

La carte de l'Art Benchmark (`content/art/lpc/maps/academie.tmj`) est générée par
`tools/map/generate-benchmark.ts` et s'ouvre dans Tiled 1.10 ou plus récent. On peut la retoucher
dans Tiled ; si on préfère le générateur, on le relance avec `pnpm map:benchmark`. Une carte de pack
remplace la carte du contenu pour le même identifiant métier (`maps: { "academie": … }` dans
`artpack.json`) : les PNJ, quêtes et zones gardent leurs identifiants.

## Calques

| Groupe | Calque | Type | Rôle |
| --- | --- | --- | --- |
| Sol | `Ground` | tuiles | sols (variantes pondérées, carrelage en motif régulier) |
| Sol | `Ground Details` | tuiles | tapis, marquages, salissures |
| Murs | `Wall Base` | tuiles | façades de murs (3 tuiles de haut), lambris |
| Murs | `Wall Details` | tuiles | fenêtres, plinthes |
| Murs | `Static Shadows` | tuiles | ombres portées des murs (jamais éclairées) |
| Scène | `Furniture` | objets-tuiles | mobilier (tileset de collection d'images `props`) |
| Scène | `Objects` | objets-tuiles | petits objets posés (lampes, ordinateurs…) |
| Scène | `Entities` | points | `player-start`, `npc-ionis`, `npc-leo`, `npc-becher` (propriété `facing`) |
| Dessus | `Foreground` | tuiles | éléments devant les personnages (montants de porte…) |
| Dessus | `Ceiling` | tuiles | dessus des murs (autotuile, Wang set « Murs ») |
| Logique | `Lighting` | points | lumières : `color`, `radius`, `intensity`, `shaft` (rayon de fenêtre) |
| Logique | `Effects` | zones/points | `effect` = `dust` (poussière dans la lumière) ou `bubbles` (paillasses) |
| Logique | `Collisions` | rectangles | collisions des murs, **indépendantes de l'affichage** |
| Logique | `Interactions` | rectangles | portes (`kind=door`, `to`) |
| Logique | `Navigation` | polyligne | chemin de visite pour la caméra et les futurs PNJ mobiles |
| Logique | `Audio Zones` | rectangles | `ambience` (library, hall, lab, corridor), `volume` |
| Logique | `Zones` | rectangles | pièces : `title`, `ambient` (lumière ambiante), étalonnage `grade-*` |

## Règles

- **Mobilier** : on pose des objets-tuiles qui portent la propriété `asset` (identifiant du registre).
  L'ancre de l'objet est en bas au centre, et c'est ce point qui sert au tri. Les collisions viennent
  du registre (`collision`, souvent la base du meuble), pas de l'image : on peut passer derrière le
  haut d'une armoire.
- **Objets posés** sur une table : `sortOffset` (24 px) pour qu'ils restent devant la table.
- **Portes** : deux tuiles de large au minimum, pour qu'on passe sans accrocher.
- **Lumières** : 16 au maximum dans le champ de la caméra (limite WebGL du moteur). On place une
  lumière par fenêtre et une par lampe ; jamais une lumière sans objet visible.
- **Pièces** : la zone (`Zones`) couvre sol et façades, pour que le titre et l'ambiance changent au
  passage de la porte.
- Identifiants en kebab-case ; libellés (`title`) en français.
