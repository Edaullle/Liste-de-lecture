"use strict";

// ---------- Version de l'appli ----------
// Affichée dans l'onglet Plus (« Quoi de neuf ? »). Le détail de chaque version est dans JOURNAL.md.
const VERSION_APPLI = "2.2";
const NOUVEAUTES = [
  { v: "2.2", date: "11 décembre 2026", points: [
    "Sauvegarde en ligne automatique (Plus > Sauvegarde en ligne) : ta liste part sur ton espace Vercel peu après chaque modification.",
    "Les 30 dernières sauvegardes sont gardées, et tu choisis toi-même laquelle restaurer.",
    "L'export manuel (Sauvegarder / Restaurer) ne change pas.",
  ] },
  { v: "2.1", date: "11 décembre 2026", points: [
    "Nouvelle icône : un marque-page rouge sur une page lignée, aux couleurs du papier crayon.",
    "L'appli s'appelle désormais « Marque-page » quand on l'ajoute à l'écran d'accueil.",
  ] },
  { v: "2.0", date: "11 décembre 2026", points: [
    "Le style papier crayon devient le thème principal, avec 5 papiers : Encre et papier, Carnet à carreaux, Graphite, Kraft et tampon, Papier de nuit.",
    "Thème Automatique : Encre et papier le jour, Papier de nuit de 20 h à 7 h.",
    "Les titres sans image ont une vraie couverture dessinée, avec le titre écrit dessus.",
    "Un bouton +1 sur chaque titre de la liste Ensuite.",
    "Toucher un titre ouvre sa fiche : chapitre, site, note et historique de lecture.",
    "La Biblio est rangée par statut. La grille de couvertures reste disponible (bouton Couv.).",
    "Ajout d'un titre plus rapide : tes sites habituels en un toucher, le reste dans « Plus de détails ».",
    "À surveiller : les séries pas vérifiées depuis longtemps passent en haut.",
    "Onglet Plus : la sauvegarde en premier, le choix du thème en aperçus.",
  ] },
  { v: "1.1", date: "10 décembre 2026", points: [
    "Accueil Marque-page, bouton Annuler après chaque modification, copie de secours des données, thème Encre de Kyoto.",
  ] },
  { v: "1.0", date: "10 décembre 2026", points: [
    "Design Vitrine, barre d'onglets, bilan de la semaine, À surveiller.",
  ] },
];

// ---------- Données ----------
// Tout est stocké dans le navigateur du téléphone (localStorage), sous cette clé.
const CLE = "manhwa-tracker-v1";
const CLE_HISTO = "manhwa-historique-v1"; // chapitres lus par jour, pour le bilan
const CLE_ABIME = "manhwa-tracker-abime";        // copie de secours si les données ne se lisent plus
const CLE_AVANT = "manhwa-avant-restauration";    // ta liste d'avant la dernière restauration
const CLE_DERNIERE = "lectures-derniere-sauvegarde"; // date du dernier export (pour te le rappeler)
const STATUTS = ["en cours", "en pause", "en attente de reprise", "à lire", "terminé"];
const MAX_TITRES = 2000;        // limite de fiches (évite un fichier piégé géant)
const MAX_COUVERTURE = 700000;  // taille max d'une photo enregistrée (en caractères)
const MAX_HIST = 60;            // lignes d'historique gardées par titre (la fiche)
// Langues proposées pour les titres « À surveiller » ("" = pas précisé)
const LANGUES = ["", "FR", "EN", "KR", "JP", "CN", "ES", "Autre"];

let donneesAbimees = false;  // true si la liste enregistrée n'a pas pu être lue au démarrage
let mangas = charger();      // la liste complète des titres
let historique = chargerHisto(); // { "2026-12-05": 7, ... } = chapitres lus ce jour-là
let filtre = "tous";         // filtre de statut actif
let recherche = "";          // texte de recherche
let vue = "cesoir";          // onglet affiché : "cesoir", "biblio", "surveiller" ou "plus"
let onglet = "lecture";      // espace de la liste : "lecture" (bibliothèque) ou "vf" (À surveiller)
let editionId = null;        // id du titre en cours de modification (null = ajout)
let couvertureCourante = ""; // couverture choisie dans le formulaire
let focusId = null;          // titre mis en avant à la main dans « Ce soir » (sinon : le dernier lu)
let ficheId = null;          // titre dont la fiche est ouverte (null = aucune)
const CLE_MODE = "lectures-mode-biblio"; // "liste" (rangée par statut) ou "couv" (grille de couvertures)
let modeBiblio = "liste";
try { if (localStorage.getItem(CLE_MODE) === "couv") modeBiblio = "couv"; } catch (e) {}
// Groupes de la Biblio repliés (au départ : « terminé », souvent le plus long)
const groupesFermes = new Set(["terminé"]);

