"use strict";

// ---------- Données ----------
// La liste est stockée dans le navigateur du téléphone (localStorage), sous cette clé.
// Les photos de couverture, elles, sont rangées à part (IndexedDB, voir « Photos » plus bas) :
// le localStorage est limité à environ 5 Mo, IndexedDB a beaucoup plus de place.
const CLE = "manhwa-tracker-v1";
const CLE_HISTO = "manhwa-historique-v1"; // chapitres lus par jour, pour le bilan
const STATUTS = ["en cours", "en pause", "en attente de reprise", "à lire", "terminé"];
const MAX_TITRES = 2000;        // limite de fiches (évite un fichier piégé géant)
const MAX_COUVERTURE = 700000;  // taille max d'une photo enregistrée (en caractères)

let mangas = charger();      // la liste complète des titres
let historique = chargerHisto(); // { "2026-12-05": 7, ... } = chapitres lus ce jour-là
let filtre = "tous";         // filtre de statut actif
let recherche = "";          // texte de recherche
let onglet = "lecture";      // "lecture" (Je lis) ou "vf" (en attente de version française)
let editionId = null;        // id du titre en cours de modification (null = ajout)
let couvertureCourante = ""; // couverture choisie dans le formulaire
let focusId = null;          // titre mis en avant à la main dans « Ce soir » (sinon : le dernier lu)

