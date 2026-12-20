/* ==========================================================================
   Cloudflare Turnstile (mode invisible) - vérification côté serveur.
   --------------------------------------------------------------------------
   Le jeton est produit par le widget invisible de la page admin et envoyé
   dans l'en-tête `x-turnstile-token`. Sans clé secrète configurée
   (développement local, tests), la vérification est ignorée ; avec une clé,
   un jeton absent ou refusé bloque la requête.
   Variables d'environnement : TURNSTILE_SITE_KEY (publique, page admin) et
   TURNSTILE_SECRET_KEY (secret Pages), jamais dans le dépôt.
   ========================================================================== */

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
export const TURNSTILE_HEADER = "x-turnstile-token";

export async function verifierTurnstile(request, env, action = "") {
  const secret = env.TURNSTILE_SECRET_KEY || "";
  if (!secret) return { ok: true, skipped: true };
  const jeton = String(request.headers.get(TURNSTILE_HEADER) || "").trim();
  if (!jeton || jeton.length > 2048) {
    return { ok: false, error: "Vérification anti-bot manquante : recharge la page" };
  }
  const corps = new FormData();
  corps.append("secret", secret);
  corps.append("response", jeton);
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) corps.append("remoteip", ip);
  try {
    const reponse = await fetch(VERIFY_URL, {
      method: "POST",
      body: corps,
      signal: AbortSignal.timeout(5000),
    });
    const resultat = await reponse.json().catch(() => null);
    if (!resultat || !resultat.success) {
      return { ok: false, error: "Vérification anti-bot refusée, réessaie" };
    }
    if (action && resultat.action && resultat.action !== action) {
      return { ok: false, error: "Vérification anti-bot invalide" };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Vérification anti-bot indisponible, réessaie" };
  }
}
