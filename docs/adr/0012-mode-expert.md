# 0012 — Mode expert : rejouer les mini-jeux avec des réglages du professeur

**Statut** : acceptée (2026-12)

## Contexte
Les mini-jeux expliquent une notion une fois ; l'apprentissage se consolide par la répétition et la
réflexion. Il fallait pouvoir **rejouer** chaque atelier après sa réussite, dans une version plus
exigeante, réglée par le professeur (en particulier le chronomètre), sans dupliquer les mini-jeux.

## Décision
- **Un bloc `expert` facultatif** dans chaque mini-jeu (`packages/core/src/expert.ts`, réutilisé par les six
  types) : nombre de questions, tirage au hasard, chronomètre (`none` / `total` / `per-question`, durée,
  `fail` ou `measure` à la fin du temps), essais par question (ou illimités), indices (`allowed` /
  `penalty` / `hidden`), explications (`immediate` / `deferred`), seuil de réussite, XP et badge.
  Les questions sont tirées parmi les cibles du mini-jeu : pas de second contenu à maintenir.
- **Règles pures et testées dans `core`** : tirage, horloge, essais restants, score par question
  (100 pts, −25 par essai supplémentaire, −25 pour l'indice pénalisé, bonus de rapidité), bilan
  (pourcentage, étoiles à 75 % et 90 %), records (`save.expert`, absent des anciennes sauvegardes → `{}`).
- **Accès par un PNJ** (Dr Kelvin) : nouvelles conditions `minigameCompleted` et `expertPassed`, effet
  `openMinigame` avec `expert: true`. Un choix vers une épreuve désactivée est masqué (le professeur
  peut retirer une épreuve sans casser le dialogue).
- **XP et badge seulement à la première réussite** : les essais suivants visent le record personnel
  (pas de « farm » d'XP). Une épreuve abandonnée (Échap) n'est pas enregistrée.
- **Jeu** : un état `expert` dans le store pilote le mini-jeu ouvert question par question (les trois
  familles de panneaux gardent leurs corps) ; bandeau d'épreuve et fenêtre de bilan en React.
- **Serveur** : l'enregistrement d'un mini-jeu passe par les références croisées du pack (ex. pas plus
  de questions que de cibles, badge existant).

## Conséquences
- Une épreuve vaut ce que vaut la banque de cibles : avec 3 à 6 cibles par atelier, le tirage varie
  surtout l'ordre. Enrichir les cibles enrichit l'épreuve.
- Les défis du mode classe n'utilisent pas encore ces réglages (piste : défi chronométré pour la classe).
- Les records restent dans la sauvegarde locale ; le tableau de bord enseignant ne les affiche pas encore.
