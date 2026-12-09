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
- Les photos de couverture sont rangées à part (IndexedDB), pas dans la liste : il n'y a plus de risque de « stockage plein » à cause des photos. Le bas de la page indique la place utilisée. La sauvegarde (export) contient toujours les photos.
