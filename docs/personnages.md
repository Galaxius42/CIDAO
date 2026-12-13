# Cahier des charges — feuilles de personnage

Ce document fixe le **cadre exact** d'une apparence de personnage importable depuis le studio
(éditeur de personnage → **Importer une apparence…**). Tout ce qui suit est lu par le code
(`packages/core/src/appearance.ts`) : une feuille qui respecte ces règles s'affiche sans réglage.

Les gabarits sont dans [`art-kit/personnages/`](art-kit/personnages/) (régénérés par `pnpm art:guides`).

## 1. Choisir le format

| Format | Taille du PNG | Frame | Pour qui | Animations reprises |
| --- | --- | --- | --- | --- |
| **ULPC « universel »** (recommandé) | **832 × 3456 px** (ou 832 × 1344 au minimum) | 64 × 64 | personnage fait avec le générateur ULPC | marche + repos ; attente, émotion, assis si présentes |
| **LPC ELEMENTA** | **576 × 1024 px** | 64 × 64 | feuille dessinée à la main dans le style LPC, ou recomposée | marche, repos, attente, émotion, assis |
| **Classique** | **64 × 96 px** | 16 × 24 | petit personnage du style historique 16 px | marche + repos |

Toute autre taille est refusée avec un message qui rappelle ces trois formats. Le format est reconnu
**uniquement d'après la largeur et la hauteur** : une feuille au bon format mais mal rangée sera acceptée
et s'animera de travers. Il faut donc respecter les lignes ci-dessous.

## 2. Règles communes (tous formats)

- **PNG 32 bits (RGBA), fond transparent.** Pas de JPEG, pas de fond coloré.
- **Pas de marge ni d'espacement** entre les frames : la frame (c, l) commence à `x = c × largeur`,
  `y = l × hauteur`.
- **Taille réelle, sans agrandissement** : 1 pixel dessiné = 1 pixel du fichier. Ne pas exporter « ×2 ».
- **Même cadrage dans toutes les frames** : les pieds sur la même ligne, le corps centré
  horizontalement (sinon le personnage « saute » d'une frame à l'autre).
- Rien ne déborde sur la frame voisine.
- Pixel art net : pas de lissage, pas d'ombre portée au sol (le jeu ajoute une ombre ovale).
- Licence publiable : création personnelle, CC0, CC-BY, CC-BY-SA, OGA-BY ou GPL, avec les noms des
  auteur·rices sauf pour CC0 et une création personnelle. Jamais de ressource reprise d'un jeu du commerce.

## 3. Le cadre d'une frame

![Cadre 64 × 64](art-kit/personnages/cadre-frame-64x64.png)

| Repère | LPC / ULPC (64 × 64) | Classique (16 × 24) | Rôle dans le jeu |
| --- | --- | --- | --- |
| **Ancre (pieds)** | x **32**, y **60** | x **8**, y **22,5** | point posé au sol ; tri en profondeur ; centre de l'ombre |
| **Haut de la tête** | **46 px** au-dessus de l'ancre (y = 14) | **22 px** au-dessus (y ≈ 0) | place la bulle « E », le marqueur de quête, les pseudos |
| **Collision** | 18 × 9 px, de x 23 à 41, y 52 à 61 | 10 × 6 px, de x 3 à 13, y 16 à 22 | boîte qui bloque (joueur·euse) |
| **Portrait par défaut** | carré 32 × 32 en x 16, y 8 de la frame « repos · bas » | 16 × 16 en haut de la 1re frame | découpé si aucun portrait n'est fourni |

Concrètement, en 64 × 64 : **les semelles touchent la ligne y = 60** (4 px de vide en dessous), le
personnage est centré sur la colonne x = 32, et le haut du crâne est vers y = 14. Les cheveux ou un
chapeau peuvent dépasser au-dessus ; la bulle sera juste un peu basse.

