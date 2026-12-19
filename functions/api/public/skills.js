// Compétences publiques : catégories et compétences saisies dans le dashboard.
// Seules les compétences visibles sont renvoyées ; le jeton d'aperçu (admin)
// inclut aussi les brouillons, sans cache ni indexation.
import { isValidPreview, previewHeaders } from "../../_lib/preview.js";
import { publicSkillsTree } from "../../_lib/skills.js";
import { jsonResponse, sha256Hex } from "../../_lib/util.js";

const CACHE = "public, max-age=0, s-maxage=60, stale-while-revalidate=30";

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);
  if (!env.DB) return jsonResponse({ categories: [] });
  try {
    const [{ results: categories }, { results: skills }] = await Promise.all([
      env.DB.prepare("SELECT id, name, sort_order FROM skill_categories ORDER BY sort_order ASC, created_at ASC").all(),
      env.DB.prepare("SELECT id, category_id, label, detail, visible, sort_order FROM skills ORDER BY sort_order ASC, created_at ASC").all(),
    ]);
    const preview = await isValidPreview(env.DB, request);
    const tree = publicSkillsTree(categories || [], skills || [], { includeHidden: preview });
    if (preview) return jsonResponse({ categories: tree, preview: true }, 200, previewHeaders());
    const body = JSON.stringify({ categories: tree });
    const etag = `"${await sha256Hex(body)}"`;
    const headers = { "Cache-Control": CACHE, ETag: etag };
    if (request.headers.get("If-None-Match") === etag) {
      return new Response(null, { status: 304, headers });
    }
    return jsonResponse({ categories: tree }, 200, headers);
  } catch {
    // Tables absentes (migration pas encore appliquée) : liste vide, le site
    // garde son repli local sans casser.
    return jsonResponse({ categories: [] });
  }
}
