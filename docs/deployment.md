# Déploiement

## Faire tester rapidement depuis son poste (sans serveur)

`pnpm dev:share` lance tout comme `pnpm dev`, mais rend **le jeu** (port 5173) joignable par d'autres
machines. Le studio reste limité à `localhost` : il n'a pas d'authentification.

- **Même réseau (Wi-Fi)** : la personne ouvre `http://<IP-du-poste>:5173` (IP donnée par `ipconfig`).
  Sous Windows, autoriser Node.js dans le pare-feu pour les réseaux privés.
- **À distance** : tunnel Cloudflare temporaire, sans compte :
  `cloudflared tunnel --url http://localhost:5173`, puis partager l'adresse `https://….trycloudflare.com`
  affichée. Le tunnel s'arrête avec Ctrl+C ; l'adresse change à chaque lancement.

Le serveur de développement Vite n'accepte que `localhost`, les adresses IP, `*.trycloudflare.com`, `*.pinggy.link` et `*.loca.lt`
(`server.allowedHosts`). Si le service gratuit de Cloudflare répond « 429 », réessayer plus tard ou
utiliser Pinggy, déjà présent sous Windows via ssh : `ssh -p 443 -R0:localhost:5173 a.pinggy.io` (adresse `*.pinggy.link`).

## Docker Compose (PostgreSQL + API + Caddy)

```bash
docker compose up -d --build
```

```bash
docker compose exec server pnpm --filter @elementa/server db:seed
```

Puis :

- jeu : http://localhost/
- studio enseignant : http://localhost/studio/
- API : http://localhost/api/health (doit indiquer `"storage":"prisma"`)

Variables (fichier `.env` à côté de `docker-compose.yml`, voir `.env.example`) :

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | `elementa` | mot de passe de la base (à changer en production) |
| `SITE_ADDRESS` | `:80` | adresse servie par Caddy ; un nom de domaine active le HTTPS automatique |

Le dossier `./content` est monté dans le serveur (écritures du studio) et dans Caddy (lecture par le jeu).
Les migrations Prisma (`prisma migrate deploy`) s'exécutent au démarrage du conteneur `server`.

### Vérification effectuée

Les deux images (`server`, `web`) ont été construites et la pile lancée dans l'environnement de
développement : migration appliquée, seed « 2 classes, 48 élèves fictifs », jeu et studio chargés dans
Chromium sans erreur console, studio affichant « Stockage : PostgreSQL ». Dans un environnement derrière
un proxy HTTPS d'entreprise, la construction doit recevoir le proxy (`--build-arg HTTPS_PROXY=…`) et son
certificat racine (`NODE_EXTRA_CA_CERTS`) pour que corepack et pnpm puissent télécharger.

## Sans Docker, avec PostgreSQL

```bash
export DATABASE_URL=postgresql://elementa:elementa@localhost:5432/elementa
```

```bash
pnpm --filter @elementa/server prisma:migrate && pnpm --filter @elementa/server db:seed
```

```bash
pnpm dev
```
