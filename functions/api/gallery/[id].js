// Sert une image de la galerie depuis KV (clé = hash du contenu).
// Publique si l'item est public ; sinon session admin requise (aperçu dashboard).
// Les réponses publiques passent par le cache edge pour économiser lectures KV
// et invocations de Functions.
import { getSession } from "../../_lib/auth.js";
import { isValidPreview } from "../../_lib/preview.js";
import { imageStorage } from "../../_lib/storage.js";
import { sniffImage } from "../../_lib/gallery.js";
import { jsonResponse } from "../../_lib/util.js";

export async function onRequest(context) {
  const { request, env, params } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }
  if (!env.DB || !env.GALLERY_KV) return jsonResponse({ error: "Galerie non configurée" }, 503);

  const item = await env.DB.prepare("SELECT * FROM gallery_items WHERE id = ?").bind(params.id).first();
  if (!item) return jsonResponse({ error: "Not found" }, 404);

  const isPublic = item.visibility === "public";
  if (!isPublic) {
    // Image privée : session admin ou jeton d'aperçu valide (brouillons).
    const session = await getSession(env.DB, request).catch(() => null);
    if (!session && !(await isValidPreview(env.DB, request))) return jsonResponse({ error: "Not found" }, 404);
  }

  const cacheKey = new Request(new URL(`/api/gallery/${params.id}`, request.url));
  const cache = typeof caches === "undefined" ? null : caches.default;
  if (isPublic && cache) {
    const cached = await cache.match(cacheKey).catch(() => null);
    if (cached) return cached;
  }

  const stored = await imageStorage(env).getWithMetadata(item.storage_key).catch(() => null);
  if (!stored?.value) return jsonResponse({ error: "Not found" }, 404);

  const bytes = new Uint8Array(stored.value);
  const sniffed = sniffImage(bytes);
  const headers = new Headers();
  headers.set("Content-Type", sniffed?.type || stored.metadata?.contentType || "application/octet-stream");
  headers.set(
    "Cache-Control",
    isPublic ? "public, max-age=31536000, immutable" : "private, no-store"
  );
  headers.set("X-Content-Type-Options", "nosniff");

  const response = new Response(request.method === "HEAD" ? null : bytes, { headers });
  if (isPublic && cache && request.method === "GET") {
    try {
      context.waitUntil(cache.put(cacheKey, response.clone()));
    } catch {
      // le cache edge est une optimisation, jamais une dépendance
    }
  }
  return response;
}
