/* ==========================================================================
   Site public — rendu, interactions, accès données
   --------------------------------------------------------------------------
   Architecture :
   - data.js : TOUTES les données éditables (projets, compétences, comptes, presets 3D)
   - scene3d.js : scènes Three.js modulaires (hero, cartes, modales)
   - Ce fichier : rendu HTML, chargement API/repli, interactions UI
   ========================================================================== */

import {
  PROJECTS,
  SKILL_CATEGORIES,
  SKILL_LABELS,
  CLASSES_FALLBACK,
  ACCOUNTS_FALLBACK,
  SITE_META,
} from "./data.js";

/* --------------------------------------------------------------------------
   CONFIG & UTILITAIRES
   -------------------------------------------------------------------------- */
const CONFIG = window.PORTFOLIO_CONFIG || {};
/** Raccourci DOM : accepte "id" ou "#id", comme querySelector. */
const $ = (id) => document.getElementById(String(id).replace(/^#/, ""));
const reduceMotionMQ = window.matchMedia("(prefers-reduced-motion: reduce)");
const motionKey = "begy-motion";
const motionLite = () => document.documentElement.dataset.motion === "lite";

const TYPE_LABELS = { code: "Code", impression3d: "Impression 3D", simulation: "Simulation", autre: "Autre" };
const STATUS_LABELS = { "en-cours": "En cours", termine: "Terminé", pause: "En pause" };
const LINK_LABELS = { github: "GitHub", site: "Site en ligne", makerworld: "MakerWorld", cults: "Cults", printables: "Printables", video: "Vidéo" };

/** Crée un élément DOM avec attributs, texte et enfants */
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "text") el.textContent = value;
    else if (key === "dataset") Object.assign(el.dataset, value);
    else if (key === "style" && typeof value === "object") Object.assign(el.style, value);
    else el.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

/** Valide et nettoie une URL HTTPS */
function httpsUrl(value) {
  try {
    const u = new URL(String(value || ""));
    if (u.protocol !== "https:" || u.username || u.password) return "";
    u.hash = "";
    return u.href;
  } catch { return ""; }
}

/** Extrait les initiales pour fallback visuel */
function monogram(text) {
  return String(text || "Projet")
    .trim().split(/\s+/).map(w => w[0] || "").join("").slice(0, 2).toUpperCase() || "P";
}

/** N'autorise que les images servies par le site (KV ou assets locaux). */
function galleryUrl(value) {
  const src = String(value || "");
  if (/^\/api\/gallery\/[A-Za-z0-9_-]+$/.test(src)) return src;
  if (/^\/assets\/profile\/[a-z0-9-]+\.(png|webp|jpg)$/.test(src)) return src;
  return "";
}

/** Nettoie la galerie renvoyée par l'API (URL contrôlée + légende courte). */
function sanitizeGallery(input) {
  if (!Array.isArray(input)) return null;
  return input.map((item) => {
    if (!item || typeof item !== "object") return null;
    const src = galleryUrl(item.imageUrl);
    if (!src) return null;
    return { imageUrl: src, caption: String(item.caption || "").trim().slice(0, 200) };
  }).filter(Boolean);
}

/**
 * Fusionne les projets de l'API avec les données éditoriales de data.js.
 * L'API fait foi pour l'existence, les liens et le statut ; data.js apporte
 * la scène 3D, les extraits de code et la tagline quand l'API ne les a pas.
 * Les projets curatés absents de l'API restent affichés à la fin.
 */
function mergeProjects(apiProjects) {
  const local = fallbackProjects();
  const cle = (p) => String(p.title || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "");
  const parCle = new Map(local.map(p => [cle(p), p]));
  const parLien = new Map(local.filter(p => p.links?.github).map(p => [p.links.github, p]));
  const vus = new Set();
  const merged = (apiProjects || []).map((p) => {
    // Correspondance par lien GitHub d'abord, puis par titre normalisé.
    const localMatch = parLien.get(p.links?.github) || parCle.get(cle(p));
    if (localMatch) {
      vus.add(cle(localMatch));
      parLien.delete(localMatch.links?.github);
    }
    return {
      ...localMatch,
      ...p,
      scene3d: p.scene3d || localMatch?.scene3d,
      codeSnippets: p.codeSnippets || localMatch?.codeSnippets || [],
      tagline: p.tagline || localMatch?.tagline || "",
    };
  });
  for (const [k, p] of parCle) if (!vus.has(k)) merged.push(p);
  return merged;
}

/** Cache localStorage avec validation */
function readCache(key, validate) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return validate ? validate(parsed) : parsed;
  } catch { return null; }
}
function writeCache(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* quota */ }
}

/* --------------------------------------------------------------------------
   ÉTAT GLOBAL
   -------------------------------------------------------------------------- */
const state = {
  projects: [],
  accounts: [],
  classes: [],
  gallery: [],
  filter: "tous",
  errors: { status: false, accounts: false, showcase: false, gallery: false },
  reloading: false,
  // Scènes 3D actives
  sceneHero: null,
  sceneCards: new Map(),    // projectId -> controller
  sceneModal: null,
};

/* --------------------------------------------------------------------------
   REPLIS LOCAUX (data.js) — Premier écran immédiat, sans attendre le réseau
   -------------------------------------------------------------------------- */
function fallbackProjects() {
  return PROJECTS.map((p, i) => ({
    ...p,
    id: p.id,
    order: p.order ?? i,
    pinned: p.pinned ?? false,
  })).sort((a, b) => a.order - b.order);
}

function fallbackAccounts() {
  return {
    accounts: ACCOUNTS_FALLBACK.map(a => ({
      platform: a.platform,
      username: a.username,
      url: httpsUrl(a.url),
      category: a.category,
      order: a.order ?? 0,
      image: { source: "mono", url: null, focusX: 50, focusY: 50 },
    })).filter(a => a.url),
    classes: CLASSES_FALLBACK,
  };
}

/* --------------------------------------------------------------------------
   CHARGEMENT API (remplace le repli quand dispo)
   -------------------------------------------------------------------------- */
const FETCH_TIMEOUT = 8000;
function timeoutSignal(ms) {
  const ctrl = new AbortController();
  setTimeout(() => ctrl.abort(), ms);
  return ctrl.signal;
}

async function getJson(path) {
  const resp = await fetch(path, { signal: timeoutSignal(FETCH_TIMEOUT), credentials: "same-origin" });
  if (!resp.ok) throw new Error(`${resp.status} ${resp.statusText}`);
  return resp.json();
}

