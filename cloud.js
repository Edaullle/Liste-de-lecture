"use strict";
// ---------- Sauvegarde en ligne automatique (Vercel) ----------
// Après chaque modification, la liste part sur le serveur Vercel du même site (/api/sauvegarde).
// Le code secret reste sur ce téléphone. La restauration n'est JAMAIS automatique :
// c'est toujours toi qui choisis une version et confirmes.
// Ce fichier utilise ce que définit app.js (mangas, historique, nettoyer, sauver, $, toast…).

const API_CLOUD = "./api/sauvegarde";
const CLE_CLOUD = "lectures-cloud-v1"; // { code, empreinte, dernierEnvoi, aEnvoyer, bloque, erreur, sansPhotos }
const DELAI_ENVOI = 10 * 1000;         // on attend 10 s de calme après une modification…
const ECART_MIN = 3 * 60 * 1000;       // …et au moins 3 min entre deux envois (l'offre gratuite compte les écritures)
const TAILLE_MAX = 4_300_000;          // Vercel refuse les envois de plus de 4,5 Mo

let cloud = lireCloud();
let minuteurCloud = null;
let envoiEnCours = false;

function lireCloud() {
  try { return JSON.parse(localStorage.getItem(CLE_CLOUD)) || {}; } catch (e) { return {}; }
}
function ecrireCloud() {
  try { localStorage.setItem(CLE_CLOUD, JSON.stringify(cloud)); } catch (e) {}
}

// Même contenu que l'export manuel. Si c'est trop lourd à cause des photos importées,
// on envoie la liste sans ces photos (l'export manuel, lui, les garde toujours).
function contenuCloud() {
  const theme = document.documentElement.dataset.choix;
  let texte = JSON.stringify({ app: "mes-lectures", version: 2, titres: mangas, historique, theme });
  let sansPhotos = false;
  if (texte.length > TAILLE_MAX) {
    const legers = mangas.map((m) => (String(m.couverture || "").startsWith("data:") ? { ...m, couverture: "" } : m));
    texte = JSON.stringify({ app: "mes-lectures", version: 2, titres: legers, historique, theme, sansPhotos: true });
    sansPhotos = true;
  }
  return { texte, sansPhotos };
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
  const quand = Math.max(DELAI_ENVOI, (cloud.dernierEnvoi || 0) + ECART_MIN - Date.now());
  minuteurCloud = setTimeout(() => envoyerCloud(), quand);
}

async function envoyerCloud(forcer = false) {
  clearTimeout(minuteurCloud); minuteurCloud = null;
  if (!cloud.code || envoiEnCours) return;
  if (cloud.bloque && !forcer) { majStatutCloud(); return; }
  const { texte, sansPhotos } = contenuCloud();
  const emp = await empreinteCloud(texte);
  if (emp === cloud.empreinte && !forcer) { cloud.aEnvoyer = false; ecrireCloud(); majStatutCloud(); return; }

  envoiEnCours = true;
  try {
    const r = await appelCloud("", {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...(forcer ? { "X-Forcer": "oui" } : {}) },
      body: texte,
    });
    if (r.ok) {
      cloud.empreinte = emp;
      cloud.dernierEnvoi = Date.now();
      cloud.aEnvoyer = minuteurCloud !== null; // une modif arrivée pendant l'envoi partira au prochain coup
      cloud.bloque = false;
      cloud.sansPhotos = sansPhotos;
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
      cloud.erreur = "Code refusé : vérifie qu'il est identique ici et dans Vercel.";
    } else if (r.status === 429) {
      cloud.erreur = "Beaucoup d'envois aujourd'hui : la sauvegarde reprend demain.";
    } else if (r.status === 404) {
      cloud.erreur = "Le serveur de sauvegarde n'est pas encore en ligne (voir LISEZMOI).";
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
    `Si tu as perdu des données, appuie sur Annuler puis va dans Plus > Sauvegarde en ligne pour restaurer.\n\n` +
    `Remplacer quand même la sauvegarde en ligne ?`
  );
  if (ok) envoyerCloud(true);
}