function charger() {
  // Même vérification qu'à l'import : une donnée abîmée ou modifiée ne peut rien casser
  let brut = null;
  try {
    brut = localStorage.getItem(CLE);
    return nettoyer(JSON.parse(brut || "[]"));
  } catch (e) {
    // Avant : on repartait d'une liste vide et la prochaine modif effaçait tout pour de bon.
    // Maintenant : on met le texte illisible de côté (pour pouvoir le récupérer) et on prévient.
    donneesAbimees = true;
    try { if (brut && !localStorage.getItem(CLE_ABIME)) localStorage.setItem(CLE_ABIME, brut); } catch (err) {}
    return [];
  }
}
// ---------- Historique de lecture (pour le bilan) ----------
// On ne garde qu'un compteur par jour : c'est léger et ça suffit pour la semaine et le mois.
function jourLocal(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function nettoyerHisto(h) {
  const propre = {};
  if (!h || typeof h !== "object" || Array.isArray(h)) return propre;
  const limite = new Date(); limite.setDate(limite.getDate() - 400); // on oublie au-delà d'environ 13 mois
  const min = jourLocal(limite);
  for (const [jour, n] of Object.entries(h)) {
    const nb = Math.floor(Number(n));
    if (/^\d{4}-\d{2}-\d{2}$/.test(jour) && jour >= min && nb > 0) propre[jour] = Math.min(nb, 100000);
  }
  return propre;
}
function chargerHisto() {
  try { return nettoyerHisto(JSON.parse(localStorage.getItem(CLE_HISTO) || "{}")); }
  catch (e) { return {}; }
}
// Ajoute (ou retire, si n est négatif) des chapitres lus aujourd'hui
function noterLecture(n) {
  const jour = jourLocal(new Date());
  historique[jour] = Math.max(0, (historique[jour] || 0) + n);
  if (!historique[jour]) delete historique[jour];
  try { localStorage.setItem(CLE_HISTO, JSON.stringify(historique)); } catch (e) {}
  if (typeof planifierEnvoi === "function") planifierEnvoi(); // sauvegarde en ligne (cloud.js)
}
// Total des chapitres lus depuis une date (incluse)
function luDepuis(debut) {
  const min = jourLocal(debut);
  return Object.entries(historique).reduce((t, [jour, n]) => (jour >= min ? t + n : t), 0);
}
// Nombre de soirs d'affilée avec au moins un chapitre lu (aujourd'hui compte, ou hier si rien encore ce soir)
function serie() {
  const d = new Date();
  if (!historique[jourLocal(d)]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (historique[jourLocal(d)] && n < 400) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function afficherBilan() {
  const auj = new Date();
  const lundi = new Date(auj); lundi.setDate(auj.getDate() - ((auj.getDay() + 6) % 7)); // la semaine commence lundi
  const premier = new Date(auj.getFullYear(), auj.getMonth(), 1);
  const s = luDepuis(lundi), m = luDepuis(premier), suite = serie();
  const bloc = (n, quoi) => `<div><b>${n}</b><span>${quoi}</span></div>`;
  // Une barre par jour de la semaine (lundi → dimanche), aujourd'hui en couleur
  const jours = Array.from({ length: 7 }, (_, i) => { const d = new Date(lundi); d.setDate(lundi.getDate() + i); return d; });
  const valeurs = jours.map((d) => historique[jourLocal(d)] || 0);
  const max = Math.max(1, ...valeurs);
  const lettres = ["L", "M", "M", "J", "V", "S", "D"];
  const resume = jours.map((d, i) => `${["lundi","mardi","mercredi","jeudi","vendredi","samedi","dimanche"][i]} ${valeurs[i]}`).join(", ");
  $("bilan").innerHTML =
    `<div class="chiffres">${bloc(s, `chap. cette semaine`)}${bloc(m, `chap. ce mois`)}${suite > 1 ? bloc(suite, "soirs d'affilée") : ""}</div>` +
    `<div class="barres" role="img" aria-label="Chapitres lus par jour cette semaine : ${resume}">` +
    jours.map((d, i) => `<div class="barre${jourLocal(d) === jourLocal(auj) ? " aujourdhui" : ""}"><i></i><span>${lettres[i]}</span></div>`).join("") +
    `</div>`;
  $("semaine").textContent = `${s} chap. cette semaine`;
  // Hauteurs posées en JS (la sécurité de la page interdit les styles écrits dans le HTML)
  $("bilan").querySelectorAll(".barre i").forEach((barre, i) => { barre.style.height = Math.round((valeurs[i] / max) * 46) + "px"; });
}
// Lit un numéro de chapitre : "45", "45,5" ou "45.5". Tout le reste ("S2", "45-46"…) donne null.
function nombre(v) {
  const s = String(v ?? "").trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

function sauver() {
  try {
    localStorage.setItem(CLE, JSON.stringify(mangas));
    if (typeof planifierEnvoi === "function") planifierEnvoi(); // sauvegarde en ligne (cloud.js)
    return true;
  }
  catch (e) {
    // Le stockage est plein : on libère d'abord la copie « avant restauration » si elle existe, puis on réessaie
    if (localStorage.getItem(CLE_AVANT)) {
      try { localStorage.removeItem(CLE_AVANT); localStorage.setItem(CLE, JSON.stringify(mangas)); majAnnulerImport(); return true; } catch (err) {}
    }
    alert("Impossible d'enregistrer (stockage plein ?). Fais une sauvegarde et utilise des liens d'images plutôt que des photos.");
    return false;
  }
}

// ---------- Outils ----------
const $ = (id) => document.getElementById(id);
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
// "à lire" devient "a-lire" (classe CSS sans accent ni espace)
function classeStatut(s) { return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "-"); }
// Libellé court pour la pastille sur la couverture
function courtStatut(s) { return s === "en attente de reprise" ? "en attente" : s; }
// N'accepte que les liens http(s) pour éviter les liens bizarres (javascript:, etc.)
function urlSure(u) {
  try { const x = new URL(u); return (x.protocol === "http:" || x.protocol === "https:") ? x.href : ""; }
  catch (e) { return ""; }
}
// Couverture : un lien https, ou une photo de ton téléphone (image encodée). Rien d'autre.
function couvSure(u) {
  const s = String(u ?? "").trim();
  if (s.startsWith("data:image/")) {
    const m = /^data:image\/(jpeg|png|webp|gif);base64,/.exec(s);
    if (!m || s.length > MAX_COUVERTURE || !/^[A-Za-z0-9+\/=]*$/.test(s.slice(m[0].length))) return "";
    return s;
  }
  return urlSure(s.replace(/^http:\/\//i, "https://")).slice(0, 2000);
}
// Note sur 10 : un nombre entier de 0 à 10, ou "" (pas de note)
function noteSure(v) {
  if (v === "" || v === null || v === undefined) return "";
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 && n <= 10 ? n : "";
}
// Date de dernière lecture : un nombre de millisecondes plausible, sinon 0 (= jamais noté)
function luSur(v) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 1500000000000 && n < Date.now() + 86400000 ? n : 0;
}
// Pour la recherche : minuscules et sans accents (« Solo leveling » trouve « Sólo Leveling »)
function simple(s) { return String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
function texte(v, max) { return String(v ?? "").slice(0, max).trim(); }
// Historique d'un titre : au plus MAX_HIST lignes, chacune avec une date valide et deux chapitres courts
function histSur(h) {
  if (!Array.isArray(h)) return [];
  return h.slice(-MAX_HIST)
    .map((x) => ({ t: luSur(x && x.t), de: texte(x && x.de, 20), a: texte(x && x.a, 20) }))
    .filter((x) => x.t && x.a);
}
// Note un changement de chapitre dans l'historique du titre.
// Plusieurs +1 le même jour ne font qu'une ligne (« ch. 141 → 143 »).
function noterHisto(m, de, a) {
  if (de === a) return;
  const auj = jourLocal(new Date());
  const der = m.hist[m.hist.length - 1];
  if (der && jourLocal(new Date(der.t)) === auj && der.a === de) {
    der.a = a; der.t = Date.now();
    if (der.de === der.a) m.hist.pop(); // revenu au point de départ (+1 puis −1) : la ligne disparaît
  } else {
    m.hist.push({ t: Date.now(), de, a });
  }
  if (m.hist.length > MAX_HIST) m.hist = m.hist.slice(-MAX_HIST);
}
function nouvelId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
// Vérifie et nettoie une liste (au chargement et à l'import) : champs bornés, statut valide,
// liens sûrs, et surtout des identifiants uniques.
function nettoyer(liste) {
  if (!Array.isArray(liste)) return [];
  const vus = new Set();
  const propres = [];
  for (const m of liste.slice(0, MAX_TITRES)) {
    if (!m || typeof m.titre !== "string" || !m.titre.trim()) continue;
    let id = texte(m.id, 40).replace(/[^A-Za-z0-9_-]/g, "");
    if (!id || vus.has(id)) id = nouvelId();
    vus.add(id);
    propres.push({
      id,
      titre: texte(m.titre, 150),
      chapitre: texte(m.chapitre, 20),
      statut: STATUTS.includes(m.statut) ? m.statut : STATUTS[0],
      siteNom: texte(m.siteNom, 60),
      siteUrl: urlSure(texte(m.siteUrl, 2000)),
      couverture: couvSure(m.couverture),
      note: noteSure(m.note),
      commentaire: texte(m.commentaire, 300),
      vf: m.vf === true, // true = rangé dans l'onglet « À surveiller » (anciennement « Attente VF »)
      langue: LANGUES.includes(m.langue) ? m.langue : "", // langue dispo, pour « À surveiller »
      verifie: /^\d{4}-\d{2}-\d{2}$/.test(m.verifie) ? m.verifie : "",
      lu: luSur(m.lu), // date (en millisecondes) du dernier chapitre noté, pour « Ce soir »
      hist: histSur(m.hist), // historique : [{ t: date, de: "141", a: "143" }, …], pour la fiche
    });
  }
  return propres;
}

// ---------- Affichage ----------
// Les deux espaces sont rangés dans la même liste : le champ "vf" dit à quel onglet appartient chaque titre.
const enLecture = () => mangas.filter((m) => !m.vf);
const enAttenteVF = () => mangas.filter((m) => m.vf);

// « il y a 3 j », « il y a 2 sem. »… à partir d'une date "2026-12-05"
function depuis(jour) {
  if (!jour) return "jamais vérifié";
  const [a, mo, j] = jour.split("-").map(Number);
  const jours = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(a, mo - 1, j)) / 86400000);
  if (jours <= 0) return "vérifié aujourd'hui";
  if (jours === 1) return "vérifié hier";
  if (jours < 14) return `vérifié il y a ${jours} j`;
  if (jours < 60) return `vérifié il y a ${Math.round(jours / 7)} sem.`;
  return `vérifié il y a ${Math.round(jours / 30)} mois`;
}

// Nombre de jours depuis une date "2026-12-05" (Infinity si jamais)
function joursDepuis(jour) {
  if (!jour) return Infinity;
  const [a, mo, j] = jour.split("-").map(Number);
  return Math.round((new Date().setHours(0, 0, 0, 0) - new Date(a, mo - 1, j)) / 86400000);
}

// Affiche l'onglet choisi dans la barre du bas. Le CSS cache les écrans des autres onglets.
function afficherVue() {
  onglet = vue === "surveiller" ? "vf" : "lecture";
  const vf = onglet === "vf";
  document.body.dataset.vue = vue;
  document.querySelectorAll("#barreOnglets button[data-vue]").forEach((b) => {
    if (b.dataset.vue === vue) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  $("biblioTitre").textContent = vf ? "À surveiller" : "Bibliothèque";
  const enListe = vf || modeBiblio === "liste";
  $("filtres").hidden = enListe; // en liste, les groupes par statut remplacent les filtres
  $("noteOrdre").hidden = enListe; // changer l'ordre ne marche que dans la grille de couvertures
  document.querySelectorAll("#modeBiblio button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === modeBiblio)));
  $("bandeauVF").hidden = !vf;
  $("recherche").placeholder = vf ? "Rechercher dans À surveiller" : "Rechercher un titre";
  $("btnAjouter").setAttribute("aria-label", vf ? "Ajouter un titre à surveiller" : "Ajouter un titre");
  $("nbSurveiller").textContent = `${enAttenteVF().length} titre${enAttenteVF().length > 1 ? "s" : ""} ›`;
  const choix = document.documentElement.dataset.choix;
  const t = choix === "auto" ? AUTO : THEMES.find((x) => x.id === choix);
  $("nomTheme").textContent = (t ? t.nom : "") + " ›";
  $("numVersion").textContent = `version ${VERSION_APPLI} ›`;
  const d = new Date();
  $("dateJour").textContent = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  afficherRappelSauvegarde();
}

// ---------- Rappel de sauvegarde ----------
// Tes données ne vivent que sur ce téléphone : l'appli te dit depuis quand tu n'as pas fait d'export,
// et met un petit point sur l'onglet « Plus » au-delà de 30 jours.
function joursDepuisSauvegarde() {
  let d = "";
  try { d = localStorage.getItem(CLE_DERNIERE) || ""; } catch (e) {}
  const ms = Number(d);
  if (!ms) return null;
  return Math.max(0, Math.floor((Date.now() - ms) / 86400000));
}
function afficherRappelSauvegarde() {
  const j = joursDepuisSauvegarde();
  const enRetard = mangas.length > 0 && (j === null || j > 30);
  $("infoExport").textContent = j === null ? "jamais faite" : j === 0 ? "faite aujourd'hui" : j === 1 ? "faite hier" : `faite il y a ${j} j`;
  $("infoExport").className = enRetard ? "retard" : j !== null ? "bien" : "";
  $("ongletPlus").classList.toggle("a-rappel", enRetard);
  $("rappelExport").hidden = !enRetard;
}
function noterSauvegarde() {
  try { localStorage.setItem(CLE_DERNIERE, String(Date.now())); } catch (e) {}
  afficherRappelSauvegarde();
}
function changerVue(v) {
  if (v === vue) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  vue = v;
  recherche = ""; $("recherche").value = "";
  afficherListe();
  window.scrollTo(0, 0);
}

function afficherFiltres() {
  const options = ["tous", ...STATUTS];
  const liste = enLecture();
  $("filtres").innerHTML = options.map((s) => {
    const n = s === "tous" ? liste.length : liste.filter((m) => m.statut === s).length;
    const nom = s === "tous" ? "Tous" : s.charAt(0).toUpperCase() + s.slice(1);
    return `<button data-f="${esc(s)}" class="${filtre === s ? "actif" : ""}">${esc(nom)} (${n})</button>`;
  }).join("");
}

const ICONE_CRAYON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>`;

function afficherListe() {
  afficherCeSoir();
  afficherVue();
  afficherFiltres();
  afficherBilan();
  afficherThemesPapier();
  if (ficheId) afficherFiche();
  const q = simple(recherche.trim());
  const vf = onglet === "vf";
  const espace = vf ? enAttenteVF() : enLecture();
  const enListe = vf || modeBiblio === "liste";
  $("liste").classList.toggle("mode-liste", enListe);
  const visibles = espace
    .filter((m) => enListe || filtre === "tous" || m.statut === filtre)
    .filter((m) => !q || simple(m.titre).includes(q))
    // Les titres « en cours » passent en haut. Le tri est « stable » : à l'intérieur
    // de chaque groupe, ton ordre à toi (celui du glisser) est conservé.
    .sort((a, b) => (a.statut === "en cours" ? 0 : 1) - (b.statut === "en cours" ? 0 : 1));
  // Pour le reste, l'ordre affiché est celui de la liste : tu le changes en faisant glisser les couvertures.

  $("compteur").textContent = `${visibles.length} titre${visibles.length > 1 ? "s" : ""}`;

  if (!espace.length) {
    $("liste").innerHTML = vf
      ? `<div class="vide">Rien à surveiller pour l'instant.<br>Appuie sur <b>+</b> pour noter un titre repéré qui pourrait t'intéresser.</div>`
      : `<div class="vide">Ta liste est vide.<br>Appuie sur le bouton <b>+</b> pour ajouter ton premier manhwa.</div>`;
    return;
  }
  if (!visibles.length) {
    $("liste").innerHTML = `<div class="vide">Aucun résultat.</div>`;
    return;
  }
  if (vf) { $("liste").innerHTML = listeSurveiller(visibles); return; }
  if (enListe) { $("liste").innerHTML = listeParStatut(visibles, !!q); return; }

  $("liste").innerHTML = visibles.map((m) => {
    const lien = urlSure(m.siteUrl);
    const site = lien
      ? `<a href="${esc(lien)}" target="_blank" rel="noopener noreferrer">${esc(m.siteNom || "Ouvrir le site")} ↗</a>`
      : (m.siteNom ? `<span>${esc(m.siteNom)}</span>` : "");
    return `
      <article class="carte" data-id="${esc(m.id)}">
        <div class="couv">
          <div class="visuel" data-t="${esc(m.titre)}">${visuelHTML(m)}</div>
          <div class="puce ${classeStatut(m.statut)}">● ${esc(courtStatut(m.statut))}</div>
          <button class="edit" data-act="fiche" aria-label="Fiche de ${esc(m.titre)}">${ICONE_CRAYON}</button>
          <div class="chap">
            <button data-act="moins" aria-label="Chapitre précédent">−</button>
            <span class="num">Ch. ${m.chapitre ? esc(m.chapitre) : "–"}</span>
            <button data-act="plus" aria-label="Chapitre suivant">+</button>
          </div>
        </div>
        <div class="titre">${esc(m.titre)}</div>
        ${m.note !== "" ? `<div class="etoiles">★ ${esc(m.note)}/10</div>` : ""}
        ${m.commentaire ? `<div class="comm">${esc(m.commentaire)}</div>` : ""}
        <div class="site">${site}</div>
      </article>`;
  }).join("");
}

const FLECHE = `<svg class="fleche" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`;
// Une ligne de liste : petite couverture, titre, une ligne d'info, et un bouton à droite si besoin
function ligneHTML(m, titreEnPlus, sous, sousVieux, boutonDroite) {
  return `<div class="ligne" data-id="${esc(m.id)}">
      <button class="ligne-corps" data-act="fiche" aria-label="Fiche de ${esc(m.titre)}">
        <span class="mini"><span class="visuel" data-t="${esc(m.titre)}">${visuelHTML(m)}</span></span>
        <span class="infos"><span class="t"><span>${esc(m.titre)}</span>${titreEnPlus}</span><span class="sous${sousVieux ? " vieux" : ""}">${esc(sous)}</span></span>
        ${boutonDroite ? "" : FLECHE}
      </button>${boutonDroite}
    </div>`;
}
// Biblio en liste : un groupe par statut, dans l'ordre où on s'en sert le plus
const ORDRE_GROUPES = ["en cours", "en attente de reprise", "en pause", "à lire", "terminé"];
function listeParStatut(visibles, recherche) {
  return ORDRE_GROUPES.map((statut) => {
    const titres = visibles.filter((m) => m.statut === statut);
    if (!titres.length) return "";
    const ouvert = recherche || !groupesFermes.has(statut); // pendant une recherche, tout est ouvert
    const nom = statut.charAt(0).toUpperCase() + statut.slice(1);
    const lignes = ouvert ? titres.map((m) => {
      const morceaux = [m.chapitre ? `Ch. ${m.chapitre}` : "", m.siteNom];
      // Pour les séries arrêtées, on rappelle depuis quand
      if (statut !== "en cours" && statut !== "à lire" && m.lu) morceaux.push(quandLu(m.lu));
      return ligneHTML(m, "", morceaux.filter(Boolean).join(" · ") || "pas de chapitre noté", false, "");
    }).join("") : "";
    return `<section class="groupe">
      <button class="groupe-tete" data-groupe="${esc(statut)}" aria-expanded="${ouvert}">
        <span><b>${esc(nom)}</b><small>· ${titres.length}</small></span><i aria-hidden="true">${ouvert ? "▾" : "▸"}</i>
      </button>${lignes}</section>`;
  }).join("");
}
// À surveiller : les séries pas vérifiées depuis plus de 30 jours (ou jamais) en haut, les plus oubliées d'abord
function listeSurveiller(visibles) {
  const tries = visibles.slice().sort((a, b) => joursDepuis(b.verifie) - joursDepuis(a.verifie));
  const vieux = tries.filter((m) => joursDepuis(m.verifie) > 30);
  const recents = tries.filter((m) => joursDepuis(m.verifie) <= 30);
  const ligne = (m, old) => ligneHTML(m,
    `<span class="badge-langue${m.langue === "FR" ? " fr" : ""}">${esc(m.langue || "?")}</span>`,
    old && m.verifie ? `pas vérifié depuis ${depuis(m.verifie).replace("vérifié il y a ", "")}` : depuis(m.verifie), old,
    `<button class="verif-btn${old ? " vieux" : ""}" data-act="verifie" aria-label="J'ai vérifié ${esc(m.titre)} aujourd'hui">↻ Vérifié</button>`);
  const groupe = (nom, liste, old) => `<section class="groupe">
      <div class="groupe-tete" role="heading" aria-level="3"><span><b>${nom}</b><small>· ${liste.length}</small></span></div>
      ${liste.length ? liste.map((m) => ligne(m, old)).join("") : `<p class="groupe-vide">Rien ici pour l'instant.</p>`}
    </section>`;
  return groupe("À revérifier", vieux, true) + groupe("Vérifiés récemment", recents, false);
}

// Si une image de couverture ne charge pas, on affiche la couverture dessinée à la place
$("liste").addEventListener("error", surImageCassee, true);

// ---------- Actions sur la liste ----------
$("liste").addEventListener("click", (e) => {
  const tete = e.target.closest("button[data-groupe]");
  if (tete) {
    // Ouvrir / replier un groupe de la Biblio
    const g = tete.dataset.groupe;
    if (groupesFermes.has(g)) groupesFermes.delete(g); else groupesFermes.add(g);
    afficherListe(); return;
  }
  const bouton = e.target.closest("button[data-act]");
  if (!bouton) return;
  const id = bouton.closest("[data-id]").dataset.id;
  const m = mangas.find((x) => x.id === id);
  if (!m) return;
  const act = bouton.dataset.act;

  if (act === "fiche") { ouvrirFiche(m); return; }
  if (act === "verifie") { marquerVerifie(m); return; }
  if (act === "plus" || act === "moins") changerChapitre(m, act === "plus" ? 1 : -1);
});

// « J'ai regardé aujourd'hui où il en est » : on note la date du jour
function marquerVerifie(m) {
  const avant = photo();
  m.verifie = jourLocal(new Date());
  sauver(); afficherListe(); toast(`${m.titre} : vérifié aujourd'hui`, avant);
}
// Tu te lances : il passe dans la bibliothèque, en « à lire », en haut de la liste.
// Pas de question « Es-tu sûr ? » : le bouton Annuler du message suffit à revenir en arrière.
function commencerLecture(m) {
  const avant = photo();
  m.vf = false;
  m.statut = "à lire";
  mangas = [m, ...mangas.filter((x) => x !== m)];
  sauver(); afficherListe(); toast(`${m.titre} est dans ta bibliothèque`, avant);
}

$("modeBiblio").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-mode]");
  if (!b) return;
  modeBiblio = b.dataset.mode;
  try { localStorage.setItem(CLE_MODE, modeBiblio); } catch (err) {}
  afficherListe();
});

// + / − : ne marche que si le chapitre est un nombre (45, 45.5…) ou vide.
// Un chapitre écrit en texte (« S2 ép. 10 ») n'est pas écrasé par « 1 ».
function changerChapitre(m, sens) {
  const base = nombre(m.chapitre) ?? (m.chapitre ? null : 0);
  if (base === null) {
    alert("Le chapitre de ce titre n'est pas un nombre : modifie-le avec le crayon.");
    return false;
  }
  const avant = photo();
  const nouveau = sens > 0 ? base + 1 : Math.max(0, base - 1);
  const ancien = m.chapitre;
  m.chapitre = String(Math.round(nouveau * 100) / 100);
  noterHisto(m, ancien || "0", m.chapitre);
  // Pour le bilan : + compte un chapitre lu, − annule (en cas d'appui par erreur)
  if (nouveau !== base) noterLecture(sens > 0 ? 1 : -1);
  // Le titre que tu viens d'avancer devient celui de « Ce soir »
  if (sens > 0) { m.lu = Date.now(); if (m.id !== focusId) focusId = null; }
  sauver();
  afficherListe();
  if (nouveau !== base) toast(`${m.titre} : chapitre ${m.chapitre}`, avant);
  return true;
}

// ---------- Ce soir ----------
// « lu aujourd'hui », « lu hier », « lu il y a 3 j »…
function quandLu(ms) {
  if (!ms) return "pas encore noté ici";
  const d = new Date(ms); d.setHours(0, 0, 0, 0);
  const jours = Math.round((new Date().setHours(0, 0, 0, 0) - d) / 86400000);
  if (jours <= 0) return "lu aujourd'hui";
  if (jours === 1) return "lu hier";
  if (jours < 14) return `lu il y a ${jours} j`;
  if (jours < 60) return `lu il y a ${Math.round(jours / 7)} sem.`;
  return `lu il y a ${Math.round(jours / 30)} mois`;
}
// ---------- Couvertures de secours ----------
// Initiales d'un titre : « Omniscient Reader's Viewpoint » → ORV, « Tower of God » → TG, « Lookism » → LO
const PETITS_MOTS = new Set(["of", "the", "a", "an", "de", "du", "des", "la", "le", "les", "l", "d", "et", "and"]);
function initiales(titre) {
  const mots = simple(titre).split(/[^a-z0-9]+/).filter((x) => x && !PETITS_MOTS.has(x));
  if (!mots.length) return (titre[0] || "?").toUpperCase();
  if (mots.length === 1) return mots[0].slice(0, 2).toUpperCase();
  return mots.slice(0, 3).map((x) => x[0]).join("").toUpperCase();
}
// Une des 6 couleurs, toujours la même pour un même titre
function teinte(titre) {
  let h = 0;
  for (const c of String(titre)) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return 1 + (h % 6);
}
// La couverture dessinée : le titre en grand (ou les initiales dans les petites vignettes)
function secoursHTML(titre) {
  return `<span class="secours t${teinte(titre)}" aria-hidden="true"><span class="secours-titre">${esc(titre)}</span><span class="secours-init">${esc(initiales(titre))}</span></span>`;
}
function visuelHTML(m) {
  const couv = couvSure(m.couverture);
  return couv ? `<img src="${esc(couv)}" alt="" referrerpolicy="no-referrer">` : secoursHTML(m.titre);
}
// Une image qui ne charge pas (lien mort, pas de réseau) : la couverture dessinée à la place.
// Chaque « .visuel » garde le titre dans data-t pour ça.
function surImageCassee(e) {
  if (e.target.tagName !== "IMG") return;
  const v = e.target.closest(".visuel");
  if (v) v.innerHTML = secoursHTML(v.dataset.t || "?");
}
// Les titres « en cours », le plus récemment lu d'abord (à égalité, ton ordre à toi)
function titresEnCours() {
  return enLecture().filter((m) => m.statut === "en cours").sort((a, b) => b.lu - a.lu);
}
function afficherCeSoir() {
  const enCours = titresEnCours();
  const heros = enCours.find((m) => m.id === focusId) || enCours[0];
  const zone = $("ceSoir");
  document.body.classList.toggle("a-heros", !!heros);
  zone.hidden = !heros;
  $("ceSoirVide").hidden = !!heros;
  if (!heros) {
    zone.dataset.id = "";
    $("hCouv").innerHTML = ""; $("hCouv").dataset.src = "";
    $("ensuiteListe").innerHTML = "";
    $("ensuite").hidden = true;
    return;
  }
  zone.dataset.id = heros.id;
  // La couverture dans la carte (la couverture dessinée si pas d'image)
  const couv = couvSure(heros.couverture);
  const vignette = $("hCouv");
  vignette.dataset.t = heros.titre;
  if (vignette.dataset.src !== couv || !couv) {
    vignette.dataset.src = couv;
    vignette.innerHTML = visuelHTML(heros);
  }
  $("hTitre").textContent = heros.titre;
  $("hInfo").textContent = [heros.siteNom, quandLu(heros.lu)].filter(Boolean).join(" · ");
  $("hNum").textContent = heros.chapitre || "–";
  const lien = urlSure(heros.siteUrl);
  const suivant = nombre(heros.chapitre);
  $("hLien").hidden = !lien;
  if (lien) {
    $("hLien").href = lien;
    $("hLien").textContent = `Lire ${suivant !== null ? "le chapitre " + (Math.floor(suivant) + 1) : "la suite"}${heros.siteNom ? " sur " + heros.siteNom : ""} ↗`;
  }
  // Ensuite : les autres titres en cours. Toucher la ligne la met en avant ; le +1 avance directement.
  const autres = enCours.filter((m) => m !== heros).slice(0, 12);
  $("ensuite").hidden = !autres.length;
  $("ensuiteListe").innerHTML = autres.map((m) => `
    <div class="suivant" data-id="${esc(m.id)}">
      <button class="suivant-corps" data-act="choisir" aria-label="Mettre ${esc(m.titre)} en avant pour ce soir">
        <span class="mini"><span class="visuel" data-t="${esc(m.titre)}">${visuelHTML(m)}</span></span>
        <span class="infos"><span class="t">${esc(m.titre)}</span><span class="q">${esc(quandLu(m.lu))}</span></span>
        <span class="s">Ch. ${esc(m.chapitre || "–")}</span>
      </button>
      <button class="suivant-plus" data-act="plus" aria-label="+1 chapitre pour ${esc(m.titre)}">+1</button>
    </div>`).join("");
}
function heros() { return mangas.find((m) => m.id === $("ceSoir").dataset.id); }
function animerNumero() {
  const b = $("hNum");
  b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop");
}
$("hPlus").addEventListener("click", () => { const m = heros(); if (m && changerChapitre(m, 1)) animerNumero(); });
$("hMoins").addEventListener("click", () => { const m = heros(); if (m) changerChapitre(m, -1); });
$("hModifier").addEventListener("click", () => { const m = heros(); if (m) ouvrirFiche(m); });
$("ensuiteListe").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-act]");
  if (!b) return;
  const m = mangas.find((x) => x.id === b.closest(".suivant").dataset.id);
  if (!m) return;
  if (b.dataset.act === "plus") {
    // +1 sans changer le titre de « Ce soir »
    const garde = heros();
    if (changerChapitre(m, 1) && garde) { focusId = garde.id; afficherListe(); }
    return;
  }
  focusId = m.id;
  afficherListe();
  toast(`Ce soir : ${m.titre}`);
  window.scrollTo({ top: 0, behavior: "smooth" });
});
// Image de couverture qui ne charge pas : la couverture dessinée à la place (Ce soir + Ensuite + fiche)
for (const zone of [$("ceSoir"), $("ensuite"), $("dlgFiche")]) zone.addEventListener("error", surImageCassee, true);

