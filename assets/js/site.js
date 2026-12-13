/* ==========================================================================
   Site public v2 — données réelles, interactions, accessibilité.
   Aucune donnée inventée : tout vient des API publiques ou de profile.js.
   ========================================================================== */

const CONFIG = window.PORTFOLIO_CONFIG || {};
const $ = (id) => document.getElementById(id);
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const isDark = () => document.documentElement.getAttribute("data-theme") === "dark";

const TYPE_LABELS = { code: "Code", impression3d: "Impression 3D", simulation: "Simulation", autre: "Autre" };
const STATUS_LABELS = { "en-cours": "En cours", termine: "Terminé", pause: "En pause" };
const LINK_LABELS = { github: "GitHub", site: "Site en ligne", makerworld: "MakerWorld", cults: "Cults", printables: "Printables", video: "Vidéo" };
const FALLBACK_GROUPS = [["reseaux", "Réseaux"], ["jeux", "Jeux"], ["dev", "Dev"], ["autre", "Autre"]];

/* -------------------------------------------------------------------------
   Utilitaires
   ------------------------------------------------------------------------- */

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function httpsUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol !== "https:" || url.username || url.password) return "";
    url.hash = "";
    return url.href;
  } catch { return ""; }
}

function galleryUrl(value) {
  const src = String(value || "");
  if (/^\/api\/gallery\/[A-Za-z0-9_-]+$/.test(src)) return src;
  return "";
}

function coverUrl(value) {
  const src = String(value || "");
  if (galleryUrl(src)) return src;
  if (/^https:\/\/opengraph\.githubassets\.com\//.test(src)) return src;
  return "";
}

function monogram(text) {
  return String(text || "Projet")
    .trim().split(/\s+/).map((word) => word[0] || "").join("").slice(0, 2).toUpperCase() || "P";
}

function readCache(key, validate) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return validate(JSON.parse(raw));
  } catch { return null; }
}

function writeCache(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* stockage indisponible */ }
}

// Délai maximal d'une requête publique : sans limite, un endpoint lent laisse
// les placeholders (« Chargement… », « Connexion au statut… ») affichés pour toujours.
const FETCH_TIMEOUT_MS = 8000;

function timeoutSignal(ms) {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}

