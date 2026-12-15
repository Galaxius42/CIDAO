# Rendu (v2) : cartes en couches, tri en profondeur, lumière

Code : `apps/game/src/game/LayeredMap.ts` (construction de la carte), `scenes/Boot.ts` (chargement
depuis le registre), `scenes/World.ts` (personnages, caméra), `state/art.ts` (pack actif).
La carte classique (16 px) suit toujours l'ancien chemin. Le même `World` choisit entre les deux
avec `hasLayeredMap()`.

## Chargement

`Boot` lit le pack actif et ses replis. Il charge :

- les feuilles de personnages (et leurs normal maps, sauf en qualité « économie ») ;
- les tilesets (`art-tiles-<id>`) et chaque objet (`prop-<id>`) ;
- la carte brute (`art-map-<id>`).

Il crée les animations `<personnage>-<nom>` décrites dans le registre. Phaser renomme les calques
d'un groupe en `Groupe/Calque` et modifie le JSON en cache ; la carte est donc reclonée à chaque
construction.

## Profondeur

| Plage | Contenu |
| --- | --- |
| 0 à 3 | sols, détails, façades, ombres statiques |
| `floor` | tapis et objets au sol |
| `actors + y` | personnages et mobilier, triés par la coordonnée des pieds (+ `sortOffset`) |
| `above` | `Foreground`, `Ceiling` |
| `glow`, `ui` | rayons de fenêtre et particules, bulles et marqueurs |

**Occultation** : un meuble de plus de 40 px qui cache le joueur passe à 45 % d'opacité, avec un fondu.

## Lumière et qualité

| Profil | Lumières | Particules | Post-traitement |
| --- | --- | --- | --- |
| Économie | non | non | non |
| Standard | oui (sources de la carte et des objets, ambiance par pièce) | poussière, bulles | non |
| Élevée | oui | plus denses | bloom léger (seuil 0,92) et vignettage faible |

- En WebGL, les lumières passent par `this.lights.enable()` et `setLighting(true)` sur les calques
  et les objets. En Canvas, la carte s'affiche sans éclairage.
- La lumière ambiante suit la pièce (`Zones > ambient`) avec un fondu de 0,7 s, instantané si les
  mouvements sont réduits.
- Les rayons de fenêtre sont une texture de dégradé en mode additif, à opacité faible. Ce n'est pas
  un halo : chaque rayon a sa fenêtre.
- Pas de « lampe torche » sur le joueur dans les cartes en couches.

## Caméra

Zoom entier : la vue montre au moins 20 × 11 tuiles de 32 px, soit ×2 en 1280 × 720. Suivi avec un
amorti de 0,1 et une zone morte de 40 × 24 px : la caméra ne bouge pas pour un petit pas. Sur l'écran
titre, la caméra visite le centre de chaque pièce.

## Échelle

`S = tileSize / 16` (2 en LPC) met à l'échelle la vitesse, la distance de dialogue, les bulles, les
marqueurs et les textes du monde. Les positions sauvegardées sont propres à la disposition :
`player.map` vaut `academie` pour la carte classique et `academie@lpc` pour la carte LPC. Une position
d'une autre disposition est ignorée (retour au point de départ), et la sauvegarde reste valide.

## Son

`state/audio.ts` : quatre bus Web Audio (musique, ambiance, effets, interface) réglés par les volumes
du joueur. L'ambiance de pièce suit le calque `Audio Zones`. Ce sont des sons synthétiques très
discrets, en attendant un pack audio qui pourra remplacer chaque entrée sans changer les appels.
