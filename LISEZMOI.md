# Mes lectures : appli installable sur iPhone

Fichiers : `index.html` (la page), `app.js` (la logique), `styles.css` (le design), `manifest.webmanifest` + `sw.js` + `icon-*.png` (ce qui la rend installable).
Fichiers pour l'hébergement : `wrangler.jsonc` (réglages Cloudflare) et `.assetsignore` (ce qu'on ne met pas en ligne).

## 1. Mettre l'appli en ligne (gratuit, Cloudflare Workers)

Un iPhone ne peut installer l'appli que depuis une adresse en https://. Le code vit sur GitHub, et Cloudflare en publie une copie en ligne.

1. Crée un compte gratuit sur dash.cloudflare.com. Choisis un sous-domaine `workers.dev` court : il fera partie de l'adresse pour toujours.
2. Menu **Workers & Pages** > **Create application** > **GitHub**. Autorise Cloudflare sur le seul dépôt `Liste-de-lecture`.
3. Choisis le dépôt. Laisse **Build command** vide, garde **Deploy command** = `npx wrangler deploy`, puis **Save and Deploy**.
4. L'adresse apparaît : `https://mes-lectures.TON-SOUS-DOMAINE.workers.dev`

Ensuite, chaque modification envoyée sur GitHub (branche `main`) est mise en ligne toute seule en 1 à 2 minutes.

## 2. Installer sur l'iPhone

1. Ouvre cette adresse dans **Safari** (pas Chrome).
2. Bouton Partager (carré avec une flèche) > « Sur l'écran d'accueil » > Ajouter.
3. L'icône apparaît comme une vraie appli.

## 3. Bon à savoir

- Les données restent sur le téléphone (pas de compte, pas de serveur). Si tu changes de téléphone ou supprimes l'appli, tu les perds.
- Utilise « Sauvegarder (export) » de temps en temps : ça crée un fichier à ranger dans Fichiers ou à t'envoyer. « Restaurer » le recharge.
- Installe l'appli depuis l'écran d'accueil et ouvre-la toujours par là : l'icône a ses propres données, séparées de Safari.
- Si l'adresse change (nouvel hébergeur, nouveau nom), les données ne suivent pas. Fais un export dans l'ancienne icône, ajoute la nouvelle adresse à l'écran d'accueil, puis fais « Restaurer » dans la nouvelle icône.
- Pour modifier l'appli plus tard, change le numéro de version dans `sw.js` (ex. `manhwa-v11` > `manhwa-v12`) après chaque changement, sinon le téléphone garde l'ancienne version en cache.