async function getJson(path) {
  const res = await fetch(path, {
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal: timeoutSignal(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.json();
}

// Bandeau d'erreur honnête : on n'affiche jamais une absence de données comme
// un zéro ou une section vide. Le bouton relance réellement le chargement.
function showNotice(container, message, onRetry, before = null) {
  if (!container) return;
  let notice = container.querySelector(":scope > .data-notice");
  if (!notice) {
    notice = h("p", { class: "data-notice", role: "status" });
    if (before && before.parentElement === container) container.insertBefore(notice, before);
    else container.prepend(notice);
  }
  notice.textContent = "";
  notice.append(h("span", { text: message }));
  if (onRetry) {
    const button = h("button", { type: "button", class: "data-retry", text: "Réessayer" });
    button.addEventListener("click", () => {
      if (button.disabled) return;
      button.disabled = true;
      button.textContent = "Nouvelle tentative…";
      onRetry();
    });
    notice.append(button);
  }
}

function clearNotice(container) {
  container?.querySelector(":scope > .data-notice")?.remove();
}

/* -------------------------------------------------------------------------
   Normalisation des données publiques
   ------------------------------------------------------------------------- */

function sanitizeAccounts(input) {
  if (!Array.isArray(input)) return null;
  const clean = [];
  input.forEach((item, index) => {
    if (!item || typeof item !== "object") return;
    const platform = String(item.platform || "").trim().slice(0, 40);
    const username = String(item.username || "").trim().slice(0, 80);
    const url = httpsUrl(item.url);
    if (!platform || !username || !url) return;
    const order = Number(item.order);
    const category = /^[a-z0-9][a-z0-9-]{1,39}$/.test(String(item.category || "")) ? String(item.category) : "autre";
    let image = { source: "mono", url: null, focusX: 50, focusY: 50 };
    if (item.image && typeof item.image === "object") {
      const focusX = Math.min(100, Math.max(0, Math.round(Number(item.image.focusX)) || 0));
      const focusY = Math.min(100, Math.max(0, Math.round(Number(item.image.focusY)) || 0));
      const src = String(item.image.url || "");
      if (item.image.source === "gallery" && galleryUrl(src)) {
        image = { source: "gallery", url: src, focusX, focusY };
      } else if (item.image.source === "github" && /^https:\/\/github\.com\/[A-Za-z0-9-]+\.png$/.test(src)) {
        image = { source: "github", url: src, focusX, focusY };
      }
    }
    clean.push({ platform, username, url, category, order: Number.isFinite(order) ? order : index, image, _index: index });
  });
  clean.sort((a, b) => a.order - b.order || a._index - b._index);
  clean.forEach((entry) => delete entry._index);
  return clean;
}

function sanitizeClasses(input) {
  if (!Array.isArray(input)) return null;
  const clean = [];
  input.forEach((item, index) => {
    if (!item || typeof item !== "object") return;
    const slug = String(item.slug || "").trim();
    const name = String(item.name || "").trim().slice(0, 60);
    if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(slug) || !name) return;
    const order = Number(item.order);
    clean.push({ slug, name, order: Number.isFinite(order) ? order : index, _index: index });
  });
  clean.sort((a, b) => a.order - b.order || a._index - b._index);
  clean.forEach((entry) => delete entry._index);
  return clean;
}

function fallbackProjects() {
  // Repli statique documenté dans profile.js : uniquement si l'API vitrine
  // échoue ET qu'aucun cache navigateur n'est disponible.
  const repos = Array.isArray(CONFIG.repositories) ? CONFIG.repositories : [];
  const owner = CONFIG.githubUsername || "BEGY02300";
  return sanitizeProjects(repos.map((repo, index) => ({
    id: "repo:" + repo.name,
    title: repo.name,
    summary: repo.description || "",
    description: "",
    type: "code",
    tags: repo.language ? [repo.language] : [],
    status: "en-cours",
    coverUrl: repo.name
      ? "https://opengraph.githubassets.com/1/" + encodeURIComponent(owner) + "/" + encodeURIComponent(repo.name)
      : "",
    links: { github: repo.url, site: repo.homepageUrl },
    pinned: false,
    order: index,
  }))) || [];
}

function sanitizeProjects(input) {
  if (!Array.isArray(input)) return null;
  return input.map((item, index) => {
    if (!item || typeof item !== "object") return null;
    const title = String(item.title || "").trim().slice(0, 120);
    if (!title) return null;
    const links = {};
    if (item.links && typeof item.links === "object") {
      for (const key of Object.keys(LINK_LABELS)) {
        const url = httpsUrl(item.links[key]);
        if (url) links[key] = url;
      }
    }
    const images = Array.isArray(item.images) ? item.images.map(galleryUrl).filter(Boolean).slice(0, 30) : [];
    const id = String(item.id || title);
    // Couverture : l'image fournie (dashboard) d'abord, sinon l'aperçu GitHub
    // du dépôt quand le projet vient de GitHub.
    const repoName = id.startsWith("repo:") ? id.slice(5) : "";
    const owner = CONFIG.githubUsername || "BEGY02300";
    const cover = coverUrl(item.coverUrl)
      || (repoName ? "https://opengraph.githubassets.com/1/" + encodeURIComponent(owner) + "/" + encodeURIComponent(repoName) : "");
    return {
      id,
      title,
      summary: String(item.summary || "").trim().slice(0, 240),
      description: String(item.description || "").trim().slice(0, 4000),
      type: TYPE_LABELS[item.type] ? item.type : "autre",
      tags: Array.isArray(item.tags)
        ? item.tags.map((tag) => String(tag || "").trim().slice(0, 40)).filter(Boolean).slice(0, 20)
        : [],
      status: STATUS_LABELS[item.status] ? item.status : "en-cours",
      coverUrl: cover,
      images,
      links,
      pinned: Boolean(item.pinned),
      order: Number.isFinite(Number(item.order)) ? Number(item.order) : index,
    };
  }).filter(Boolean);
}

function sanitizeGallery(input) {
  if (!Array.isArray(input)) return null;
  return input.map((item) => {
    if (!item || typeof item !== "object") return null;
    const src = galleryUrl(item.imageUrl);
    if (!src) return null;
    return { imageUrl: src, caption: String(item.caption || "").trim().slice(0, 200) };
  }).filter(Boolean);
}

/* -------------------------------------------------------------------------
   Chargement (une passe, repli cache)
   ------------------------------------------------------------------------- */

const state = {
  accounts: [],
  classes: [],
  projects: [],
  gallery: [],
  status: null,
  filter: "tous",
  // Une source en échec est signalée à l'écran, jamais transformée en « 0 ».
  errors: { status: false, accounts: false, showcase: false, gallery: false },
  reloading: false,
};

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

  if (!state.errors.status) state.status = status.value;

  if (!state.errors.accounts) {
    const nextAccounts = sanitizeAccounts(accounts.value.accounts);
    const nextClasses = sanitizeClasses(accounts.value.classes);
    if (nextAccounts) {
      state.accounts = nextAccounts;
      state.classes = nextClasses || [];
      writeCache("begy-public-accounts-v1", state.accounts);
      writeCache("begy-public-classes-v1", state.classes);
    }
  } else {
    state.accounts = readCache("begy-public-accounts-v1", sanitizeAccounts) || [];
    state.classes = readCache("begy-public-classes-v1", sanitizeClasses) || [];
  }

  if (!state.errors.showcase) {
    const next = sanitizeProjects(showcase.value.projects);
    if (next) {
      state.projects = next;
      writeCache("begy-public-showcase-v1", state.projects);
    }
  } else {
    state.projects = readCache("begy-public-showcase-v1", sanitizeProjects) || fallbackProjects();
  }

  if (!state.errors.gallery) {
    const next = sanitizeGallery(gallery.value.items);
    if (next) {
      state.gallery = next;
      writeCache("begy-public-gallery-v1", state.gallery);
    }
  } else {
    state.gallery = readCache("begy-public-gallery-v1", sanitizeGallery) || [];
  }
}

// Relance complète (boutons « Réessayer ») : une seule à la fois.
async function reload() {
  if (state.reloading) return;
  state.reloading = true;
  try {
    await loadAll();
    applyProfile();
    renderProjects();
    renderSkills();
    renderGallery();
    renderAccountsUi();
    renderAbout();
    syncSectionLinks();
  } finally {
    state.reloading = false;
  }
}

/* -------------------------------------------------------------------------
   Profil, apparence, thème
   ------------------------------------------------------------------------- */

function applyProfile() {
  const profile = (state.status && state.status.profile) || {};
  const look = (state.status && state.status.appearance) || {};
  const name = profile.name || CONFIG.displayName || "Auguste";
  const slogan = profile.slogan || CONFIG.bio || "Je crée, je teste, je recommence.";
  const location = profile.location || CONFIG.location || "France";
  const username = CONFIG.githubUsername || "BEGY02300";

  const nameEl = $("name");
  if (nameEl) nameEl.textContent = name;
  const alias = $("alias");
  if (alias) alias.textContent = username;
  const bio = $("bio");
  if (bio) bio.textContent = slogan;
  const loc = $("loc");
  if (loc) loc.textContent = location;
  const aboutText = $("about-text");
  if (aboutText) aboutText.textContent = slogan;
  const footName = $("foot-name");
  if (footName) footName.textContent = name;
  const year = $("foot-year");
  if (year) year.textContent = String(new Date().getFullYear());
  const github = $("contact-github");
  if (github) github.href = "https://github.com/" + encodeURIComponent(username);

  const note = $("status-note");
  if (note) {
    const text = state.status && typeof state.status.text === "string" ? state.status.text.trim() : "";
    note.textContent = text;
    note.hidden = !text;
  }

  if (look.accent && /^#[0-9a-f]{6}$/i.test(look.accent)) {
    document.documentElement.style.setProperty("--accent-raw", look.accent);
  }
  let storedTheme = null;
  try { storedTheme = localStorage.getItem("begy-theme"); } catch { /* stockage indisponible */ }
  if (look.theme && !storedTheme) {
    document.documentElement.setAttribute("data-theme", look.theme === "light" ? "light" : "dark");
  }
  syncThemeButton();
}

function syncThemeButton() {
  const button = $("theme-toggle");
  if (!button) return;
  const dark = isDark();
  button.setAttribute("aria-label", dark ? "Passer au thème clair" : "Passer au thème sombre");
  button.setAttribute("aria-pressed", dark ? "true" : "false");
}

$("theme-toggle")?.addEventListener("click", () => {
  const next = isDark() ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  try { localStorage.setItem("begy-theme", next); } catch { /* choix non stocké */ }
  syncThemeButton();
});

/* -------------------------------------------------------------------------
   Navigation, progression, révélations
   ------------------------------------------------------------------------- */

/* Les sections vides sont masquées (Compétences, Expérimentations) : leurs
   liens de navigation et la numérotation doivent suivre ce qui est visible. */
function syncSectionLinks() {
  const sections = [...document.querySelectorAll("main > section[id]")];
  for (const link of document.querySelectorAll(".main-nav a[href^='#'], .mobile-menu a[href^='#']")) {
    const target = document.getElementById(link.getAttribute("href").slice(1));
    link.hidden = Boolean(target && target.tagName === "SECTION" && target.hidden);
  }
  const mobileLinks = [...document.querySelectorAll(".mobile-menu nav a")].filter((link) => !link.hidden);
  mobileLinks.forEach((link, index) => {
    const number = link.querySelector("span");
    if (number) number.textContent = String(index + 1).padStart(2, "0");
  });
  let number = 0;
  sections.filter((section) => !section.hidden).forEach((section) => {
    const label = section.querySelector(".index");
    const text = label?.textContent || "";
    if (!label || !/^\s*\d+\s*\/\s*/.test(text)) return;
    number += 1;
    label.textContent = text.replace(/^\s*\d+\s*\/\s*/, String(number).padStart(2, "0") + " / ");
  });
}

function initNavigation() {
  const button = $("menu-toggle");
  const menu = $("mobile-menu");
  const close = () => {
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    button?.setAttribute("aria-expanded", "false");
    button?.setAttribute("aria-label", "Ouvrir le menu");
  };
  button?.addEventListener("click", () => {
    const open = menu.hidden;
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
    if (open) menu.querySelector("a")?.focus();
  });
  menu?.querySelectorAll("a").forEach((link) => link.addEventListener("click", close));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });
  document.addEventListener("click", (event) => {
    if (!menu || menu.hidden) return;
    if (menu.contains(event.target) || button?.contains(event.target)) return;
    close();
  });
  window.matchMedia("(min-width: 1025px)").addEventListener("change", (event) => {
    if (event.matches) close();
  });
}