**Taille à l'écran** : en style LPC (tuiles de 32 px), une frame de 64 px est affichée telle quelle (le
personnage mesure environ une tuile et demie). En style classique (tuiles de 16 px), la même feuille est
affichée à **½**. Une feuille classique est affichée ×2 en style LPC (elle paraîtra pixelisée).

## 4. Format ULPC « universel » (générateur ULPC)

Feuille du *Universal LPC Spritesheet Character Generator* : **13 colonnes × 54 lignes de 64 px**
(832 × 3456). Une feuille de **21 lignes** (832 × 1344, ancien export) est acceptée mais n'a que la marche.
Une largeur plus grande, multiple de 64, est acceptée : seules les colonnes ci-dessous sont lues.

Dans chaque groupe de 4 lignes, l'ordre des directions est toujours **haut, gauche, bas, droite**.

| Lignes | Animation ULPC | Lu par ELEMENTA | Colonnes lues |
| --- | --- | --- | --- |
| 0–3 | incantation | non | — |
| 4–7 | estoc | non | — |
| **8–11** | **marche** | **oui** | **col. 0 = pose de repos (`stand`), col. 1 à 8 = cycle de marche (`walk`)** |
| 12–15 | taille | non | — |
| 16–19 | tir | non | — |
| 20 | blessé | non | — |
| 21 | escalade | non | — |
| **22–25** | **attente** (idle) | **oui**, si la feuille a au moins 26 lignes | **col. 0 et 1** |
| 26–29 | saut | non | — |
| **30–33** | **assis** | **oui**, si au moins 34 lignes | **col. 0 à 2** |
| **34–37** | **émotion** | **oui**, si au moins 38 lignes | **col. 0 à 2** |
| 38–53 | course, garde, revers, demi-taille | non | — |

Numéro de frame = `ligne × 13 + colonne`. Par exemple, la pose de repos face caméra (« bas ») est la
frame 130 (ligne 10, colonne 0).

![Feuille ULPC annotée](art-kit/personnages/exemple-ulpc.png)

**Avec le générateur** : choisir corps, tête, cheveux et vêtements, puis exporter la **feuille complète**
(PNG de 832 px de large). Garder aussi la **liste des crédits** que le générateur fournit avec la
feuille : elle se colle dans le champ « Auteur·rices » de l'import (licence CC-BY-SA 3.0 / GPL 3.0 /
OGA-BY 3.0 selon les calques). Ne pas recadrer ni redimensionner la feuille exportée. Les animations
non lues (combat, course…) peuvent rester telles quelles.

## 5. Format LPC ELEMENTA (576 × 1024)

C'est le format produit par `pnpm art:lpc` pour les personnages du jeu : **9 colonnes × 16 lignes de
64 px**, seulement les quatre animations utiles. Directions : **haut, gauche, bas, droite**.

| Lignes | Animation | Colonnes | Noms dans le jeu |
| --- | --- | --- | --- |
| 0–3 | marche | 0 = repos, 1 à 8 = cycle | `stand-<dir>`, `walk-<dir>` |
| 4–7 | attente | 0, 1 (le reste vide) | `idle-<dir>` |
| 8–11 | émotion | 0, 1, 2 (le reste vide) | `emote-<dir>` |
| 12–15 | assis | 0, 1, 2 (le reste vide) | `sit-<dir>` |

Numéro de frame = `ligne × 9 + colonne`.

![Feuille LPC annotée](art-kit/personnages/exemple-lpc.png)

## 6. Format classique (64 × 96)

**4 colonnes × 4 lignes de 16 × 24 px.** Attention, l'ordre des lignes est différent du LPC :
**0 = bas, 1 = gauche, 2 = droite, 3 = haut**. Les 4 colonnes forment le cycle de marche ; la colonne 0
sert de pose de repos.

![Cadre 16 × 24](art-kit/personnages/cadre-frame-16x24.png)
![Feuille classique annotée](art-kit/personnages/exemple-classique.png)

