"use strict";
// Thèmes de l'appli. Chargé AVANT la page pour éviter un flash de l'ancien thème au démarrage.
// Les couleurs elles-mêmes sont dans styles.css (une section par thème) ; ici on ne garde que
// le nom affiché, la petite phrase et la couleur de la barre du téléphone (= le haut du fond).
// Les identifiants (nuit, etagere…) ne changent pas : ton choix enregistré reste valable.
const CLE_THEME = "lectures-theme";
const THEMES = [
  { id: "nuit",    nom: "Bleu nuit",        ligne: "Dégradé bleu nuit et vert vif. Le thème de base.", barre: "#16213a" },
  { id: "neon",    nom: "Séoul, 2 h du mat'", ligne: "Presque noir, touches rose néon.", barre: "#1a1430" },
  { id: "sakura",  nom: "Aube sakura",      ligne: "Prune profonde et rose pâle.", barre: "#2e1c2c" },
  { id: "foret",   nom: "Forêt",            ligne: "Vert sapin et or doux.", barre: "#17281e" },
  { id: "etagere", nom: "Vieille étagère",  ligne: "Brun et ambre, comme ta toute première version.", barre: "#2a1f17" },
  { id: "kyoto",   nom: "Encre de Kyoto",   ligne: "Charbon, prune et vieux rose (repris de la version ChatGPT).", barre: "#28212e" },
  { id: "papier",  nom: "Encre et papier",  ligne: "Thème clair, papier crème et rouge. Pour lire en journée.", barre: "#ede3d0" },
];

function themeActuel() {
  let t = "";
  try { t = localStorage.getItem(CLE_THEME) || ""; } catch (e) {}
  return THEMES.some((x) => x.id === t) ? t : "nuit";
}

function appliquerTheme(id) {
  const theme = THEMES.find((x) => x.id === id) || THEMES[0];
  document.documentElement.dataset.theme = theme.id;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme.barre);
  return theme.id;
}

appliquerTheme(themeActuel());
