// Lecture publique des comptes : source unique = la table D1 des comptes.
// Ne renvoie QUE les comptes publics, avec les seuls champs sûrs
// (plateforme, pseudo, URL, catégorie, ordre). Jamais de notes, jamais de
// comptes privés, jamais de champ interne (id, hue, dates, visibilité).
// Cache edge court (60 s) + ETag ; l'écriture dashboard invalide le cache du colo.
import { publicAccountView } from "../../_lib/accounts.js";
import { isValidPreview, previewHeaders } from "../../_lib/preview.js";
import { jsonResponse, sha256Hex } from "../../_lib/util.js";

const PUBLIC_CACHE = "public, max-age=0, s-maxage=60, stale-while-revalidate=30";

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);
  if (!env.DB) return jsonResponse({ error: "Comptes indisponibles" }, 500);
  try {
    // Aperçu admin : les comptes privés sont inclus, sans cache ni indexation.
    const preview = await isValidPreview(env.DB, request);
    const { results } = await env.DB.prepare(
      "SELECT platform, username, url, category, sort_order, visibility, image_source, image_id, image_focus_x, image_focus_y FROM accounts " +
        (preview ? "" : "WHERE visibility = 'public' ") +
        "ORDER BY sort_order ASC, created_at ASC"
    ).all();
    // Une image de galerie privée n'est jamais exposée en public (repli monogramme dans la vue).
    const imageVisibility = new Map();
    try {
      const { results: galleryRows } = await env.DB.prepare("SELECT id, visibility FROM gallery_items").all();
      for (const row of galleryRows || []) if (row && row.id) imageVisibility.set(row.id, row.visibility);
    } catch { /* images en repli monogramme */ }
    const privateImageOk = async (imageId) => {
      if (!preview || !imageId) return false;
      try {
        const row = await env.DB.prepare("SELECT visibility FROM gallery_items WHERE id = ?").bind(imageId).first();
        return Boolean(row);
      } catch {
        return false;
      }
    };
    const accounts = [];
    for (let i = 0; i < (results || []).length; i++) {
      const row = results[i];
      if (!row) continue;
      if (!preview && row.visibility !== "public") continue;
      let imagePublic = imageVisibility.get(row.image_id) === "public";
      if (preview && !imagePublic && row.image_id) imagePublic = await privateImageOk(row.image_id);
      const view = publicAccountView({ ...row, image_public: imagePublic }, i);
      if (view) {
        if (preview && row.visibility !== "public") view.hidden = true;
        accounts.push(view);
      }
    }
    accounts.sort((a, b) => a.order - b.order);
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
    if (preview) return jsonResponse({ accounts, classes, preview: true }, 200, previewHeaders());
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
