// Statut du moment + profil public, écrits depuis le dashboard (table settings).
// Le profil stocké prime sur les valeurs par défaut de profile.js côté site ;
// les champs vides retombent sur ces défauts (jamais de texte inventé ici).
import { jsonResponse } from "../../_lib/util.js";

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);
  const empty = {
    text: null,
    profile: { name: null, slogan: null, location: null },
    appearance: { accent: null, theme: null },
  };
  if (!env.DB) return jsonResponse(empty);
  try {
    const { results } = await env.DB.prepare(
      "SELECT key, value FROM settings WHERE key IN ('status_text', 'profile_name', 'profile_slogan', 'profile_location', 'appearance_accent', 'appearance_theme')"
    ).all();
    const map = {};
    for (const row of results || []) map[row.key] = row.value;
    const clean = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
    return jsonResponse(
      {
        text: clean(map.status_text),
        profile: {
          name: clean(map.profile_name),
          slogan: clean(map.profile_slogan),
          location: clean(map.profile_location),
        },
        appearance: {
          accent: /^#[0-9a-f]{6}$/i.test(map.appearance_accent || "") ? map.appearance_accent : null,
          theme: ["dark", "light"].includes(map.appearance_theme) ? map.appearance_theme : null,
        },
      },
      200,
      { "Cache-Control": "public, max-age=60" }
    );
  } catch {
    return jsonResponse(empty);
  }
}