function charger() {
  // Même vérification qu'à l'import : une donnée abîmée ou modifiée ne peut rien casser
  try { return nettoyer(JSON.parse(localStorage.getItem(CLE) || "[]")); }
  catch (e) { return []; }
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
  // Hauteurs posées en JS (la sécurité de la page interdit les styles écrits dans le HTML)
  $("bilan").querySelectorAll(".barre i").forEach((barre, i) => { barre.style.height = Math.round((valeurs[i] / max) * 46) + "px"; });
}
// Lit un numéro de chapitre : "45", "45,5" ou "45.5". Tout le reste ("S2", "45-46"…) donne null.
function nombre(v) {
  const s = String(v ?? "").trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

function sauver() {
  try { localStorage.setItem(CLE, JSON.stringify(mangas)); }
  catch (e) { alert("Impossible d'enregistrer (stockage plein ?). Fais tout de suite une sauvegarde (export)."); }
  afficherStockage();
}

// ---------- Photos de couverture (IndexedDB) ----------
// Une photo n'est plus écrite dans la liste : la fiche garde juste une étiquette « idb:identifiant »,
// et la photo elle-même (le même texte « data:image/jpeg;base64,… » qu'avant) est rangée dans IndexedDB.
// Si IndexedDB ne marche pas (cas rare), l'appli fait comme avant : la photo reste dans la liste.
const BASE_PHOTOS = "mes-lectures-photos";
let db = null;              // la base IndexedDB (null = indisponible)
const photos = new Map();   // identifiant -> photo, gardées en mémoire pour l'affichage et l'export

// Petit outil : transforme une demande IndexedDB (qui répond plus tard) en promesse qu'on peut attendre
function attendre(demande) {
  return new Promise((ok, ko) => { demande.onsuccess = () => ok(demande.result); demande.onerror = () => ko(demande.error); });
}
function finTransaction(t) {
  return new Promise((ok, ko) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => ko(t.error || new Error("IndexedDB")); });
}
function ouvrirBase() {
  const demande = indexedDB.open(BASE_PHOTOS, 1);
  demande.onupgradeneeded = () => {
    demande.result.createObjectStore("photos");  // les photos, rangées par identifiant
    demande.result.createObjectStore("secours"); // copie de la liste d'avant le rangement (filet de sécurité)
  };
  return attendre(demande);
}
async function lirePhotos() {
  const t = db.transaction("photos", "readonly");
  const s = t.objectStore("photos");
  const [cles, valeurs] = await Promise.all([attendre(s.getAllKeys()), attendre(s.getAll())]);
  cles.forEach((id, i) => { const d = valeurs[i] && couvSure(valeurs[i].data); if (d.startsWith("data:")) photos.set(id, d); });
}
// Avant le tout premier rangement, on garde une copie de la liste telle qu'elle était
async function garderSecours() {
  const brut = localStorage.getItem(CLE);
  if (!brut) return;
  const t = db.transaction("secours", "readwrite");
  const s = t.objectStore("secours");
  if (!(await attendre(s.getKey("avant-photos")))) s.put({ date: Date.now(), liste: brut }, "avant-photos");
  await finTransaction(t);
}
// Range dans IndexedDB toutes les photos encore écrites dans la liste.
// On écrit d'abord les photos, et seulement quand c'est bien fini, on remplace la photo par son étiquette.
// Si quelque chose échoue, la liste n'est pas touchée : rien n'est perdu.
async function rangerPhotos() {
  if (!db) return 0;
  const aRanger = mangas.filter((m) => m.couverture.startsWith("data:"))
    .map((m) => ({ m, id: nouvelId(), data: m.couverture }));
  if (!aRanger.length) return 0;
  try {
    const t = db.transaction("photos", "readwrite");
    const s = t.objectStore("photos");
    for (const p of aRanger) s.put({ data: p.data, cree: Date.now() }, p.id);
    await finTransaction(t);
  } catch (e) { return 0; }
  for (const p of aRanger) {
    photos.set(p.id, p.data);
    if (p.m.couverture === p.data) p.m.couverture = "idb:" + p.id;
  }
  return aRanger.length;
}
// Efface les photos qui ne servent plus (titre supprimé, photo changée…), seulement après 7 jours.
// Par prudence, on ne fait rien si la liste est vide (elle a peut-être un souci).
function nettoyerPhotos() {
  if (!db || !mangas.length) return;
  const utilisees = new Set(mangas.filter((m) => m.couverture.startsWith("idb:")).map((m) => m.couverture.slice(4)));
  const limite = Date.now() - 7 * 86400000;
  try {
    const curseur = db.transaction("photos", "readwrite").objectStore("photos").openCursor();
    curseur.onsuccess = () => {
      const c = curseur.result;
      if (!c) return;
      if (!utilisees.has(c.key) && !(c.value && c.value.cree > limite)) { c.delete(); photos.delete(c.key); }
      c.continue();
    };
  } catch (e) {}
}
// L'image à afficher pour une couverture : le lien, ou la photo retrouvée dans IndexedDB
function srcCouv(c) {
  const s = couvSure(c);
  return s.startsWith("idb:") ? (photos.get(s.slice(4)) || "") : s;
}
// Petit indicateur en bas de page : combien de place prend la liste, et combien de photos sont rangées à part
function afficherStockage() {
  const zone = $("stockage");
  if (!zone) return;
  let taille = 0;
  try { taille = (localStorage.getItem(CLE) || "").length + (localStorage.getItem(CLE_HISTO) || "").length; } catch (e) {}
  // On compte prudemment : 2,5 millions de caractères (Safari annonce 5 Mo, mais peut compter 2 octets par caractère)
  const pct = Math.min(100, Math.ceil((taille / 2500000) * 100));
  const rangees = mangas.filter((m) => m.couverture.startsWith("idb:"));
  const poids = rangees.reduce((t, m) => t + (photos.get(m.couverture.slice(4)) || "").length, 0);
  let msg = `Espace utilisé par la liste : ${pct} %.`;
  if (rangees.length) msg += ` ${rangees.length} photo${rangees.length > 1 ? "s" : ""} de couverture rangée${rangees.length > 1 ? "s" : ""} à part (${(poids / 1e6).toFixed(1).replace(".", ",")} Mo).`;
  if (!db) msg += " Rangement séparé des photos indisponible : elles restent dans la liste.";
  if (pct >= 70) msg += " Attention, c'est presque plein : fais une sauvegarde.";
  zone.textContent = msg;
  zone.classList.toggle("alerte", pct >= 70);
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
// Couverture : un lien https, une photo de ton téléphone (image encodée),
// ou l'étiquette « idb:… » d'une photo rangée dans IndexedDB. Rien d'autre.
function couvSure(u) {
  const s = String(u ?? "").trim();
  if (/^idb:[A-Za-z0-9_-]{1,40}$/.test(s)) return s;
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
      vf: m.vf === true, // true = rangé dans l'onglet « Attente VF »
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

function afficherOnglets() {
  $("onglets").innerHTML =
    `<button role="tab" aria-selected="${onglet === "lecture"}" data-o="lecture" class="${onglet === "lecture" ? "actif" : ""}">Je lis (${enLecture().length})</button>` +
    `<button role="tab" aria-selected="${onglet === "vf"}" data-o="vf" class="${onglet === "vf" ? "actif" : ""}">Attente VF (${enAttenteVF().length})</button>`;
  const vf = onglet === "vf";
  document.body.classList.toggle("mode-vf", vf);
  $("bilan").hidden = vf;
  $("ceSoir").hidden = vf || !$("ceSoir").dataset.id;
  $("ensuite").hidden = vf || !$("ensuiteListe").children.length;
  $("filtres").hidden = vf;
  $("bandeauVF").hidden = !vf;
  $("recherche").placeholder = vf ? "Rechercher dans l'attente VF" : "Rechercher un titre";
  $("btnAjouter").setAttribute("aria-label", vf ? "Ajouter un titre en attente de VF" : "Ajouter un titre");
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
  afficherOnglets();
  afficherFiltres();
  afficherBilan();
  const q = recherche.trim().toLowerCase();
  const vf = onglet === "vf";
  const espace = vf ? enAttenteVF() : enLecture();
  const visibles = espace
    .filter((m) => vf || filtre === "tous" || m.statut === filtre)
    .filter((m) => !q || m.titre.toLowerCase().includes(q))
    // Les titres « en cours » passent en haut. Le tri est « stable » : à l'intérieur
    // de chaque groupe, ton ordre à toi (celui du glisser) est conservé.
    .sort((a, b) => (a.statut === "en cours" ? 0 : 1) - (b.statut === "en cours" ? 0 : 1));
  // Pour le reste, l'ordre affiché est celui de la liste : tu le changes en faisant glisser les couvertures.

  $("compteur").textContent = `${visibles.length} titre${visibles.length > 1 ? "s" : ""}`;

  if (!espace.length) {
    $("liste").innerHTML = vf
      ? `<div class="vide">Aucun titre en attente.<br>Appuie sur <b>+</b> pour noter un titre repéré qui n'existe pas encore en français.</div>`
      : `<div class="vide">Ta liste est vide.<br>Appuie sur le bouton <b>+</b> pour ajouter ton premier manhwa.</div>`;
    return;
  }
  if (!visibles.length) {
    $("liste").innerHTML = `<div class="vide">Aucun résultat.</div>`;
    return;
  }

  $("liste").innerHTML = visibles.map((m) => {
    const initiale = (m.titre[0] || "?").toUpperCase();
    const couv = srcCouv(m.couverture);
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
          <div class="puce vo">● VO</div>
          <button class="edit" data-act="edit" aria-label="Modifier ${esc(m.titre)}">${ICONE_CRAYON}</button>
          <div class="chap">
            <button class="verif" data-act="verifie" aria-label="J'ai vérifié aujourd'hui : toujours pas en VF">↻ ${esc(depuis(m.verifie))}</button>
          </div>
        </div>
        <div class="titre">${esc(m.titre)}</div>
        ${m.note !== "" ? `<div class="etoiles">★ ${esc(m.note)}/10</div>` : ""}
        ${m.commentaire ? `<div class="comm">${esc(m.commentaire)}</div>` : ""}
        <div class="site">${site}</div>
        <button class="dispo" data-act="dispo">Dispo en VF → à lire</button>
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
    // « J'ai regardé aujourd'hui, toujours pas de VF » : on note la date du jour
    m.verifie = jourLocal(new Date());
    sauver(); afficherListe(); return;
  }
  if (act === "dispo") {
    // Il est sorti en français : il passe dans « Je lis », en « à lire », en haut de la liste
    if (!confirm(`« ${m.titre} » est sorti en VF ? Il passe dans « Je lis », en « à lire ».`)) return;
    m.vf = false;
    m.statut = "à lire";
    mangas = [m, ...mangas.filter((x) => x !== m)];
    sauver(); afficherListe(); return;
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
  const nouveau = sens > 0 ? base + 1 : Math.max(0, base - 1);
  m.chapitre = String(Math.round(nouveau * 100) / 100);
  // Pour le bilan : + compte un chapitre lu, − annule (en cas d'appui par erreur)
  if (nouveau !== base) noterLecture(sens > 0 ? 1 : -1);
  // Le titre que tu viens d'avancer devient celui de « Ce soir »
  if (sens > 0) { m.lu = Date.now(); if (m.id !== focusId) focusId = null; }
  sauver();
  afficherListe();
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
  const couv = srcCouv(m.couverture);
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
  if (!heros) {
    zone.dataset.id = "";
    $("ensuiteListe").innerHTML = "";
    return;
  }
  zone.dataset.id = heros.id;
  const v = $("hVisuel");
  v.dataset.i = (heros.titre[0] || "?").toUpperCase();
  v.innerHTML = visuelHTML(heros);
  $("hTitre").textContent = heros.titre;
  $("hInfo").textContent = [heros.siteNom, quandLu(heros.lu)].filter(Boolean).join(" · ");
  $("hNum").textContent = heros.chapitre || "–";
  const lien = urlSure(heros.siteUrl);
  const suivant = nombre(heros.chapitre);
  $("hLien").hidden = !lien;
  if (lien) {
    $("hLien").href = lien;
    $("hLien").textContent = `Lire ${suivant !== null ? "le chapitre " + (Math.floor(suivant) + 1) : "la suite"} sur ${heros.siteNom || "le site"} ↗`;
  }
  // Ensuite : les 3 suivants
  $("ensuiteListe").innerHTML = enCours.filter((m) => m !== heros).slice(0, 3).map((m) => `
    <div class="suivant" data-id="${esc(m.id)}">
      <div class="mini"><div class="visuel" data-i="${esc((m.titre[0] || "?").toUpperCase())}">${visuelHTML(m)}</div></div>
      <div class="infos"><div class="t">${esc(m.titre)}</div><div class="s">Ch. ${esc(m.chapitre || "–")} · ${esc(quandLu(m.lu))}</div></div>
      <button aria-label="Mettre ${esc(m.titre)} en avant pour ce soir"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg></button>
    </div>`).join("");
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
  if (!ligne || !e.target.closest("button")) return;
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
function toast(msg) {
  const t = $("toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(minuteurToast);
  minuteurToast = setTimeout(() => { t.hidden = true; }, 2200);
}
function afficherThemes() {
  const actuel = document.documentElement.dataset.theme;
  $("listeThemes").innerHTML = THEMES.map((t) => `
    <button class="choix-theme" data-theme="${esc(t.id)}" aria-pressed="${t.id === actuel}">
      <span class="apercu-theme" aria-hidden="true"></span>
      <span><b>${esc(t.nom)}</b><small>${esc(t.ligne)}</small></span>
    </button>`).join("");
}
$("btnThemes").addEventListener("click", () => { afficherThemes(); $("dlgThemes").showModal(); });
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
$("onglets").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-o]");
  if (!b || b.dataset.o === onglet) return;
  onglet = b.dataset.o;
  recherche = ""; $("recherche").value = "";
  afficherListe();
  window.scrollTo(0, 0);
});

// ---------- Formulaire ----------
$("fStatut").innerHTML = STATUTS.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("");
$("fNote").innerHTML = `<option value="">Pas de note</option>` +
  Array.from({ length: 11 }, (_, i) => 10 - i).map((n) => `<option value="${n}">${n}/10</option>`).join("");

// Dans l'attente VF, le chapitre et le statut ne servent pas : on les cache
function majFormVF() { $("form").classList.toggle("form-vf", $("fVF").checked); }
$("fVF").addEventListener("change", majFormVF);

function majApercu() {
  const img = $("apercu");
  const src = srcCouv(couvertureCourante);
  if (src) { img.src = src; img.style.display = "block"; }
  else { img.removeAttribute("src"); img.style.display = "none"; }
}

function ouvrirFormulaire(m) {
  editionId = m ? m.id : null;
  const vf = m ? m.vf : onglet === "vf"; // un ajout depuis l'onglet VF va dans l'attente VF
  $("dlgTitre").textContent = m ? "Modifier" : (vf ? "Titre en attente de VF" : "Ajouter un titre");
  $("fVF").checked = vf;
  majFormVF();
  $("fTitre").value = m ? m.titre : "";
  $("fChapitre").value = m ? m.chapitre : "";
  $("fStatut").value = m ? m.statut : STATUTS[0];
  $("fSiteNom").value = m ? m.siteNom : "";
  $("fSiteUrl").value = m ? m.siteUrl : "";
  $("fNote").value = m ? String(m.note) : "";
  $("fCommentaire").value = m ? m.commentaire : "";
  $("fCouvFichier").value = "";
  couvertureCourante = m ? m.couverture : "";
  // Si la couverture est un lien (pas une photo importée), on la montre dans le champ lien
  $("fCouvUrl").value = /^(data|idb):/.test(couvertureCourante) ? "" : couvertureCourante;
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

// Photo importée : on la réduit (400 px max) et on la compresse (qualité 0,75) pour qu'elle reste légère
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
    couvertureCourante = c.toDataURL("image/jpeg", 0.75);
    $("fCouvUrl").value = "";
    majApercu();
  };
  img.src = adresse;
});

$("form").addEventListener("submit", async () => {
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
  };
  if (!donnees.titre) return;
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
  onglet = donnees.vf ? "vf" : "lecture";
  // Si un filtre de statut cacherait le titre qu'on vient d'enregistrer, on revient sur « Tous »
  if (!donnees.vf && filtre !== "tous" && filtre !== donnees.statut) filtre = "tous";
  await rangerPhotos(); // une nouvelle photo part dans IndexedDB avant d'enregistrer la liste
  sauver();
  afficherListe();
});

