// Sert le fichier modèle (.glb/.gltf) uploadé dans le dashboard et stocké en KV.
// Une pièce masquée n'est servie qu'avec un jeton d'aperçu valide.
import { isValidPreview, previewHeaders } from "../../_lib/preview.js";
import { jsonResponse } from "../../_lib/util.js";

const ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

export async function onRequest(context) {
  const { request, env, params } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }
  const id = String(params?.id || "");
  if (!ID_RE.test(id) || !env.DB) return jsonResponse({ error: "Introuvable" }, 404);
  try {
    const row = await env.DB.prepare(
      "SELECT id, model_key, model_format, visible FROM experiments WHERE id = ?"
    ).bind(id).first();
    if (!row || !row.model_key) return jsonResponse({ error: "Introuvable" }, 404);
    const preview = !row.visible && (await isValidPreview(env.DB, request));
    if (!row.visible && !preview) return jsonResponse({ error: "Introuvable" }, 404);
    if (!env.GALLERY_KV) return jsonResponse({ error: "Stockage modèle indisponible" }, 503);
    const stored = await env.GALLERY_KV.get(row.model_key, { type: "arrayBuffer" });
    if (!stored) return jsonResponse({ error: "Introuvable" }, 404);
    const format = row.model_format === "gltf" ? "gltf" : "glb";
    const headers = new Headers({
      "Content-Type": format === "gltf" ? "model/gltf+json; charset=utf-8" : "model/gltf-binary",
      "Content-Length": String(stored.byteLength ?? stored.length ?? 0),
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `inline; filename="${id}.${format}"`,
    });
    if (preview || !row.visible) {
      const extra = previewHeaders();
      for (const [key, value] of Object.entries(extra)) headers.set(key, value);
    } else {
      headers.set("Cache-Control", "public, max-age=300, stale-while-revalidate=60");
    }
    return new Response(request.method === "HEAD" ? null : stored, { status: 200, headers });
  } catch {
    return jsonResponse({ error: "Introuvable" }, 404);
  }
}
