# 0002 — UI React au-dessus du canvas

**Statut** : acceptée (2026-12)

## Contexte
Une UI contemporaine (typographie nette, accessibilité clavier, textes longs, formulaires du banc) est
coûteuse à faire dans le canvas, et la mise à l'échelle entière du pixel art rend les petits textes flous.

## Décision
Le canvas Phaser rend le monde ; React 19 rend menus, HUD, dialogues, panneau du banc, pause et toasts.
Pont : `apps/game/src/state/store.ts` (store minimal + `useSyncExternalStore`) et l'`EventBus` du template
officiel. Les scènes lisent le store ; React appelle des actions.

## Conséquences
- Les touches sont partagées entre React et Phaser : les gestionnaires React appellent
  `preventDefault()` et un court délai (`lastModalClose`) évite qu'une touche qui ferme une fenêtre en
  rouvre une autre dans Phaser.
- L'UI est testable avec des `data-testid` dans Playwright.
