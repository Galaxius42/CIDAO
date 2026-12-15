# Composants open source étudiés et réutilisés

Principe : réutiliser des briques fiables et maintenues plutôt que réécrire, sans empiler de moteurs.
Toutes les versions sont épinglées (`pnpm-lock.yaml`, `.npmrc: save-exact=true`).

## Dépôts étudiés

| Projet | Licence | Verdict | Utilisation dans ELEMENTA |
| --- | --- | --- | --- |
| [phaserjs/phaser](https://github.com/phaserjs/phaser) | MIT | **Utilisé** (4.3.0) | Moteur unique du jeu : tilemaps Tiled, Arcade Physics, lumières (renderer WebGL de Phaser 4), particules, caméras, tweens. Très actif, documentation et exemples abondants. |
| [phaserjs/skills](https://github.com/phaserjs/skills) | MIT | **Utilisé** (tag v4.3.0) | Copié dans `.claude/skills/` (33 skills + licence). Vérifié identique à `node_modules/phaser/skills`. Sert de référence API aux agents (évite les API Phaser 3 obsolètes). |
| [phaserjs/examples](https://github.com/phaserjs/examples) | MIT | **Consulté** | Exemples de lumières, tilemaps, particules et caméras utilisés comme référence ; aucun fichier copié. |
| [phaserjs/template-react-ts](https://github.com/phaserjs/template-react-ts) | MIT | **Patron repris** | `PhaserGame.tsx` + `EventBus` adaptés ; complétés par un store `useSyncExternalStore`. |
| [RPG-JS](https://github.com/RSamaium/RPG-JS) | MIT | Non retenu | Framework RPG complet avec son propre moteur de rendu, réseau et cycle de vie : l'ajouter reviendrait à combiner deux moteurs (règle 3 de `CLAUDE.md`). Ses idées (événements, PNJ data-driven) ont inspiré le format de contenu. Voir ADR 0001. |
| [Tiled](https://github.com/mapeditor/tiled) | GPL-2.0 (éditeur) ; format ouvert | **Format utilisé** | Cartes `.tmj` lues nativement par Phaser. L'éditeur n'est pas embarqué (pas de contrainte GPL sur notre code) ; les cartes sont éditables dans Tiled. |
| [xyflow](https://github.com/xyflow/xyflow) (React Flow) | MIT | **Utilisé** (13.1.0) | Éditeur nodal de dialogues du studio ; réutilisable pour les futurs éditeurs de quêtes. |
| [ketcher](https://github.com/epam/ketcher) | Apache-2.0 | Différé | Éditeur de molécules très complet (EPAM). Prévu pour un futur mini-jeu « dessine la molécule » ; lourd (React + indigo/WASM) donc non ajouté tant qu'aucune fonctionnalité ne l'exige. |
| [phetsims](https://github.com/phetsims) | Simulations majoritairement GPL-3.0, bibliothèques communes MIT ; simulations publiées sous CC BY 4.0 | Non intégré | Référence pédagogique de qualité (dont « Construire un atome », proche de notre banc atomique ; aucun code repris). Piste : lien ou `iframe` vers les simulations publiées, sans copier de code GPL. |
| [colyseus](https://github.com/colyseus/colyseus) | MIT | Non retenu | Serveur multijoueur ; le multijoueur est explicitement hors périmètre de la première livraison. Candidat naturel si une salle de classe partagée est ajoutée. |

## Autres dépendances

| Paquet | Version | Licence | Rôle |
| --- | --- | --- | --- |
| react, react-dom | 19.3.1 | MIT | UI du jeu et du studio |
| vite, @vitejs/plugin-react | 8.4.2, 6.3.1 | MIT | Build et serveur de dev |
| typescript | 5.9.3 | Apache-2.0 | Typage strict |
| zod | 4.6.7 | MIT | Schémas du contenu (core) |
| @mui/material, @mui/icons-material | 9.6.0 | MIT | Studio enseignant |
| @emotion/react, @emotion/styled | 11.14.x | MIT | Moteur de style de MUI |
| @xyflow/react | 13.1.0 | MIT | Éditeur nodal |
| fastify, @fastify/cors | 5.12.9, 11.4.3 | MIT | API |
| prisma, @prisma/client, @prisma/adapter-pg | 7.10.1 | Apache-2.0 | Accès PostgreSQL (la 8.0 est encore en `rc` : refusée) |
| pg | 8.23.1 | MIT | Pilote PostgreSQL |
| tsx | 4.23.15 | MIT | Exécution TypeScript (serveur, outils) |
| pngjs | 7.0.0 | MIT | Écriture des PNG générés (`tools/art`) |
| vitest | 5.1.2 | MIT | Tests unitaires |
| @playwright/test | 1.63.0 | Apache-2.0 | Tests en vrai navigateur |
| concurrently | 10.1.0 | MIT | `pnpm dev` |
| @fontsource/pixelify-sans, @fontsource-variable/inter | 5.3.1 | OFL-1.1 | Polices embarquées (pas d'appel à un CDN) |

Images Docker : `node:22.23.5-alpine`, `postgres:16-alpine`, `caddy:2.10-alpine`.

## Art

Aucune ressource tierce : tuiles, personnages et effets sont **générés** par `tools/art` (code original).
ELEMENTA vise la qualité visuelle d'Eastward, CrossCode ou Sea of Stars (éclairage, animation, densité
du décor) sans reprendre leurs ressources, personnages ni univers.