function showNotice(container, message, onRetry, beforeEl = null) {
  clearNotice(container);
  const notice = h("div", { class: "data-notice" },
    h("p", { text: message }),
    h("button", { class: "data-retry", type: "button", text: "Réessayer", onclick: onRetry })
  );
  if (beforeEl && beforeEl.parentNode === container) container.insertBefore(notice, beforeEl);
  else container.append(notice);
}
function clearNotice(container) {
  container.querySelectorAll(".data-notice").forEach(n => n.remove());
}

async function loadAll() {
  const [status, accounts, showcase, gallery] = await Promise.allSettled([
    getJson("/api/public/status"),
    getJson("/api/public/accounts"),
    getJson("/api/public/showcase"),
    getJson("/api/public/gallery"),
  ]);

  state.errors = {
    status: status.status !== "fulfilled" || !status.value,
    accounts: accounts.status !== "fulfilled" || !accounts.value,
    showcase: showcase.status !== "fulfilled" || !showcase.value,
    gallery: gallery.status !== "fulfilled" || !gallery.value,
  };

  if (!state.errors.status) {
    // Status Discord etc. géré à part par loadPresence()
  }

  if (!state.errors.accounts) {
    const acc = accounts.value.accounts || [];
    const cls = accounts.value.classes || [];
    state.accounts = acc.map(a => ({ ...a, url: httpsUrl(a.url) })).filter(a => a.url);
    state.classes = cls;
    writeCache("begy-accounts", state.accounts);
    writeCache("begy-classes", state.classes);
  } else {
    const cached = readCache("begy-accounts", v => Array.isArray(v) ? v : null);
    const cachedCls = readCache("begy-classes", v => Array.isArray(v) ? v : null);
    const fb = fallbackAccounts();
    state.accounts = cached || fb.accounts;
    state.classes = cachedCls || fb.classes;
  }

  if (!state.errors.showcase) {
    const next = showcase.value.projects || [];
    state.projects = mergeProjects(next).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    writeCache("begy-showcase", state.projects);
  } else {
    const cached = readCache("begy-showcase", v => Array.isArray(v) ? v : null);
    state.projects = cached ? mergeProjects(cached) : fallbackProjects();
  }

  if (!state.errors.gallery) {
    const next = sanitizeGallery(gallery.value.items);
    if (next) {
      state.gallery = next;
      writeCache("begy-gallery", state.gallery);
    }
  } else {
    state.gallery = readCache("begy-gallery", v => Array.isArray(v) ? v : null) || state.gallery;
  }

  // Re-rendu complet
  renderProjects();
  renderSkills();
  renderGallery();
  renderAccounts();
  renderAbout();
  syncSectionLinks();
}

/* Rechargement manuel (boutons "Réessayer") */
async function reload() {
  if (state.reloading) return;
  state.reloading = true;
  try { await loadAll(); } finally { state.reloading = false; }
}

/* --------------------------------------------------------------------------
   PRÉFÉRENCES MOUVEMENT (mode léger, reduced-motion)
   -------------------------------------------------------------------------- */
function initMotionPreference() {
  let saved = null;
  try { saved = localStorage.getItem(motionKey); } catch { /* ignore */ }

  if (saved === "lite" || saved === "full") {
    // Un choix explicite du visiteur passe avant toute détection.
    document.documentElement.dataset.motion = saved;
  } else {
    // Auto-détection appareil modeste (aucune préférence enregistrée).
    const conn = navigator.connection;
    const modeste = conn?.saveData
      || (navigator.deviceMemory && navigator.deviceMemory <= 4)
      || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    if (modeste) setMotionLite(true, false);
  }

  const btn = $("#motion-toggle");
  if (btn) {
    btn.addEventListener("click", () => setMotionLite(!motionLite()));
    syncMotionButton();
  }
  reduceMotionMQ.addEventListener?.("change", e => {
    if (e.matches) setMotionLite(true);
    else if (!motionLite()) setMotionLite(false);
  });
}

function setMotionLite(lite, remember = true) {
  document.documentElement.dataset.motion = lite ? "lite" : "full";
  if (remember) localStorage.setItem(motionKey, lite ? "lite" : "full");
  syncMotionButton();
  if (lite) {
    // Coupe les scènes existantes ; reparcourt le site à l'activation.
    state.sceneHero?.setEnabled?.(false);
    cardSceneControllers.forEach(c => c.setEnabled?.(false));
    state.sceneModal?.setEnabled?.(false);
  } else {
    state.sceneHero?.setEnabled?.(true);
    cardSceneControllers.forEach(c => c.setEnabled?.(true));
    state.sceneModal?.setEnabled?.(true);
    loadHeroScene();
    if (state.projects.length) renderProjects();
  }
  document.dispatchEvent(new CustomEvent("begy:motion", { detail: { lite } }));
}

function syncMotionButton() {
  const btn = $("#motion-toggle");
  if (!btn) return;
  const lite = motionLite();
  btn.setAttribute("aria-pressed", String(lite));
  btn.title = lite ? "Activer les animations 3D" : "Réduire les animations 3D";
  btn.setAttribute("aria-label", lite ? "Activer les animations 3D" : "Réduire les animations 3D");
}

/* --------------------------------------------------------------------------
   THÈME (sombre/clair)
   -------------------------------------------------------------------------- */
function initTheme() {
  const btn = $("#theme-toggle");
  if (!btn) return;
  btn.addEventListener("click", () => {
    const dark = document.documentElement.getAttribute("data-theme") !== "light";
    document.documentElement.setAttribute("data-theme", dark ? "light" : "dark");
    localStorage.setItem("begy-theme", dark ? "light" : "dark");
    syncThemeButton();
  });
  syncThemeButton();
}
function syncThemeButton() {
  const btn = $("#theme-toggle");
  if (!btn) return;
  const dark = document.documentElement.getAttribute("data-theme") !== "light";
  btn.setAttribute("aria-pressed", String(dark));
  btn.title = dark ? "Thème clair" : "Thème sombre";
}

/* --------------------------------------------------------------------------
   NAVIGATION, SCROLL, RÉVÉLATIONS
   -------------------------------------------------------------------------- */
function initNavigation() {
  const navLinks = document.querySelectorAll(".main-nav a, .mobile-menu a");
  navLinks.forEach(a => a.addEventListener("click", () => closeMobileMenu()));

  const menuBtn = $("#menu-toggle");
  const mobileMenu = $("#mobile-menu");
  if (menuBtn && mobileMenu) {
    menuBtn.addEventListener("click", () => {
      const open = mobileMenu.hidden;
      mobileMenu.hidden = !open;
      menuBtn.setAttribute("aria-expanded", String(open));
    });
  }
}
function closeMobileMenu() {
  const mobileMenu = $("#mobile-menu");
  const menuBtn = $("#menu-toggle");
  if (mobileMenu && !mobileMenu.hidden) {
    mobileMenu.hidden = true;
    menuBtn?.setAttribute("aria-expanded", "false");
  }
}

