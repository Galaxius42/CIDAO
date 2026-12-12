# 0001 — Phaser 4 comme moteur unique

**Statut** : acceptée (2026-12)

## Contexte
Il faut un rendu 2D pixel art de qualité (éclairage dynamique, particules, tilemaps, caméra) et un
moteur bien documenté, utilisable par des agents. RPG-JS propose un RPG « clé en main » mais embarque
son propre moteur, son cycle de vie et une couche réseau.

## Décision
Phaser 4.3.0, seul moteur. Les mécaniques RPG (quêtes, dialogues, XP) sont écrites dans `packages/core`,
indépendantes du rendu. Les skills officielles du **même tag** (v4.3.0) sont installées dans
`.claude/skills/`.

## Conséquences
- Lumières natives de Phaser 4 (`lights.enable()`, `setLighting(true)`, `render.maxLights`) ; repli
  Canvas sans lumières.
- Les règles de jeu sont testables sans navigateur.
- Mettre à jour Phaser impose de mettre à jour les skills au même tag (règle de `CLAUDE.md`).
