"use strict";
// Thèmes de l'appli. Chargé AVANT la page pour éviter un flash de l'ancien thème au démarrage.
// Les couleurs elles-mêmes sont dans styles.css (une section par thème) ; ici on ne garde que
// le nom affiché, la petite phrase et la couleur de la barre du téléphone.
const CLE_THEME = "lectures-theme";
const THEMES = [
  { id: "nuit",    nom: "Salon nocturne",  ligne: "Bleu nuit, lune dorée. Le thème de base.", barre: "#101620" },
  { id: "etagere", nom: "Vieille étagère", ligne: "Brun et ambre, comme ta toute première version.", barre: "#17120e" },
  { id: "neon",    nom: "Séoul, 2 h du mat'", ligne: "Néons roses sur la ville. Ambiance webtoon.", barre: "#0d0b14" },
  { id: "sakura",  nom: "Aube sakura",     ligne: "Prune et rose pâle, le soleil qui se lève.", barre: "#1a1219" },
  { id: "foret",   nom: "Forêt et lucioles", ligne: "Vert profond, sapins et petites lumières.", barre: "#0f1712" },
  { id: "papier",  nom: "Encre et papier", ligne: "Thème clair, papier crème et sceau rouge. Pour lire en journée.", barre: "#f4eee3" },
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