function initScrollUi() {
  const progress = $("#scroll-progress");
  const hero = document.querySelector(".hero");
  const sections = document.querySelectorAll("section[id]");
  const navLinks = document.querySelectorAll(".main-nav a");

  function onScroll() {
    const scrollTop = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    if (progress) progress.style.width = docHeight > 0 ? (scrollTop / docHeight * 100) + "%" : "0%";

    // Active link
    let current = "";
    sections.forEach(sec => {
      const top = sec.offsetTop - 100;
      const bottom = top + sec.offsetHeight;
      if (scrollTop >= top && scrollTop < bottom) current = sec.id;
    });
    navLinks.forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#" + current));
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // IntersectionObserver pour révélations
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add("is-in");
        obs.unobserve(e.target);
      }
    });
  }, { threshold: 0.1, rootMargin: "0px 0px -50px 0px" });
  document.querySelectorAll("[data-reveal]").forEach(el => obs.observe(el));
}

/* --------------------------------------------------------------------------
   HORLOGE LOCALE (Europe/Paris)
   -------------------------------------------------------------------------- */
function initClock() {
  const target = $("#local-time");
  function tick() {
    if (!target) return;
    const now = new Date();
    try {
      target.textContent = new Intl.DateTimeFormat("fr-FR", {
        timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit"
      }).format(now);
    } catch {
      target.textContent = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
    }
  }
  tick();
  setInterval(tick, 15000);
  // Année dans le footer
  const yearEl = $("#foot-year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());
}

/* --------------------------------------------------------------------------
   RELIEF 3D (TILT) — Délégation unique sur [data-tilt]
   -------------------------------------------------------------------------- */
function initTilt() {
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  let activeEl = null;
  let raf = 0;
  let lastEvent = null;

  const enabled = () => finePointer.matches && !reduceMotionMQ.matches && !motionLite();

  function reset(el) {
    if (!el) return;
    el.classList.remove("is-tilting");
    el.style.removeProperty("--rx");
    el.style.removeProperty("--ry");
    el.style.removeProperty("--mx");
    el.style.removeProperty("--my");
  }

  function apply() {
    raf = 0;
    if (!activeEl || !lastEvent) return;
    const rect = activeEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = clamp((lastEvent.clientX - rect.left) / rect.width, 0, 1);
    const py = clamp((lastEvent.clientY - rect.top) / rect.height, 0, 1);
    const max = clamp(Number(activeEl.dataset.tiltMax) || 8, 2, 14);
    activeEl.style.setProperty("--rx", ((0.5 - py) * max * 2).toFixed(2) + "deg");
    activeEl.style.setProperty("--ry", ((px - 0.5) * max * 2).toFixed(2) + "deg");
    activeEl.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
    activeEl.style.setProperty("--my", (py * 100).toFixed(1) + "%");
  }

  document.addEventListener("pointermove", e => {
    if (!enabled()) return;
    const target = e.target.closest("[data-tilt]");
    if (target !== activeEl) {
      reset(activeEl);
      activeEl = target;
      if (activeEl) activeEl.classList.add("is-tilting");
    }
    if (!activeEl) return;
    lastEvent = e;
    if (!raf) raf = requestAnimationFrame(apply);
  }, { passive: true });

  document.addEventListener("pointerleave", () => { reset(activeEl); activeEl = null; lastEvent = null; });
  document.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse") { reset(activeEl); activeEl = null; } });
  reduceMotionMQ.addEventListener?.("change", () => { reset(activeEl); activeEl = null; });
  window.addEventListener("begy:motion", () => { if (motionLite()) { reset(activeEl); activeEl = null; } });
}

/* --------------------------------------------------------------------------
   MODALES — Ouverture/Fermeture animée, focus trap, Échap, ancre URL
   -------------------------------------------------------------------------- */
let lastDetailTrigger = null;
let lastLightboxTrigger = null;

function annulerFermeture(dialog) {
  if (!dialog || !dialog._closing) return;
  clearTimeout(dialog._closing.timer);
  dialog.removeEventListener("animationend", dialog._closing.onEnd);
  dialog._closing = null;
  dialog.classList.remove("is-closing");
  delete dialog.dataset.closing;
}

function openDialog(dialog) {
  if (!dialog) return;
  annulerFermeture(dialog);
  document.body.classList.add("dialog-open");
  dialog.showModal();
  dialog.querySelector("[autofocus]")?.focus();
}

function closeDialog(dialog) {
  if (!dialog || !dialog.open) return;
  annulerFermeture(dialog);
  dialog.classList.add("is-closing");
  dialog.dataset.closing = "true";
  const onEnd = () => {
    dialog.close();
    document.body.classList.remove("dialog-open");
    if (dialog.id === "showcase-detail" && location.hash.startsWith("#projet-")) {
      history.replaceState(null, "", location.pathname + location.search);
    }
    if (dialog.id === "lightbox") lastLightboxTrigger?.focus();
    if (dialog.id === "showcase-detail") lastDetailTrigger?.focus();
  };
  dialog._closing = { timer: setTimeout(onEnd, 260), onEnd };
  dialog.addEventListener("animationend", onEnd, { once: true });
}

function initDialogs() {
  for (const id of ["showcase-detail", "lightbox"]) {
    const dialog = $(id);
    if (!dialog) continue;
    dialog.addEventListener("click", e => { if (e.target === dialog) closeDialog(dialog); });
    dialog.addEventListener("cancel", e => { e.preventDefault(); closeDialog(dialog); }); // Échap
    dialog.querySelector(".dialog-close")?.addEventListener("click", () => closeDialog(dialog));
    // Libère la scène 3D de la modale dès qu'elle se ferme.
    dialog.addEventListener("close", () => {
      if (id !== "showcase-detail") return;
      state.sceneModal?.destroy?.();
      state.sceneModal = null;
      currentModalProjectId = null;
    });
  }
}

/* --------------------------------------------------------------------------
   PROJETS — Cartes avec scène 3D, filtres, modale détail (onglets Detail/Code)
   -------------------------------------------------------------------------- */
function projectCard(project, index) {
  const card = h("article", {
    class: "project-card",
    dataset: { projectId: project.id },
    "data-pinned": String(project.pinned),
    "data-tilt": "",
    "data-tilt-max": "7",
    style: `--k:${index}`,
  });

  // Couverture : scène 3D miniature (canvas) + repli si mode léger
  const cover = h("div", { class: "project-cover-wrap" });
  const canvas = h("canvas", {
    class: "project-canvas",
    "aria-hidden": "true",
    "data-scene-preset": project.scene3d?.preset || "geometry-lab",
  });
  cover.append(canvas);

  // Badge "À la une"
  if (project.pinned) cover.append(h("span", { class: "cover-flag", text: "À la une" }));

  card.append(cover);

  // Scène 3D ou repli visuel (mode léger, mouvement réduit, WebGL absent)
  if (motionLite() || reduceMotionMQ.matches) {
    canvas.hidden = true;
    cover.append(h("span", { class: "project-cover-fallback", "aria-hidden": "true", text: monogram(project.title) }));
  } else {
    setTimeout(() => initCardSceneForCard(card, project), 0);
  }

  // Corps de la carte
  const body = h("div", { class: "project-body" });
  body.append(h("div", { class: "project-badges" },
    h("span", { class: "badge badge-accent", text: TYPE_LABELS[project.type] }),
    h("span", { class: "badge", text: STATUS_LABELS[project.status] })
  ));
  body.append(h("h3", { class: "project-title", text: project.title }));
  if (project.summary) body.append(h("p", { class: "project-summary", text: project.summary }));
  if (project.tags?.length) {
    const shown = project.tags.slice(0, 4);
    body.append(h("ul", { class: "project-tags" },
      shown.map(tag => h("li", { text: tag })),
      project.tags.length > shown.length ? h("li", { class: "tag-more", text: "+" + (project.tags.length - shown.length) }) : null
    ));
  }

  // Pied : liens + bouton détail
  const foot = h("div", { class: "project-foot" });
  const links = h("div", { class: "project-links" });
  for (const [key, url] of Object.entries(project.links || {})) {
    links.append(h("a", {
      href: url, target: "_blank", rel: "noopener noreferrer",
      text: LINK_LABELS[key] + " ↗",
      "aria-label": project.title + " — " + LINK_LABELS[key],
    }));
  }
  foot.append(links);

  const detailBtn = h("button", {
    type: "button", class: "detail-btn", text: "Détails",
    "aria-haspopup": "dialog", "aria-controls": "showcase-detail",
  });
  detailBtn.addEventListener("click", () => openProject(project, detailBtn));
  foot.append(detailBtn);
  body.append(foot);
  card.append(body);

  return card;
}

// Map projectId -> controller pour nettoyage
const cardSceneControllers = new Map();

async function initCardSceneForCard(card, project) {
  if (motionLite() || reduceMotionMQ.matches) return;
  const canvas = card.querySelector(".project-canvas");
  if (!canvas) return;
  try {
    const { initCardScene } = await import("./scene3d.js");
    // Une seule scène par projet : l'ancienne est détruite avant la nouvelle.
    destroyCardScene(project.id);
    const controller = initCardScene(canvas, project);
    if (controller) cardSceneControllers.set(project.id, controller);
    else replierCouverture(card, project);
  } catch (e) {
    console.warn("Card scene init failed:", e.message);
    replierCouverture(card, project);
  }
}

/** Affiche le monogramme quand la scène 3D ne peut pas tourner. */
function replierCouverture(card, project) {
  const canvas = card.querySelector(".project-canvas");
  const cover = card.querySelector(".project-cover-wrap");
  if (canvas) canvas.hidden = true;
  if (cover && !cover.querySelector(".project-cover-fallback")) {
    cover.append(h("span", { class: "project-cover-fallback", "aria-hidden": "true", text: monogram(project.title) }));
  }
}

function destroyCardScene(projectId) {
  const ctrl = cardSceneControllers.get(projectId);
  if (ctrl) { ctrl.destroy?.(); cardSceneControllers.delete(projectId); }
}

function renderProjects() {
  const grid = $("#showcase-grid");
  const filters = $("#showcase-filters");
  const count = $("#projects-count");
  const empty = $("#projects-empty");
  if (!grid) { window.__bootTrace.push("no grid"); return; }

  const shell = grid.parentElement;
  clearNotice(shell);

  if (state.errors.showcase) {
    showNotice(shell,
      state.projects.length
        ? "Vitrine en direct indisponible : affichage du dernier aperçu connu."
        : "Impossible de charger la vitrine pour le moment.",
      reload, grid);
  }

  if (count) {
    count.textContent = state.projects.length ? String(state.projects.length) : (state.errors.showcase ? "n/d" : "0");
    count.title = state.errors.showcase ? "Donnée en direct indisponible" : "";
  }

  if (!state.projects.length) {
    grid.hidden = true;
    if (filters) filters.hidden = true;
    if (empty) {
      empty.hidden = false;
      empty.textContent = "";
      empty.append(
        h("span", { class: "empty-index", text: "—" }),
        state.errors.showcase
          ? " La vitrine est momentanément indisponible."
          : " La vitrine se remplit. Les projets arrivent bientôt."
      );
    }
    renderHeroProjects();
    return;
  }

  grid.hidden = false;
  if (empty) empty.hidden = true;

  // Filtres par type
  const types = ["code", "impression3d", "simulation", "autre"]
    .filter(t => state.projects.some(p => p.type === t));
  if (filters) {
    filters.textContent = "";
    const showFilters = types.length > 1;
    filters.hidden = !showFilters;
    if (showFilters) {
      const options = [["tous", "Tout"], ...types.map(t => [t, TYPE_LABELS[t]])];
      for (const [value, label] of options) {
        const btn = h("button", {
          type: "button", class: "showcase-filter", text: label,
          "aria-pressed": String(state.filter === value),
        });
        btn.addEventListener("click", () => {
          state.filter = value;
          filters.querySelectorAll(".showcase-filter")
            .forEach(b => b.setAttribute("aria-pressed", String(b === btn)));
          paintGrid();
        });
        filters.append(btn);
      }
    }
  }
  if (!types.includes(state.filter) && state.filter !== "tous") state.filter = "tous";

  paintGrid();
  renderHeroProjects();

  function paintGrid() {
    // Détruit toutes les scènes des cartes qui vont être recréées.
    for (const ctrl of cardSceneControllers.values()) ctrl.destroy?.();
    cardSceneControllers.clear();

    const visible = state.projects.filter(p => state.filter === "tous" || p.type === state.filter);

    grid.textContent = "";
    grid.classList.remove("is-filtering");
    void grid.offsetWidth; // force reflow pour animation
    grid.classList.add("is-filtering");
    visible.forEach((p, i) => grid.append(projectCard(p, i)));
  }
}

/* --------------------------------------------------------------------------
   MODALE DÉTAIL PROJET — Onglets: Détail | Code | Galerie
   -------------------------------------------------------------------------- */
function renderHeroProjects() {
  const list = $("#hero-projects");
  if (!list) return;
  list.textContent = "";
  if (!state.projects.length) {
    list.append(h("li", {
      class: "console-empty",
      text: state.errors.showcase ? "Vitrine indisponible pour le moment." : "La vitrine arrive bientôt.",
    }));
    return;
  }
  state.projects.slice(0, 4).forEach((project, index) => {
    const link = h("a", {
      href: project.links?.github || project.links?.site || "#projets",
      ...(project.links?.github || project.links?.site ? { target: "_blank", rel: "noopener noreferrer" } : {}),
    },
      h("span", { class: "row-index", text: String(index + 1).padStart(2, "0") }),
      h("span", { class: "row-title", text: project.title }),
      h("span", { class: "row-status " + project.status, "aria-hidden": "true" })
    );
    list.append(h("li", {}, link));
  });
}

function openProject(project, trigger) {
  const dialog = $("#showcase-detail");
  const body = $("#detail-body");
  if (!dialog || !body) return;
  lastDetailTrigger = trigger || null;

  body.textContent = "";
  body.setAttribute("data-project-id", project.id);

  // Canvas de la scène 3D plein écran (recréé à chaque ouverture).
  body.append(h("canvas", { id: "modal-canvas", class: "modal-canvas", "aria-hidden": "true" }));

  // Barre d'onglets
  const tabs = h("div", { class: "detail-tabs", role: "tablist" });
  const panels = h("div", { class: "detail-panels" });

  const tabConfigs = [
    { id: "detail", label: "Détail", icon: "📋", render: () => renderDetailPanel(project) },
    { id: "code", label: "Code", icon: "💻", render: () => renderCodePanel(project) },
    { id: "gallery", label: "Galerie", icon: "🖼️", render: () => renderGalleryPanel(project) },
  ].filter(t => {
    if (t.id === "code") return project.codeSnippets?.length > 0;
    if (t.id === "gallery") return project.images?.length > 0;
    return true;
  });

  tabConfigs.forEach((tab, i) => {
    const btn = h("button", {
      type: "button", role: "tab", class: "detail-tab" + (i === 0 ? " active" : ""),
      id: "tab-" + tab.id, "aria-controls": "panel-" + tab.id,
      "aria-selected": i === 0 ? "true" : "false", tabindex: i === 0 ? "0" : "-1",
      dataset: { tab: tab.id },
    }, h("span", { class: "tab-icon", "aria-hidden": "true", text: tab.icon }), tab.label);
    btn.addEventListener("click", () => switchTab(tab.id));
    tabs.append(btn);

    const panel = h("div", {
      role: "tabpanel", id: "panel-" + tab.id,
      class: "detail-panel" + (i === 0 ? " active" : ""),
      "aria-labelledby": "tab-" + tab.id,
      hidden: i !== 0,
    });
    panel.append(tab.render());
    panels.append(panel);
  });

  body.append(tabs, panels);

  // Initialise la scène 3D plein écran dans la modale (onglet Détail)
  setTimeout(() => initModalSceneForProject(project), 0);

  openDialog(dialog);
  const hash = "#projet-" + projectSlug(project);
  if (location.hash !== hash) history.replaceState(null, "", hash);
}

function switchTab(tabId) {
  const dialog = $("#showcase-detail");
  if (!dialog) return;
  dialog.querySelectorAll(".detail-tab").forEach(btn => {
    const active = btn.dataset.tab === tabId;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
    btn.tabIndex = active ? 0 : -1;
  });
  dialog.querySelectorAll(".detail-panel").forEach(panel => {
    const active = panel.id === "panel-" + tabId;
    panel.classList.toggle("active", active);
    panel.hidden = !active;
  });
  // La scène 3D ne tourne que sur l'onglet Détail.
  const modalCanvas = $("#modal-canvas");
  if (modalCanvas) modalCanvas.hidden = tabId !== "detail";
  if (tabId === "detail") {
    const projectId = $("#detail-body")?.dataset.projectId;
    const project = state.projects.find(p => p.id === projectId);
    if (project) setTimeout(() => initModalSceneForProject(project), 0);
  } else if (tabId !== "detail") {
    state.sceneModal?.setEnabled?.(false);
  }
}

function renderDetailPanel(project) {
  const wrap = h("div", { class: "detail-content" });
  wrap.append(h("div", { class: "project-badges" },
    h("span", { class: "badge badge-accent", text: TYPE_LABELS[project.type] }),
    h("span", { class: "badge", text: STATUS_LABELS[project.status] })
  ));
  wrap.append(h("h3", { class: "detail-title", text: project.title }));
  if (project.tagline) wrap.append(h("p", { class: "detail-tagline", text: project.tagline }));
  if (project.summary) wrap.append(h("p", { class: "detail-summary", text: project.summary }));

  const text = project.description || project.summary;
  if (text) {
    text.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
      .forEach(p => wrap.append(h("p", { class: "detail-text", text: p })));
  }

  if (project.tags?.length) {
    wrap.append(h("div", { class: "detail-meta" },
      project.tags.map(tag => h("span", { class: "chip", text: tag }))
    ));
  }

  const links = Object.entries(project.links || {});
  if (links.length) {
    wrap.append(h("div", { class: "detail-links" },
      links.map(([key, url]) => h("a", { href: url, target: "_blank", rel: "noopener noreferrer", text: LINK_LABELS[key] + " ↗" }))
    ));
  }
  return wrap;
}

function renderCodePanel(project) {
  const wrap = h("div", { class: "detail-content code-panel" });
  if (!project.codeSnippets?.length) {
    wrap.append(h("p", { class: "empty-state", text: "Aucun extrait de code pour ce projet." }));
    return wrap;
  }

  project.codeSnippets.forEach((snippet, idx) => {
    const section = h("div", { class: "code-snippet" });
    section.append(h("h4", { class: "snippet-label", text: snippet.label }));

    const toolbar = h("div", { class: "snippet-toolbar" });
    toolbar.append(h("span", { class: "snippet-lang", text: snippet.language }));
    const copyBtn = h("button", {
      type: "button", class: "btn-quiet copy-btn", text: "Copier",
      "aria-label": "Copier l'extrait : " + snippet.label,
      dataset: { snippet: idx },
    });
    copyBtn.addEventListener("click", () => copySnippet(snippet.code, copyBtn));
    toolbar.append(copyBtn);
    section.append(toolbar);

    const pre = h("pre", { class: "snippet-code" });
    const code = h("code", { class: "language-" + snippet.language, text: snippet.code });
    pre.append(code);
    section.append(pre);

    wrap.append(section);
  });

  // Coloration syntaxique légère (Pas de dépendance externe)
  setTimeout(highlightAll, 0);
  return wrap;
}

function renderGalleryPanel(project) {
  const wrap = h("div", { class: "detail-content gallery-panel" });
  if (!project.images?.length) {
    wrap.append(h("p", { class: "empty-state", text: "Aucune image pour ce projet." }));
    return wrap;
  }
  const grid = h("div", { class: "detail-gallery" });
  project.images.forEach(src => {
    const img = h("img", { src, alt: "Image du projet " + project.title, loading: "lazy" });
    img.addEventListener("click", () => openLightbox(src, project.title));
    grid.append(img);
  });
  wrap.append(grid);
  return wrap;
}

/** Coloration syntaxique minimaliste (sans dépendance) */
function highlightAll() {
  document.querySelectorAll(".snippet-code code").forEach(el => {
    if (el.dataset.highlighted) return;
    el.dataset.highlighted = "true";
    const lang = el.className.match(/language-(\w+)/)?.[1] || "";
    el.innerHTML = highlight(el.textContent, lang);
  });
}

/** Highlighter ultra-léger pour JS/Python/CSS/HTML/JSON */
function highlight(code, lang) {
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const kw = {
    js: ["const","let","var","function","return","if","else","for","while","async","await","try","catch","import","export","from","class","extends","new","this","super","null","undefined","true","false"],
    py: ["def","class","return","if","elif","else","for","while","try","except","finally","with","as","import","from","async","await","lambda","yield","raise","assert","pass","break","continue","in","is","not","and","or","None","True","False","self"],
    css: ["color","background","border","margin","padding","display","flex","grid","position","top","left","width","height","font","text"],
  }[lang] || [];
  const kwRe = new RegExp("\\b(" + kw.join("|") + ")\\b", "g");
  const strRe = /("([^"\\]|\\.)*"|'([^'\\]|\\.)*')/g;
  const comRe = lang === "py" ? /#.*$/gm : /\/\/.*$|\/\*[\s\S]*?\*\//gm;
  const numRe = /\b\d+(\.\d+)?\b/g;

  let html = esc(code);
  html = html.replace(comRe, m => `<span class="tok-comment">${esc(m)}</span>`);
  html = html.replace(strRe, m => `<span class="tok-string">${esc(m)}</span>`);
  html = html.replace(kwRe, m => `<span class="tok-keyword">${esc(m)}</span>`);
  html = html.replace(numRe, m => `<span class="tok-number">${esc(m)}</span>`);
  return html;
}