// ---------- Fiche d'un titre ----------
// « aujourd'hui », « hier », « lun. 8 déc. », « 19 nov. 2025 »
function jourCourt(ms) {
  const d = new Date(ms);
  const j = jourLocal(d), auj = new Date();
  if (j === jourLocal(auj)) return "aujourd'hui";
  const hier = new Date(auj); hier.setDate(auj.getDate() - 1);
  if (j === jourLocal(hier)) return "hier";
  const options = d.getFullYear() === auj.getFullYear()
    ? { weekday: "short", day: "numeric", month: "short" }
    : { day: "numeric", month: "short", year: "numeric" };
  return d.toLocaleDateString("fr-FR", options);
}
function ficheActuelle() { return mangas.find((x) => x.id === ficheId); }
function ouvrirFiche(m) {
  ficheId = m.id;
  afficherFiche();
  if (!$("dlgFiche").open) $("dlgFiche").showModal();
}
function afficherFiche() {
  const m = ficheActuelle();
  if (!m) { if ($("dlgFiche").open) $("dlgFiche").close(); return; }
  const couv = couvSure(m.couverture);
  const v = $("ficheCouv");
  v.dataset.t = m.titre;
  if (v.dataset.src !== couv || !couv || v.dataset.id !== m.id) { v.dataset.src = couv; v.dataset.id = m.id; v.innerHTML = visuelHTML(m); }
  $("fTitreFiche").textContent = m.titre;
  const lien = urlSure(m.siteUrl);
  $("ficheSite").innerHTML = lien
    ? `Lu sur <a href="${esc(lien)}" target="_blank" rel="noopener noreferrer">${esc(m.siteNom || "le site")} ↗</a>`
    : (m.siteNom ? `Lu sur ${esc(m.siteNom)}` : "Pas de site noté");
  const pastilles = [];
  if (m.vf) pastilles.push(`<span>${m.langue ? "Dispo en " + esc(m.langue) : "Langue ?"}</span>`);
  else pastilles.push(`<span class="${classeStatut(m.statut)}">${esc(m.statut.charAt(0).toUpperCase() + m.statut.slice(1))}</span>`);
  if (m.note !== "") pastilles.push(`<span>★ ${esc(m.note)}/10</span>`);
  $("fichePastilles").innerHTML = pastilles.join("");
  $("ficheComm").hidden = !m.commentaire;
  $("ficheComm").textContent = m.commentaire ? `« ${m.commentaire} »` : "";

  $("ficheChap").hidden = m.vf;
  $("ficheSurveiller").hidden = !m.vf;
  $("fichePause").hidden = m.vf;
  if (m.vf) {
    $("ficheVerifie").textContent = depuis(m.verifie);
    $("ficheLienVF").hidden = !lien;
    if (lien) { $("ficheLienVF").href = lien; $("ficheLienVF").textContent = `Aller voir sur ${m.siteNom || "le site"} ↗`; }
  } else {
    $("ficheNum").textContent = m.chapitre || "–";
    $("ficheQuand").textContent = m.lu ? quandLu(m.lu) : "";
    const suivant = nombre(m.chapitre);
    $("ficheLien").hidden = !lien;
    if (lien) { $("ficheLien").href = lien; $("ficheLien").textContent = `Lire ${suivant !== null ? "le chapitre " + (Math.floor(suivant) + 1) : "la suite"} ↗`; }
    // « Mettre en pause » pour un titre en cours, « Reprendre » pour les autres
    $("fichePause").textContent = m.statut === "en cours" ? "Mettre en pause" : "Reprendre (en cours)";
  }
  // Historique : le plus récent en haut
  $("ficheHisto").hidden = m.vf;
  $("ficheHistoListe").innerHTML = m.hist.length
    ? m.hist.slice().reverse().map((h) => `<li><span>${esc(jourCourt(h.t))}</span><b>ch. ${esc(h.de)} → ${esc(h.a)}</b></li>`).join("")
    : `<li><span class="histo-vide">L'historique commence avec la version 2.0 : chaque chapitre que tu notes apparaîtra ici.</span></li>`;
}
$("btnFermerFiche").addEventListener("click", () => $("dlgFiche").close());
$("dlgFiche").addEventListener("close", () => { ficheId = null; });
$("fichePlus").addEventListener("click", () => {
  const m = ficheActuelle();
  if (m && changerChapitre(m, 1)) { const b = $("ficheNum"); b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); }
});
$("ficheMoins").addEventListener("click", () => { const m = ficheActuelle(); if (m) changerChapitre(m, -1); });
$("ficheModifier").addEventListener("click", () => {
  const m = ficheActuelle();
  if (!m) return;
  $("dlgFiche").close();
  ouvrirFormulaire(m);
});
$("fichePause").addEventListener("click", () => {
  const m = ficheActuelle();
  if (!m) return;
  const avant = photo();
  m.statut = m.statut === "en cours" ? "en pause" : "en cours";
  sauver(); afficherListe(); toast(`${m.titre} : ${m.statut}`, avant);
});
$("ficheVerif").addEventListener("click", () => { const m = ficheActuelle(); if (m) marquerVerifie(m); });
$("ficheCommencer").addEventListener("click", () => {
  const m = ficheActuelle();
  if (!m) return;
  $("dlgFiche").close();
  commencerLecture(m);
});

