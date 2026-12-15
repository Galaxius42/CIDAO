# 0006 — Studio : MUI 9 et React Flow 13

**Statut** : acceptée (2026-12)

## Décision
Material UI 9.6.0 pour le studio (composants accessibles, tableaux, formulaires), React Flow 13.1.0 pour
l'éditeur nodal.

## Points d'attention (ruptures de version)
- MUI 9 a supprimé les *system props* (`alignItems`, `gap`… directement sur `Stack`/`Typography`) et
  `inputProps` : utiliser `sx` et `slotProps.htmlInput`. `apps/studio/src/components/layout.tsx` fournit
  de petits wrappers.
- React Flow 13 remplace `applyNodeChanges`/`applyEdgeChanges` par des *changesets*
  (`changes.applyTo(nodes)`, `new EdgeChangeset(...)`).
