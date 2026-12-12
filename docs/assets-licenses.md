# Ressources graphiques : provenance et licences

Le dépôt est **public**. Les seules ressources tierces publiées sont des ressources sous licence
libre, accompagnées de leurs crédits. Les packs commerciaux restent sur le poste (`content/art/vendor-*`,
`assets-inbox/`, tous deux exclus de Git). `pnpm content:validate` échoue si un pack non redistribuable
est suivi par Git.

## Publiées dans le dépôt

| Pack / dossier | Source | Auteurs | Licence | Crédits détaillés |
| --- | --- | --- | --- | --- |
| `content/art/lpc/characters` | [Universal LPC Spritesheet Character Generator](https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator) (révision `5062450`) | 19 artistes, dont bluecarrot16, Eliza Wyatt, Johannes Sjölund (wulax), Matthew Krohn (makrohn), Stephen Challener (Redshrike), Pierre Vigier, JaidynReiman, Benjamin K. Smith… | selon le calque : CC-BY-SA 3.0, GPL 3.0, OGA-BY 3.0, CC-BY 3.0, CC0. Les feuilles composées restent sous **CC-BY-SA 3.0** | `content/art/lpc/credits-characters.json` (auteurs, licences et URL par calque) |
| `content/art/lpc/tilesets`, `content/art/lpc/props` | [LPC Revised](https://github.com/justgook/LPC-rework) (révision `3d14b97`) | Eliza Wyatt (ElizaWy / DeathsDarling), Lanea Zimmerman (Sharm), Richard Kettering (Jetrel), Hyptosis, bluecarrot16, YuriNikolai… | **OGA-BY 3.0** : usage libre, y compris commercial, avec attribution | `content/art/lpc/CREDITS-lpc-revised.md` |
| `content/art/classic`, `apps/game/public/assets` | ELEMENTA (générateurs `tools/art`) | projet | celle du projet | — |

Obligations : citer les auteurs (écran « Crédits », ce fichier, fichiers de crédits joints) et, pour
les feuilles de personnages dérivées de calques CC-BY-SA, garder cette licence sur ces feuilles.
Le code du jeu n'est pas concerné : une image chargée par le moteur n'en est pas une œuvre dérivée.

## Dépôts analysés pour la refonte (décembre 2026)

Tous ont été examinés par clone ciblé (`--filter=blob:none`, sparse-checkout) : contenu réel des
fichiers, planches de contrôle, provenance et licences.

| Dépôt | Contenu réel | Qualité / adéquation | Licence | Décision |
| --- | --- | --- | --- | --- |
| [shorepine/kenney](https://github.com/shorepine/kenney) | ≈ 53 000 fichiers, miroir des packs Kenney | Style plat et simplifié (Roguelike Indoors, RPG Urban 16 px), vue de dessus sans profondeur 3/4 | CC0 | non retenu : pas le niveau artistique visé |
| [Tiddybub/2d-assets](https://github.com/Tiddybub/2d-assets) | 1 101 packs (Kenney et OpenGameArt), un `SOURCE.md` chacun | Très hétérogène ; aucun intérieur d'école ou de labo en 3/4 de niveau professionnel | CC0 majoritairement | non retenu (quelques objets isolés seulement) |
| [justgook/LPC-rework](https://github.com/justgook/LPC-rework) (« LPC Revised ») | Murs peints, lambris, fenêtres, sols, mobilier moderne (bureaux, bibliothèques, plan de travail, éviers, frigo, distributeurs, lampes, plantes, canapés, tapis, tableaux) | Travail d'artistes, 32 px, perspective 3/4 cohérente, crédits par dossier | OGA-BY 3.0 | **retenu** (décors) |
| [OpenGameArt/LiberatedPixelCup](https://github.com/OpenGameArt/LiberatedPixelCup) | Base LPC 2012 (tuiles de Sharm, château) | Majoritairement médiéval ; remplacé par LPC Revised | CC-BY-SA 3.0 / GPL 3 | non retenu |
| [Universal-LPC-Spritesheet-Character-Generator](https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator) | Calques de corps, têtes (dont âgées), yeux, ≈ 100 coiffures, vêtements modernes, lunettes, blouse ; palettes officielles ; animations marche, repos, émotion, assis… | Proportions et animations cohérentes avec LPC Revised | CC-BY-SA 3.0 / GPL 3 / OGA-BY 3.0 (CREDITS.csv) | **retenu** (personnages) |

Manques constatés, et pour lesquels un achat est recommandé (voir [asset-pipeline.md](asset-pipeline.md)) :
le matériel de laboratoire (hotte, verrerie variée, tableau périodique, tableau blanc), le robot Bécher
(il garde son sprite historique par repli), les portes, les icônes d'interface, la musique et les bruitages.

## Packs commerciaux

Le registre `content/art/licenses.json` est créé par `pnpm assets:import`. Il recense les packs
importés sur un poste : titre, auteurs, licence, URL, redistribuable ou non, publié ou non.
Pour un pack commercial, il ne contient que des métadonnées, jamais de fichier du pack.
