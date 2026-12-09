"use strict";
// ---------- Sauvegarde en ligne automatique ----------
// Quelques secondes après chaque modification, la liste part sur le serveur Cloudflare du même site
// (/api/sauvegarde). Le code secret reste sur ce téléphone. La restauration n'est JAMAIS automatique :
// c'est toujours toi qui choisis une version et confirmes.
// Ce fichier utilise ce que définit app.js (mangas, historique, nettoyer, sauver, $, toast…).

const API_CLOUD = "./api/sauvegarde";
const CLE_CLOUD = "lectures-cloud-v1"; // { code, empreinte, dernierEnvoi, aEnvoyer, bloque, erreur }
const DELAI_ENVOI = 10000;             // 10 s après la dernière modification

let cloud = lireCloud();
let minuteurCloud = null;
let envoiEnCours = false;

function lireCloud() {
  try { return JSON.parse(localStorage.getItem(CLE_CLOUD)) || {}; } catch (e) { return {}; }
}
function ecrireCloud() {
  try { localStorage.setItem(CLE_CLOUD, JSON.stringify(cloud)); } catch (e) {}
}

// Même contenu que l'export manuel
function contenuCloud() {
  return JSON.stringify({ app: "mes-lectures", version: 2, titres: mangas, historique });
}

// Empreinte du contenu : permet de ne rien envoyer si rien n'a changé depuis le dernier envoi
async function empreinteCloud(texte) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texte));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function appelCloud(chemin, options = {}) {
  return fetch(API_CLOUD + chemin, {
    ...options,
    cache: "no-store",
    headers: { Authorization: "Bearer " + cloud.code, ...(options.headers || {}) },
  });
}

// Appelée par app.js à chaque enregistrement
function planifierEnvoi() {
  if (!cloud.code) return;
  cloud.aEnvoyer = true; // noté tout de suite : si l'appli est fermée avant l'envoi, on réessaiera
  ecrireCloud();
  clearTimeout(minuteurCloud);
  minuteurCloud = setTimeout(() => envoyerCloud(), DELAI_ENVOI);
}

async function envoyerCloud(forcer = false) {
  clearTimeout(minuteurCloud); minuteurCloud = null;
  if (!cloud.code || envoiEnCours) return;
  if (cloud.bloque && !forcer) { majStatutCloud(); return; }
  const contenu = contenuCloud();
  const emp = await empreinteCloud(contenu);
  if (emp === cloud.empreinte && !forcer) { cloud.aEnvoyer = false; ecrireCloud(); majStatutCloud(); return; }

  envoiEnCours = true;
  try {
    const r = await appelCloud("", {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...(forcer ? { "X-Forcer": "oui" } : {}) },
      body: contenu,
    });
    if (r.ok) {
      cloud.empreinte = emp;
      cloud.dernierEnvoi = Date.now();
      cloud.aEnvoyer = minuteurCloud !== null; // une modif arrivée pendant l'envoi partira au prochain coup
      cloud.bloque = false;
      cloud.erreur = "";
    } else if (r.status === 409) {
      // Le serveur refuse : la liste du téléphone est beaucoup plus petite que celle en ligne
      const info = await r.json().catch(() => ({}));
      cloud.bloque = true;
      cloud.erreur = `Envoi en pause : la sauvegarde en ligne a ${info.avant} titres, ce téléphone ${info.maintenant}.`;
      envoiEnCours = false;
      ecrireCloud(); majStatutCloud();
      if (!document.hidden) demanderRemplacement(info);
      return;
    } else if (r.status === 401) {
      cloud.erreur = "Code refusé : vérifie qu'il est identique ici et dans Cloudflare.";
    } else {
      cloud.erreur = "Le serveur a répondu une erreur (" + r.status + "). Nouvel essai plus tard.";
    }
  } catch (e) {
    cloud.erreur = "Pas de connexion. Nouvel essai à la prochaine ouverture.";
  }
  envoiEnCours = false;
  ecrireCloud();
  majStatutCloud();
}

function demanderRemplacement(info) {
  const ok = confirm(
    `La sauvegarde en ligne contient ${info.avant} titres, ce téléphone seulement ${info.maintenant}.\n\n` +
    `Si tu as perdu des données, appuie sur Annuler puis va dans « Sauvegarde en ligne » pour restaurer.\n\n` +
    `Remplacer quand même la sauvegarde en ligne ?`
  );
  if (ok) envoyerCloud(true);
}