$("btnSupprimer").addEventListener("click", () => {
  const m = mangas.find((x) => x.id === editionId);
  if (m && confirm(`Supprimer « ${m.titre} » ?`)) {
    mangas = mangas.filter((x) => x.id !== editionId);
    sauver();
    $("dlg").close();
    afficherListe();
  }
});

// ---------- Sauvegarde / restauration ----------
$("btnExport").addEventListener("click", async () => {
  // La sauvegarde contient les titres ET l'historique du bilan.
  // Les photos rangées à part sont remises dans le fichier : il reste complet, et lisible par l'ancienne version.
  const titres = mangas.map((m) => (m.couverture.startsWith("idb:") ? { ...m, couverture: srcCouv(m.couverture) } : m));
  const contenu = JSON.stringify({ app: "mes-lectures", version: 2, titres, historique }, null, 2);
  const nom = "manhwa-sauvegarde-" + jourLocal(new Date()) + ".json"; // date locale (pas UTC)
  const fichier = new File([contenu], nom, { type: "application/json" });
  // Sur iPhone : feuille de partage (Enregistrer dans Fichiers, AirDrop, mail…)
  if (navigator.canShare && navigator.canShare({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier] }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(fichier);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});

$("btnImport").addEventListener("click", () => $("fichierImport").click());
$("fichierImport").addEventListener("change", (e) => {
  const f = e.target.files[0];
  if (!f) return;
  if (f.size > 20 * 1024 * 1024) { alert("Ce fichier est trop gros pour être une sauvegarde."); e.target.value = ""; return; }
  const lecteur = new FileReader();
  lecteur.onload = async () => {
    try {
      const donnees = JSON.parse(lecteur.result);
      // Ancien format = une simple liste ; nouveau format = { titres, historique }
      const liste = Array.isArray(donnees) ? donnees : donnees && donnees.titres;
      if (!Array.isArray(liste)) throw new Error("format");
      const propres = nettoyer(liste);
      if (confirm(`Remplacer ta liste actuelle (${mangas.length}) par la sauvegarde (${propres.length} titres) ?`)) {
        mangas = propres;
        await rangerPhotos(); // les photos du fichier partent dans IndexedDB, pas dans la liste
        sauver();
        if (!Array.isArray(donnees) && donnees.historique) {
          historique = nettoyerHisto(donnees.historique);
          try { localStorage.setItem(CLE_HISTO, JSON.stringify(historique)); } catch (e) {}
        }
        afficherListe();
      }
    } catch (err) {
      alert("Ce fichier n'est pas une sauvegarde valide.");
    }
    e.target.value = "";
  };
  lecteur.readAsText(f);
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
  // Nouvel ordre des fiches affichées. Les fiches cachées par un filtre gardent leur place.
  const ordre = [...$("liste").querySelectorAll(".carte")].map((c) => c.dataset.id);
  const affichees = new Set(ordre);
  const parId = new Map(mangas.map((m) => [m.id, m]));
  const nouvelle = mangas.slice();
  let k = 0;
  mangas.forEach((m, i) => { if (affichees.has(m.id)) nouvelle[i] = parId.get(ordre[k++]); });
  mangas = nouvelle;
  sauver();
  afficherListe();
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
// On ouvre d'abord la base des photos, on y range les photos encore écrites dans la liste
// (la première fois, ce sont toutes tes photos actuelles), puis on affiche.
async function demarrer() {
  try {
    db = await ouvrirBase();
    await lirePhotos();
    if (mangas.some((m) => m.couverture.startsWith("data:"))) {
      await garderSecours();
      if (await rangerPhotos()) sauver();
    }
    nettoyerPhotos();
  } catch (e) { db = null; } // pas d'IndexedDB : l'appli marche comme avant
  afficherListe();
  afficherStockage();
}
demarrer();

// Demande au navigateur de ne pas effacer nos données s'il manque de place (sans effet si refusé)
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// Service worker : permet à l'appli de s'ouvrir même sans connexion
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}