// Réécrit à la volée les URL absolues de partage du HTML statique vers
// l'origine réellement servie (preview compris), pour que les robots de
// partage voient l'image du bon déploiement. Cloudflare Pages exécute ce
// middleware sur chaque requête ; en production la réécriture est neutre.
// Le reste du HTML est servi tel quel.

const ORIGINE_PRODUCTION = "https://begy02300-8dv.pages.dev";

export async function onRequest(context) {
  const reponse = await context.next();
  const type = reponse.headers.get("content-type") || "";
  if (!type.includes("text/html")) return reponse;
  const origine = new URL(context.request.url).origin;
  if (origine === ORIGINE_PRODUCTION) return reponse;
  const html = await reponse.text();
  const entetes = new Headers(reponse.headers);
  entetes.delete("content-length");
  entetes.delete("etag");
  return new Response(html.replaceAll(ORIGINE_PRODUCTION, origine), {
    status: reponse.status,
    statusText: reponse.statusText,
    headers: entetes,
  });
}
