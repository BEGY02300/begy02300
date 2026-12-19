/* ==========================================================================
   Mouvement du site public - GSAP + ScrollTrigger, chargés à la demande.
   --------------------------------------------------------------------------
   Rien n'est chargé en mode léger ni en mouvement réduit. Les effets restent
   courts (200-600 ms) et servent la lecture : entrée des cartes, des titres de
   section et halo qui suit le pointeur sur les cartes.
   ========================================================================== */

const reduit = window.matchMedia("(prefers-reduced-motion: reduce)");

function modeLeger() {
  return document.documentElement.dataset.motion === "lite";
}

function chargerScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error("script indisponible : " + src));
    document.head.append(script);
  });
}

let mouvement = null;

async function precharger() {
  if (mouvement || reduit.matches || modeLeger() || !("IntersectionObserver" in window)) return mouvement;
  try {
    await chargerScript("/assets/js/vendor/gsap.min.js");
    await chargerScript("/assets/js/vendor/ScrollTrigger.min.js");
    const { gsap, ScrollTrigger } = window;
    if (!gsap || !ScrollTrigger) return null;
    gsap.registerPlugin(ScrollTrigger);
    mouvement = { gsap, ScrollTrigger };
  } catch {
    mouvement = null;
  }
  return mouvement;
}

/* Halo qui suit le pointeur : variable CSS --spot-x / --spot-y. */
function initSpotlight() {
  if (reduit.matches || window.matchMedia("(hover: none)").matches) return;
  for (const carte of document.querySelectorAll(".project-card, .experiment-card")) {
    carte.addEventListener("pointermove", (evenement) => {
      const rect = carte.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      carte.style.setProperty("--spot-x", Math.round(evenement.clientX - rect.left) + "px");
      carte.style.setProperty("--spot-y", Math.round(evenement.clientY - rect.top) + "px");
    }, { passive: true });
  }
}

/**
 * Anime ce qui vient d'apparaître (cartes, titres) en respectant les réglages
 * de mouvement. Appelable à nouveau après un re-rendu de contenu.
 */
export async function animateContent(racine = document) {
  initSpotlight();
  const contexte = await precharger();
  if (!contexte) return;
  const { gsap, ScrollTrigger } = contexte;

  for (const carte of racine.querySelectorAll(".project-card, .experiment-card")) {
    if (carte.dataset.motionDone === "1") continue;
    carte.dataset.motionDone = "1";
    gsap.from(carte, {
      y: 24,
      opacity: 0,
      duration: 0.45,
      ease: "power2.out",
      scrollTrigger: { trigger: carte, start: "top 90%", once: true },
    });
  }

  for (const titre of racine.querySelectorAll(".section-title, .contact-title")) {
    if (titre.dataset.motionDone === "1") continue;
    titre.dataset.motionDone = "1";
    gsap.from(titre, {
      y: 18,
      opacity: 0,
      duration: 0.5,
      ease: "power2.out",
      scrollTrigger: { trigger: titre, start: "top 92%", once: true },
    });
  }

  for (const bloc of racine.querySelectorAll(".competence-col, .class-link, .accounts-panel, .contact-intro, .footer-atelier")) {
    if (bloc.dataset.motionDone === "1") continue;
    bloc.dataset.motionDone = "1";
    gsap.from(bloc, {
      y: 14,
      opacity: 0,
      duration: 0.4,
      ease: "power2.out",
      scrollTrigger: { trigger: bloc, start: "top 94%", once: true },
    });
  }

  ScrollTrigger.refresh();
}

export function initMotion() {
  animateContent(document);
}
