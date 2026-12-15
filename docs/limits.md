# Limites connues et suite

## Périmètre volontairement réduit (première livraison)

- **Un seul pack, quatre cartes** (l'Académie, la réserve de chimie et, en style LPC, la rivière d'Argent et le complexe), six quêtes, six mini-jeux (construction d'atomes,
  équilibrage d'équations, changements d'état, tableau périodique, tests d'ions, pH). Le programme
  complet n'est pas couvert.
- **Mode classe en direct** volontairement simple : réactions prédéfinies, pas de discussion ni
  d'interaction entre avatars (pas d'échange d'objets, pas de mini-jeu à plusieurs) ; résultats des
  défis non enregistrés après la séance ; salles en mémoire d'un seul processus (un redémarrage les
  ferme, pas de répartition sur plusieurs serveurs). Pas de filtre de pseudos : l'enseignant·e retire.
- **Pas de comptes : un seul emplacement de sauvegarde de démonstration (`demo`),
  stocké dans le navigateur et copié sur le serveur.
- **Pas d'authentification** sur le studio ni sur l'API d'écriture du contenu : à ajouter avant toute
  mise en ligne (rôles enseignant·e / élève, lien avec les classes Prisma).
- **Données enseignant fictives** : le tableau de bord n'est pas encore alimenté par les vraies
  sauvegardes des élèves (le schéma Prisma `Student`/`SaveSlot` le permet).

## Limites techniques

- Objets interactifs : une porte ouverte le reste ; pas de porte qui se referme ni d'objet à états
  multiples. Un objet créé dans le studio est posé automatiquement sur les autres styles de la carte, près
  du départ : penser à le déplacer. Sans visuel choisi, un panneau ou un objet est une zone invisible.
- Mode classe : un·e camarade dont la pièce n'existe pas sur ma carte n'est pas affiché·e ; sur une carte
  sans zones nommées, les avatars d'autres cartes pourraient apparaître (le protocole ne transmet pas la carte).

- Écritures de contenu concurrentes non arbitrées (dernier enregistrement gagnant) ; pas de verrou ni
  de brouillon/publication.
- Le jeu charge le pack à l'ouverture de la page : recharger pour voir une modification faite dans le studio.
- Le réglage « effets visuels » s'applique aux particules au (re)chargement de la scène.
- Le moteur de dialogues ne gère pas encore de variables (nom du joueur dans le texte, compteurs).
- Mini-jeu : modèle de Bohr simplifié (couches K, L, M ; Z ≤ 20), conforme au collège / seconde, pas
  au-delà (pas de sous-couches s/p/d).
- Balance des réactions : éléments 1 à 20 seulement, 3 réactifs et 3 produits au plus, pas d'ions ni
  d'états physiques (s, l, g, aq) ; la masse affichée par la balance utilise A = Z + N (masses approchées).
- Ateliers : changements d'état à pression atmosphérique uniquement (pas de sublimation ni de
  condensation possibles avec le thermostat, même si les mots sont proposés) ; tableau périodique limité
  à Z ≤ 20 (8 colonnes affichées : 1, 2, 13 à 18) ; tests d'ions limités à six ions et trois réactifs ;
  pH lu au papier à l'unité près (pas de pH-mètre) et teintes approchées du papier universel.
