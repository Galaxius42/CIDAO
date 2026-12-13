# Pipeline des ressources graphiques

La refonte graphique (v2) sépare **ce que le jeu affiche** de **ce que le contenu désigne**.
Un PNJ du contenu s'appelle `professeure-ionis` et porte `"sprite": "npc-ionis"`. Ce nom est un
**identifiant graphique** : le *pack d'art* actif dit quel fichier, quel cadrage et quelles animations
lui correspondent. Changer d'artiste ne touche ni aux quêtes, ni aux dialogues, ni aux sauvegardes.

```
content/packs/…/npcs.json      sprite: "npc-ionis"             (identifiant métier → graphique)
content/art/<pack>/artpack.json  npc-ionis → characters/npc-ionis.png, 64×64, anim. walk/idle…
content/art/<pack>/…             fichiers PNG, cartes Tiled
```

## Packs d'art

| Pack | Taille de tuile | Contenu | Dans Git |
| --- | --- | --- | --- |
| `classic` | 16 px | art historique généré (conservé comme repli et pour comparaison) | oui |
| `lpc` | 32 px | **Art Benchmark** : personnages ULPC et décors LPC Revised (artistes, licences libres) | oui |
| `vendor-*` | 16/32/48 px | packs achetés ou sous licence non redistribuable, importés localement | **non** (`.gitignore`) |

- Choix du pack : `?art=lpc` dans l'adresse, sinon le réglage « Style graphique », sinon `classic`.
- **Repli** : chaque pack peut nommer un `fallback`. Une ressource absente (ex. le robot Bécher en LPC)
  est prise dans le pack suivant (`lpc` → `classic`). Un pack absent du disque (pack commercial non
  importé sur ce poste) retombe sur `classic` sans erreur.