// ---------- Thèmes ----------
let minuteurToast = null;
let defaire = null; // copie de la liste juste avant la dernière modif (bouton « Annuler »)
// Petit message en bas de l'écran. Avec une copie « avant », il propose « Annuler » pendant 8 secondes.
function toast(msg, avant = null) {
  const t = $("toast");
  $("toastTexte").textContent = msg; t.hidden = false;
  defaire = avant;
  $("btnDefaire").hidden = !avant;
  clearTimeout(minuteurToast);
  minuteurToast = setTimeout(() => { t.hidden = true; defaire = null; }, avant ? 8000 : 2200);
}
// Photo de la liste et du bilan à un instant donné (pour pouvoir revenir en arrière)
function photo() { return JSON.stringify({ mangas, historique }); }
$("btnDefaire").addEventListener("click", () => {
  if (!defaire) return;
  const copie = JSON.parse(defaire);
  mangas = nettoyer(copie.mangas);
  historique = nettoyerHisto(copie.historique);
  try { localStorage.setItem(CLE_HISTO, JSON.stringify(historique)); } catch (e) {}
  sauver();
  afficherListe();
  toast("Modification annulée");
});
// Change de thème et garde le choix ("auto" ou un id de thème)
function choisirTheme(choix) {
  choix = appliquerTheme(choix);
  try { localStorage.setItem(CLE_THEME, choix); } catch (err) {}
  afficherThemes();
  afficherThemesPapier();
  afficherVue();
  return choix;
}
// La fenêtre « Tous les thèmes » : la famille papier, puis les anciens thèmes sombres
function afficherThemes() {
  const choix = document.documentElement.dataset.choix;
  const bouton = (t) => `
    <button class="choix-theme" data-theme="${esc(t.id)}" data-choix="${esc(t.id)}" aria-pressed="${t.id === choix}">
      <span class="apercu-theme" aria-hidden="true"></span>
      <span><b>${esc(t.nom)}</b><small>${esc(t.ligne)}</small></span>
    </button>`;
  $("listeThemes").innerHTML =
    `<button class="choix-theme" data-theme="papier" data-choix="auto" aria-pressed="${choix === "auto"}">
      <span class="apercu-theme" aria-hidden="true"></span>
      <span><b>${esc(AUTO.nom)}</b><small>${esc(AUTO.ligne)}</small></span>
    </button>` + THEMES.map(bouton).join("");
}
// Dans l'onglet Plus : « Automatique » + les 5 papiers en petits aperçus
function afficherThemesPapier() {
  const choix = document.documentElement.dataset.choix;
  $("themesPapier").innerHTML =
    `<button class="tuile tuile-auto" data-choix="auto" aria-pressed="${choix === "auto"}">
      <span class="moitie" aria-hidden="true"><i></i><i></i></span>
      <span><b>${esc(AUTO.nom)}</b><small>${esc(AUTO.ligne)}</small></span>
    </button>` +
    THEMES.filter((t) => t.famille === "papier").map((t) => `
    <button class="tuile" data-choix="${esc(t.id)}" aria-pressed="${t.id === choix}">
      <span class="apercu-tuile" data-theme="${esc(t.id)}" aria-hidden="true"></span>${esc(t.nom)}
    </button>`).join("");
}
function ouvrirThemes() { afficherThemes(); $("dlgThemes").showModal(); }
$("btnThemes").addEventListener("click", ouvrirThemes);
$("btnThemes2").addEventListener("click", ouvrirThemes);
$("dlgThemes").addEventListener("close", afficherVue);
$("btnFermerThemes").addEventListener("click", () => $("dlgThemes").close());
$("listeThemes").addEventListener("click", (e) => {
  const b = e.target.closest(".choix-theme");
  if (!b) return;
  const choix = choisirTheme(b.dataset.choix);
  const actif = $("listeThemes").querySelector(`[data-choix="${choix}"]`);
  if (actif) actif.focus();
});
$("themesPapier").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-choix]");
  if (b) choisirTheme(b.dataset.choix);
});
// Mode Automatique : on revérifie l'heure chaque minute et quand tu reviens dans l'appli
function majThemeAuto() {
  if (document.documentElement.dataset.choix === "auto") appliquerTheme("auto");
}
setInterval(majThemeAuto, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { majThemeAuto(); afficherVue(); } });

