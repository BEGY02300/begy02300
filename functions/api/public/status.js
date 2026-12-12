// Statut du moment écrit depuis le dashboard (texte court public).
import { jsonResponse } from "../../_lib/util.js";

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);
  if (!env.DB) return jsonResponse({ text: null });
  try {
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'status_text'").first();
    const text = row?.value?.trim() ? row.value : null;
    return jsonResponse(
      { text },
      200,
      { "Cache-Control": "public, max-age=60" }
    );
  } catch {
    return jsonResponse({ text: null });
  }
}