function initScrollUi() {
  const bar = $("scroll-progress");
  let pending = false;
  const update = () => {
    pending = false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const value = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    bar?.style.setProperty("--progress", value.toFixed(4));
  };
  window.addEventListener("scroll", () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(update);
  }, { passive: true });
  update();

  const reveal = document.querySelectorAll("[data-reveal]");
  if (!("IntersectionObserver" in window)) {
    reveal.forEach((el) => el.classList.add("is-in"));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-in");
        io.unobserve(entry.target);
      }
    }
  }, { rootMargin: "0px 0px -10% 0px", threshold: 0.08 });
  reveal.forEach((el) => io.observe(el));

  const links = [...document.querySelectorAll(".main-nav a[href^='#']")];
  const byId = new Map();
  for (const link of links) {
    const section = document.getElementById(link.getAttribute("href").slice(1));
    if (section) byId.set(section.id, { link, section });
  }
  if (!("IntersectionObserver" in window) || !byId.size) return;
  const spy = new IntersectionObserver((entries) => {
    const visible = entries.filter((entry) => entry.isIntersecting)
      .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (!visible) return;
    for (const { link } of byId.values()) link.classList.remove("is-active");
    byId.get(visible.target.id)?.link.classList.add("is-active");
  }, { rootMargin: "-30% 0px -55% 0px", threshold: [0.01, 0.2] });
  for (const { section } of byId.values()) spy.observe(section);
}

