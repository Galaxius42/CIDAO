# 0009 — Mode classe en direct : WebSocket, salles en mémoire, réactions sans discussion libre

**Statut** : acceptée (2026-12)

## Contexte
On veut un multijoueur utile en classe : les élèves se voient dans l'académie, l'enseignant·e suit la
séance et lance des défis. Le public est mineur : pas de messagerie libre, pas de données personnelles.

## Décision
- **Transport** : WebSocket via `@fastify/websocket` 11 (même serveur Fastify, même origine `/api`,
  proxy Vite `ws: true`, Caddy le gère nativement). Pas de Colyseus/Socket.IO : besoin simple, une
  dépendance de moins, et le protocole reste du JSON validé par zod.
- **Logique dans `packages/core/src/live.ts`** (`LiveRoom`, pure, testée par Vitest avec de faux pairs) :
  arrivée/reprise, positions diffusées à 10 Hz (seulement si elles changent), réactions, défis,
  résultats, retrait par l'enseignant·e, limitation de débit (seau à jetons), 40 élèves maximum.
- **Le serveur est l'autorité** : il valide chaque message (schéma, rôle), vérifie que la réaction et
  la cible du défi existent dans le contenu, et la réussite d'un défi est définitive.
- **Salles éphémères en mémoire** (`apps/server/src/live-hub.ts`) : code à 6 caractères sans ambiguïté
  (pas de 0/O, 1/I/L), clé enseignant·e secrète renvoyée à la création, fermeture après 30 min sans
  personne ou 10 h. Aucune écriture en base : une séance n'est pas un historique.
- **Sûreté** : pseudo de 2 à 16 caractères (lettres, chiffres, espace, tiret, apostrophe), aucune
  discussion libre ; seules les réactions de `emotes.json` (contenu, modifiable) circulent ; l'enseignant·e
  voit tout et peut retirer un·e élève.
- **Avatars** : les camarades n'ont pas de collision (pas de blocage dans les couloirs), positions
  interpolées côté client ; six tenues générées (`classmate-0…5`).
- **Reprise après coupure** : un secret de reprise (sessionStorage) rend la même place et les mêmes résultats.

## Conséquences
- Un seul processus serveur porte les salles : pas de mise à l'échelle horizontale sans un bus
  (Redis…) — suffisant pour un établissement.
- Un redémarrage du serveur ferme les séances en cours (les parties solo, elles, sont sauvegardées).
- La création d'une salle n'est pas authentifiée, comme le reste du studio (limite connue).
