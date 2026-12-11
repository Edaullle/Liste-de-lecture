# Mes lectures : appli installable sur iPhone

Fichiers : `index.html` (la page), `app.js` (la logique), `styles.css` (le design), `theme.js` (la liste des thèmes), `fonts/` (la police écrite à la main), `manifest.webmanifest` + `sw.js` + `icon-*.png` (ce qui la rend installable).

Version actuelle : **2.2** (sauvegarde en ligne). Ce qui a changé à chaque version, et comment revenir à une ancienne : voir [JOURNAL.md](JOURNAL.md).

## 1. Mettre l'appli en ligne (gratuit, GitHub Pages)

Un iPhone ne peut installer l'appli que depuis une adresse en https://. Il faut donc l'héberger.

1. Crée un compte sur github.com.
2. Nouveau dépôt (New repository), nom `Liste-de-lecture`, en Public.
3. Clique sur « uploading an existing file » et glisse-y TOUS les fichiers de ce dossier (sans le dossier lui-même), y compris le dossier `fonts`. Valide avec Commit changes.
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
- Après chaque nouvelle version, ajoute une ligne dans `JOURNAL.md` et change `VERSION_APPLI` en haut de `app.js` : le numéro s'affiche dans l'onglet Plus.

## 4. Sauvegarde en ligne automatique (Vercel)

Quand elle est activée, l'appli envoie ta liste sur ton propre espace Vercel peu après chaque modification. L'export manuel reste disponible et reste ton filet de secours.

La partie serveur est dans `api/sauvegarde.js` (Vercel la reconnaît tout seul grâce au dossier `api/`). `package.json` lui dit d'installer `@vercel/blob`, l'outil qui range les fichiers.

Réglages à faire une seule fois, **avant** de fusionner la mise à jour :

1. Invente un code secret : au moins 20 caractères, uniquement des lettres **sans accent**, des chiffres et des signes simples (`-`, `_`…), sans espace. Exemple de forme : `Marque-page-7Kq2xW9rTz-2026`. Garde-le dans une note. Ne le partage avec personne : il donne accès à ta liste. (Une fois la version 2.2 installée, le bouton « Créer un code » de l'appli peut aussi en fabriquer un.)
2. Sur vercel.com, ouvre le projet `suivielecture` > **Storage** > **Create** > **Blob**. Choisis l'accès **Private**, nom `lectures-sauvegardes`, puis **Create**. Le stockage est relié au projet automatiquement.
3. Toujours dans le projet : **Settings** > **Environment Variables**. Nom `CODE_SAUVEGARDE`, valeur = ton code, coche **Sensitive**, environnement **Production** (et Preview si tu veux), puis **Save**.
4. Fusionne la mise à jour sur GitHub : Vercel redéploie le site tout seul (une à deux minutes). Si tu as fait les étapes 2 et 3 après coup : **Deployments** > « … » du dernier > **Redeploy**.
5. Ouvre l'appli (ferme-la et rouvre-la pour charger la 2.2) : onglet Plus > « Sauvegarde en ligne », colle ton code et appuie sur « Enregistrer ». « Dernier envoi : … » doit apparaître.

Bon à savoir :

- Le serveur garde les 30 dernières sauvegardes (une par jour), jamais effacées avec le temps : même après des mois sans ouvrir l'appli, la dernière est toujours là.
- Si le téléphone envoie une liste vide ou deux fois plus petite que celle en ligne, le serveur refuse et l'appli te demande quoi faire. Si tu as perdu des données, réponds « Annuler » et restaure.
- La restauration n'est jamais automatique : Plus > « Sauvegarde en ligne » > choisis une date > « Restaurer cette version ». Ta liste d'avant reste récupérable (« Annuler la dernière restauration »).
- Gratuit : l'offre Hobby de Vercel compte 2 000 écritures par mois. L'appli en utilise 2 par envoi, attend au moins 3 minutes entre deux envois, n'envoie rien si rien n'a changé, et le serveur s'arrête à 30 envois par jour. Si la limite était quand même dépassée, Vercel bloquerait la sauvegarde en ligne jusqu'au mois suivant (sans rien effacer).
- Vercel refuse les envois de plus de 4,5 Mo. Si tes photos importées dépassent ça, la sauvegarde en ligne part sans elles (l'appli te le dit) : elles restent sur le téléphone et dans l'export manuel.