function initClock() {
  const el = $("local-time");
  if (!el) return;
  const format = () => {
    const now = new Date();
    let text = "";
    try {
      text = new Intl.DateTimeFormat("fr-FR", {
        timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit",
      }).format(now);
    } catch {
      // Navigateur sans données de fuseau : heure locale plutôt qu'un « --:-- ».
      text = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
    }
    el.textContent = text;
    el.title = "Heure locale (Europe/Paris) : " + now.toLocaleString("fr-FR");
  };
  format();
  setInterval(format, 15000);
}

/* -------------------------------------------------------------------------
   Projets
   ------------------------------------------------------------------------- */

function projectCard(project, index) {
  const card = h("article", {
    class: "project-card",
    dataset: { projectId: project.id },
    "data-pinned": String(project.pinned),
    style: `--k:${index}`,
  });
  const cover = h("div", { class: "project-cover-wrap" });
  if (project.coverUrl) {
    const img = h("img", {
      class: "project-cover", src: project.coverUrl,
      alt: "Aperçu du projet " + project.title,
      loading: "lazy", decoding: "async", fetchpriority: "low",
    });
    img.addEventListener("error", () => {
      img.remove();
      cover.prepend(h("span", { class: "project-cover-fallback", "aria-hidden": "true", text: monogram(project.title) }));
    }, { once: true });
    cover.append(img);
  } else {
    cover.append(h("span", { class: "project-cover-fallback", "aria-hidden": "true", text: monogram(project.title) }));
  }
  if (project.pinned) cover.append(h("span", { class: "cover-flag", text: "À la une" }));

  const body = h("div", { class: "project-body" });
  body.append(h("div", { class: "project-badges" },
    h("span", { class: "badge badge-accent", text: TYPE_LABELS[project.type] }),
    h("span", { class: "badge", text: STATUS_LABELS[project.status] })
  ));
  body.append(h("h3", { class: "project-title", text: project.title }));
  if (project.summary) body.append(h("p", { class: "project-summary", text: project.summary }));
  if (project.tags.length) {
    const shown = project.tags.slice(0, 4);
    body.append(h("ul", { class: "project-tags" },
      shown.map((tag) => h("li", { text: tag })),
      project.tags.length > shown.length
        ? h("li", { class: "tag-more", text: "+" + (project.tags.length - shown.length) })
        : null
    ));
  }

  const foot = h("div", { class: "project-foot" });
  const links = h("div", { class: "project-links" });
  for (const [key, url] of Object.entries(project.links)) {
    links.append(h("a", {
      href: url, target: "_blank", rel: "noopener noreferrer",
      text: LINK_LABELS[key] + " ↗", "aria-label": project.title + " — " + LINK_LABELS[key],
    }));
  }
  foot.append(links);
  const detail = h("button", { type: "button", class: "detail-btn", text: "Détails", "aria-haspopup": "dialog", "aria-controls": "showcase-detail" });
  detail.addEventListener("click", () => openProject(project, detail));
  foot.append(detail);
  body.append(foot);
  card.append(cover, body);
  return card;
}

function renderProjects() {
  const grid = $("showcase-grid");
  const filters = $("showcase-filters");
  const count = $("projects-count");
  const empty = $("projects-empty");
  if (!grid) return;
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

  const types = ["code", "impression3d", "simulation", "autre"].filter((type) => state.projects.some((p) => p.type === type));
  if (filters) {
    filters.textContent = "";
    const showFilters = types.length > 1;
    filters.hidden = !showFilters;
    if (showFilters) {
      const options = [["tous", "Tout"], ...types.map((type) => [type, TYPE_LABELS[type]])];
      for (const [value, label] of options) {
        const button = h("button", {
          type: "button", class: "showcase-filter", text: label,
          "aria-pressed": String(state.filter === value),
        });
        button.addEventListener("click", () => {
          state.filter = value;
          filters.querySelectorAll(".showcase-filter").forEach((btn) => btn.setAttribute("aria-pressed", String(btn === button)));
          paintGrid();
        });
        filters.append(button);
      }
    }
  }
  if (!types.includes(state.filter) && state.filter !== "tous") state.filter = "tous";
  paintGrid();

  function paintGrid() {
    const visible = state.projects.filter((p) => state.filter === "tous" || p.type === state.filter);
    grid.textContent = "";
    grid.classList.remove("is-filtering");
    void grid.offsetWidth;
    grid.classList.add("is-filtering");
    visible.forEach((project, index) => grid.append(projectCard(project, index)));
  }
  renderHeroProjects();
}

function renderHeroProjects() {
  const list = $("hero-projects");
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
      href: project.links.github || project.links.site || "#projets",
      ...(project.links.github || project.links.site ? { target: "_blank", rel: "noopener noreferrer" } : {}),
    },
      h("span", { class: "row-index", text: String(index + 1).padStart(2, "0") }),
      h("span", { class: "row-title", text: project.title }),
      h("span", { class: "row-status " + project.status, "aria-hidden": "true" })
    );
    list.append(h("li", {}, link));
  });
}

let lastDetailTrigger = null;
let lastLightboxTrigger = null;