/** Copie dans le presse-papiers + feedback visuel */
async function copySnippet(code, btn) {
  try {
    await navigator.clipboard.writeText(code);
    const old = btn.textContent;
    btn.textContent = "Copié !";
    btn.classList.add("copied");
    setTimeout(() => { btn.textContent = old; btn.classList.remove("copied"); }, 1500);
  } catch {
    btn.textContent = "Erreur";
    setTimeout(() => btn.textContent = "Copier", 1500);
  }
}

/* --------------------------------------------------------------------------
   SCÈNE 3D MODALE — Initialise/détruit selon le projet affiché
   -------------------------------------------------------------------------- */
let currentModalProjectId = null;

async function initModalSceneForProject(project) {
  if (motionLite() || reduceMotionMQ.matches) return;
  const canvas = $("#modal-canvas");
  if (!canvas) return;

  // Même projet et scène déjà vivante : on la garde.
  if (currentModalProjectId === project.id && state.sceneModal) {
    canvas.hidden = false;
    state.sceneModal.setEnabled?.(true);
    return;
  }

  // Détruit l'ancienne si projet différent
  if (currentModalProjectId && currentModalProjectId !== project.id) {
    state.sceneModal?.destroy?.();
    state.sceneModal = null;
  }
  currentModalProjectId = project.id;

  try {
    const { initModalScene } = await import("./scene3d.js");
    state.sceneModal = initModalScene(canvas, project);
    if (!state.sceneModal) canvas.hidden = true;
  } catch (e) {
    console.warn("Modal scene init failed:", e.message);
    canvas.hidden = true;
  }
}

