// Lecture publique des comptes marqués publics uniquement.
// Aucune note privée n'est jamais exposée ici.
import { jsonResponse } from "../../_lib/util.js";

function hueFor(platform) {
  let hash = 0;
  for (const ch of platform) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash % 360;
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);
  if (!env.DB) return jsonResponse({ accounts: [], hiddenPlatforms: [] });
  try {
    const { results } = await env.DB.prepare(
      "SELECT platform, username, url, category, visibility, hue FROM accounts ORDER BY sort_order ASC, created_at ASC"
    ).all();
    const rows = results || [];
    const accounts = rows
      .filter((r) => r.visibility === "public")
      .map((r) => ({
        platform: r.platform,
        username: r.username,
        url: r.url,
        category: r.category,
        hue: r.hue ?? hueFor(r.platform),
      }));
    const hiddenPlatforms = [
      ...new Set(rows.filter((r) => r.visibility === "private").map((r) => r.platform)),
    ];
    return jsonResponse({ accounts, hiddenPlatforms });
  } catch {
    return jsonResponse({ accounts: [], hiddenPlatforms: [] });
  }
}