// ---------- Quoi de neuf ? ----------
$("btnNouveautes").addEventListener("click", () => {
  $("listeNouveautes").innerHTML = NOUVEAUTES.map((n) =>
    `<h3>Version ${esc(n.v)} · ${esc(n.date)}</h3><ul>${n.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>`).join("");
  $("dlgNouveautes").showModal();
});
$("btnFermerNouv").addEventListener("click", () => $("dlgNouveautes").close());

$("filtres").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-f]");
  if (!b) return;
  filtre = b.dataset.f;
  afficherListe();
});
$("recherche").addEventListener("input", (e) => { recherche = e.target.value; afficherListe(); });
// Barre d'onglets en bas
$("barreOnglets").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-vue]");
  if (b) changerVue(b.dataset.vue);
});
// Loupe en haut : ouvre la bibliothèque et place le curseur dans la recherche
$("btnChercher").addEventListener("click", () => {
  if (vue !== "biblio" && vue !== "surveiller") changerVue("biblio");
  $("recherche").focus();
});
$("btnVersSurveiller").addEventListener("click", () => changerVue("surveiller"));

// ---------- Formulaire ----------
$("fStatut").innerHTML = STATUTS.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("");
$("fLangue").innerHTML = LANGUES.map((l) => `<option value="${esc(l)}">${l ? esc(l) : "Je ne sais pas"}</option>`).join("");
$("fNote").innerHTML = `<option value="">Pas de note</option>` +
  Array.from({ length: 11 }, (_, i) => 10 - i).map((n) => `<option value="${n}">${n}/10</option>`).join("");