function projectSlug(project) {
  return String(project.title || project.id || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "projet";
}

function openProjectFromHash() {
  const match = /^#projet-(.+)$/.exec(location.hash);
  if (!match) return false;
  const project = state.projects.find(p => projectSlug(p) === match[1]);
  if (!project) return false;
  openProject(project, null);
  return true;
}

/* --------------------------------------------------------------------------
   COMPÉTENCES — Reliées aux projets réels (pas de barre décorative)
   -------------------------------------------------------------------------- */
function renderSkills() {
  const section = $("#competences");
  const grid = $("#competences-grid");
  if (!section || !grid) return;

  const techs = new Map();
  for (const project of state.projects) {
    for (const tag of project.tags || []) {
      const key = tag.toLocaleLowerCase("fr");
      if (!techs.has(key)) techs.set(key, { label: SKILL_LABELS[key] || tag, projects: [] });
      const entry = techs.get(key);
      if (!entry.projects.includes(project)) entry.projects.push(project);
    }
  }

  const sortEntries = (a, b) => b.projects.length - a.projects.length || a.label.localeCompare(b.label, "fr");
  const seen = new Set();
  const groups = SKILL_CATEGORIES.map(cat => {
    const entries = [];
    for (const [key, val] of techs) {
      if (!cat.tags.includes(key)) continue;
      seen.add(key);
      entries.push(val);
    }
    return { ...cat, entries: entries.sort(sortEntries) };
  }).filter(g => g.entries.length > 0);

  const others = [...techs.entries()]
    .filter(([k]) => !seen.has(k))
    .map(([, v]) => v)
    .sort(sortEntries);
  if (others.length) groups.push({ id: "autres", name: "Autres outils", entries: others });

  grid.textContent = "";
  for (const group of groups) {
    grid.append(h("div", {
      class: "competence-col",
      "data-tilt": "", "data-tilt-max": "5",
    },
      h("h3", { text: group.name }),
      h("ul", { class: "competence-list" },
        group.entries.map(({ label, projects }) => h("li", {},
          h("span", { text: label }),
          h("span", { class: "competence-count", text: String(projects.length) }),
          h("ul", { class: "competence-projects" },
            projects.map(project => {
              const btn = h("button", {
                type: "button", class: "competence-project", text: project.title,
                "aria-label": "Voir le projet " + project.title,
              });
              btn.addEventListener("click", () => openProject(project, btn));
              return h("li", {}, btn);
            })
          )
        ))
      )
    ));
  }
  section.hidden = groups.length === 0;
}

/* --------------------------------------------------------------------------
   EXPÉRIMENTATIONS — Galerie d'images réelles (API ou repli local)
   -------------------------------------------------------------------------- */
function renderGallery() {
  const section = $("#experimentations");
  const grid = $("#experiences-grid");
  const count = $("#experiences-count");
  if (!section || !grid) return;

  clearNotice(section);
  if (state.errors.gallery) {
    showNotice(section, "Galerie en direct indisponible pour le moment.", reload, grid);
  }

  if (count) {
    count.textContent = state.gallery?.length ? String(state.gallery.length) : (state.errors.gallery ? "n/d" : "0");
  }

  // Aucune fausse planche : quand la galerie est vide, on l'écrit.
  grid.textContent = "";
  if (!state.gallery?.length) {
    grid.append(h("p", {
      class: "empty-state",
      text: state.errors.gallery
        ? "Expérimentations momentanément indisponibles."
        : "Impressions, essais et prototypes : les pièces de l'atelier apparaîtront ici dès qu'elles seront publiées.",
    }));
    return;
  }
  state.gallery.forEach(item => {
    const fig = h("figure", {
      class: "gallery-card", tabindex: "0", role: "button",
      "aria-haspopup": "dialog", "aria-controls": "lightbox",
      "aria-label": "Agrandir : " + (item.caption || "expérimentation"),
      "data-tilt": "", "data-tilt-max": "4",
    });
    fig.append(h("img", { src: item.imageUrl, alt: item.caption || "Expérimentation", loading: "lazy", decoding: "async" }));
    fig.append(h("figcaption", { text: item.caption || "Sans légende" }));
    fig.addEventListener("click", () => openLightbox(item.imageUrl, item.caption));
    fig.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openLightbox(item.imageUrl, item.caption); } });
    grid.append(fig);
  });
}

