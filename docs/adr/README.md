# Décisions d'architecture (ADR)

Format court : contexte, décision, conséquences. Toute décision structurante (nouveau moteur, montée de
version majeure, changement de format de contenu) ajoute un fichier numéroté ici.

| N° | Décision |
| --- | --- |
| [0001](0001-phaser4-moteur-unique.md) | Phaser 4 comme moteur unique, sans RPG-JS |
| [0002](0002-ui-react-au-dessus-de-phaser.md) | UI en React au-dessus du canvas, pont par un store |
| [0003](0003-contenu-json-zod-versionne.md) | Contenu en JSON validé par zod, versionné par semver + git |
| [0004](0004-cartes-tiled-et-art-genere.md) | Cartes Tiled et art pixel généré par code |
| [0005](0005-serveur-fastify-prisma-memoire.md) | Fastify + Prisma 7, repli en mémoire |
| [0006](0006-studio-mui9-xyflow13.md) | Studio : MUI 9 et React Flow 13 |
| [0007](0007-deploiement-docker-caddy.md) | Déploiement Docker Compose + Caddy |
| [0008](0008-relief-et-post-traitement.md) | Normal maps générées, post-traitement caméra, tuiles animées |
| [0009](0009-mode-classe-websocket.md) | Mode classe en direct : WebSocket, salles en mémoire, réactions sans discussion libre |
| [0010](0010-ateliers-mini-jeux.md) | Ateliers : quatre mini-jeux (états, tableau périodique, ions, pH) sur un socle commun |
| [0011](0011-packs-art-ressources-artistes.md) | Refonte graphique : packs d'art, ressources d'artistes, cartes en couches |
| [0012](0012-mode-expert.md) | Mode expert : rejouer les mini-jeux avec chrono et difficulté réglés par le professeur |
| [0013](0013-edition-du-monde-dans-le-studio.md) | Édition du monde dans le studio : personnages, quêtes, placement sur les cartes |
| [0014](0014-cartes-multiples-et-objets-interactifs.md) | Cartes multiples, portes et objets interactifs (calque Interactions, état en drapeaux) |
| [0015](0015-editeur-de-carte-du-studio.md) | Éditeur de carte du studio : placement à la souris, objets interactifs sans JSON |
| [0016](0016-mode-aventure.md) | Mode Aventure : inventaire, recettes sur les mini-jeux existants, rencontres-énigmes, LPC par défaut |
