/* ==========================================================================
   Onglet glissant - Auguste (BEGY02300)
   Un seul trait lumineux qui glisse sous l'onglet actif (ou survolé) au lieu
   d'un soulignement séparé par lien. Utilisé par la navigation principale et
   par les onglets de classes de la section Comptes.
   Géométrie mesurée une fois (et au redimensionnement) : le suivi du survol
   ne provoque aucune lecture de mise en page pendant le défilement.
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
  const positions = new WeakMap();

  const mesurer = () => {
    for (const item of items()) {
      positions.set(item, { x: item.offsetLeft, w: item.offsetWidth, visible: item.offsetParent !== null && !item.hidden });
    }
  };

  const placer = (item) => {
    const p = item ? positions.get(item) : null;
    if (!p || !p.visible) { glisseur.style.opacity = "0"; return; }
    glisseur.style.opacity = "1";
    glisseur.style.setProperty("--x", p.x + "px");
    glisseur.style.setProperty("--w", p.w + "px");
  };

  const actif = () => estActif(items());
  const replacer = () => placer(actif());

  mesurer();
  requestAnimationFrame(replacer);
  for (const item of items()) item.addEventListener("pointerenter", () => placer(item));
  conteneur.addEventListener("pointerleave", replacer);
  window.addEventListener("resize", () => { mesurer(); replacer(); }, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { mesurer(); replacer(); }).catch(() => {});
  // Le contenu (onglets, liens) change rarement : on remesure uniquement quand
  // la structure change, jamais à chaque bascule de classe pendant le défilement.
  let prevu = false;
  let structureChangee = false;
  new MutationObserver((records) => {
    if (records.some((r) => r.type === "childList")) structureChangee = true;
    if (prevu) return;
    prevu = true;
    requestAnimationFrame(() => {
      prevu = false;
      if (structureChangee) { structureChangee = false; mesurer(); }
      replacer();
    });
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
  brancherGlisseur(nav, items, (liens) => nav.querySelector("a.is-active") || liens.find((l) => !l.hidden) || liens[0]);
}

/* Onglets à boutons (classe active marquée `is-active` ou aria-selected). */
export function initTabGlider(conteneur) {
  if (!conteneur || conteneur.dataset.glider === "1") return;
  conteneur.dataset.glider = "1";
  const items = () => [...conteneur.children].filter((enfant) => enfant.matches("button, a"));
  if (items().length < 2) return;
  brancherGlisseur(conteneur, items, () => conteneur.querySelector(".is-active, [aria-selected='true']"));
}
