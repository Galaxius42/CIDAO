# ELEMENTA — Document de conception (GDD)

ELEMENTA est un RPG 2D éducatif de chimie (collège, lycée, programmes français). Ce document décrit ce
qui est **jouable aujourd'hui** et ce qui reste **prévu** ; les décisions techniques sont dans `adr/`,
l'univers fictif dans [`lore.md`](lore.md), le format du contenu dans [`content.md`](content.md).

## 1. Deux modes

| Mode | Pour qui | Contenu | État |
| --- | --- | --- | --- |
| **Académie** | classe, enseignant·e | quêtes courtes, 6 ateliers (atome, équations, états, tableau périodique, ions, pH), défis en direct, mode expert | jouable |
| **Aventure** | élève seul·e | campagne scénarisée en chapitres et régions, collecte, analyses, fabrication, carnet, rencontres-énigmes, tenues | **1 chapitre jouable** (rivière d'Argent) |

Les deux modes partagent la même sauvegarde, les mêmes mini-jeux et le même monde : l'Aventure part de
l'académie (tableau des missions, au fond du couloir).

## 2. Boucle de jeu (Aventure)

1. **Explorer** une région, parler aux personnages, lire les panneaux.
2. **Collecter** (prélèvements, minéraux, végétaux) — certains gisements demandent un outil.
3. **Analyser / fabriquer** à une station : la recette ouvre un **mini-jeu existant** sur une cible
   précise (ex. pH de l'eau de l'aval), ou consomme des ingrédients et un outil (mortier).
4. **Comprendre** : chaque découverte remplit le **carnet scientifique** (fiches avec statut
   « validé », « à vérifier » ou « fiction »).
5. **Résoudre une rencontre** : une situation à risque (cuve qui fuit) se règle par raisonnement
   (choix argumentés), par un objet fabriqué, puis par une mesure. Pas de combat, pas de mort : une
   erreur coûte une explication et fait monter la jauge narrative, jamais la progression.
6. **Récompenses** : XP, badges, tenues (apparence du personnage), accès à de nouvelles zones.

## 3. Systèmes

| Système | Où | Notes |
| --- | --- | --- |
| Inventaire (Sac, touche **I**) | `aventure/items.json` | catégories, rareté, objets-clés, piles ; volet science/fiction séparé |
| Journal (touche **J**) | `campaign.json` + quêtes | chapitres (verrouillé, disponible, en cours, terminé), quêtes par catégorie (principale, personnage, collection…) avec indice de l'objectif courant |
| Carnet (touche **C**) | `codex.json` | fiches débloquées par l'effet `discover`, statut affiché |
| Apparence | `cosmetics.json` | tenues = feuilles de personnage du pack d'art ; portrait du HUD mis à jour |
| Stations | interactable `station` + `recipes.json` | recettes chaînées (`requires`), outils, activité mini-jeu, consignes de sécurité |
| Rencontres | interactable `encounter` + `encounters.json` | phases `choice` / `item` / `minigame`, point de reprise sauvegardé |
| Collecte | interactable `resource` | outil requis, quantité, renouvelable ou épuisable (marqueur masqué) |

## 4. Campagne pilote : « L'équilibre brisé » (3e)

- **Prologue — l'Académie** : les trois quêtes historiques (éveil de l'atome, ateliers de Bécher,
  équilibre des réactions).
- **Chapitre 1 — Le mystère de la rivière d'Argent** (jouable) :
  1. Avis au tableau des missions → kit de prélèvement → rencontre de **Maëlle** au camp du pont.
  2. Prélèvements amont, pont, aval ; mesure du pH à la station de terrain (amont 7, pont 7,
     aval 4 : l'eau devient acide en aval de la canalisation).
  3. Test des ions sur l'eau de l'aval : précipité bleu → ions cuivre II.
  4. Rapport à Maëlle → accès au **complexe abandonné** et mortier.
  5. Poudre de calcaire (2 calcaires + mortier) pour neutraliser l'acide.
  6. Complexe : journal de bord, gants, coffre (code = numéro atomique du cuivre, 29), clé de la cuve.
  7. **Rencontre « Cuve instable »** : origine de la fuite, geste sûr (fermer la vanne), neutralisation
     au calcaire, vérification du pH du bassin (7).
  8. Bureau du chercheur : **cristal de Résonance** (fiction) → rapport à la Pr Ionis.
  - Récompenses : 300 XP, badge « Gardien·ne de la rivière », tenue d'hydrologue.
- **Quêtes secondaires** : « Les couleurs de la rive » (Maëlle : pigments végétaux), « Les pierres de la
  rivière » (Sacha : collection de minéraux, test des carbonates, badge « Géologue amateur »).
- **Suite** : chapitres suivants en préparation (autres régions, autres cristaux).

Notions mobilisées (3e) : pH et acidité, tests caractéristiques d'ions, réaction acide / carbonate,
transformations chimiques, sécurité (gants, ne pas mélanger, prévenir un adulte), démarche
d'investigation (témoin amont / aval).

## 5. Principes pédagogiques

- **La science est toujours vraie, la fiction toujours signalée.** La Résonance n'explique aucun
  phénomène chimique ; les fiches du carnet portent leur statut.
- **Simulations virtuelles uniquement** : aucune manipulation à reproduire chez soi ; les consignes de
  sécurité accompagnent chaque recette concernée.
- **L'erreur enseigne** : chaque mauvais choix renvoie une explication ; les indices sont à la demande.
- **Pas de dépendance à une IA payante** : tout le contenu est écrit et versionné dans le pack.

## 6. Contrôles

Déplacement flèches/ZQSD, **E** / Espace / Entrée pour interagir (ou clic à portée), **I** sac,
**J** journal, **C** carnet, Échap pour fermer. Boutons équivalents dans le HUD (tactile).

## 7. Hors périmètre actuel

Voir [`limits.md`](limits.md#mode-aventure) : éditeurs studio dédiés à l'aventure, chapitres suivants,
artisanat libre, commerce, multijoueur en aventure, peinture des tuiles.
