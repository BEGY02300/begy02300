// Galerie publique : métadonnées des images marquées publiques uniquement.
import { jsonResponse } from "../../_lib/util.js";

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);
  if (!env.DB) return jsonResponse({ items: [] });
  try {
    const { results } = await env.DB.prepare(
      "SELECT id, caption FROM gallery_items WHERE visibility = 'public' ORDER BY sort_order ASC, created_at ASC"
    ).all();
    return jsonResponse(
      {
        items: (results || []).map((r) => ({
          id: r.id,
          caption: r.caption || "",
          imageUrl: `/api/gallery/${r.id}`,
        })),
      },
      200,
      { "Cache-Control": "public, max-age=300" }
    );
  } catch {
    return jsonResponse({ items: [] });
  }
}