// ---------- Fenêtre « Sauvegarde en ligne » (onglet Plus) ----------
function quandCloud(ms) {
  const d = new Date(ms);
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + " à " +
         d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

function majStatutCloud() {
  // Petit résumé dans le menu de l'onglet Plus
  const etat = $("etatCloud");
  if (etat) etat.textContent = !cloud.code ? "désactivée ›" : cloud.erreur ? "à vérifier ›" : cloud.dernierEnvoi ? "active ›" : "en cours ›";
  const s = $("cloudStatut");
  if (!s) return;
  if (!cloud.code) s.textContent = "Pas encore activée : crée ou colle ton code ci-dessous.";
  else if (cloud.erreur) s.textContent = cloud.erreur;
  else if (cloud.dernierEnvoi) {
    s.textContent = "Dernier envoi : " + quandCloud(cloud.dernierEnvoi) +
      (cloud.aEnvoyer ? " (une modification attend d'être envoyée)" : "") +
      (cloud.sansPhotos ? ". Les photos importées sont trop lourdes pour la sauvegarde en ligne : elles ne sont que dans l'export manuel." : "");
  }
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
          const ko = Math.max(1, Math.round((v.taille || 0) / 1024));
          const libelle = `${quandCloud(v.quand)} · ${ko} Ko${avant ? " (avant remplacement)" : ""}`;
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

// Crée un code aléatoire de 32 caractères et le copie, pour le coller ensuite dans Vercel
$("btnCloudCreer").addEventListener("click", async () => {
  const lettres = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const alea = crypto.getRandomValues(new Uint32Array(32));
  const code = Array.from(alea, (n) => lettres[n % lettres.length]).join("");
  $("cloudCode").value = code;
  $("cloudCode").type = "text"; // on le montre, pour pouvoir le recopier si la copie automatique échoue
  try { await navigator.clipboard.writeText(code); toast("Code copié"); } catch (e) {}
});

$("btnCloudCode").addEventListener("click", async () => {
  const code = $("cloudCode").value.trim();
  $("cloudCode").type = "password";
  if (code && code.length < 20) { alert("Le code doit faire au moins 20 caractères."); return; }
  // Le code voyage dans un en-tête web : seuls les lettres sans accent, chiffres et signes simples passent
  if (code && !/^[\x21-\x7E]+$/.test(code)) { alert("Le code ne doit contenir que des lettres sans accent, des chiffres et des signes simples (pas d'espace ni d'émoji)."); return; }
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
  let donnees;
  try {
    const r = await appelCloud("?jour=" + encodeURIComponent(jour));
    if (!r.ok) throw new Error(r.status);
    donnees = await r.json();
    if (!donnees || !Array.isArray(donnees.titres)) throw new Error("format");
  } catch (e) {
    alert("Impossible de récupérer cette sauvegarde. Vérifie ta connexion.");
    return;
  }
  const propres = nettoyer(donnees.titres); // même vérification qu'à l'import manuel
  // Si la sauvegarde a été envoyée sans les photos importées, on garde celles de ce téléphone
  const photos = new Map(mangas.filter((m) => String(m.couverture || "").startsWith("data:")).map((m) => [m.id, m.couverture]));
  for (const m of propres) if (!m.couverture && photos.has(m.id)) m.couverture = photos.get(m.id);
  if (!confirm(`Remplacer ta liste actuelle (${mangas.length} titres) par cette sauvegarde (${propres.length} titres) ?\n\nTa liste actuelle est gardée de côté : tu pourras revenir en arrière depuis l'onglet Plus.`)) return;
  // Même filet de sécurité que l'import manuel : la liste d'avant reste récupérable
  if (mangas.length) {
    try { localStorage.setItem(CLE_AVANT, JSON.stringify({ titres: mangas, historique, quand: Date.now() })); } catch (err) {}
  }
  mangas = propres;
  if (donnees.historique) {
    historique = nettoyerHisto(donnees.historique);
    try { localStorage.setItem(CLE_HISTO, JSON.stringify(historique)); } catch (e) {}
  }
  if (donnees.theme === "auto" || THEMES.some((t) => t.id === donnees.theme)) choisirTheme(donnees.theme);
  sauver();
  majAnnulerImport();
  afficherListe();
  $("dlgCloud").close();
  toast(`${propres.length} titres restaurés`);
  // Tu as choisi cette version : elle redevient la sauvegarde en ligne (l'ancienne est mise de côté)
  cloud.bloque = false;
  envoyerCloud(true);
});

// Au retour dans l'appli (ou à l'ouverture), on rattrape un envoi qui n'a pas pu partir
document.addEventListener("visibilitychange", () => {
  if (document.hidden && minuteurCloud) envoyerCloud(); // on quitte l'appli : on envoie tout de suite
  else if (!document.hidden && cloud.aEnvoyer && !minuteurCloud) planifierEnvoi();
});
majStatutCloud();
if (cloud.code && (cloud.aEnvoyer || !cloud.dernierEnvoi)) setTimeout(() => envoyerCloud(), 3000);