function projectSlug(project) {
  const base = String(project.title || project.id || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || "projet";
}

function openProject(project, trigger) {
  const dialog = $("showcase-detail");
  const body = $("detail-body");
  if (!dialog || !body) return;
  lastDetailTrigger = trigger || null;
  body.textContent = "";
  body.append(h("div", { class: "project-badges" },
    h("span", { class: "badge badge-accent", text: TYPE_LABELS[project.type] }),
    h("span", { class: "badge", text: STATUS_LABELS[project.status] })
  ));
  body.append(h("h3", { class: "detail-title", id: "detail-title", text: project.title }));
  if (project.summary) body.append(h("p", { class: "detail-summary", text: project.summary }));
  const text = project.description || project.summary;
  if (text) {
    text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
      .forEach((paragraph) => body.append(h("p", { class: "detail-text", text: paragraph })));
  }
  if (project.images.length) {
    body.append(h("div", { class: "detail-gallery" },
      project.images.map((src) => h("img", { src, alt: "Image du projet " + project.title, loading: "lazy" }))
    ));
  }
  if (project.tags.length) {
    body.append(h("div", { class: "detail-meta" },
      project.tags.map((tag) => h("span", { class: "chip", text: tag }))
    ));
  }
  const links = Object.entries(project.links);
  if (links.length) {
    body.append(h("div", { class: "detail-links" },
      links.map(([key, url]) => h("a", { href: url, target: "_blank", rel: "noopener noreferrer", text: LINK_LABELS[key] + " ↗" }))
    ));
  }
  openDialog(dialog);
  const hash = "#projet-" + projectSlug(project);
  if (location.hash !== hash) history.replaceState(null, "", hash);
}

function openProjectFromHash() {
  const match = /^#projet-(.+)$/.exec(location.hash);
  if (!match) return false;
  const project = state.projects.find((entry) => projectSlug(entry) === match[1]);
  if (!project) return false;
  openProject(project, null);
  return true;
}

function openDialog(dialog) {
  if (!dialog) return;
  document.body.classList.add("dialog-open");
  if (typeof dialog.showModal === "function") {
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.setAttribute("open", "");
  }
}

function closeDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
  document.body.classList.remove("dialog-open");
  if (dialog.id === "showcase-detail") {
    if (location.hash.startsWith("#projet-")) history.replaceState(null, "", location.pathname + location.search);
    if (lastDetailTrigger) {
      lastDetailTrigger.focus();
      lastDetailTrigger = null;
    }
  } else if (dialog.id === "lightbox" && lastLightboxTrigger) {
    lastLightboxTrigger.focus();
    lastLightboxTrigger = null;
  }
}

function initDialogs() {
  for (const id of ["showcase-detail", "lightbox"]) {
    const dialog = $(id);
    if (!dialog) continue;
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) closeDialog(dialog);
    });
    dialog.addEventListener("cancel", (event) => {
      // Échap : passer par closeDialog pour rendre le focus et retirer l'ancre.
      event.preventDefault();
      closeDialog(dialog);
    });
    dialog.addEventListener("close", () => {
      document.body.classList.remove("dialog-open");
      if (dialog.id === "showcase-detail" && location.hash.startsWith("#projet-")) {
        history.replaceState(null, "", location.pathname + location.search);
      }
    });
    dialog.querySelector(".dialog-close")?.addEventListener("click", () => closeDialog(dialog));
  }
}

/* -------------------------------------------------------------------------
   Compétences
   ------------------------------------------------------------------------- */

function accountLabel(slug) {
  return state.classes.find((entry) => entry.slug === slug)?.name
    || FALLBACK_GROUPS.find(([value]) => value === slug)?.[1]
    || "Autre";
}

function renderSkills() {
  const section = $("competences");
  const grid = $("competences-grid");
  if (!section || !grid) return;
  // Chaque technologie est reliée aux projets réels qui l'utilisent : le nom
  // du projet ouvre son détail, aucune compétence n'est affichée sans preuve.
  const techs = new Map();
  for (const project of state.projects) {
    for (const tag of project.tags) {
      // GitHub renvoie « JavaScript » en langage et « javascript » en topic :
      // on fusionne sans tenir compte de la casse pour ne pas compter deux fois.
      const key = tag.toLocaleLowerCase("fr");
      if (!techs.has(key)) techs.set(key, { label: tag, projects: [] });
      const entry = techs.get(key);
      if (!entry.projects.includes(project)) entry.projects.push(project);
    }
  }
  const entries = [...techs.values()]
    .sort((a, b) => b.projects.length - a.projects.length || a.label.localeCompare(b.label, "fr"))
    .slice(0, 10);

  grid.textContent = "";
  if (entries.length) {
    grid.append(h("div", { class: "competence-col" },
      h("h3", { text: "Technologies" }),
      h("ul", { class: "competence-list" },
        entries.map(({ label, projects }) => h("li", {},
          h("span", { text: label }),
          h("span", { class: "competence-count", text: String(projects.length) }),
          h("ul", { class: "competence-projects" },
            projects.map((project) => {
              const button = h("button", {
                type: "button", class: "competence-project", text: project.title,
                "aria-label": "Voir le projet " + project.title,
              });
              button.addEventListener("click", () => openProject(project, button));
              return h("li", {}, button);
            })
          )
        ))
      )
    ));
  }
  section.hidden = entries.length === 0;
}

/* -------------------------------------------------------------------------
   Expérimentations
   ------------------------------------------------------------------------- */

