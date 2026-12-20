/* ==========================================================================
   Onglet glissant - Auguste (BEGY02300)
   Un seul trait lumineux qui glisse sous l'onglet actif (ou survolé) au lieu
   d'un soulignement séparé par lien. Utilisé par la navigation principale et
   par les onglets de classes de la section Comptes.
   La géométrie est mesurée au moment de placer le trait (changement d'onglet
   ou survol), jamais à chaque image : aucun coût pendant le défilement.
   ========================================================================== */

function creerGlisseur(conteneur) {
  const glisseur = document.createElement("span");
  glisseur.className = "nav-glider";
  glisseur.setAttribute("aria-hidden", "true");
  conteneur.appendChild(glisseur);
  return glisseur;
}

function brancherGlisseur(conteneur, items, estActif) {
  const glisseur = creerGlisseur(conteneur);

  const placer = (item) => {
    if (!item || item.hidden || item.offsetParent === null) {
      glisseur.style.opacity = "0";
      return;
    }
    // Mesure fraîche : les liens peuvent être masqués/affichés ou renommés
    // entre deux interactions (sections vides, onglets re-rendus).
    glisseur.style.opacity = "1";
    glisseur.style.setProperty("--x", item.offsetLeft + "px");
    glisseur.style.setProperty("--w", item.offsetWidth + "px");
  };
  const actif = () => estActif(items());
  const replacer = () => placer(actif());

  requestAnimationFrame(replacer);
  for (const item of items()) item.addEventListener("pointerenter", () => placer(item));
  conteneur.addEventListener("pointerleave", replacer);
  window.addEventListener("resize", replacer, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(replacer).catch(() => {});
  // Plusieurs mutations arrivent d'affilée pendant un rendu : on attend la fin
  // (160 ms) avant de mesurer, sinon chaque lecture force une mise en page.
  let minuteur = 0;
  new MutationObserver(() => {
    clearTimeout(minuteur);
    minuteur = setTimeout(() => requestAnimationFrame(replacer), 160);
  }).observe(conteneur, {
    subtree: true, childList: true, attributes: true, attributeFilter: ["class", "hidden"],
  });
}

/* Navigation principale : le trait suit le lien actif (section visible) et
   se déplace au survol, puis revient à l'actif en sortant. */
export function initNavGlider(nav) {
  if (!nav || nav.dataset.glider === "1") return;
  nav.dataset.glider = "1";
  const items = () => [...nav.querySelectorAll("a")];
  if (items().length < 2) return;
  brancherGlisseur(nav, items, () => nav.querySelector("a.is-active") || items().find((l) => !l.hidden) || items()[0]);
}

/* Onglets à boutons (classe active marquée `is-active` ou aria-selected). */
export function initTabGlider(conteneur) {
  if (!conteneur || conteneur.dataset.glider === "1") return;
  conteneur.dataset.glider = "1";
  const items = () => [...conteneur.children].filter((enfant) => enfant.matches("button, a"));
  if (items().length < 2) return;
  brancherGlisseur(conteneur, items, () => conteneur.querySelector(".is-active, [aria-selected='true']"));
}
