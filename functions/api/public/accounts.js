// Lecture publique des comptes : source unique = la table D1 des comptes.
// Ne renvoie QUE les comptes publics, avec les seuls champs sûrs
// (plateforme, pseudo, URL, catégorie, ordre). Jamais de notes, jamais de
// comptes privés, jamais de champ interne (id, hue, dates, visibilité).
// Cache edge court (60 s) + ETag ; l'écriture dashboard invalide le cache du colo.
import { publicAccountView } from "../../_lib/accounts.js";
import { jsonResponse, sha256Hex } from "../../_lib/util.js";

const PUBLIC_CACHE = "public, max-age=0, s-maxage=60, stale-while-revalidate=30";

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);
  if (!env.DB) return jsonResponse({ error: "Comptes indisponibles" }, 500);
  try {
    const { results } = await env.DB.prepare(
      "SELECT platform, username, url, category, sort_order, visibility, image_source, image_id, image_focus_x, image_focus_y FROM accounts WHERE visibility = 'public' ORDER BY sort_order ASC, created_at ASC"
    ).all();
    // Une image de galerie privée n'est jamais exposée en public (repli monogramme dans la vue).
    const imageVisibility = new Map();
    try {
      const { results: galleryRows } = await env.DB.prepare("SELECT id, visibility FROM gallery_items").all();
      for (const row of galleryRows || []) if (row && row.id) imageVisibility.set(row.id, row.visibility);
    } catch { /* images en repli monogramme */ }
    const accounts = (results || [])
      .filter((row) => row && row.visibility === "public")
      .map((row, i) => publicAccountView({ ...row, image_public: imageVisibility.get(row.image_id) === "public" }, i))
      .filter(Boolean)
      .sort((a, b) => a.order - b.order);
    // Classes réellement représentées parmi les comptes publics, dans l'ordre
    // choisi dans le dashboard (les classes vides ne sont jamais exposées).
    let classes = [];
    try {
      const { results: classRows } = await env.DB.prepare(
        "SELECT slug, name, sort_order FROM account_classes ORDER BY sort_order ASC, created_at ASC"
      ).all();
      const used = new Set(accounts.map((a) => a.category));
      classes = (classRows || [])
        .filter((r) => used.has(r.slug))
        .map((r) => ({ slug: r.slug, name: String(r.name || r.slug), order: Number(r.sort_order) || 0 }));
    } catch {
      classes = [];
    }
    const body = JSON.stringify({ accounts, classes });
    const etag = `"${await sha256Hex(body)}"`;
    const headers = { "Cache-Control": PUBLIC_CACHE, ETag: etag };
    if (request.headers.get("If-None-Match") === etag) {
      return new Response(null, { status: 304, headers });
    }
    return jsonResponse({ accounts, classes }, 200, headers);
  } catch {
    return jsonResponse({ error: "Comptes indisponibles" }, 500);
  }
}
