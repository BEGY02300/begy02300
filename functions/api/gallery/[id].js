// Sert une image de la galerie depuis R2.
// Publique si l'item est public ; sinon session admin requise (aperçu dashboard).
import { getSession } from "../../_lib/auth.js";
import { jsonResponse } from "../../_lib/util.js";

const CONTENT_TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

export async function onRequest(context) {
  const { request, env, params } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }
  if (!env.DB || !env.GALLERY) return jsonResponse({ error: "Galerie non configurée" }, 503);

  const item = await env.DB.prepare("SELECT * FROM gallery_items WHERE id = ?").bind(params.id).first();
  if (!item) return jsonResponse({ error: "Not found" }, 404);

  if (item.visibility !== "public") {
    const session = await getSession(env.DB, request).catch(() => null);
    if (!session) return jsonResponse({ error: "Not found" }, 404);
  }

  const object = await env.GALLERY.get(item.r2_key);
  if (!object) return jsonResponse({ error: "Not found" }, 404);

  const ext = item.r2_key.split(".").pop();
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("Content-Type", CONTENT_TYPES[ext] || "application/octet-stream");
  headers.set(
    "Cache-Control",
    item.visibility === "public" ? "public, max-age=31536000, immutable" : "private, no-store"
  );
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(request.method === "HEAD" ? null : object.body, { headers });
}