// ---------- Fenêtre « Sauvegarde en ligne » ----------
function quandCloud(ms) {
  const d = new Date(ms);
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + " à " +
         d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

function majStatutCloud() {
  const s = $("cloudStatut");
  if (!s) return;
  if (!cloud.code) s.textContent = "Pas encore activée : crée ou colle ton code ci-dessous.";
  else if (cloud.erreur) s.textContent = cloud.erreur;
  else if (cloud.dernierEnvoi) s.textContent = "Dernier envoi : " + quandCloud(cloud.dernierEnvoi) + (cloud.aEnvoyer ? " (une modification attend d'être envoyée)" : "");
  else s.textContent = "Activée. Premier envoi en cours…";
  $("btnCloudForcer").hidden = !cloud.bloque;
  $("cloudRestaurer").hidden = !cloud.code;
}

async function chargerVersions() {
  const sel = $("cloudVersions");
  sel.innerHTML = `<option value="">Chargement…</option>`;
  try {
    const r = await appelCloud("?versions=1");
    if (!r.ok) throw new Error(r.status);
    const { versions } = await r.json();
    sel.innerHTML = versions.length
      ? versions.map((v) => {
          const avant = v.jour.endsWith("-avant");
          const jour = v.jour.slice(0, 10).split("-").reverse().join("/");
          const libelle = `${jour}${v.heure ? " " + v.heure + " UTC" : ""} · ${v.nb ?? "?"} titres${avant ? " (avant remplacement)" : ""}`;
          return `<option value="${esc(v.jour)}">${esc(libelle)}</option>`;
        }).join("")
      : `<option value="">Aucune sauvegarde en ligne pour l'instant</option>`;
  } catch (e) {
    sel.innerHTML = `<option value="">Impossible de lire les sauvegardes (code ou connexion)</option>`;
  }
}

$("btnCloud").addEventListener("click", () => {
  $("cloudCode").value = cloud.code || "";
  majStatutCloud();
  if (cloud.code) chargerVersions();
  $("dlgCloud").showModal();
});
$("btnFermerCloud").addEventListener("click", () => $("dlgCloud").close());

// Crée un code aléatoire de 32 caractères et le copie, pour le coller ensuite dans Cloudflare
$("btnCloudCreer").addEventListener("click", async () => {
  const lettres = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const alea = crypto.getRandomValues(new Uint32Array(32));
  const code = Array.from(alea, (n) => lettres[n % lettres.length]).join("");
  $("cloudCode").value = code;
  try { await navigator.clipboard.writeText(code); toast("Code copié"); } catch (e) {}
});

$("btnCloudCode").addEventListener("click", async () => {
  const code = $("cloudCode").value.trim();
  if (code && code.length < 20) { alert("Le code doit faire au moins 20 caractères."); return; }
  cloud.code = code;
  cloud.empreinte = ""; cloud.erreur = ""; cloud.bloque = false;
  ecrireCloud();
  if (!code) { majStatutCloud(); toast("Sauvegarde en ligne désactivée"); return; }
  toast("Code enregistré");
  await envoyerCloud();
  chargerVersions();
});

$("btnCloudForcer").addEventListener("click", () => {
  if (confirm("Remplacer la sauvegarde en ligne par la liste de ce téléphone ? (L'ancienne version reste récupérable dans la liste.)")) {
    envoyerCloud(true).then(chargerVersions);
  }
});

$("btnCloudRestaurer").addEventListener("click", async () => {
  const jour = $("cloudVersions").value;
  if (!jour) return;
  try {
    const r = await appelCloud("?jour=" + encodeURIComponent(jour));
    if (!r.ok) throw new Error(r.status);
    const donnees = await r.json();
    if (!donnees || !Array.isArray(donnees.titres)) throw new Error("format");
    const propres = nettoyer(donnees.titres); // même vérification qu'à l'import manuel
    if (!confirm(`Remplacer ta liste actuelle (${mangas.length} titres) par cette sauvegarde (${propres.length} titres) ?`)) return;
    mangas = propres;
    if (donnees.historique) {
      historique = nettoyerHisto(donnees.historique);
      try { localStorage.setItem(CLE_HISTO, JSON.stringify(historique)); } catch (e) {}
    }
    sauver();
    afficherListe();
    // Tu as choisi cette version : elle devient la sauvegarde en ligne (l'ancienne est mise de côté)
    cloud.bloque = false;
    await envoyerCloud(true);
    chargerVersions();
    toast("Liste restaurée");
  } catch (e) {
    alert("Impossible de récupérer cette sauvegarde. Vérifie ta connexion.");
  }
});

// Au retour dans l'appli (ou à l'ouverture), on rattrape un envoi qui n'a pas pu partir
document.addEventListener("visibilitychange", () => {
  if (document.hidden && minuteurCloud) envoyerCloud(); // on quitte l'appli : on envoie tout de suite
  else if (!document.hidden && cloud.aEnvoyer) setTimeout(() => envoyerCloud(), 2000);
});
if (cloud.code && (cloud.aEnvoyer || !cloud.dernierEnvoi)) setTimeout(() => envoyerCloud(), 3000);