- Le schéma (`packages/core/src/art.ts`, testé) décrit pour chaque ressource : catégorie (`character`,
  `prop`, `tileset`, `portrait`, `ui`, `fx`), fichier, normal map facultative, source et licence.
  - Personnages : cadre, ancre (pieds), boîte de collision, hauteur visible, animations nommées
    `walk-<dir>`, `stand-<dir>`, `idle-<dir>`, `emote-<dir>`, `sit-<dir>`, portrait.
  - Objets : ancre, boîte de collision (indépendante de l'image), décalage de tri, calque
    (`floor`, `object`, `wall`), occultation, lumière portée (couleur, rayon, intensité, décalage).
- `pnpm content:validate` vérifie chaque pack : fichiers présents, personnages du contenu résolus,
  spawns des cartes, et **refuse un pack non redistribuable suivi par Git**.

## Ressources d'artistes intégrées (pack `lpc`)

Les fichiers sont découpés et assemblés depuis les planches originales, jamais redessinés.

```bash
pnpm art:lpc        # personnages (ULPC) + décors (LPC Revised), sources clonées dans .cache/art-sources
pnpm map:benchmark  # carte Tiled de l'Art Benchmark (placement du mobilier, lumières, zones)
```

- `tools/assets/lpc-characters.json` contient les recettes des personnages : corps, tête, coiffure,
  vêtements et couleurs des palettes officielles. `lpc-characters.ts` compose les calques dans l'ordre
  `zPos` du générateur et produit une feuille de 9 × 16 cadres de 64 px (marche, repos, émotion, assis,
  quatre directions), un portrait et les crédits de chaque calque.
- `tools/assets/lpc-environment.ts` découpe dans LPC Revised : sols, murs peints de 3 tuiles de haut,
  lambris, fenêtres, dessus de murs et 35 meubles et objets. Il en tire un tileset, des PNG d'objets
  rognés, `props.json` et le registre `artpack.json`.
- Seuls éléments calculés : dégradés d'ombre portée au pied des murs, contours de dessus de mur aplatis
  à la couleur de fond. Ce sont des traitements, pas des dessins.

## Ajouter un personnage depuis le studio

Pour **un** personnage (feuille faite avec le générateur ULPC, dessin personnel), pas besoin de ce
pipeline : éditeur de personnage du studio → **Importer une apparence…** (voir `docs/content.md`). Le
serveur (`POST /api/art/appearances`) contrôle le PNG (format reconnu d'après ses dimensions, licence
publiable, crédits), copie les fichiers dans `content/art/lpc/characters/` (ou `classic/`) et déclare
l'apparence dans les registres `lpc` **et** `classic`, avec une source `studio-<id>`.
Formats et gabarits : [`personnages.md`](personnages.md). `pnpm art:lpc` conserve ces apparences (sources `studio-*`) quand il régénère le registre LPC.

## Importer un pack acheté ou téléchargé

1. Déposer l'archive **telle quelle** dans `assets-inbox/`. Ce dossier est ignoré par Git ; seul son
   README est suivi.
2. Lancer l'import :

   ```bash
   pnpm assets:import assets-inbox/moderninteriors-win.zip --pack vendor-limezu-interiors \
     --title "Modern Interiors" --license commercial --author LimeZu \
     --url https://limezu.itch.io/moderninteriors --tile 32
   ```

   Sans chemin, tout le contenu de `assets-inbox/` est importé. `--dry-run` montre seulement le classement.
3. L'outil :
   - extrait les ZIP, y compris les ZIP imbriqués ;
   - classe chaque fichier : tileset, personnage, portrait, objet isolé, normal map (`_n.png`), export
     Aseprite (JSON + PNG), atlas JSON, carte ou tileset Tiled, source `.aseprite` (à exporter), licence ;
   - copie les fichiers dans `content/art/<pack>/` avec des noms sûrs pour le web, en gardant l'arborescence ;
   - écrit `manifest.json` : type deviné, dimensions, SHA-256 et chemin d'origine de chaque fichier ;
   - crée ou complète `artpack.json` : les tilesets et les objets isolés sont déclarés automatiquement
     (ancre en bas au centre, collision sur la base). Le pack retombe par défaut sur `lpc` ;
   - met à jour le registre `content/art/licenses.json` : pack, source, auteurs, licence,
     redistribuable, publié ou non ;
   - **refuse** d'importer un pack `commercial` dont le dossier n'est pas exclu de Git. Un pack
     commercial doit s'appeler `vendor-…`.
4. Associer les **personnages** : leurs feuilles sont listées dans `manifest.json > toMap`. Le cadrage
   et l'ordre des animations varient d'un artiste à l'autre, il faut donc compléter `artpack.json` à la
   main. L'ancre se place aux pieds ; les animations utilisent les noms ci-dessus.

   ```json
   { "id": "player", "category": "character", "source": "modern-interiors", "file": "characters/adam.png",
     "frame": { "width": 32, "height": 64 }, "anchor": { "x": 16, "y": 62 }, "visibleHeight": 54,
     "body": { "x": -9, "y": -8, "w": 18, "h": 9 },
     "animations": { "walk-down": { "frames": [24,25,26,27,28,29], "fps": 10 }, "stand-down": { "frames": [3] } } }
   ```

5. Essayer avec `http://localhost:5173/?art=vendor-limezu-interiors`, puis lancer `pnpm content:validate`.
   Pour une carte propre au pack, ajouter `"maps": { "academie": "maps/academie.tmj" }`. Les calques
   attendus sont décrits dans [level-design.md](level-design.md).

Formats acceptés : PNG (tuiles de 16, 32 ou 48 px, feuilles de sprites, objets isolés, portraits,
normal maps), exports Aseprite (`File › Export Sprite Sheet`, JSON *Hash* ou *Array*), atlas JSON
(TexturePacker, Phaser), Tiled `.tmj`/`.tsj`. Les `.tmx`/`.tsx` sont inventoriés ; il faut les
réenregistrer en JSON depuis Tiled. Les `.aseprite` sont inventoriés ; il faut les exporter en PNG + JSON.

## Packs recommandés (à télécharger ou acheter)

Les ressources libres de **LPC** couvrent l'architecture, le mobilier de bureau et de bibliothèque et
les personnages. Il **manque** du matériel de laboratoire crédible (hotte, verrerie variée, tableau
périodique mural, tableau blanc, paillasses carrelées), des portes animées, un robot pour Bécher, des
icônes d'interface, de la musique et des bruitages. Aucun dépôt libre analysé n'atteint le niveau
attendu pour ces éléments (voir [assets-licenses.md](assets-licenses.md)). Les sites itch.io,
kenney.nl et opengameart.org ne sont pas joignables depuis l'environnement de développement :
**prix et contenus sont à vérifier sur les pages avant achat**.

| Priorité | Pack | Pourquoi | Prix indicatif | Où déposer l'archive |
| --- | --- | --- | --- | --- |
| 1 | **LimeZu — Modern Interiors** <https://limezu.itch.io/moderninteriors> | Intérieurs modernes très complets en 16, 32 et 48 px : salle de classe, bibliothèque, bureaux, cuisine, salle de bain, hôpital… Générateur de personnages animés. Même artiste pour tout : cohérence. | prix libre (minimum ≈ 1,50 €) ; version complète payante | `assets-inbox/limezu/` puis `--pack vendor-limezu-interiors --tile 32` |
| 2 | **LimeZu — Modern User Interface** <https://limezu.itch.io/modernuserinterface> | Cadres, boutons, icônes cohérents avec Modern Interiors | ≈ 6 € | `assets-inbox/limezu-ui/` puis `--pack vendor-limezu-ui` |
| 3 | **void-arts2 — Laboratory tileset 32×32** <https://void-arts2.itch.io/laboratory-tileset> | Paillasses, verrerie, hottes : le cœur du labo de chimie | ≈ 3 € | `assets-inbox/lab/` puis `--pack vendor-lab --tile 32` |
| 4 | **2DPIXX — Modern School Game Kit** <https://2dpixx.itch.io/modern-school-game-kit-base-tileset> | École moderne : couloirs, casiers, salles de classe, tableaux | ≈ 12 € | `assets-inbox/school/` puis `--pack vendor-school` |
| option | **marceles — Land of Pixels Laboratory** <https://marceles.itch.io/land-of-pixels-laboratory-tileset-pixel-art> | Laboratoire, licence CC-BY 4.0, donc **publiable** dans le dépôt | gratuit | `assets-inbox/lop-lab/` puis `--pack lop-lab --license CC-BY-4.0` |
| option | **kauzz — Modern Study Time** <https://kauzz.itch.io/modern-study-time> | Bureaux d'étude, bibliothèque | à vérifier | `assets-inbox/kauzz/` |
| option | **LimeZu — Modern Exteriors** <https://limezu.itch.io/modernexteriors> | Façade et cour de l'académie, pour une future carte extérieure | ≈ 5 € | `assets-inbox/limezu-ext/` |

Recommandation : **Modern Interiors (32 px) + le tileset de laboratoire**. Avec ces deux packs,
l'académie peut passer entièrement sur un même style. Le pack `lpc` reste le repli libre et publiable.
Les licences LimeZu permettent l'usage dans un jeu, y compris commercial, avec crédit, mais **interdisent
la redistribution des fichiers**. Ces fichiers restent donc dans `content/art/vendor-*` (non suivi), et
le déploiement les copie séparément.

**Ne pas utiliser** : les ressources tirées de jeux commerciaux (Eastward, CrossCode, Sea of Stars…), les
« rips » et les packs sans licence explicite.
