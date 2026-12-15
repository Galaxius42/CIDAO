# 0003 — Contenu en JSON validé par zod, versionné

**Statut** : acceptée (2026-12)

## Contexte
Le contenu pédagogique doit être séparé du moteur, éditable par des enseignant·es sans programmer,
versionné et vérifiable automatiquement.

## Décision
- Packs de fichiers JSON dans `content/packs/<pack>/`, schémas zod dans `packages/core` (source unique,
  utilisée par le jeu, le studio, le serveur et `pnpm content:validate`).
- Vérification des références croisées en plus des schémas.
- Le serveur incrémente la version semver de l'élément (patch / minor) et du pack à chaque écriture ;
  git conserve l'historique et permet la revue.
- Les modèles (`content/templates`) sont des JSON à champs `{{...}}` remplis par un formulaire.

## Conséquences
- Pas de base de données pour le contenu : simple à diffuser, à relire, à fusionner.
- Écritures concurrentes non arbitrées (dernier qui écrit gagne) ; acceptable pour la démo.
- Les positions de l'éditeur nodal sont stockées dans le contenu (`editor: {x, y}`), sans effet en jeu.
