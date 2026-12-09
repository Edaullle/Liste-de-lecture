# Mes lectures : appli installable sur iPhone

Fichiers : `index.html` (la page), `app.js` (la logique), `styles.css` (le design), `manifest.webmanifest` + `sw.js` + `icon-*.png` (ce qui la rend installable).

## 1. Mettre l'appli en ligne (gratuit, GitHub Pages)

Un iPhone ne peut installer l'appli que depuis une adresse en https://. Il faut donc l'héberger.

1. Crée un compte sur github.com.
2. Nouveau dépôt (New repository), nom `Liste-de-lecture`, en Public.
3. Clique sur « uploading an existing file » et glisse-y TOUS les fichiers de ce dossier (sans le dossier lui-même). Valide avec Commit changes.
4. Va dans Settings > Pages. Source : « Deploy from a branch », branche `main`, dossier `/ (root)`, puis Save.
5. Après 1 à 2 minutes, l'adresse apparaît : `https://TON-PSEUDO.github.io/Liste-de-lecture/`

## 2. Installer sur l'iPhone

1. Ouvre cette adresse dans **Safari** (pas Chrome).
2. Bouton Partager (carré avec une flèche) > « Sur l'écran d'accueil » > Ajouter.
3. L'icône apparaît comme une vraie appli.

## 3. Bon à savoir

- Les données restent sur le téléphone (pas de compte, pas de serveur). Si tu changes de téléphone ou supprimes l'appli, tu les perds.
- Utilise « Sauvegarder (export) » de temps en temps : ça crée un fichier à ranger dans Fichiers ou à t'envoyer. « Restaurer » le recharge.
- Installe l'appli depuis l'écran d'accueil et ouvre-la toujours par là : c'est dans ce mode que les données sont conservées de façon fiable.
- Si tu renommes le dépôt, l'adresse change (l'ancienne ne marche plus). Fais un export avant, rouvre la nouvelle adresse dans Safari, ajoute-la à l'écran d'accueil et fais « Restaurer ».
- Pour modifier l'appli plus tard, change le numéro de version dans `sw.js` (ex. `manhwa-v11` > `manhwa-v12`) après chaque changement, sinon le téléphone garde l'ancienne version en cache.

## 4. Sauvegarde en ligne automatique (Cloudflare)

Quand elle est activée, l'appli envoie ta liste sur ton propre espace Cloudflare quelques secondes après chaque modification. L'export manuel reste disponible et reste ton filet de secours.

La partie serveur est dans `worker.js`. Elle ne marche que si l'appli est hébergée sur un **Worker Cloudflare** (voir le guide de déménagement), avec `wrangler.jsonc` qui contient ces lignes en plus :

```jsonc
"main": "worker.js",
"assets": { "directory": ".", "binding": "ASSETS", "run_worker_first": ["/api/*"] },
"kv_namespaces": [{ "binding": "SAUVEGARDES", "id": "COLLE-ICI-L-ID-DU-KV" }]
```

Réglages à faire une seule fois :

1. Dans l'appli : bouton « Sauvegarde en ligne » > « Créer un code ». Le code est copié : colle-le dans une note, tu en as besoin juste après. Ne le partage avec personne : il donne accès à ta liste.
2. Dans Cloudflare : Stockage et bases de données (Storage & Databases) > KV > Créer (Create), nom `lectures-sauvegardes`. Copie son **ID** (une longue suite de chiffres et de lettres ; ce n'est pas un secret).
3. Dans `wrangler.jsonc` sur GitHub, remplace `COLLE-ICI-L-ID-DU-KV` par cet ID et valide (Commit).
4. Dans Cloudflare, ouvre ton Worker > Paramètres (Settings) > Variables et secrets > Ajouter : type **Secret**, nom `CODE_SAUVEGARDE`, valeur = ton code.
5. Attends le nouveau déploiement (une à deux minutes après le Commit).
6. Dans l'appli : colle le code et appuie sur « Enregistrer ». « Dernier envoi : … » doit apparaître.

Bon à savoir :

- Le serveur garde les 30 dernières sauvegardes (une par jour), jamais effacées avec le temps : même après des mois sans ouvrir l'appli, la dernière est toujours là.
- Si le téléphone envoie une liste vide ou deux fois plus petite que celle en ligne, le serveur refuse et l'appli te demande quoi faire. Si tu as perdu des données, réponds « Annuler » et restaure.
- La restauration n'est jamais automatique : « Sauvegarde en ligne » > choisis une date > « Restaurer cette version ».
- Gratuit : le stockage KV gratuit de Cloudflare permet 1 000 enregistrements par jour, l'appli en utilise 2 par envoi et n'envoie rien si rien n'a changé.
