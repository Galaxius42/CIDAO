# 0010 — Ateliers : quatre mini-jeux sur un socle commun

**Statut** : acceptée (2026-12)

## Contexte
Après le banc atomique et la balance des réactions, quatre mini-jeux couvrent d'autres notions du
cycle 4 : changements d'état, tableau périodique, tests d'identification des ions, pH. Ajouter chaque
mini-jeu « à la main » (un état dans le store, un panneau, une scène, un cas dans le studio, dans le
mode classe…) multipliait les points à modifier.

## Décision
- **Un module pur par atelier dans `packages/core`** (`matter.ts`, `periodic.ts`, `ions.ts`, `ph.ts`) :
  réponse de l'élève, vérification avec retours pédagogiques en français, contrôle du contenu
  (`matterIssues`, `ionTargetIssues`, `phIssues`) branché dans le schéma zod. Un contenu incohérent
  (objectif inatteignable avec le thermostat, ion impossible à distinguer avec les réactifs fournis,
  pH illisible au papier) est refusé par le studio, le serveur et `content:validate`.
- **`labs.ts`** donne l'accès générique : `minigameTargets` (clé + libellé de chaque cible, pour les six
  types : sauvegarde, défis du mode classe, studio), `newLabAnswer`, `checkLabAnswer`.
- **Jeu** : un seul état `lab` dans le store (réponse typée par type), un panneau commun `LabPanel`
  (progression, retours, validation, mode défi) avec un corps par atelier, une scène Phaser par atelier
  dérivée de `LabScene` (fond, mise en page, abonnement au store retiré au `SHUTDOWN`, étincelles).
- **Données de référence vs contenu** : les résultats des tests d'ions et les teintes du papier pH sont
  des faits de chimie, rangés dans `core` comme la table des éléments. Le contenu choisit les substances
  et leurs températures, les éléments, les flacons, les solutions et leur pH, les textes (indices, anecdotes).
- Le banc atomique et la balance gardent leur état propre (pas de réécriture de ce qui marche).

## Conséquences
- Ajouter un atelier = un module `core` + un corps de panneau + une scène + un formulaire du studio ;
  le mode classe, la bibliothèque du studio et la progression fonctionnent sans autre changement.
- Les tests d'ions se limitent aux ions du programme (Cu²⁺, Fe²⁺, Fe³⁺, Zn²⁺, Cl⁻, SO₄²⁻) et à trois réactifs.
