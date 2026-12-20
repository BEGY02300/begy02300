// Présence publique : le serveur interroge Lanyard puis ne renvoie que les
// champs autorisés (voir _lib/presence.js). Réponse immédiate : le cache est
// servi même périmé, et le rafraîchissement se fait en arrière-plan
// (stale-while-revalidate côté Cache API). Le dashboard invalide le cache à
// chaque changement de réglage. En cas de panne Lanyard ou d'utilisateur hors
// ligne : presence = null, le site affiche alors le statut manuel ou rien —
// jamais de faux statut.
import { activeManual, buildPresence, readPresenceSettings } from "../../_lib/presence.js";
import { jsonResponse } from "../../_lib/util.js";

const CACHE_CONTROL = "public, max-age=0, s-maxage=20, stale-while-revalidate=30";
const FRAICHEUR_MS = 20000;
const LANYARD_TIMEOUT_MS = 2500;

async function construireReponse(request, env) {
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

  return jsonResponse(
    { enabled: settings.enabled, manual, presence },
    200,
    { "Cache-Control": CACHE_CONTROL }
  );
}

function ageDe(reponse) {
  const date = Date.parse(reponse.headers.get("date") || reponse.headers.get("Date") || "");
  return Number.isFinite(date) ? Date.now() - date : Number.POSITIVE_INFINITY;
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);

  const cacheKey = new Request(new URL("/api/public/presence", request.url).href);
  const cache = typeof caches === "undefined" ? null : caches.default;
  let perime = null;
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        if (ageDe(hit) < FRAICHEUR_MS) return hit;
        perime = hit;
      }
    } catch { /* le cache est une optimisation */ }
  }

  const rafraichir = async () => {
    const response = await construireReponse(request, env);
    if (cache) {
      try { await cache.put(cacheKey, response.clone()); } catch { /* optimisation */ }
    }
    return response;
  };

  if (perime) {
    // Réponse immédiate (< 100 ms), mise à jour en tâche de fond.
    context.waitUntil(rafraichir());
    return perime;
  }
  return rafraichir();
}
