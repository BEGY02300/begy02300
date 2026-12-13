// Catch-all racine : sert la page du dashboard uniquement sur le chemin
// secret (variable ADMIN_PATH, jamais dans le dépôt). Tout le reste passe
// aux assets statiques via context.next(), inchangé.
import { renderAdminPage } from "./_lib/adminPage.js";
import { b64urlEncode } from "./_lib/util.js";

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) {
    return new Response("Not found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "no-store" },
    });
  }

  if (env.ADMIN_PATH && url.pathname === env.ADMIN_PATH) {
    if (request.method !== "GET") {
      return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
    const nonce = b64urlEncode(crypto.getRandomValues(new Uint8Array(16)));
    const csp = [
      "default-src 'none'",
      `script-src 'nonce-${nonce}'`,
      `style-src 'nonce-${nonce}'`,
      "img-src 'self' data: blob: https://github.com https://avatars.githubusercontent.com",
      "font-src 'self'",
      "connect-src 'self'",
      "form-action 'self'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
    ].join("; ");
    return new Response(renderAdminPage(nonce), {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Content-Security-Policy": csp,
        "X-Robots-Tag": "noindex, nofollow",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  return context.next();
}