function openLightbox(src, caption) {
  const dialog = $("#lightbox");
  const img = $("#lightbox-img");
  const cap = $("#lightbox-caption");
  if (!dialog || !img) return;
  lastLightboxTrigger = document.activeElement;
  img.src = src;
  img.alt = caption || "Expérimentation";
  if (cap) cap.textContent = caption || "";
  openDialog(dialog);
}

/* --------------------------------------------------------------------------
   COMPTES — Onglets catégorie, recherche, preview
   -------------------------------------------------------------------------- */
const accountState = { slug: null, key: null, visible: [] };

function accountLabel(slug) {
  return state.classes.find(c => c.slug === slug)?.name
    || (({ reseaux: "Réseaux", jeux: "Jeux", dev: "Dev" })[slug] || "Autre");
}

function renderAccountsUi() {
  const search = $("#accounts-search");
  const filter = $("#account-filter");
  if (filter) {
    filter.addEventListener("input", e => renderAccounts(e.target.value));
  }
  renderAccounts("");
}

function orderedGroups(accounts) {
  const order = ["reseaux", "jeux", "dev", "autre"];
  const groups = new Map();
  for (const acc of accounts) {
    const g = groups.get(acc.category) || [];
    g.push(acc);
    groups.set(acc.category, g);
  }
  return order.map(slug => [slug, groups.get(slug)]).filter(([, arr]) => arr?.length);
}

