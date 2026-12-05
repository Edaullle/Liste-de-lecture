"use strict";

// ---------- Données ----------
// Tout est stocké dans le navigateur du téléphone (localStorage), sous cette clé.
const CLE = "manhwa-tracker-v1";
const STATUTS = ["en cours", "en pause", "en attente de reprise"];
const MAX_TITRES = 2000;        // limite de fiches (évite un fichier piégé géant)
const MAX_COUVERTURE = 700000;  // taille max d'une photo enregistrée (en caractères)

let mangas = charger();      // la liste complète des titres
let filtre = "tous";         // filtre de statut actif
let recherche = "";          // texte de recherche
let editionId = null;        // id du titre en cours de modification (null = ajout)
let couvertureCourante = ""; // couverture choisie dans le formulaire

function charger() {
  // Même vérification qu'à l'import : une donnée abîmée ou modifiée ne peut rien casser
  try { return nettoyer(JSON.parse(localStorage.getItem(CLE) || "[]")); }
  catch (e) { return []; }
}
function sauver() {
  try { localStorage.setItem(CLE, JSON.stringify(mangas)); }
  catch (e) { alert("Impossible d'enregistrer (stockage plein ?). Fais une sauvegarde et utilise des liens d'images plutôt que des photos."); }
}

// ---------- Outils ----------
const $ = (id) => document.getElementById(id);
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function classeStatut(s) { return s.replace(/\s+/g, "-"); }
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
    });
  }
  return propres;
}

// ---------- Affichage ----------
function afficherFiltres() {
  const options = ["tous", ...STATUTS];
  $("filtres").innerHTML = options.map((s) => {
    const n = s === "tous" ? mangas.length : mangas.filter((m) => m.statut === s).length;
    const nom = s === "tous" ? "Tous" : s.charAt(0).toUpperCase() + s.slice(1);
    return `<button data-f="${esc(s)}" class="${filtre === s ? "actif" : ""}">${esc(nom)} (${n})</button>`;
  }).join("");
}

const ICONE_CRAYON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>`;

function afficherListe() {
  afficherFiltres();
  const q = recherche.trim().toLowerCase();
  const visibles = mangas
    .filter((m) => filtre === "tous" || m.statut === filtre)
    .filter((m) => !q || m.titre.toLowerCase().includes(q))
    // Les titres « en cours » passent en haut. Le tri est « stable » : à l'intérieur
    // de chaque groupe, ton ordre à toi (celui du glisser) est conservé.
    .sort((a, b) => (a.statut === "en cours" ? 0 : 1) - (b.statut === "en cours" ? 0 : 1));
  // Pour le reste, l'ordre affiché est celui de la liste : tu le changes en faisant glisser les couvertures.

  $("compteur").textContent = `${visibles.length} titre${visibles.length > 1 ? "s" : ""}`;

  if (!mangas.length) {
    $("liste").innerHTML = `<div class="vide">Ta liste est vide.<br>Appuie sur le bouton <b>+</b> pour ajouter ton premier manhwa.</div>`;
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

  // + / − : ne marche que si le chapitre est un nombre (45, 45.5…)
  const n = parseFloat(String(m.chapitre).replace(",", "."));
  const base = isNaN(n) ? 0 : n;
  const nouveau = act === "plus" ? base + 1 : Math.max(0, base - 1);
  m.chapitre = String(Math.round(nouveau * 100) / 100);
  sauver();
  afficherListe();
});

$("filtres").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-f]");
  if (!b) return;
  filtre = b.dataset.f;
  afficherListe();
});
$("recherche").addEventListener("input", (e) => { recherche = e.target.value; afficherListe(); });

// ---------- Formulaire ----------
$("fStatut").innerHTML = STATUTS.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("");

function majApercu() {
  const img = $("apercu");
  if (couvertureCourante) { img.src = couvertureCourante; img.style.display = "block"; }
  else { img.removeAttribute("src"); img.style.display = "none"; }
}

function ouvrirFormulaire(m) {
  editionId = m ? m.id : null;
  $("dlgTitre").textContent = m ? "Modifier" : "Ajouter un titre";
  $("fTitre").value = m ? m.titre : "";
  $("fChapitre").value = m ? m.chapitre : "";
  $("fStatut").value = m ? m.statut : STATUTS[0];
  $("fSiteNom").value = m ? m.siteNom : "";
  $("fSiteUrl").value = m ? m.siteUrl : "";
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

// Photo importée : on la réduit (320 px max) pour ne pas saturer le stockage
$("fCouvFichier").addEventListener("change", (e) => {
  const fichier = e.target.files[0];
  if (!fichier) return;
  const lecteur = new FileReader();
  lecteur.onload = () => {
    const img = new Image();
    img.onload = () => {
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
    img.src = lecteur.result;
  };
  lecteur.readAsDataURL(fichier);
});

$("form").addEventListener("submit", () => {
  const donnees = {
    titre: $("fTitre").value.trim(),
    chapitre: $("fChapitre").value.trim(),
    statut: $("fStatut").value,
    siteNom: $("fSiteNom").value.trim(),
    siteUrl: urlSure($("fSiteUrl").value.trim()),
    couverture: couvSure(couvertureCourante),
  };
  if (!donnees.titre) return;
  if (editionId) {
    Object.assign(mangas.find((m) => m.id === editionId), donnees);
  } else {
    mangas.push({ id: nouvelId(), ...donnees });
  }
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
  const contenu = JSON.stringify(mangas, null, 2);
  const nom = "manhwa-sauvegarde-" + new Date().toISOString().slice(0, 10) + ".json";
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
  lecteur.onload = () => {
    try {
      const liste = JSON.parse(lecteur.result);
      if (!Array.isArray(liste)) throw new Error("format");
      const propres = nettoyer(liste);
      if (confirm(`Remplacer ta liste actuelle (${mangas.length}) par la sauvegarde (${propres.length} titres) ?`)) {
        mangas = propres;
        sauver();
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
afficherListe();

// Service worker : permet à l'appli de s'ouvrir même sans connexion
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}