- Les quêtes ont des objectifs séquentiels uniquement (pas d'objectifs parallèles ni de branches).
- Art généré par code : soigné mais de niveau prototype ; il est conçu pour être remplacé fichier par
  fichier par un·e artiste (cahier des charges : `docs/art-kit.md`).
- Les cartes de normales sont déduites de la luminance : relief plausible mais approximatif (une zone
  claire « ressort » même si elle est plate). Des `_n.png` peints à la main donneront un meilleur rendu.
- Bloom et filtres caméra : coût GPU non profilé sur matériel scolaire ; le réglage « Effets visuels »
  les désactive (au rechargement de la scène). Le shader de vignette de Phaser 4.3 assombrit
  linéairement depuis le centre, d'où une force volontairement très faible.
- Éditeur de carte du studio : place personnages, zones, lumières et objets interactifs, mais ne peint
  pas encore les tuiles (murs, sols) ni ne déplace le mobilier : Tiled pour cela. Pas de création d'une
  nouvelle carte depuis le studio. L'aperçu n'a ni éclairage ni effets ; pas d'annulation pas à pas
  (seulement « Annuler » tout ce qui n'est pas enregistré).
- Les cartes de l'académie sont produites par `pnpm map:generate` / `pnpm map:benchmark` : relancer ces
  générateurs **écrase** les personnages placés depuis le studio (à éviter une fois le studio utilisé).
- Import d'apparence (studio) : formats reconnus d'après les dimensions seulement (ULPC universel,
  LPC ELEMENTA, classique 64 × 96) ; une feuille ULPC à armes surdimensionnées (frames de 128/192 px)
  n'est reprise que pour ses lignes de 64 px. Le portrait par défaut est un simple recadrage du visage.
  Pas de suppression d'apparence depuis le studio (retirer l'entrée des deux `artpack.json`).
- Les vignettes d'apparence montrent le portrait LPC quand il existe ; en style classique, le personnage
  utilise sa feuille 16 px (ou celle de repli).
- Les conditions combinées (« non », « toutes », « l'une de ») s'affichent mais se modifient dans le JSON.
- Accessibilité : clavier complet dans le jeu, mais pas encore de mode daltonien, de lecteur d'écran
  pour les dialogues ni de remappage des touches.
- Les tests e2e tournent en WebGL logiciel (SwiftShader) : ils vérifient le comportement et
  l'affichage, pas les performances. Le jeu n'a pas été profilé sur matériel scolaire réel.

## Refonte graphique v2 (Art Benchmark)

- Le pack `lpc` est le style par défaut depuis le mode Aventure ; `?art=classic` ou le réglage « Style
  graphique » ramène l'ancien rendu (la rivière et le complexe n'existent qu'en LPC).
- Cartes en couches : académie, réserve, rivière d'Argent, complexe. Pas de portes animées ni de montants de porte.
- Laboratoire sans matériel de chimie dédié (hotte, verrerie variée, tableau périodique) ; le robot
  Bécher garde son sprite 16 px agrandi ×2 par repli. Voir la liste d'achats (`docs/asset-pipeline.md`).
- Sons synthétiques provisoires ; aucune musique (le bus existe).
- Les personnages d'un pack commercial doivent être associés à la main dans `artpack.json`.

## Mode expert

- Les questions sont tirées parmi les cibles du mini-jeu (3 à 6 aujourd'hui) : le tirage varie surtout
  l'ordre ; il faudra enrichir les banques de cibles pour des épreuves vraiment renouvelées.
- Pas encore de leviers propres à chaque atelier (ex. masquer la répartition en couches, coefficient
  maximal plus grand, réactifs supplémentaires).
- Les défis du mode classe n'utilisent pas encore les réglages expert ; les records ne remontent pas au
  tableau de bord enseignant (sauvegarde locale).
- Le chronomètre continue si l'onglet passe en arrière-plan (temps réel, pas de pause).

## Pistes pour la suite

1. Authentification et rattachement des sauvegardes aux élèves → tableau de bord réel.
2. Brouillons / publication du contenu, historique consultable dans le studio (git).
3. Nouveaux mini-jeux : équations ioniques, molécules (ketcher, cf. `reused-components.md`),
   courbe de changement d'état (température en fonction du temps), pH-mètre et titrages au lycée.
4. Éditeur de quêtes nodal (React Flow) et prévisualisation du dialogue dans le studio.
5. Nouvelles zones et cartes, art final.

## Mode Aventure

- **Un seul chapitre jouable** (« Le mystère de la rivière d'Argent ») de la campagne « L'équilibre
  brisé » ; les chapitres suivants sont annoncés mais pas écrits.
- **Pas d'éditeur studio** pour objets, recettes, carnet, rencontres, campagne et tenues : édition du
  JSON (validé). Le studio sait en revanche les **utiliser** : effets (donner / retirer un objet, carnet,
  tenue, station, rencontre), conditions (possède un objet, fiche, recette, rencontre), déclencheurs
  d'objectifs et objets interactifs de récolte, de station et de rencontre.
- Fiches scientifiques du carnet au statut « à vérifier » : relecture enseignante à faire.
- Recettes à ingrédients fixes (pas d'artisanat libre ni d'expérimentation ouverte), pas de commerce,
  pas d'objets équipables autres que les tenues, pas d'aventure à plusieurs.
- Rencontres linéaires (phases dans l'ordre) ; la jauge est narrative, sans échec définitif.
- Rivière et complexe réservés au style LPC (pas de version 16 px).
- Les notifications peuvent recouvrir le haut d'un atelier ouvert depuis une station ; la porte ouverte
  de l'académie (LPC) ressemble à un montant ; l'avis des missions est une simple plaque.