function renderAccounts(filter = "") {
  const tabs = $("#class-tabs");
  const list = $("#class-links");
  const preview = $("#class-preview");
  if (!tabs || !list || !preview) return;

  const panel = tabs.closest(".accounts-panel");
  const body = tabs.parentElement.querySelector(".class-body");
  clearNotice(panel);

  if (state.errors.accounts) {
    showNotice(panel,
      state.accounts.length
        ? "Comptes en direct indisponibles : affichage du dernier aperçu connu."
        : "Impossible de charger les comptes pour le moment.",
      reload, body);
  }

  const needle = String(filter || "").trim().toLowerCase();
  accountState.visible = state.accounts.filter(acc => {
    if (!needle) return true;
    return (acc.platform + " " + acc.username + " " + accountLabel(acc.category)).toLowerCase().includes(needle);
  });

  tabs.textContent = "";
  list.textContent = "";
  preview.textContent = "";

  if (!accountState.visible.length) {
    accountState.slug = null;
    preview.append(h("p", { class: "accounts-empty", text:
      state.errors.accounts ? "Comptes indisponibles pour le moment."
      : state.accounts.length ? "Aucun compte ne correspond à la recherche."
      : "Les comptes publics apparaîtront ici."
    }));
    return;
  }

  const groups = orderedGroups(accountState.visible);
  if (!groups.some(([slug]) => slug === accountState.slug)) {
    accountState.slug = groups[0][0];
    accountState.key = null;
  }

  groups.forEach(([slug, name], idx) => {
    const count = accountState.visible.filter(a => a.category === slug).length;
    const tab = h("button", {
      type: "button", class: "class-tab", role: "tab",
      id: "class-tab-" + slug, "aria-controls": "class-preview",
      dataset: { classSlug: slug },
      "aria-selected": String(slug === accountState.slug),
      tabindex: slug === accountState.slug ? "0" : "-1",
    }, name, h("span", { class: "class-count", text: String(count) }));
    tab.addEventListener("focus", () => selectClass(slug));
    tab.addEventListener("click", () => selectClass(slug));
    tab.addEventListener("keydown", e => {
      let next = null;
      if (e.key === "ArrowRight") next = (idx + 1) % groups.length;
      else if (e.key === "ArrowLeft") next = (idx - 1 + groups.length) % groups.length;
      if (next !== null) {
        e.preventDefault();
        selectClass(groups[next][0]);
        tabs.querySelector("#class-tab-" + groups[next][0])?.focus();
      }
    });
    tabs.append(tab);
  });

  renderClassLinks();
  selectClass(accountState.slug);
}

function selectClass(slug) {
  if (!slug) return;
  accountState.slug = slug;
  document.querySelectorAll(".class-tab").forEach(btn => {
    const active = btn.dataset.classSlug === slug;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
    btn.tabIndex = active ? 0 : -1;
  });
  renderClassLinks();
  renderPreview();
}

