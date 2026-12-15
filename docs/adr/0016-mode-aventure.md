# 0016 — Mode Aventure : inventaire, fabrication, carnet, rencontres, campagne

**Statut** : acceptée (2026-12)

## Contexte
Le cahier des charges directeur fait d'ELEMENTA un RPG narratif à deux modes : **Aventure** (solo,
campagne scénarisée) et **Académie** (l'existant : quêtes, ateliers, défis de classe, mode expert).
Il fallait ajouter inventaire, collecte, fabrication/analyses, carnet scientifique, rencontres,
tenues et campagne **sans reconstruire** les mécaniques existantes (six mini-jeux, dialogues,
quêtes, objets interactifs, studio) et sans mettre de contenu dans le code.

## Décision
- **Tout le contenu d'aventure est dans le pack** (`content/packs/<pack>/aventure/*.json`, référencés
  par `pack.json`) : objets, recettes, carnet, campagne, rencontres, tenues. Schémas zod et règles pures
  dans `packages/core/src/adventure.ts` + `GameSession` ; validation croisée dans `validatePack`,
  `pnpm content:validate` et le serveur.
- **Les mini-jeux existants sont les activités** : une recette ou une phase de rencontre peut demander
  « mini-jeu X, cible Y ». Le jeu ouvre l'atelier sur cette seule cible (`ChallengeRun.purpose`) ; la
  réussite déclenche la fabrication / la phase. Aucun nouveau moteur de mini-jeu.
- **Rencontres = énigmes scientifiques**, pas de combat : une jauge narrative et des phases
  (choix argumenté, objet à utiliser, mini-jeu). Les erreurs donnent une explication, jamais de
  « mort » ; la progression est sauvegardée phase par phase.
- **Nouveaux types d'objets interactifs** : `resource` (collecte, outil requis, renouvelable ou non),
  `station` (poste de recettes), `encounter` (lance une rencontre). Mêmes conditions et effets que
  les dialogues ; nouveaux effets (`giveItem`, `takeItem`, `discover`, `unlockCosmetic`, `openStation`,
  `startEncounter`, `startQuest`) et déclencheurs d'objectifs (`item`, `craft`, `discover`,
  `encounter`) ; les objectifs « d'état » se valident en cascade (`checkPassive`).
- **Sauvegarde v2** : inventaire, découvertes, recettes réalisées, rencontres, tenues ; les sauvegardes
  v1 sont migrées (champs vides).
- **Régions réservées au pack d'art LPC** : une carte peut n'exister que dans un pack d'art
  (`maps[].art: "lpc"`, sans fichier classique). Le style classique y affiche un avis au lieu d'y
  emmener. La validation n'exige les personnages d'un style que pour les cartes jouables dans ce style.
- **LPC devient le pack d'art par défaut** (`VITE_DEFAULT_ART`, défaut `lpc`) ; `classic` reste la racine
  de repli et le choix possible dans les réglages (réglages v2 : les anciens réglages sont remis à
  « défaut »). Les tests e2e historiques tournent toujours en classique.
- **Lore « Résonance » = fiction déclarée** : chaque fiche du carnet porte un statut (`valide`,
  `a-verifier`, `fiction`) affiché à l'élève ; la fiction n'explique jamais un fait chimique.

## Conséquences
- Une nouvelle région = carte LPC (générateur ou Tiled) + fichiers d'aventure ; aucun code.
- Le studio n'a pas encore d'éditeur pour objets, recettes, carnet, rencontres, campagne, tenues :
  édition JSON (validée par le serveur) en attendant.
- Les fiches scientifiques sont marquées « à vérifier » tant qu'un·e enseignant·e ne les a pas relues.
