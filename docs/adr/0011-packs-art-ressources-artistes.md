# 0011 — Refonte graphique : packs d'art, ressources d'artistes, cartes en couches

**Statut** : acceptée (2026-12)

## Contexte
L'art pixel généré par code (ADR 0004) n'atteint pas la qualité attendue. La refonte exige des
ressources d'artistes en perspective 3/4, une interface moderne et la possibilité d'intégrer des packs
achetés, sans publier de fichiers commerciaux dans un dépôt public ni toucher au contenu pédagogique.

## Décision
- **Registre de packs d'art** (`packages/core/src/art.ts`) : les identifiants graphiques du contenu
  (`sprite`) sont résolus par le pack actif, avec chaîne de repli (`vendor-*` → `lpc` → `classic`).
  Les sources et licences sont déclarées ; un pack non redistribuable suivi par Git est refusé.
- **Pack libre `lpc`** (32 px) : personnages composés depuis l'Universal LPC Spritesheet Character
  Generator, décors et mobilier extraits de LPC Revised. Outils de composition reproductibles, crédits joints.
- **Packs commerciaux** : importés par `pnpm assets:import` depuis `assets-inbox/` vers
  `content/art/vendor-*`, tous deux exclus de Git.
- **Cartes en couches** (groupes Sol, Murs, Scène, Dessus, Logique), mobilier en objets-tuiles,
  collisions séparées de l'affichage, tri par les pieds, lumières portées par les objets.
- **Génération procédurale limitée** au placement, aux ombres, aux particules, aux lumières et au
  traitement d'images existantes. Elle n'est jamais la source des personnages, du mobilier ou du décor.
- L'art `classic` et sa carte restent le défaut jusqu'à validation de la nouvelle direction.

## Conséquences
- Changer d'artiste = importer un pack et compléter les personnages dans `artpack.json`.
- Les sauvegardes restent compatibles : la position n'est reprise que sur la même disposition de carte.
- Les feuilles de personnages LPC restent sous CC-BY-SA 3.0 ; les crédits sont affichés en jeu.
- Le labo manque encore de matériel de chimie et le robot Bécher garde son sprite historique : voir la
  liste d'achats dans `docs/asset-pipeline.md`.