function renderGallery() {
  const section = $("experimentations");
  const grid = $("experiences-grid");
  const count = $("experiences-count");
  if (!section || !grid) return;
  const shell = grid.parentElement;
  clearNotice(shell);
  if (state.errors.gallery) {
    showNotice(shell, "Impossible de charger les expérimentations pour le moment.", reload, grid);
  }
  if (count) {
    count.textContent = state.gallery.length ? String(state.gallery.length) : (state.errors.gallery ? "n/d" : "0");
    count.title = state.errors.gallery ? "Donnée en direct indisponible" : "";
  }
  // Une erreur reste visible : on ne la cache pas en masquant la section.
  section.hidden = state.gallery.length === 0 && !state.errors.gallery;
  grid.textContent = "";
  state.gallery.forEach((item) => {
    const fig = h("figure", {
      class: "gallery-card", tabindex: "0", role: "button",
      "aria-haspopup": "dialog", "aria-controls": "lightbox",
      "aria-label": "Agrandir : " + (item.caption || "expérimentation"),
    });
    fig.append(h("img", { src: item.imageUrl, alt: item.caption || "Expérimentation de l’atelier", loading: "lazy", decoding: "async" }));
    fig.append(h("figcaption", { text: item.caption || "Sans légende" }));
    const open = () => {
      const lightbox = $("lightbox");
      const img = $("lightbox-img");
      const caption = $("lightbox-caption");
      if (!lightbox || !img) return;
      lastLightboxTrigger = fig;
      img.src = item.imageUrl;
      img.alt = item.caption || "Expérimentation";
      if (caption) caption.textContent = item.caption || "";
      openDialog(lightbox);
    };
    fig.addEventListener("click", open);
    fig.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); }
    });
    grid.append(fig);
  });
}

/* -------------------------------------------------------------------------
   Comptes
   ------------------------------------------------------------------------- */

const accountState = { slug: null, key: null, visible: [] };

function accountKey(account) {
  return account.platform + "\n" + account.username + "\n" + account.url;
}

function renderAccountThumb(account) {
  if (account.image?.url) {
    return h("img", {
      class: "mono-letter account-mono", src: account.image.url, alt: "",
      loading: "lazy", "aria-hidden": "true",
      style: `object-fit:cover;object-position:${account.image.focusX || 50}% ${account.image.focusY || 50}%`,
    });
  }
  return h("span", { class: "mono-letter account-mono", "aria-hidden": "true", text: monogram(account.platform) });
}

function renderPreview(account) {
  const preview = $("class-preview");
  if (!preview) return;
  preview.textContent = "";
  if (!account) {
    preview.append(h("p", { class: "accounts-empty", text: "Choisis une catégorie puis un lien." }));
    return;
  }
  const media = h("div", { class: "class-preview-media" }, renderAccountThumb(account));
  preview.append(media);
  const body = h("div", { class: "class-preview-body" },
    h("p", { class: "eyebrow", text: accountLabel(account.category) }),
    h("h3", { text: account.platform, title: account.platform }),
    h("p", { class: "class-preview-user", text: account.username, title: account.username })
  );
  body.append(h("a", {
    class: "btn btn-ghost", href: account.url, target: "_blank", rel: "noopener noreferrer",
    text: "Ouvrir le lien ↗", "aria-label": "Ouvrir " + account.platform + " (" + account.username + ")",
  }));
  preview.append(body);
}

function selectAccount(account) {
  accountState.key = account ? accountKey(account) : null;
  document.querySelectorAll(".class-link").forEach((link) => {
    if (link.dataset.accountKey === accountState.key) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  });
  renderPreview(account);
}

function renderClassLinks() {
  const list = $("class-links");
  if (!list) return;
  list.textContent = "";
  const inClass = accountState.visible.filter((account) => account.category === accountState.slug);
  for (const account of inClass) {
    const link = h("a", {
      class: "class-link", href: account.url, target: "_blank", rel: "noopener noreferrer",
      dataset: { accountKey: accountKey(account) },
      "aria-label": account.platform + " — " + account.username,
    },
      h("span", { class: "class-link-platform", text: account.platform }),
      h("span", { class: "class-link-user", text: account.username })
    );
    link.addEventListener("mouseenter", () => selectAccount(account));
    link.addEventListener("focus", () => selectAccount(account));
    list.append(h("li", {}, link));
  }
  const current = inClass.find((account) => accountKey(account) === accountState.key) || inClass[0] || null;
  selectAccount(current);
  const preview = $("class-preview");
  if (preview && accountState.slug) preview.setAttribute("aria-labelledby", "class-tab-" + accountState.slug);
}

function selectClass(slug) {
  accountState.slug = slug;
  accountState.key = null;
  document.querySelectorAll(".class-tab").forEach((tab) => {
    const selected = tab.dataset.classSlug === slug;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });
  const preview = $("class-preview");
  if (preview && slug) preview.setAttribute("aria-labelledby", "class-tab-" + slug);
  renderClassLinks();
}

function orderedGroups(visible) {
  const groups = [];
  for (const cls of state.classes) {
    if (visible.some((account) => account.category === cls.slug)) groups.push([cls.slug, cls.name]);
  }
  for (const group of FALLBACK_GROUPS) {
    if (!groups.some((entry) => entry[0] === group[0]) && visible.some((account) => account.category === group[0])) groups.push(group);
  }
  return groups;
}