// Pour un titre « À surveiller », le chapitre et le statut ne servent pas : on les cache (et on montre la langue)
function majFormVF() { $("form").classList.toggle("form-vf", $("fVF").checked); }
$("fVF").addEventListener("change", majFormVF);
$("fLecture").addEventListener("change", majFormVF);

// Tes sites habituels, en petits boutons : les plus utilisés d'abord (5 au plus)
function afficherPucesSites() {
  const compte = new Map();
  for (const m of mangas) if (m.siteNom) compte.set(m.siteNom, (compte.get(m.siteNom) || 0) + 1);
  const sites = [...compte.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([nom]) => nom);
  const actuel = $("fSiteNom").value.trim();
  $("pucesSites").innerHTML = sites.map((nom) =>
    `<button type="button" data-site="${esc(nom)}" aria-pressed="${nom === actuel}">${esc(nom)}</button>`).join("");
}
$("pucesSites").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-site]");
  if (!b) return;
  $("fSiteNom").value = b.dataset.site;
  afficherPucesSites();
});
$("fSiteNom").addEventListener("input", afficherPucesSites);

function majApercu() {
  const img = $("apercu");
  if (couvertureCourante) { img.src = couvertureCourante; img.style.display = "block"; }
  else { img.removeAttribute("src"); img.style.display = "none"; }
}

