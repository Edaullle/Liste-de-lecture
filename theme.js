"use strict";
// Thèmes de l'appli. Chargé AVANT la page pour éviter un flash de l'ancien thème au démarrage.
// Les couleurs elles-mêmes sont dans styles.css (une section par thème) ; ici on ne garde que
// le nom affiché, la petite phrase et la couleur de la barre du téléphone (= le haut du fond).
// « famille » range les thèmes : "papier" = la famille papier crayon (thème principal depuis la 2.0),
// "autres" = les anciens thèmes sombres, toujours disponibles dans « Autres thèmes ».
const CLE_THEME = "lectures-theme";
const CLE_THEME_V2 = "lectures-theme-v2"; // posé une seule fois : passage au papier crayon fait
const THEMES = [
  { id: "papier",     famille: "papier", nom: "Encre et papier",  ligne: "Papier crème et encre rouge. Le thème principal.", barre: "#ede3d0" },
  { id: "carnet",     famille: "papier", nom: "Carnet à carreaux", ligne: "Papier quadrillé, encre bleue, petites notes à la main.", barre: "#fcfbf7" },
  { id: "graphite",   famille: "papier", nom: "Graphite",         ligne: "Gris crayon, traits tracés à la main, touche de jaune.", barre: "#ebeae6" },
  { id: "kraft",      famille: "papier", nom: "Kraft et tampon",  ligne: "Papier brun, encre noire, tampons rouges.", barre: "#cdab7f" },
  { id: "nuitpapier", famille: "papier", nom: "Papier de nuit",   ligne: "Le papier en version sombre, pour lire au lit.", barre: "#1c1a17" },
  { id: "nuit",    famille: "autres", nom: "Bleu nuit",        ligne: "Dégradé bleu nuit et vert vif (l'ancien thème de base).", barre: "#16213a" },
  { id: "neon",    famille: "autres", nom: "Séoul, 2 h du mat'", ligne: "Presque noir, touches rose néon.", barre: "#1a1430" },
  { id: "sakura",  famille: "autres", nom: "Aube sakura",      ligne: "Prune profonde et rose pâle.", barre: "#2e1c2c" },
  { id: "foret",   famille: "autres", nom: "Forêt",            ligne: "Vert sapin et or doux.", barre: "#17281e" },
  { id: "etagere", famille: "autres", nom: "Vieille étagère",  ligne: "Brun et ambre, comme ta toute première version.", barre: "#2a1f17" },
  { id: "kyoto",   famille: "autres", nom: "Encre de Kyoto",   ligne: "Charbon, prune et vieux rose (repris de la version ChatGPT).", barre: "#28212e" },
];
// « Automatique » n'est pas un thème : c'est un choix qui prend Encre et papier le jour
// et Papier de nuit le soir (de 20 h à 7 h).
const AUTO = { id: "auto", nom: "Automatique", ligne: "Encre et papier le jour, Papier de nuit de 20 h à 7 h." };

// Ce que tu as choisi : un id de thème ou "auto"
function choixTheme() {
  let t = "";
  try {
    // Passage à la 2.0 : une seule fois, on te met sur le papier crayon (Automatique).
    // Ensuite, ton choix est respecté.
    if (!localStorage.getItem(CLE_THEME_V2)) {
      localStorage.setItem(CLE_THEME_V2, "1");
      localStorage.setItem(CLE_THEME, "auto");
    }
    t = localStorage.getItem(CLE_THEME) || "";
  } catch (e) {}
  return t === "auto" || THEMES.some((x) => x.id === t) ? t : "auto";
}

// Le thème à afficher maintenant (pour « auto », ça dépend de l'heure)
function themeDuMoment(choix) {
  if (choix !== "auto") return choix;
  const h = new Date().getHours();
  return h >= 7 && h < 20 ? "papier" : "nuitpapier";
}

// Applique un choix ("auto" ou un id) et renvoie le choix retenu
function appliquerTheme(choix) {
  if (choix !== "auto" && !THEMES.some((x) => x.id === choix)) choix = "auto";
  const theme = THEMES.find((x) => x.id === themeDuMoment(choix)) || THEMES[0];
  document.documentElement.dataset.theme = theme.id;
  document.documentElement.dataset.choix = choix;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme.barre);
  return choix;
}

appliquerTheme(choixTheme());
