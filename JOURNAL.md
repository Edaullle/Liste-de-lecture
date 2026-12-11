# Journal des versions

Chaque version de l'appli, ce qui a changé, et comment revenir en arrière si besoin.
Le numéro de version est aussi visible dans l'appli : onglet **Plus** > **Quoi de neuf ?**

> **Revenir à une ancienne version** : clique sur le lien « Télécharger » de la version voulue,
> dézippe le fichier, puis remplace les fichiers du dépôt par ceux du zip (comme à la première installation,
> voir LISEZMOI.md). Tes lectures ne sont pas touchées : elles restent sur ton iPhone.
> Pense quand même à faire une sauvegarde (onglet Plus) avant, par sécurité.

---

## Version 2.2 · 11 décembre 2026 · « Sauvegarde en ligne »

- Nouveau dans l'onglet Plus : **Sauvegarde en ligne**. Une fois le code réglé (voir LISEZMOI.md, partie 4), ta liste part sur ton espace Vercel peu après chaque modification.
- Les 30 dernières sauvegardes (une par jour) sont gardées. La restauration se fait toujours à la main, en choisissant la date.
- Si le téléphone a perdu sa liste, l'appli refuse d'écraser la sauvegarde en ligne sans te demander.
- L'export manuel (Sauvegarder / Restaurer) ne change pas.

Côté technique : service worker `manhwa-v21`. Fichiers ajoutés : cloud.js, api/sauvegarde.js, package.json. Fichiers changés : app.js, index.html, styles.css, sw.js, LISEZMOI.md.
Revenir en arrière : supprimer les fichiers ajoutés et remettre les autres de la version 2.1. La sauvegarde en ligne reste stockée chez Vercel.

## Version 2.1 · 11 décembre 2026 · « Icône Marque-page »

- Nouvelle icône : un ruban marque-page rouge sur une page lignée crème (couleurs du thème Encre et papier).
  L'image remplit tout le carré : c'est l'iPhone qui arrondit les coins (l'ancienne icône avait des coins noirs dessinés dedans, d'où un cadre sombre).
- Le nom sous l'icône devient « Marque-page » quand on ajoute l'appli à l'écran d'accueil.
- La couleur de l'écran de démarrage passe du bleu nuit au crème du papier.

Côté technique : service worker `manhwa-v20`. Fichiers changés : icon-180.png, icon-192.png, icon-512.png, manifest.webmanifest, index.html.
Une icône déjà installée ne change pas toute seule sur l'iPhone : il faut la supprimer et la rajouter depuis Safari (faire une sauvegarde avant).

## Version 2.0 · 11 décembre 2026 · « Papier crayon »

Le style papier crayon devient le thème principal, et l'interface est retravaillée d'après les maquettes validées.

**Thèmes**
- 5 papiers : Encre et papier (le principal), Carnet à carreaux, Graphite, Kraft et tampon, Papier de nuit.
- Nouveau choix **Automatique** : Encre et papier le jour, Papier de nuit de 20 h à 7 h.
- À la mise à jour, l'appli passe une seule fois en Automatique. Ensuite ton choix est respecté.
- Les anciens thèmes sombres (Bleu nuit, Séoul, Sakura, Forêt, Vieille étagère, Kyoto) sont toujours là, dans « Autres thèmes ».
- Une police écrite à la main (Caveat) est rangée dans le dossier `fonts/`, pour les thèmes Carnet et Graphite.
  Elle fait partie de l'appli : rien n'est téléchargé ailleurs, et ça marche hors connexion.

**Écran Ce soir**
- Les titres sans image ont une couverture dessinée, avec le titre écrit dessus (avant : une grosse lettre grise).
- Un bouton **+1** sur chaque ligne de la liste Ensuite.
- « Lire le chapitre … » devient un vrai bouton, plus facile à toucher.
- La date du jour sous « Mes lectures ».

**Fiche d'un titre** (nouveau)
- Toucher un titre ouvre sa fiche : chapitre, site, statut, note, commentaire.
- **Historique** : chaque chapitre noté est enregistré avec sa date (« lun. 8 déc. : ch. 139 → 141 »).
  Il commence avec cette version : les lectures d'avant ne peuvent pas être retrouvées.
- Boutons « Mettre en pause / Reprendre » et « Modifier la fiche ».

**Bibliothèque**
- Rangée par statut (En cours, En attente de reprise, En pause, À lire, Terminé), avec le nombre de titres par groupe.
- La grille de couvertures existe toujours (bouton **Couv.**) : c'est là qu'on change l'ordre en faisant glisser.

**Ajouter un titre**
- « Je le lis » ou « À surveiller » en haut, puis titre, chapitre et site.
- Tes sites habituels apparaissent en petits boutons : un toucher suffit.
- Statut, note, commentaire et couverture sont rangés dans « Plus de détails ».

**À surveiller**
- Les séries pas vérifiées depuis plus d'un mois passent en haut (« À revérifier »), les plus oubliées d'abord.
- Un bouton « Vérifié » par ligne. « Je le commence » est dans la fiche.

**Onglet Plus**
- La sauvegarde en premier, avec la date de la dernière.
- Le choix du thème en petits aperçus.
- « Quoi de neuf ? » avec le numéro de version.

Côté technique : service worker `manhwa-v19`. Nouveau champ `hist` dans chaque titre (inclus dans les sauvegardes).
Une sauvegarde faite en 2.0 se restaure aussi dans une version plus ancienne (l'historique est alors simplement ignoré).
- Télécharger cette version : https://github.com/Edaullle/Liste-de-lecture/archive/7231b48.zip

## Version 1.1 · 10 décembre 2026 · « Marque-page »

- Accueil Marque-page : carte Ce soir avec la couverture à gauche, liste Ensuite, boutons −/+1 sous le pouce.
- Bouton « Annuler » après chaque modification.
- Sécurité des données : copie de secours si la liste ne se lit plus, « Annuler la dernière restauration », rappel de sauvegarde après 30 jours.
- Recherche sans accents. Thème Encre de Kyoto (repris de la version ChatGPT).
- Télécharger cette version : https://github.com/Edaullle/Liste-de-lecture/archive/3059d28.zip

## Version 1.0 · 10 décembre 2026 · « Vitrine »

C'est la version en ligne avant la 2.0.

- Design Vitrine : grande couverture, fond bleu nuit.
- Barre d'onglets Ce soir / Biblio / + / À surveiller / Plus. « Attente VF » devient « À surveiller » (avec la langue).
- Bilan de la semaine, 6 thèmes sombres.
- Télécharger cette version : https://github.com/Edaullle/Liste-de-lecture/archive/f5debff.zip
