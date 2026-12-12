# assets-inbox — dépôt des archives de packs graphiques

Déposez ici les archives **telles que téléchargées** (ZIP, dossiers, PNG, exports Aseprite,
atlas JSON, fichiers Tiled). Ce dossier est **exclu de Git** (sauf ce README) : aucune ressource
commerciale brute n'est publiée.

Puis lancez, par exemple :

```bash
pnpm assets:import assets-inbox/moderninteriors-win.zip --pack vendor-limezu-interiors \
  --title "Modern Interiors" --license commercial --author LimeZu --url https://limezu.itch.io/moderninteriors
```

Les fichiers rangés vont dans `content/art/<pack>/` (exclu de Git si le pack s'appelle `vendor-…`).
Voir `docs/asset-pipeline.md` pour la liste des packs recommandés et l'association aux personnages.
