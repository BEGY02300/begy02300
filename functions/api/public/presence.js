// Présence publique : le serveur interroge Lanyard puis ne renvoie que les
// champs autorisés (voir _lib/presence.js). Cache court (20 s) côté edge et
// Cache API ; le dashboard invalide le cache à chaque changement de réglage.
// En cas de panne Lanyard ou d'utilisateur hors ligne : presence = null,
// le site affiche alors le statut manuel ou rien — jamais de faux statut.
import { activeManual, buildPresence, readPresenceSettings } from "../../_lib/presence.js";
import { jsonResponse } from "../../_lib/util.js";

const CACHE_CONTROL = "public, max-age=0, s-maxage=20, stale-while-revalidate=10";
const LANYARD_TIMEOUT_MS = 5000;

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);

  const cacheKey = new Request(new URL("/api/public/presence", request.url).href);
  const cache = typeof caches === "undefined" ? null : caches.default;
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) return hit;
    } catch { /* le cache est une optimisation */ }
  }

  let settingsMap = {};
  if (env.DB) {
    try {
      const { results } = await env.DB.prepare("SELECT key, value FROM settings WHERE key LIKE 'presence_%'").all();
      for (const row of results || []) settingsMap[row.key] = row.value;
    } catch { settingsMap = {}; }
  }
  const settings = readPresenceSettings(settingsMap);
  const manual = activeManual(settings);

  let presence = null;
  if (settings.enabled && /^\d{17,20}$/.test(settings.discordId)) {
    try {
      const upstream = await fetch(`https://api.lanyard.rest/v1/users/${settings.discordId}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(LANYARD_TIMEOUT_MS),
      });
      if (upstream.ok) {
        const json = await upstream.json().catch(() => null);
        presence = buildPresence(json, settings);
      }
    } catch {
      presence = null; // panne Lanyard : repli manuel ou rien, côté client
    }
  }

  const response = jsonResponse(
    { enabled: settings.enabled, manual, presence },
    200,
    { "Cache-Control": CACHE_CONTROL }
  );
  if (cache) {
    // Awaited (pas de waitUntil) pour qu'une invalidation dashboard juste après
    // la réponse ne soit pas écrasée par un put asynchrone en retard.
    try { await cache.put(cacheKey, response.clone()); } catch { /* le cache est une optimisation */ }
  }
  return response;
}