function ouvrirFormulaire(m) {
  editionId = m ? m.id : null;
  const vf = m ? m.vf : vue === "surveiller"; // un ajout depuis « À surveiller » y reste
  $("dlgTitre").textContent = m ? "Modifier" : (vf ? "Titre à surveiller" : "Ajouter un titre");
  $(vf ? "fVF" : "fLecture").checked = true;
  majFormVF();
  $("btnEnregistrer").textContent = m ? "Enregistrer" : "Ajouter";
  // En modification, les détails sont ouverts (on vient souvent pour la note ou la couverture)
  $("plusDetails").open = !!m;
  $("fTitre").value = m ? m.titre : "";
  $("fChapitre").value = m ? m.chapitre : "";
  $("fStatut").value = m ? m.statut : STATUTS[0];
  $("fSiteNom").value = m ? m.siteNom : "";
  $("fSiteUrl").value = m ? m.siteUrl : "";
  $("fNote").value = m ? String(m.note) : "";
  $("fLangue").value = m ? m.langue : "";
  $("fCommentaire").value = m ? m.commentaire : "";
  $("fCouvFichier").value = "";
  couvertureCourante = m ? m.couverture : "";
  // Si la couverture est un lien (pas une photo importée), on la montre dans le champ lien
  $("fCouvUrl").value = couvertureCourante.startsWith("data:") ? "" : couvertureCourante;
  $("btnSupprimer").hidden = !m;
  majApercu();
  afficherPucesSites();
  $("dlg").showModal();
  if (!m) $("fTitre").focus();
}

$("btnAjouter").addEventListener("click", () => ouvrirFormulaire(null));
$("btnAnnuler").addEventListener("click", () => $("dlg").close());

$("fCouvUrl").addEventListener("input", (e) => {
  couvertureCourante = couvSure(e.target.value);
  $("fCouvFichier").value = "";
  majApercu();
});

// Photo importée : on la réduit (400 px max) pour ne pas saturer le stockage
$("fCouvFichier").addEventListener("change", (e) => {
  const fichier = e.target.files[0];
  if (!fichier) return;
  // On lit la photo directement depuis le fichier (moins de mémoire qu'une conversion en texte)
  const adresse = URL.createObjectURL(fichier);
  const img = new Image();
  img.onerror = () => {
    URL.revokeObjectURL(adresse);
    alert("Impossible de lire cette image. Essaie une autre photo ou un lien.");
    e.target.value = "";
  };
  img.onload = () => {
    URL.revokeObjectURL(adresse);
    const max = 400;
    const ratio = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * ratio);
    c.height = Math.round(img.height * ratio);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    couvertureCourante = c.toDataURL("image/jpeg", 0.8);
    $("fCouvUrl").value = "";
    majApercu();
  };
  img.src = adresse;
});

$("form").addEventListener("submit", () => {
  const donnees = {
    titre: $("fTitre").value.trim(),
    chapitre: $("fChapitre").value.trim(),
    statut: $("fStatut").value,
    siteNom: $("fSiteNom").value.trim(),
    siteUrl: urlSure($("fSiteUrl").value.trim()),
    couverture: couvSure(couvertureCourante),
    note: noteSure($("fNote").value),
    commentaire: texte($("fCommentaire").value, 300),
    vf: $("fVF").checked,
    langue: LANGUES.includes($("fLangue").value) ? $("fLangue").value : "",
  };
  if (!donnees.titre) return;
  const avant = photo();
  if (editionId) {
    const m = mangas.find((x) => x.id === editionId);
    // Si tu avances le chapitre à la main (ex : 40 → 45), ça compte dans le bilan.
    // Un nouveau titre ajouté au chapitre 100 ne compte pas : tu ne les as pas lus aujourd'hui.
    const avant = nombre(m.chapitre), apres = nombre(donnees.chapitre);
    if (!m.vf && !donnees.vf && avant !== null && apres !== null && apres > avant && apres - avant <= 200) { noterLecture(Math.round(apres - avant)); donnees.lu = Date.now(); }
    // Chapitre corrigé à la main : on le note aussi dans l'historique de la fiche
    if (!donnees.vf && donnees.chapitre && donnees.chapitre !== m.chapitre) noterHisto(m, m.chapitre || "0", donnees.chapitre);
    if (m.vf && !donnees.vf && donnees.statut === "en cours" && !m.chapitre) donnees.statut = "à lire";
    // Passé dans l'attente VF : on considère qu'il vient d'être vérifié (comme un nouvel ajout)
    if (!m.vf && donnees.vf) donnees.verifie = jourLocal(new Date());
    Object.assign(m, donnees);
  } else {
    // Un titre ajouté à l'attente VF est considéré « vérifié aujourd'hui »
    mangas.push({ id: nouvelId(), ...donnees, verifie: donnees.vf ? jourLocal(new Date()) : "", lu: 0, hist: [] });
  }
  // Si tu as déplacé le titre vers l'autre espace, on affiche cet espace
  if (donnees.vf) vue = "surveiller";
  else if (vue === "surveiller") vue = "biblio";
  // Si un filtre de statut cacherait le titre qu'on vient d'enregistrer, on revient sur « Tous »
  if (!donnees.vf && filtre !== "tous" && filtre !== donnees.statut) filtre = "tous";
  sauver();
  afficherListe();
  toast(editionId ? "Fiche enregistrée" : `${donnees.titre} ajouté`, avant);
});

$("btnSupprimer").addEventListener("click", () => {
  const m = mangas.find((x) => x.id === editionId);
  if (m && confirm(`Supprimer « ${m.titre} » ?`)) {
    const avant = photo();
    mangas = mangas.filter((x) => x.id !== editionId);
    sauver();
    $("dlg").close();
    afficherListe();
    toast(`${m.titre} supprimé`, avant);
  }
});

// ---------- Sauvegarde / restauration ----------
$("btnExport").addEventListener("click", async () => {
  // La sauvegarde contient les titres ET l'historique du bilan
  // On y met aussi ton thème, pour le retrouver après une restauration sur un autre téléphone
  const theme = document.documentElement.dataset.choix; // ton choix ("auto" ou un thème)
  const contenu = JSON.stringify({ app: "mes-lectures", version: 2, titres: mangas, historique, theme }, null, 2);
  const nom = "manhwa-sauvegarde-" + jourLocal(new Date()) + ".json"; // date locale (pas UTC)
  const fichier = new File([contenu], nom, { type: "application/json" });
  // Sur iPhone : feuille de partage (Enregistrer dans Fichiers, AirDrop, mail…)
  if (navigator.canShare && navigator.canShare({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier] }); noterSauvegarde(); toast("Sauvegarde faite"); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(fichier);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  noterSauvegarde();
});

