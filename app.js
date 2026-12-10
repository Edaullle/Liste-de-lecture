"use strict";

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
  try { localStorage.setItem(CLE, JSON.stringify(mangas)); return true; }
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

// Affiche l'onglet choisi dans la barre du bas. Le CSS cache les écrans des autres onglets.
function afficherVue() {
  onglet = vue === "surveiller" ? "vf" : "lecture";
  const vf = onglet === "vf";
  document.body.dataset.vue = vue;
  document.querySelectorAll("#barreOnglets button[data-vue]").forEach((b) => {
    if (b.dataset.vue === vue) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  $("biblioTitre").textContent = vf ? "À surveiller" : "Bibliothèque";
  $("filtres").hidden = vf;
  $("bandeauVF").hidden = !vf;
  $("recherche").placeholder = vf ? "Rechercher dans À surveiller" : "Rechercher un titre";
  $("btnAjouter").setAttribute("aria-label", vf ? "Ajouter un titre à surveiller" : "Ajouter un titre");
  $("nbSurveiller").textContent = `${enAttenteVF().length} titre${enAttenteVF().length > 1 ? "s" : ""} ›`;
  const t = THEMES.find((x) => x.id === document.documentElement.dataset.theme);
  $("nomTheme").textContent = (t ? t.nom : "") + " ›";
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
  $("infoExport").textContent = j === null ? "jamais ›" : j === 0 ? "aujourd'hui ›" : `il y a ${j} j ›`;
  const enRetard = mangas.length > 0 && (j === null || j > 30);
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
  const q = simple(recherche.trim());
  const vf = onglet === "vf";
  const espace = vf ? enAttenteVF() : enLecture();
  const visibles = espace
    .filter((m) => vf || filtre === "tous" || m.statut === filtre)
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

  $("liste").innerHTML = visibles.map((m) => {
    const initiale = (m.titre[0] || "?").toUpperCase();
    const couv = couvSure(m.couverture);
    const visuel = couv
      ? `<img src="${esc(couv)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
      : esc(initiale);
    const lien = urlSure(m.siteUrl);
    const site = lien
      ? `<a href="${esc(lien)}" target="_blank" rel="noopener noreferrer">${esc(m.siteNom || "Ouvrir le site")} ↗</a>`
      : (m.siteNom ? `<span>${esc(m.siteNom)}</span>` : "");
    if (m.vf) return `
      <article class="carte carte-vf" data-id="${esc(m.id)}">
        <div class="couv">
          <div class="visuel" data-i="${esc(initiale)}">${visuel}</div>
          <div class="puce langue${m.langue === "FR" ? " fr" : ""}">${esc(m.langue || "?")}</div>
          <button class="edit" data-act="edit" aria-label="Modifier ${esc(m.titre)}">${ICONE_CRAYON}</button>
          <div class="chap">
            <button class="verif" data-act="verifie" aria-label="J'ai vérifié aujourd'hui">↻ ${esc(depuis(m.verifie))}</button>
          </div>
        </div>
        <div class="titre">${esc(m.titre)}</div>
        ${m.note !== "" ? `<div class="etoiles">★ ${esc(m.note)}/10</div>` : ""}
        ${m.commentaire ? `<div class="comm">${esc(m.commentaire)}</div>` : ""}
        <div class="site">${site}</div>
        <button class="dispo" data-act="dispo">Je le commence</button>
      </article>`;
    return `
      <article class="carte" data-id="${esc(m.id)}">
        <div class="couv">
          <div class="visuel" data-i="${esc(initiale)}">${visuel}</div>
          <div class="puce ${classeStatut(m.statut)}">● ${esc(courtStatut(m.statut))}</div>
          <button class="edit" data-act="edit" aria-label="Modifier ${esc(m.titre)}">${ICONE_CRAYON}</button>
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

// Si une image de couverture ne charge pas, on affiche l'initiale à la place
$("liste").addEventListener("error", (e) => {
  if (e.target.tagName === "IMG") {
    const v = e.target.parentNode;
    v.textContent = v.dataset.i || "?";
  }
}, true);

// ---------- Actions sur la liste ----------
$("liste").addEventListener("click", (e) => {
  const bouton = e.target.closest("button[data-act]");
  if (!bouton) return;
  const id = bouton.closest(".carte").dataset.id;
  const m = mangas.find((x) => x.id === id);
  if (!m) return;
  const act = bouton.dataset.act;

  if (act === "edit") { ouvrirFormulaire(m); return; }
  if (act === "verifie") {
    // « J'ai regardé aujourd'hui où il en est » : on note la date du jour
    m.verifie = jourLocal(new Date());
    sauver(); afficherListe(); return;
  }
  if (act === "dispo") {
    // Tu te lances : il passe dans la bibliothèque, en « à lire », en haut de la liste
    // Plus de question « Es-tu sûr ? » : le bouton Annuler du message suffit à revenir en arrière
    const avant = photo();
    m.vf = false;
    m.statut = "à lire";
    mangas = [m, ...mangas.filter((x) => x !== m)];
    sauver(); afficherListe(); toast(`${m.titre} est dans ta bibliothèque`, avant); return;
  }

  if (act === "plus" || act === "moins") changerChapitre(m, act === "plus" ? 1 : -1);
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
  m.chapitre = String(Math.round(nouveau * 100) / 100);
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
function visuelHTML(m) {
  const couv = couvSure(m.couverture);
  return couv ? `<img src="${esc(couv)}" alt="" referrerpolicy="no-referrer">` : esc((m.titre[0] || "?").toUpperCase());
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
  // La couverture dans la carte (l'initiale si pas de couverture)
  const couv = couvSure(heros.couverture);
  const vignette = $("hCouv");
  vignette.dataset.i = (heros.titre[0] || "?").toUpperCase();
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
  // Ensuite : les autres titres en cours, qui défilent sur le côté
  const autres = enCours.filter((m) => m !== heros).slice(0, 12);
  $("ensuite").hidden = !autres.length;
  $("ensuiteListe").innerHTML = autres.map((m) => `
    <button class="suivant" data-id="${esc(m.id)}" aria-label="Mettre ${esc(m.titre)} en avant pour ce soir">
      <span class="mini"><span class="visuel" data-i="${esc((m.titre[0] || "?").toUpperCase())}">${visuelHTML(m)}</span></span>
      <span class="infos"><span class="t">${esc(m.titre)}</span><span class="q">${esc(quandLu(m.lu))}</span></span>
      <span class="s">Ch. ${esc(m.chapitre || "–")}</span>
    </button>`).join("");
}
function heros() { return mangas.find((m) => m.id === $("ceSoir").dataset.id); }
function animerNumero() {
  const b = $("hNum");
  b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop");
}
$("hPlus").addEventListener("click", () => { const m = heros(); if (m && changerChapitre(m, 1)) animerNumero(); });
$("hMoins").addEventListener("click", () => { const m = heros(); if (m) changerChapitre(m, -1); });
$("hModifier").addEventListener("click", () => { const m = heros(); if (m) ouvrirFormulaire(m); });
$("ensuiteListe").addEventListener("click", (e) => {
  const ligne = e.target.closest(".suivant");
  if (!ligne) return;
  focusId = ligne.dataset.id;
  afficherListe();
  const m = mangas.find((x) => x.id === focusId);
  if (m) toast(`Ce soir : ${m.titre}`);
  window.scrollTo({ top: 0, behavior: "smooth" });
});
// Image de couverture qui ne charge pas : l'initiale à la place (Ce soir + Ensuite)
for (const zone of [$("ceSoir"), $("ensuite")]) {
  zone.addEventListener("error", (e) => {
    if (e.target.tagName === "IMG") { const v = e.target.parentNode; v.textContent = v.dataset.i || "?"; }
  }, true);
}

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
function afficherThemes() {
  const actuel = document.documentElement.dataset.theme;
  $("listeThemes").innerHTML = THEMES.map((t) => `
    <button class="choix-theme" data-theme="${esc(t.id)}" aria-pressed="${t.id === actuel}">
      <span class="apercu-theme" aria-hidden="true"></span>
      <span><b>${esc(t.nom)}</b><small>${esc(t.ligne)}</small></span>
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
  const id = appliquerTheme(b.dataset.theme);
  try { localStorage.setItem(CLE_THEME, id); } catch (err) {}
  afficherThemes();
  $("listeThemes").querySelector(`[data-theme="${id}"]`).focus();
});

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

function majApercu() {
  const img = $("apercu");
  if (couvertureCourante) { img.src = couvertureCourante; img.style.display = "block"; }
  else { img.removeAttribute("src"); img.style.display = "none"; }
}

function ouvrirFormulaire(m) {
  editionId = m ? m.id : null;
  const vf = m ? m.vf : vue === "surveiller"; // un ajout depuis « À surveiller » y reste
  $("dlgTitre").textContent = m ? "Modifier" : (vf ? "Titre à surveiller" : "Ajouter un titre");
  $("fVF").checked = vf;
  majFormVF();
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
  $("dlg").showModal();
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
    if (m.vf && !donnees.vf && donnees.statut === "en cours" && !m.chapitre) donnees.statut = "à lire";
    // Passé dans l'attente VF : on considère qu'il vient d'être vérifié (comme un nouvel ajout)
    if (!m.vf && donnees.vf) donnees.verifie = jourLocal(new Date());
    Object.assign(m, donnees);
  } else {
    // Un titre ajouté à l'attente VF est considéré « vérifié aujourd'hui »
    mangas.push({ id: nouvelId(), ...donnees, verifie: donnees.vf ? jourLocal(new Date()) : "", lu: 0 });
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
  const theme = document.documentElement.dataset.theme;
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
        if (!Array.isArray(donnees) && THEMES.some((t) => t.id === donnees.theme)) {
          appliquerTheme(donnees.theme);
          try { localStorage.setItem(CLE_THEME, donnees.theme); } catch (e) {}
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