function renderAccounts(filter = "") {
  const tabs = $("class-tabs");
  const list = $("class-links");
  const preview = $("class-preview");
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
  accountState.visible = state.accounts.filter((account) => {
    if (!needle) return true;
    return (account.platform + " " + account.username + " " + accountLabel(account.category)).toLowerCase().includes(needle);
  });
  tabs.textContent = "";
  list.textContent = "";
  preview.textContent = "";
  if (!accountState.visible.length) {
    accountState.slug = null;
    preview.append(h("p", {
      class: "accounts-empty",
      text: state.errors.accounts
        ? "Comptes indisponibles pour le moment."
        : state.accounts.length
          ? "Aucun compte ne correspond à la recherche."
          : "Les comptes publics apparaîtront ici.",
    }));
    return;
  }
  const groups = orderedGroups(accountState.visible);
  if (!groups.some(([slug]) => slug === accountState.slug)) {
    accountState.slug = groups[0][0];
    accountState.key = null;
  }
  groups.forEach(([slug, name], index) => {
    const count = accountState.visible.filter((account) => account.category === slug).length;
    const tab = h("button", {
      type: "button", class: "class-tab", role: "tab",
      id: "class-tab-" + slug,
      "aria-controls": "class-preview",
      dataset: { classSlug: slug },
      "aria-selected": String(slug === accountState.slug),
      tabindex: slug === accountState.slug ? "0" : "-1",
    }, name, h("span", { class: "class-count", text: String(count) }));
    tab.addEventListener("focus", () => selectClass(slug));
    tab.addEventListener("click", () => selectClass(slug));
    tab.addEventListener("keydown", (event) => {
      let next = null;
      if (event.key === "ArrowRight") next = (index + 1) % groups.length;
      else if (event.key === "ArrowLeft") next = (index - 1 + groups.length) % groups.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = groups.length - 1;
      if (next == null) return;
      event.preventDefault();
      selectClass(groups[next][0]);
      tabs.querySelectorAll(".class-tab")[next]?.focus();
    });
    tabs.append(tab);
  });
  renderClassLinks();
}

function renderAccountsUi() {
  const search = $("accounts-search");
  const filter = $("account-filter");

  if (search) search.hidden = state.accounts.length <= 8;
  if (filter && !filter.dataset.bound) {
    filter.dataset.bound = "1";
    filter.addEventListener("input", () => renderAccounts(filter.value));
  }
  renderAccounts(filter?.value || "");
}

/* -------------------------------------------------------------------------
   À propos : fiche et texte dérivé (chiffres réels)
   ------------------------------------------------------------------------- */

function renderAbout() {
  const sheet = $("sheet");
  const platforms = new Set(state.accounts.map((account) => account.platform.toLowerCase())).size;
  if (sheet) {
    sheet.textContent = "";
    const rows = [
      ["Pseudo", CONFIG.githubUsername || "BEGY02300"],
      ["Lieu", $("loc")?.textContent || CONFIG.location || "France"],
      ["Plateformes", String(platforms)],
    ];
    for (const [label, value] of rows) {
      sheet.append(h("dt", { text: label }), h("dd", { text: value }));
    }
  }
}

/* -------------------------------------------------------------------------
   Présence Discord (Lanyard via API publique, 30 s, pause onglet caché)
   ------------------------------------------------------------------------- */

const PRESENCE_STATUS = {
  online: ["ok", "En ligne"],
  idle: ["warn", "Absent"],
  dnd: ["bad", "Ne pas déranger"],
  offline: ["off", "Hors ligne"],
};

function presenceData(payload) {
  if (payload?.manual?.text) {
    let sub = "";
    if (payload.manual.until) {
      const until = new Date(payload.manual.until);
      if (!Number.isNaN(until.getTime())) {
        sub = "jusqu’à " + until.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
      }
    }
    return { state: "off", label: "Statut manuel", main: payload.manual.text, sub };
  }
  const current = payload?.presence;
  if (!current) return null;
  const status = PRESENCE_STATUS[current.status];
  if (!status) return null;
  let main = status[1];
  let sub = "Discord";
  if (current.spotify && (current.spotify.title || current.spotify.artist)) {
    sub = [current.spotify.title, current.spotify.artist].filter(Boolean).join(" · ");
  }
  if (current.game?.name) main = current.game.name;
  return { state: status[0], label: status[1], main, sub };
}

function paintPresence(payload) {
  const wrap = $("presence");
  const text = $("presence-text");
  const live = $("console-live");
  const header = $("header-status");
  if (!wrap || !text) return;
  const data = presenceData(payload);
  if (!data) {
    wrap.dataset.state = "off";
    wrap.removeAttribute("title");
    text.textContent = "Statut indisponible pour le moment.";
    if (live) live.hidden = true;
    if (header) header.hidden = true;
    return;
  }
  wrap.dataset.state = data.state;
  wrap.title = data.label;
  text.textContent = "";
  text.append(h("span", { class: "main", text: data.main }));
  if (data.sub) text.append(h("span", { class: "sub", text: data.sub }));
  // Le point et le libellé suivent le statut réel : rien n'est affiché en vert
  // quand l'API ne répond pas.
  const dotClass = "status-dot" + (data.state === "off" ? "" : " " + data.state);
  if (live) {
    // « en direct » n'a de sens que pour un statut vivant (pas hors ligne/manuel).
    live.hidden = data.state === "off";
    const dot = $("console-live-dot");
    if (dot) dot.className = dotClass;
  }
  if (header) {
    header.hidden = false;
    header.title = "Statut Discord : " + data.label;
    const dot = $("header-status-dot");
    if (dot) dot.className = dotClass;
    const label = $("header-status-text");
    if (label) label.textContent = data.label;
  }
}

async function loadPresence() {
  if (document.hidden) return;
  try {
    paintPresence(await getJson("/api/public/presence"));
  } catch {
    paintPresence(null);
  }
}

/* -------------------------------------------------------------------------
   Fond du hero : shader GLSL léger (aucune dépendance, reduced-motion géré)
   ------------------------------------------------------------------------- */