$("btnImport").addEventListener("click", () => $("fichierImport").click());
$("fichierImport").addEventListener("change", (e) => {
  const f = e.target.files[0];
  if (!f) return;
  if (f.size > 20 * 1024 * 1024) { alert("Ce fichier est trop gros pour être une sauvegarde."); e.target.value = ""; return; }
  const lecteur = new FileReader();
  lecteur.onload = () => {
    try {
      const donnees = JSON.parse(lecteur.result);
      // Ancien format = une simple liste ; nouveau format = { titres, historique }
      const liste = Array.isArray(donnees) ? donnees : donnees && donnees.titres;
      if (!Array.isArray(liste)) throw new Error("format");
      const propres = nettoyer(liste);
      if (confirm(`Remplacer ta liste actuelle (${mangas.length}) par la sauvegarde (${propres.length} titres) ?\n\nTa liste actuelle est gardée de côté : tu pourras revenir en arrière depuis l'onglet Plus.`)) {
        // Filet de sécurité : on garde la liste d'avant, au cas où tu te serais trompé de fichier
        if (mangas.length) {
          try { localStorage.setItem(CLE_AVANT, JSON.stringify({ titres: mangas, historique, quand: Date.now() })); } catch (err) {}
        }
        mangas = propres;
        sauver();
        if (!Array.isArray(donnees) && donnees.historique) {
          historique = nettoyerHisto(donnees.historique);
          try { localStorage.setItem(CLE_HISTO, JSON.stringify(historique)); } catch (e) {}
        }
        if (!Array.isArray(donnees) && (donnees.theme === "auto" || THEMES.some((t) => t.id === donnees.theme))) {
          choisirTheme(donnees.theme);
        }
        majAnnulerImport();
        afficherListe();
        toast(`${propres.length} titres restaurés`);
      }
    } catch (err) {
      alert("Ce fichier n'est pas une sauvegarde valide.");
    }
    e.target.value = "";
  };
  lecteur.readAsText(f);
});

// Annuler la dernière restauration : on remet la liste d'avant
function majAnnulerImport() {
  let existe = false;
  try { existe = !!localStorage.getItem(CLE_AVANT); } catch (e) {}
  $("btnAnnulerImport").hidden = !existe;
}
$("btnAnnulerImport").addEventListener("click", () => {
  let copie = null;
  try { copie = JSON.parse(localStorage.getItem(CLE_AVANT) || "null"); } catch (e) {}
  if (!copie || !Array.isArray(copie.titres)) { try { localStorage.removeItem(CLE_AVANT); } catch (e) {} majAnnulerImport(); return; }
  const propres = nettoyer(copie.titres);
  if (!confirm(`Revenir à ta liste d'avant la restauration (${propres.length} titres) ? La liste actuelle (${mangas.length}) sera remplacée.`)) return;
  mangas = propres;
  historique = nettoyerHisto(copie.historique);
  try { localStorage.removeItem(CLE_AVANT); } catch (e) {} // on libère la place avant d'enregistrer
  sauver();
  try { localStorage.setItem(CLE_HISTO, JSON.stringify(historique)); } catch (e) {}
  majAnnulerImport();
  afficherListe();
  toast("Liste d'avant remise");
});

// ---------- Changer l'ordre : appui long puis glisser ----------
let drag = null;        // le titre en cours de déplacement
let attente = null;     // un appui qui n'est pas encore un déplacement
let minuteurScroll = null;
let dernierY = 0;

function point(e) {
  const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
  return { x: t.clientX, y: t.clientY };
}

function debutAppui(e) {
  if (drag || e.target.closest("button, a")) return;
  const carte = e.target.closest(".carte");
  if (!carte) return;
  const p = point(e);
  const tactile = e.type === "touchstart";
  attente = { carte, x: p.x, y: p.y, tactile, minuteur: null };
  if (tactile) {
    // Sur téléphone : il faut garder le doigt posé un instant (sinon c'est un simple défilement)
    attente.minuteur = setTimeout(() => { if (attente) commencer(attente.carte, attente.x, attente.y); }, 350);
    // On écoute sur la couverture elle-même : elle bouge dans la page pendant le glisser
    carte.addEventListener("touchmove", surTouchMove, { passive: false });
    carte.addEventListener("touchend", terminer);
    carte.addEventListener("touchcancel", terminer);
  }
}

function commencer(carte, x, y) {
  if (attente) { clearTimeout(attente.minuteur); attente = null; }
  const couv = carte.querySelector(".couv");
  const r = couv.getBoundingClientRect();
  const fantome = couv.cloneNode(true);
  fantome.classList.add("fantome");
  fantome.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;margin:0;pointer-events:none;z-index:50`;
  document.body.appendChild(fantome);
  drag = { carte, fantome, dx: x - r.left, dy: y - r.top };
  carte.classList.add("glisse");
  document.body.classList.add("en-glisse");
  minuteurScroll = setInterval(() => {
    if (dernierY < 90) window.scrollBy(0, -10);
    else if (dernierY > window.innerHeight - 90) window.scrollBy(0, 10);
  }, 16);
  deplacer(x, y);
}

function deplacer(x, y) {
  dernierY = y;
  drag.fantome.style.left = (x - drag.dx) + "px";
  drag.fantome.style.top = (y - drag.dy) + "px";
  // Quelle fiche est sous le doigt ? On y glisse la fiche déplacée.
  const sous = document.elementFromPoint(x, y);
  const cible = sous && sous.closest(".carte");
  if (cible && cible !== drag.carte && cible.parentNode === $("liste")) {
    const r = cible.getBoundingClientRect();
    const avant = x < r.left + r.width / 2;
    $("liste").insertBefore(drag.carte, avant ? cible : cible.nextSibling);
  }
}

function surTouchMove(e) {
  const p = point(e);
  if (drag) { e.preventDefault(); deplacer(p.x, p.y); }
  else if (attente && Math.hypot(p.x - attente.x, p.y - attente.y) > 10) {
    // Le doigt a bougé avant la fin de l'appui long : c'est un défilement, on annule
    clearTimeout(attente.minuteur);
    attente = null;
  }
}

function terminer() {
  if (attente) { clearTimeout(attente.minuteur); attente = null; }
  document.querySelectorAll(".carte").forEach((c) => {
    c.removeEventListener("touchmove", surTouchMove);
    c.removeEventListener("touchend", terminer);
    c.removeEventListener("touchcancel", terminer);
  });
  if (!drag) return;
  clearInterval(minuteurScroll);
  drag.fantome.remove();
  document.body.classList.remove("en-glisse");
  drag = null;
  const avant = photo();
  // Nouvel ordre des fiches affichées. Les fiches cachées par un filtre gardent leur place.
  const ordre = [...$("liste").querySelectorAll(".carte")].map((c) => c.dataset.id);
  const affichees = new Set(ordre);
  const parId = new Map(mangas.map((m) => [m.id, m]));
  const nouvelle = mangas.slice();
  let k = 0;
  mangas.forEach((m, i) => { if (affichees.has(m.id)) nouvelle[i] = parId.get(ordre[k++]); });
  const change = nouvelle.some((m, i) => m !== mangas[i]);
  mangas = nouvelle;
  sauver();
  afficherListe();
  if (change) toast("Ordre changé", avant);
}

$("liste").addEventListener("touchstart", debutAppui, { passive: true });
$("liste").addEventListener("mousedown", (e) => { if (e.button === 0) debutAppui(e); });
document.addEventListener("mousemove", (e) => {
  if (drag) deplacer(e.clientX, e.clientY);
  else if (attente && !attente.tactile && Math.hypot(e.clientX - attente.x, e.clientY - attente.y) > 6) {
    commencer(attente.carte, attente.x, attente.y);
  }
});
document.addEventListener("mouseup", terminer);

// ---------- Démarrage ----------
majAnnulerImport();
afficherListe();
if (donneesAbimees) {
  alert("Ta liste enregistrée n'a pas pu être lue. Une copie a été mise de côté, rien n'est effacé. Restaure ta dernière sauvegarde (onglet Plus) et préviens-moi pour récupérer la copie.");
}

// Demande au navigateur de ne pas effacer nos données s'il manque de place (sans effet si refusé)
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// Service worker : permet à l'appli de s'ouvrir même sans connexion
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}