## 7. Animations : vitesses et usage en jeu

| Nom | Frames | Vitesse | Boucle | Utilisée aujourd'hui |
| --- | --- | --- | --- | --- |
| `stand-<dir>` | 1 (colonne 0 de la marche) | — | — | oui : personnage immobile sans attente |
| `walk-<dir>` | 8 (LPC) / 4 (classique) | 11 im/s (LPC), 8 im/s (classique) | oui | oui : déplacements ; animation « Flotte » des PNJ |
| `idle-<dir>` | 2 | 2 im/s | oui | oui : PNJ et joueur·euse au repos, si présente |
| `emote-<dir>` | 3 | 6 im/s | non (une fois) | enregistrée, pas encore jouée |
| `sit-<dir>` | 3 | 6 im/s | oui | enregistrée, pas encore jouée |

Une feuille sans attente fonctionne : le personnage reste sur sa pose de repos.

## 8. Portrait

- PNG **carré**, fond transparent ou uni, **32 × 32 px recommandé** (comme les personnages du jeu).
  Un multiple exact (64, 96, 128) est accepté ; **512 px de côté au maximum**.
- Cadrage : tête et haut des épaules, visage centré, regard face caméra.
- Affiché à 80 px dans la boîte de dialogue et le bandeau, agrandi sans lissage. Un portrait non carré
  serait déformé.
- Facultatif : sans portrait, le studio découpe le carré bleu du §3 dans la frame « repos · bas ».

## 9. Gabarits à utiliser

| Fichier | Usage |
| --- | --- |
| [`calque-ulpc-832x3456.png`](art-kit/personnages/calque-ulpc-832x3456.png) | calque de référence, taille exacte d'une feuille ULPC |
| [`calque-lpc-576x1024.png`](art-kit/personnages/calque-lpc-576x1024.png) | calque de référence, taille exacte d'une feuille LPC ELEMENTA |
| [`calque-classique-64x96.png`](art-kit/personnages/calque-classique-64x96.png) | calque de référence, taille exacte d'une feuille classique |
| `exemple-*.png` | feuille réelle annotée : nom de chaque ligne, numéros de frames lues |
| `cadre-frame-*.png` | une frame agrandie avec tous les repères |

Dans les calques : **vert** = frame lue par le jeu, **gris** = ignorée, **rose** = bord des frames,
**rouge** = ligne des pieds et ancre, **orange** = haut de la tête, **cyan** = collision.

**Dans Aseprite, LibreSprite ou Krita** : ouvrir le calque comme nouveau fichier (la taille est déjà
la bonne), régler sa grille sur 64 × 64 (ou 16 × 24), dessiner sur un calque au-dessous, puis
**masquer ou supprimer le calque de référence avant d'exporter** en PNG.

## 10. Vérifier avant d'importer

1. Taille du PNG : 832 × 3456 (ou 832 × 1344), 576 × 1024 ou 64 × 96.
2. Fond transparent, aucun pixel en dehors du personnage.
3. Directions dans l'ordre (LPC/ULPC : haut, gauche, bas, droite ; classique : bas, gauche, droite, haut).
4. Pieds sur la ligne rouge dans **toutes** les frames vertes, corps centré.
5. Frame « repos · bas » soignée : elle sert de vignette et de portrait par défaut.
6. Portrait carré (32 × 32 conseillé).
7. Licence et auteur·rices prêts (liste de crédits du générateur pour une feuille ULPC).

Dans le studio, l'aperçu de face et la ligne « Reconnue : … » confirment le format avant l'import ;
le jeu montre ensuite le personnage dans les deux styles (recharger l'onglet du jeu).

**Erreurs fréquentes** : feuille exportée ×2 (1664 px de large, refusée) ; personnage qui flotte parce
que les pieds sont au milieu de la frame ; directions inversées (personnage qui marche « en crabe ») ;
portrait rectangulaire déformé.
