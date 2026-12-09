// Sauvegarde en ligne de « Mes lectures ».
// Ce fichier ne tourne PAS sur le téléphone : il tourne chez Cloudflare (Worker).
// Il répond à l'adresse /api/sauvegarde ; tout le reste (les fichiers de l'appli) est servi tel quel.
//
// Réglages à faire une fois dans Cloudflare (voir LISEZMOI.md) :
//  - un espace de stockage KV relié sous le nom SAUVEGARDES (dans wrangler.jsonc)
//  - une variable secrète CODE_SAUVEGARDE = ton code (au moins 20 caractères)
//
// Ce qui est rangé dans le KV :
//  - "jour:AAAA-MM-JJ"        la sauvegarde de ce jour-là (la dernière envoyée ce jour)
//  - "jour:AAAA-MM-JJ-avant"  ce qu'il y avait avant un remplacement forcé (filet de sécurité)
//  - "info"                   petit résumé : jour et nombre de titres de la dernière sauvegarde

const MAX_CARACTERES = 20 * 1024 * 1024; // même limite que l'import manuel
const VERSIONS_GARDEES = 30;             // on garde les 30 sauvegardes les plus récentes
const FORMAT_JOUR = /^\d{4}-\d{2}-\d{2}(-avant)?$/;

// Empreinte SHA-256 : sert à comparer le code sans laisser deviner sa longueur ou son début
async function empreinte(texte) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texte));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function codeValide(request, env) {
  const attendu = env.CODE_SAUVEGARDE || "";
  if (attendu.length < 20) return false; // code absent ou trop court dans Cloudflare : on refuse tout
  const recu = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  return (await empreinte(recu)) === (await empreinte(attendu));
}

const ENTETES = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
function reponse(corps, statut = 200) {
  return new Response(JSON.stringify(corps), { status: statut, headers: ENTETES });
}

async function lireInfo(kv) {
  try { return JSON.parse(await kv.get("info")) || {}; } catch (e) { return {}; }
}

// Liste des sauvegardes, de la plus récente à la plus ancienne
async function versions(kv) {
  const res = await kv.list({ prefix: "jour:" });
  return res.keys
    .map((k) => ({ jour: k.name.slice(5), nb: k.metadata?.nb ?? null, heure: k.metadata?.heure ?? null }))
    .sort((a, b) => b.jour.localeCompare(a.jour));
}

async function sauvegarde(request, env) {
  const kv = env.SAUVEGARDES;
  if (!kv) return reponse({ erreur: "Le stockage SAUVEGARDES n'est pas relié au projet Cloudflare." }, 500);
  if (!(await codeValide(request, env))) return reponse({ erreur: "Code refusé." }, 401);

  const url = new URL(request.url);

  // ---- Lire : la liste des versions, ou une version précise ----
  if (request.method === "GET") {
    if (url.searchParams.has("versions")) return reponse({ versions: await versions(kv) });
    let jour = url.searchParams.get("jour");
    if (!jour) jour = (await lireInfo(kv)).jour;
    if (!jour || !FORMAT_JOUR.test(jour)) return reponse({ erreur: "Aucune sauvegarde en ligne." }, 404);
    const texte = await kv.get("jour:" + jour);
    if (!texte) return reponse({ erreur: "Sauvegarde introuvable." }, 404);
    return new Response(texte, { headers: ENTETES });
  }

  // ---- Envoyer une nouvelle sauvegarde ----
  if (request.method === "PUT") {
    const texte = await request.text();
    if (texte.length > MAX_CARACTERES) return reponse({ erreur: "Sauvegarde trop grosse." }, 413);
    let donnees;
    try { donnees = JSON.parse(texte); } catch (e) { return reponse({ erreur: "Ce n'est pas du JSON." }, 400); }
    if (!donnees || donnees.app !== "mes-lectures" || !Array.isArray(donnees.titres)) {
      return reponse({ erreur: "Ce n'est pas une sauvegarde de Mes lectures." }, 400);
    }

    const nb = donnees.titres.length;
    const info = await lireInfo(kv);
    const avant = Number(info.nb) || 0;
    const forcer = request.headers.get("X-Forcer") === "oui";

    // Garde-fou : une liste vide, ou deux fois plus petite, n'écrase pas la sauvegarde sans accord.
    // C'est ce qui protège si le téléphone perd ses données et repart d'une liste vide.
    if (!forcer && avant > 0 && (nb === 0 || (avant >= 4 && nb < avant / 2))) {
      return reponse({ erreur: "plus-petite", avant, maintenant: nb }, 409);
    }

    const maintenant = new Date();
    const jour = maintenant.toISOString().slice(0, 10); // date du jour (heure de Londres, UTC)
    const heure = maintenant.toISOString().slice(11, 16);

    // Remplacement forcé : on met de côté l'ancienne version du jour pour pouvoir revenir en arrière
    if (forcer && info.jour) {
      const ancien = await kv.get("jour:" + info.jour);
      if (ancien) await kv.put("jour:" + jour + "-avant", ancien, { metadata: { nb: avant, heure } });
    }

    await kv.put("jour:" + jour, texte, { metadata: { nb, heure } });
    await kv.put("info", JSON.stringify({ jour, nb }));

    // Une fois par jour (au premier envoi du jour), on efface les sauvegardes au-delà des 30 plus récentes.
    // On ne les efface jamais avec le temps seul : même après des mois sans ouvrir l'appli, la dernière reste.
    if (info.jour !== jour) {
      const liste = await versions(kv);
      for (const v of liste.slice(VERSIONS_GARDEES)) await kv.delete("jour:" + v.jour);
    }
    return reponse({ ok: true, jour, nb });
  }

  return reponse({ erreur: "Méthode non prise en charge." }, 405);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/sauvegarde") return sauvegarde(request, env);
    return env.ASSETS.fetch(request); // les fichiers de l'appli (index.html, app.js…)
  },
};
