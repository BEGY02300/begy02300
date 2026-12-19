// Pièces 3D / expérimentations publiques : visibles uniquement (ou brouillons
// inclus avec un jeton d'aperçu valide, sans cache ni indexation).
import { experimentPublicView } from "../../_lib/experiments.js";
import { isValidPreview, previewHeaders } from "../../_lib/preview.js";
import { jsonResponse, sha256Hex } from "../../_lib/util.js";

const CACHE = "public, max-age=0, s-maxage=60, stale-while-revalidate=30";

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);
  if (!env.DB) return jsonResponse({ items: [] });
  try {
    const preview = await isValidPreview(env.DB, request);
    const { results } = await env.DB.prepare(
      "SELECT * FROM experiments ORDER BY sort_order ASC, created_at ASC"
    ).all();
    const items = (results || [])
      .filter((row) => row && (preview || row.visible))
      .map(experimentPublicView);
    if (preview) return jsonResponse({ items, preview: true }, 200, previewHeaders());
    const body = JSON.stringify({ items });
    const etag = `"${await sha256Hex(body)}"`;
    const headers = { "Cache-Control": CACHE, ETag: etag };
    if (request.headers.get("If-None-Match") === etag) {
      return new Response(null, { status: 304, headers });
    }
    return jsonResponse({ items }, 200, headers);
  } catch {
    return jsonResponse({ items: [] });
  }
}