function initHeroShader() {
  const canvas = $("hero-canvas");
  if (!canvas) return;
  if (reduceMotion.matches) { canvas.remove(); return; }
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power" });
  if (!gl) { canvas.remove(); return; }

  const vert = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }";
  const frag = `
    precision mediump float;
    uniform vec2 u_res;
    uniform float u_time;
    uniform vec2 u_mouse;
    uniform vec3 u_accent;

    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){
      vec2 i = floor(p); vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
    }
    float fbm(vec2 p){
      float v = 0.0; float a = 0.5;
      for (int i = 0; i < 4; i++){ v += a * noise(p); p *= 2.03; a *= 0.5; }
      return v;
    }
    void main(){
      vec2 uv = gl_FragCoord.xy / u_res.xy;
      vec2 p = (gl_FragCoord.xy * 2.0 - u_res) / min(u_res.x, u_res.y);
      p += (u_mouse - 0.5) * 0.18;
      float t = u_time * 0.035;
      float n1 = fbm(p * 1.35 + vec2(t, -t * 0.75));
      float n2 = fbm(p * 2.9 - vec2(t * 0.6, t * 0.4) + n1);
      float dust = smoothstep(0.48, 0.95, n2);
      float halo = smoothstep(0.95, 0.0, length(p - vec2(-0.55, 0.25))) * 0.35;
      float depth = smoothstep(0.0, 0.75, uv.y);
      vec3 col = u_accent * (dust * 0.30 + halo * 0.22);
      col += vec3(0.004, 0.007, 0.012) * depth;
      float alpha = clamp(dust * 0.55 + halo * 0.4, 0.0, 0.8) * (0.35 + depth * 0.65);
      gl_FragColor = vec4(col, alpha);
    }
  `;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || "shader");
    return shader;
  }

  try {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vert));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("link");
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(program, "u_res");
    const uTime = gl.getUniformLocation(program, "u_time");
    const uMouse = gl.getUniformLocation(program, "u_mouse");
    const uAccent = gl.getUniformLocation(program, "u_accent");

    let width = 0;
    let height = 0;
    let time = 0;
    let last = 0;
    let raf = null;
    let inView = true;
    let tabVisible = !document.hidden;
    const mouse = { x: 0.7, y: 0.3, tx: 0.7, ty: 0.3 };

    function accentRgb() {
      const raw = getComputedStyle(document.documentElement).getPropertyValue("--accent-raw").trim();
      const match = /^#([0-9a-f]{6})$/i.exec(raw);
      if (!match) return [0.13, 0.83, 0.93];
      const n = parseInt(match[1], 16);
      return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    }
    // La couleur d'accent ne change qu'aux réglages : inutile de recalculer le
    // style à chaque image.
    const accent = accentRgb();

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const cap = window.matchMedia("(max-width: 768px)").matches ? 1 : 1.4;
      const dpr = Math.min(window.devicePixelRatio || 1, cap);
      width = Math.max(1, Math.round(rect.width * dpr));
      height = Math.max(1, Math.round(rect.height * dpr));
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      gl.uniform2f(uRes, width, height);
      draw(0);
    }

    function draw(dt) {
      time += dt;
      mouse.x += (mouse.tx - mouse.x) * 0.05;
      mouse.y += (mouse.ty - mouse.y) * 0.05;
      gl.uniform1f(uTime, time);
      gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.uniform3fv(uAccent, accent);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function loop(ts) {
      if (!inView || !tabVisible) return;
      if (!last) last = ts;
      const dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;
      draw(dt);
      raf = requestAnimationFrame(loop);
    }

    function start() {
      if (raf || !inView || !tabVisible) return;
      last = 0;
      raf = requestAnimationFrame(loop);
    }
    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = null;
    }

    resize();
    start();
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", () => {
      tabVisible = !document.hidden;
      if (tabVisible) start();
      else stop();
    });
    // Le shader s'arrête dès que le hero sort de l'écran : aucune image calculée
    // pendant la lecture des sections suivantes.
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        if (inView) start();
        else stop();
      }, { threshold: 0 }).observe(canvas);
    }
    const hero = canvas.parentElement;
    hero?.addEventListener("pointermove", (event) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      mouse.tx = (event.clientX - rect.left) / rect.width;
      mouse.ty = 1 - (event.clientY - rect.top) / rect.height;
    }, { passive: true });
    reduceMotion.addEventListener("change", (event) => {
      if (event.matches) { stop(); canvas.remove(); }
    });
    canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); stop(); });
  } catch (error) {
    console.warn("Fond du hero désactivé :", error.message);
    canvas.remove();
  }
}

/* -------------------------------------------------------------------------
   Démarrage
   ------------------------------------------------------------------------- */

initNavigation();
initScrollUi();
initClock();
initDialogs();

try {
  await loadAll();
} catch (error) {
  console.warn("Chargement partiel :", error.message);
}

applyProfile();
renderProjects();
renderSkills();
renderGallery();
renderAccountsUi();
renderAbout();
syncSectionLinks();
openProjectFromHash();
window.addEventListener("hashchange", () => {
  if (!openProjectFromHash()) {
    const dialog = $("showcase-detail");
    if (dialog?.open) closeDialog(dialog);
  }
});

loadPresence();
setInterval(() => { if (!document.hidden) loadPresence(); }, 30000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) loadPresence(); });

if ("requestIdleCallback" in window) {
  requestIdleCallback(initHeroShader, { timeout: 1800 });
} else {
  setTimeout(initHeroShader, 600);
}
