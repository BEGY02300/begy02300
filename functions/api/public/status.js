// Statut du moment + profil public, écrits depuis le dashboard (table settings).
// Le profil stocké prime sur les valeurs par défaut de profile.js côté site ;
// les champs vides retombent sur ces défauts (jamais de texte inventé ici).
import { jsonResponse } from "../../_lib/util.js";
import { accentSaison, lireCouleursSaisons, resoudreSaison, saisonPourDate, SAISONS } from "../../_lib/saisons.js";
import { resoudreFete } from "../../_lib/fetes.js";

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);
  const empty = {
    text: null,
    profile: { name: null, slogan: null, location: null },
    appearance: { accent: null, theme: null, accentEffectif: null, saison: null, saisonForcee: "auto", fete: null },
    seo: { title: null, description: null, alt: null, canonical: null, favicon: null, og: null },
  };
  if (!env.DB) return jsonResponse(empty);
  try {
    const { results } = await env.DB.prepare(
      "SELECT key, value FROM settings WHERE key IN ('status_text', 'profile_name', 'profile_slogan', 'profile_location', 'appearance_accent', 'appearance_theme', 'appearance_saison', 'og_saison', 'saison_couleurs', 'fete_mode', 'fete_debut', 'fete_fin', 'fete_anniversaire', 'seo_title', 'seo_description', 'seo_alt', 'seo_canonical', 'image_favicon', 'image_og')"
    ).all();
    const map = {};
    for (const row of results || []) map[row.key] = row.value;
    const clean = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
    const accent = /^#[0-9a-f]{6}$/i.test(map.appearance_accent || "") ? map.appearance_accent : null;
    const saisonForcee = String(map.appearance_saison || "").trim().toLowerCase() || "auto";
    // Thème saisonnier : période couverte par la date du jour, ou saison
    // forcée depuis le dashboard. Son accent prime sur l'accent de base ;
    // chaque saison peut avoir une couleur personnalisée dans l'admin.
    const saison = resoudreSaison(saisonForcee);
    const couleurs = lireCouleursSaisons(map.saison_couleurs);
    const accentSaisonActive = saison ? accentSaison(saison, couleurs) : null;
    // Fêtes (Noël, Halloween, anniversaire) : prioritaires sur la saison.
    const feteActive = resoudreFete({
      mode: map.fete_mode,
      debut: map.fete_debut,
      fin: map.fete_fin,
      anniversaire: map.fete_anniversaire,
    });
    // Priorité : choix explicite d'abord (fête forcée > saison forcée), puis
    // automatique (fête > saison), puis accent de base.
    const saisonForceeActive = Boolean(saison) && saisonForcee === saison.id;
    const feteRetenue = feteActive && (!saisonForceeActive || feteActive.auto === false) ? feteActive : null;
    const accentEffectif = feteRetenue
      ? feteRetenue.fete.accent
      : (saisonForceeActive ? accentSaisonActive : accent);
    // Élément saisonnier de l'image de partage : sa propre couleur ou celle de
    // la saison affichée ; « auto » suit la date, indépendamment du thème.
    const ogForcee = String(map.og_saison || "").trim().toLowerCase() || "auto";
    const ogSaison = ogForcee === "aucune"
      ? null
      : (SAISONS.find((s) => s.id === ogForcee) || saisonPourDate());
    const ogMotif = ogSaison
      ? {
          id: ogSaison.id,
          nom: ogSaison.nom,
          discipline: ogSaison.discipline,
          evenement: ogSaison.evenement,
        }
      : null;
    return jsonResponse(
      {
        text: clean(map.status_text),
        profile: {
          name: clean(map.profile_name),
          slogan: clean(map.profile_slogan),
          location: clean(map.profile_location),
        },
        appearance: {
          accent,
          theme: ["dark", "light"].includes(map.appearance_theme) ? map.appearance_theme : null,
          accentEffectif,
          saison: saison
            ? {
                id: saison.id,
                nom: saison.nom,
                discipline: saison.discipline,
                accent: accentSaisonActive,
                accentDefaut: saison.accent,
                personnalisee: accentSaisonActive !== saison.accent,
                evenement: saison.evenement,
                ambiance: saison.ambiance,
                forcee: saisonForcee === saison.id,
              }
            : null,
          saisonForcee,
          fete: feteRetenue
            ? {
                id: feteRetenue.fete.id,
                nom: feteRetenue.fete.nom,
                emoji: feteRetenue.fete.emoji,
                accent: feteRetenue.fete.accent,
                accent2: feteRetenue.fete.accent2,
                message: feteRetenue.fete.message,
                auto: feteRetenue.auto,
              }
            : null,
          ogSaison: ogForcee,
          ogMotif,
        },
        seo: {
          title: clean(map.seo_title),
          description: clean(map.seo_description),
          alt: clean(map.seo_alt),
          canonical: clean(map.seo_canonical),
          favicon: clean(map.image_favicon),
          og: clean(map.image_og),
        },
      },
      200,
      { "Cache-Control": "public, max-age=60" }
    );
  } catch {
    return jsonResponse(empty);
  }
}
