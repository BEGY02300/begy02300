/* ==========================================================================
   Balises de partage - Auguste (BEGY02300)
   Le HTML statique porte des URL absolues de la production (les robots de
   partage ne lisent pas le JavaScript). Dans le navigateur, on les ramène sur
   le site réellement ouvert (preview compris) pour que l'image affichée soit
   celle de ce déploiement.
   ========================================================================== */

const ORIGINE_PRODUCTION = "https://begy02300-8dv.pages.dev";

export function appliquerOriginePartage(origine = location.origin) {
  const absolue = (valeur) => {
    if (!valeur) return valeur;
    try {
      const url = new URL(valeur, origine);
      return url.origin === ORIGINE_PRODUCTION ? origine + url.pathname + url.search : url.href;
    } catch { return valeur; }
  };
  const ogUrl = document.head.querySelector('meta[property="og:url"]');
  if (ogUrl) ogUrl.setAttribute("content", origine + location.pathname);
  for (const selecteur of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
    const el = document.head.querySelector(selecteur);
    if (el) el.setAttribute("content", absolue(el.getAttribute("content")));
  }
}