function renderClassLinks() {
  const list = $("#class-links");
  if (!list) return;
  list.textContent = "";
  const accounts = accountState.visible.filter(a => a.category === accountState.slug);
  accounts.forEach((acc, idx) => {
    const link = h("a", {
      class: "class-link", href: acc.url, target: "_blank", rel: "noopener noreferrer",
      "aria-label": acc.platform + " — " + acc.username,
      dataset: { accountKey: acc.platform + "\n" + acc.username + "\n" + acc.url },
    },
      h("span", { class: "class-link-icon", "aria-hidden": "true", text: acc.platform.charAt(0) }),
      h("span", { class: "class-link-user", text: acc.username })
    );
    link.addEventListener("focus", () => selectAccount(acc));
    link.addEventListener("click", () => selectAccount(acc));
    list.append(link);
  });
}

function selectAccount(acc) {
  const key = acc.platform + "\n" + acc.username + "\n" + acc.url;
  if (accountState.key === key) return;
  accountState.key = key;
  document.querySelectorAll(".class-link").forEach(l => l.classList.toggle("active", l.dataset.accountKey === key));
  renderPreview(acc);
}

function renderPreview(acc) {
  const preview = $("#class-preview");
  if (!preview) return;
  preview.textContent = "";
  const target = acc || accountState.visible.find(a => a.category === accountState.slug);
  if (!target) return;
  preview.append(
    h("p", { class: "preview-platform", text: target.platform }),
    h("p", { class: "preview-username", text: target.username }),
    h("a", { class: "btn-quiet preview-open", href: target.url, target: "_blank", rel: "noopener noreferrer", text: "Ouvrir le lien ↗" })
  );
}

/* --------------------------------------------------------------------------
   À PROPOS — Fiche technique dynamisée depuis data.js
   -------------------------------------------------------------------------- */
function renderAbout() {
  const sheet = $("#sheet");
  if (!sheet) return;
  sheet.textContent = "";
  const stats = [
    ["Projets publiés", state.projects.length],
    ["Technologies utilisées", new Set(state.projects.flatMap(p => p.tags || [])).size],
    ["Comptes publics", state.accounts.length],
    ["Années d'activité", new Date().getFullYear() - 2020],
  ];
  for (const [label, value] of stats) {
    sheet.append(h("dt", { text: label }), h("dd", { text: String(value) }));
  }
  const aboutText = $("#about-text");
  if (aboutText) aboutText.textContent = SITE_META.tagline;
  const aboutCopy = $("#about-copy");
  if (aboutCopy) aboutCopy.textContent = "Je construis des projets qui vont du web au Python, et du modèle 3D à l'objet imprimé. Le fil conducteur : comprendre en fabriquant, mesurer, puis recommencer.";
}

/* --------------------------------------------------------------------------
   PRÉSENCE DISCORD — Polling + visibilité
   -------------------------------------------------------------------------- */
const PRESENCE_STATUS = {
  online: { label: "En ligne", class: "ok" },
  idle: { label: "Absent", class: "warn" },
  dnd: { label: "Ne pas déranger", class: "bad" },
  offline: { label: "Hors ligne", class: "" },
  streaming: { label: "En direct", class: "ok" },
};

function presenceData(payload) {
  if (!payload?.discord) return { text: "Discord non connecté", class: "", activity: null };
  const d = payload.discord;
  const status = PRESENCE_STATUS[d.status] || PRESENCE_STATUS.offline;
  const activity = d.activities?.[0] ? `${d.activities[0].name}` : null;
  return { text: status.label, class: status.class, activity };
}

function paintPresence(payload) {
  const wrap = $("#presence");
  const text = $("#presence-text");
  const dot = $("#console-live-dot");
  const live = $("#console-live");
  if (!wrap || !text) return;
  const data = presenceData(payload);
  wrap.dataset.state = data.class || "offline";
  text.textContent = data.activity ? data.activity : data.text;
  if (dot) dot.className = "status-dot " + (data.class || "");
  if (live) live.hidden = !data.activity;
}

async function loadPresence() {
  try {
    const data = await getJson("/api/public/presence");
    paintPresence(data);
  } catch { paintPresence({}); }
}

/* --------------------------------------------------------------------------
   SCÈNE 3D HERO — Chargement différé après premier rendu
   -------------------------------------------------------------------------- */
async function loadHeroScene() {
  if (motionLite() || reduceMotionMQ.matches) return;
  const canvas = $("#hero-canvas");
  if (!canvas) return;
  try {
    const { initHeroScene } = await import("./scene3d.js");
    state.sceneHero = initHeroScene(canvas);
    if (!state.sceneHero) canvas.hidden = true;
  } catch (e) {
    console.warn("Hero scene failed:", e.message);
    canvas.hidden = true;
  }
}

/* --------------------------------------------------------------------------
   DÉMARRAGE
   -------------------------------------------------------------------------- */
function boot() {
  // 1. Thème, horloge, mouvement — avant tout rendu
  initTheme();
  initClock();
  initMotionPreference();

  // 2. Repli local immédiat (data.js) — premier écran complet
  state.projects = fallbackProjects();
  const fbAcc = fallbackAccounts();
  state.accounts = fbAcc.accounts;
  state.classes = fbAcc.classes;

  // 3. Rendu initial (projets, compétences, galerie, comptes, à propos)
  renderProjects();
  renderSkills();
  renderGallery();
  renderAccountsUi();
  renderAbout();
  syncSectionLinks();
  initDialogs();
  initNavigation();
  initScrollUi();
  initTilt();

  // 4. Scène 3D hero en différé (quand le navigateur respire)
  if ("requestIdleCallback" in window) {
    requestIdleCallback(loadHeroScene, { timeout: 1200 });
  } else {
    setTimeout(loadHeroScene, 500);
  }

  // 5. Présence Discord (indépendant)
  loadPresence();
  setInterval(() => { if (!document.hidden) loadPresence(); }, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadPresence(); });

  // 6. Réseau : APIs remplacent le repli
  loadAll().catch(e => console.warn("Partial load:", e.message));

  // 7. Ancre URL projet
  openProjectFromHash();
  window.addEventListener("hashchange", openProjectFromHash);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}

/* --------------------------------------------------------------------------
   UTILITAIRES PARTAGÉS
   -------------------------------------------------------------------------- */
function syncSectionLinks() {
  // Met à jour les compteurs dans la navigation si présents
  const projectsCount = $("#projects-count");
  if (projectsCount) projectsCount.textContent = String(state.projects.length);
}

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }