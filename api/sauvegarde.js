// Sauvegarde en ligne de « Mes lectures ».
// Ce fichier ne tourne PAS sur le téléphone : il tourne chez Vercel (une « fonction »),
// à l'adresse /api/sauvegarde du même site que l'appli.
//
// Réglages à faire une fois dans Vercel (voir LISEZMOI.md) :
//  - un stockage Blob en mode Private, relié au projet (Storage > Create > Blob)
//  - une variable d'environnement CODE_SAUVEGARDE = ton code (au moins 20 caractères)
//
// Ce qui est rangé dans le stockage (dossier « lectures/ ») :
//  - jour-AAAA-MM-JJ.json        la sauvegarde de ce jour-là (la dernière envoyée ce jour)
//  - jour-AAAA-MM-JJ-avant.json  ce qu'il y avait avant un remplacement forcé (filet de sécurité)
//  - info.json                   petit résumé : jour et nombre de titres de la dernière sauvegarde,
//                                nombre d'envois du jour

import { put, get, list, del } from "@vercel/blob";

const DOSSIER = "lectures/";
const MAX_CARACTERES = 4_400_000;  // Vercel refuse les envois de plus de 4,5 Mo
const VERSIONS_GARDEES = 30;       // on garde les 30 sauvegardes les plus récentes
const MAX_ENVOIS_PAR_JOUR = 30;    // l'offre gratuite autorise 2 000 écritures par mois : on reste loin
const FORMAT_JOUR = /^\d{4}-\d{2}-\d{2}(-avant)?$/;
const OPTIONS = { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json", cacheControlMaxAge: 60 };

// Empreinte SHA-256 : sert à comparer le code sans laisser deviner sa longueur ou son début
async function empreinte(texte) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texte));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function codeValide(request) {
  const attendu = (process.env.CODE_SAUVEGARDE || "").trim(); // trim : un espace collé par erreur ne bloque pas
  if (attendu.length < 20) return false; // code absent ou trop court dans Vercel : on refuse tout
  const recu = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  return (await empreinte(recu)) === (await empreinte(attendu));
}

const ENTETES = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
function reponse(corps, statut = 200) {
  return new Response(JSON.stringify(corps), { status: statut, headers: ENTETES });
}

// Lit un fichier du stockage ; null s'il n'existe pas
async function lire(nom) {
  const r = await get(DOSSIER + nom, { access: "private" });
  if (!r || r.statusCode !== 200 || !r.stream) return null;
  return new Response(r.stream).text();
}
async function lireInfo() {
  try { return JSON.parse(await lire("info.json")) || {}; } catch (e) { return {}; }
}

// Liste des sauvegardes, de la plus récente à la plus ancienne
async function versions() {
  const res = await list({ prefix: DOSSIER + "jour-" });
  return res.blobs
    .map((b) => ({ jour: b.pathname.slice(DOSSIER.length + 5, -5), taille: b.size, quand: b.uploadedAt }))
    .filter((v) => FORMAT_JOUR.test(v.jour))
    .sort((a, b) => new Date(b.quand) - new Date(a.quand)); // la plus récemment envoyée en premier
}

async function verifier(request) {
  if (!(await codeValide(request))) return reponse({ erreur: "Code refusé." }, 401);
  return null;
}

// ---- Lire : la liste des versions, ou une version précise ----
export async function GET(request) {
  const refus = await verifier(request);
  if (refus) return refus;
  try {
    const url = new URL(request.url);
    if (url.searchParams.has("versions")) return reponse({ versions: await versions() });
    let jour = url.searchParams.get("jour");
    if (!jour) jour = (await lireInfo()).jour;
    if (!jour || !FORMAT_JOUR.test(jour)) return reponse({ erreur: "Aucune sauvegarde en ligne." }, 404);
    const texte = await lire("jour-" + jour + ".json");
    if (!texte) return reponse({ erreur: "Sauvegarde introuvable." }, 404);
    return new Response(texte, { headers: ENTETES });
  } catch (e) {
    return reponse({ erreur: "Stockage indisponible : " + (e.message || e) }, 503);
  }
}

// ---- Envoyer une nouvelle sauvegarde ----
export async function PUT(request) {
  const refus = await verifier(request);
  if (refus) return refus;
  try {
    const texte = await request.text();
    if (texte.length > MAX_CARACTERES) return reponse({ erreur: "Sauvegarde trop grosse." }, 413);
    let donnees;
    try { donnees = JSON.parse(texte); } catch (e) { return reponse({ erreur: "Ce n'est pas du JSON." }, 400); }
    if (!donnees || donnees.app !== "mes-lectures" || !Array.isArray(donnees.titres)) {
      return reponse({ erreur: "Ce n'est pas une sauvegarde de Mes lectures." }, 400);
    }

    const nb = donnees.titres.length;
    const info = await lireInfo();
    const avant = Number(info.nb) || 0;
    const forcer = request.headers.get("X-Forcer") === "oui";
    const maintenant = new Date();
    const jour = maintenant.toISOString().slice(0, 10); // date du jour (heure UTC)
    const envois = info.jour === jour ? (Number(info.envois) || 0) : 0;

    // Frein : jamais plus de 30 envois par jour, pour ne pas épuiser l'offre gratuite
    if (envois >= MAX_ENVOIS_PAR_JOUR) return reponse({ erreur: "trop-d-envois" }, 429);

    // Garde-fou : une liste vide, ou deux fois plus petite, n'écrase pas la sauvegarde sans accord.
    // C'est ce qui protège si le téléphone perd ses données et repart d'une liste vide.
    if (!forcer && avant > 0 && (nb === 0 || (avant >= 4 && nb < avant / 2))) {
      return reponse({ erreur: "plus-petite", avant, maintenant: nb }, 409);
    }

    // Remplacement forcé : on met de côté l'ancienne version pour pouvoir revenir en arrière
    if (forcer && info.jour) {
      const ancien = await lire("jour-" + info.jour + ".json");
      if (ancien) await put(DOSSIER + "jour-" + jour + "-avant.json", ancien, OPTIONS);
    }

    await put(DOSSIER + "jour-" + jour + ".json", texte, OPTIONS);
    await put(DOSSIER + "info.json", JSON.stringify({ jour, nb, envois: envois + 1 }), OPTIONS);

    // Une fois par jour (au premier envoi du jour), on efface les sauvegardes au-delà des 30 plus récentes.
    // On ne les efface jamais avec le temps seul : même après des mois sans ouvrir l'appli, la dernière reste.
    if (info.jour !== jour) {
      const trop = (await versions()).slice(VERSIONS_GARDEES);
      if (trop.length) await del(trop.map((v) => DOSSIER + "jour-" + v.jour + ".json"));
    }
    return reponse({ ok: true, jour, nb });
  } catch (e) {
    return reponse({ erreur: "Stockage indisponible : " + (e.message || e) }, 503);
  }
}
