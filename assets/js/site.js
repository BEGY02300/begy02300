/* ==========================================================================
   Site public v2 — données réelles, interactions, accessibilité.
   Les API publiques restent la source de vérité ; les tableaux de `data.js`
   fournissent un premier écran complet et un repli honnête hors réseau.
   ========================================================================== */

import {
  PROJECTS_FALLBACK,
  ACCOUNTS_FALLBACK,
  CLASSES_FALLBACK,
} from "./data.js";
import { initNavGlider, initTabGlider } from "./nav-glider.js";
import { appliquerOriginePartage } from "./partage.js";
import { evenementsVisibles } from "./motorsport.js";
import { iconePlateforme } from "./icones-plateformes.js";

const CONFIG = window.PORTFOLIO_CONFIG || {};
const $ = (id) => document.getElementById(id);
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const isDark = () => document.documentElement.getAttribute("data-theme") === "dark";
const motionLite = () => document.documentElement.dataset.motion === "lite";

/* Aperçu avant publication : jeton court passé dans l'URL (`/?preview=…`).
   Il repart vers les API publiques, qui incluent alors les brouillons sans
   mise en cache. Sans jeton valide, le site se comporte exactement comme avant. */
const PREVIEW_TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;
const previewToken = (() => {
  try {
    const value = new URLSearchParams(location.search).get("preview") || "";
    return PREVIEW_TOKEN_RE.test(value) ? value : "";
  } catch { return ""; }
})();
const isPreview = Boolean(previewToken);
function previewUrl(path) {
  if (!isPreview) return path;
  return path + (path.includes("?") ? "&" : "?") + "preview=" + encodeURIComponent(previewToken);
}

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
  // Les planches d'atelier du dépôt restent utilisables comme images locales.
  if (/^\/assets\/lab\/[a-z0-9-]+\.svg$/.test(src)) return src;
  if (/^\/assets\/profile\/[a-z0-9-]+\.(png|webp|jpg)$/.test(src)) return src;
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

function draftBadge() {
  return h("span", { class: "draft-badge", text: "Brouillon" });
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
  const res = await fetch(previewUrl(path), {
    cache: "no-store",
    credentials: "same-origin",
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
    clean.push({ platform, username, url, category, order: Number.isFinite(order) ? order : index, image, hidden: Boolean(item.hidden), _index: index });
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
  // Repli statique : l'instantané éditorial de data.js (source unique, resynchronisé
  // sur la vitrine réelle). Sert au premier écran, puis si l'API échoue sans cache.
  return sanitizeProjects(PROJECTS_FALLBACK) || [];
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
    // Couverture : l'image choisie dans le dashboard, sinon l'aperçu public du
    // dépôt GitHub (généré automatiquement par GitHub pour chaque repo).
    const cover = coverUrl(item.coverUrl);
    // GitHub renvoie le langage (« Python ») et les topics en minuscules
    // (« python ») : mêmes tags affichés deux fois sinon.
    const tagsVus = new Set();
    const tags = [];
    if (Array.isArray(item.tags)) {
      for (const brut of item.tags) {
        const tag = String(brut || "").trim().slice(0, 40);
        const cle = tag.toLocaleLowerCase("fr");
        if (!tag || tagsVus.has(cle)) continue;
        tagsVus.add(cle);
        tags.push(tag);
        if (tags.length >= 20) break;
      }
    }
    return {
      id,
      title,
      summary: String(item.summary || "").trim().slice(0, 240),
      description: String(item.description || "").trim().slice(0, 4000),
      type: TYPE_LABELS[item.type] ? item.type : "autre",
      tags,
      status: STATUS_LABELS[item.status] ? item.status : "en-cours",
      coverUrl: cover,
      images,
      links,
      pinned: Boolean(item.pinned),
      hidden: Boolean(item.hidden),
      order: Number.isFinite(Number(item.order)) ? Number(item.order) : index,
    };
  }).filter(Boolean);
}

// Compétences : catégories ordonnées + compétences saisies dans le dashboard.
function sanitizeSkills(input) {
  if (!Array.isArray(input)) return null;
  const clean = [];
  input.forEach((category) => {
    if (!category || typeof category !== "object") return;
    const id = String(category.id || "").trim();
    const name = String(category.name || "").trim().slice(0, 60);
    if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(id) || !name || !Array.isArray(category.skills)) return;
    const skills = [];
    for (const raw of category.skills) {
      if (!raw || typeof raw !== "object") continue;
      const label = String(raw.label || "").trim().slice(0, 60);
      if (!label) continue;
      skills.push({
        id: String(raw.id || "").slice(0, 64),
        label,
        detail: String(raw.detail || "").trim().slice(0, 120),
        hidden: Boolean(raw.hidden),
      });
    }
    if (skills.length) clean.push({ id, name, skills: skills.slice(0, 60) });
  });
  return clean.slice(0, 24);
}

function modelUrl(value) {
  const src = String(value || "");
  if (/^\/api\/models\/[A-Za-z0-9_-]{8,64}$/.test(src)) return src;
  if (/^\/assets\/models\/[A-Za-z0-9._-]{1,120}\.(?:glb|gltf)$/.test(src) && !src.includes("..")) return src;
  return "";
}

function posterUrl(value) {
  const src = String(value || "");
  if (/^\/api\/gallery\/[A-Za-z0-9_-]+$/.test(src)) return src;
  if (/^\/assets\/[A-Za-z0-9._/-]{1,160}\.(?:png|jpe?g|webp|svg|avif)$/.test(src) && !src.includes("..")) return src;
  return "";
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}

const EXPERIMENT_AMBIENCES = ["studio", "nuit", "neon", "chaud", "clair"];

function normalizeHexColor(value) {
  const text = String(value || "").trim();
  if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(text)) return "";
  const hex = text.slice(1).toLowerCase();
  return "#" + (hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex);
}

function safePointUrl(value) {
  const url = String(value || "").trim();
  if (!url) return "";
  if (/^https:\/\//i.test(url)) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "https:" && !parsed.username && !parsed.password) return parsed.href;
    } catch { /* URL invalide */ }
    return "";
  }
  if (/^\/(?!\/)/.test(url) && !url.includes("..")) return url.slice(0, 300);
  return "";
}

function sanitizeInteractivePointsClient(input) {
  if (!Array.isArray(input)) return [];
  const points = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const label = String(raw.label || "").trim().slice(0, 60);
    const url = safePointUrl(raw.url);
    if (!label && !url) continue;
    const point = {
      x: Math.round(clampNumber(raw.x, 0, 100, 50) * 10) / 10,
      y: Math.round(clampNumber(raw.y, 0, 100, 50) * 10) / 10,
    };
    if (label) point.label = label;
    if (url) point.url = url;
    const description = String(raw.description || "").trim().slice(0, 160);
    if (description) point.description = description;
    points.push(point);
    if (points.length >= 20) break;
  }
  return points;
}

// Expérimentations : pièces 3D publiées depuis le dashboard (modèle + aperçu).
function sanitizeExperiments(input) {
  if (!Array.isArray(input)) return null;
  const clean = [];
  input.forEach((item) => {
    if (!item || typeof item !== "object") return;
    const title = String(item.title || "").trim().slice(0, 120);
    const src = modelUrl(item.fileUrl);
    if (!title || !src) return;
    const tags = [];
    const seen = new Set();
    for (const raw of Array.isArray(item.tags) ? item.tags : []) {
      const tag = String(raw || "").trim().slice(0, 30);
      const key = tag.toLocaleLowerCase("fr");
      if (!tag || seen.has(key)) continue;
      seen.add(key);
      tags.push(tag);
      if (tags.length >= 8) break;
    }
    clean.push({
      id: String(item.id || "").slice(0, 64),
      title,
      summary: String(item.summary || "").trim().slice(0, 400),
      tags,
      fileUrl: src,
      format: String(item.format || "").toLowerCase() === "gltf" || /\.gltf$/i.test(src) ? "gltf" : "glb",
      posterUrl: posterUrl(item.posterUrl),
      author: String(item.author || "").trim().slice(0, 80),
      license: String(item.license || "").trim().slice(0, 80),
      hidden: Boolean(item.hidden),
      animationEnabled: item.animationEnabled !== false,
      animationSpeed: clampNumber(item.animationSpeed, 0, 5, 1),
      animationIntensity: clampNumber(item.animationIntensity, 0, 5, 1),
      interactivePoints: sanitizeInteractivePointsClient(item.interactivePoints),
      mobileVisible: item.mobileVisible !== false,
      sceneText: String(item.sceneText || "").trim().slice(0, 200),
      ambience: EXPERIMENT_AMBIENCES.includes(String(item.ambience || "").toLowerCase())
        ? String(item.ambience).toLowerCase()
        : "studio",
      backgroundColor: normalizeHexColor(item.backgroundColor),
      accentColor: normalizeHexColor(item.accentColor) || "#22d3ee",
      modelColor: normalizeHexColor(item.modelColor),
      textureUrl: posterUrl(item.textureUrl),
    });
  });
  return clean.slice(0, 24);
}

function fallbackAccounts() {
  return {
    accounts: sanitizeAccounts(ACCOUNTS_FALLBACK) || [],
    classes: sanitizeClasses(CLASSES_FALLBACK) || [],
  };
}

/* -------------------------------------------------------------------------
   Chargement (une passe, repli cache)
   ------------------------------------------------------------------------- */

const state = {
  accounts: [],
  classes: [],
  projects: [],
  skills: [],
  experiments: [],
  status: null,
  filter: "tous",
  // Une source en échec est signalée à l'écran, jamais transformée en « 0 ».
  errors: { status: false, accounts: false, showcase: false, skills: false, experiments: false },
  reloading: false,
};

async function loadAll() {
  const [status, accounts, showcase, skills, experiments] = await Promise.allSettled([
    getJson("/api/public/status?_=" + Date.now()),
    getJson("/api/public/accounts"),
    getJson("/api/public/showcase"),
    getJson("/api/public/skills"),
    getJson("/api/public/experiments"),
  ]);

  state.errors = {
    status: status.status !== "fulfilled" || !status.value,
    accounts: accounts.status !== "fulfilled" || !accounts.value,
    showcase: showcase.status !== "fulfilled" || !showcase.value,
    skills: skills.status !== "fulfilled" || !skills.value,
    experiments: experiments.status !== "fulfilled" || !experiments.value,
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
    const repli = fallbackAccounts();
    state.accounts = readCache("begy-public-accounts-v1", sanitizeAccounts) || repli.accounts;
    state.classes = readCache("begy-public-classes-v1", sanitizeClasses) || repli.classes;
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

  if (!state.errors.skills) {
    const next = sanitizeSkills(skills.value.categories);
    if (next) state.skills = next;
    else state.errors.skills = true;
  }
  if (state.errors.skills) state.skills = [];

  if (!state.errors.experiments) {
    const next = sanitizeExperiments(experiments.value.items);
    if (next) state.experiments = next;
    else state.errors.experiments = true;
  }
  if (state.errors.experiments) state.experiments = [];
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
    renderExperiments();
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

// Couleurs des ampoules de la guirlande selon la fête.
const AMPOULES_FETES = {
  noel: ["#ffd166", "#ef476f", "#06d6a0", "#4cc9f0"],
  halloween: ["#ff8a00", "#8b5cf6", "#ffd166"],
  anniversaire: ["#f472b6", "#fbbf24", "#34d399", "#60a5fa", "#a78bfa"],
};

// Durées des animations lumineuses ponctuelles de la guirlande (ms).
const ANIMATIONS_GUIRLANDE = {
  vague: 1500,
  "vague-inverse": 1500,
  "double-vague": 1700,
  scintillement: 1400,
  brise: 2100,
};

// État des guirlandes : chaque emplacement (.fete-decor) a ses propres
// ampoules modélisées une par une ; l'éclairage par proximité du pointeur et
// les animations lumineuses ponctuelles sont partagés entre les emplacements.
const GUIRLANDE = {
  fete: "",
  instances: [],
  pointeur: null,
  rayon: 140,
  frame: 0,
  minuterie: 0,
  minuterieTactile: 0,
  animation: null,
};
const NS_SVG = "http://www.w3.org/2000/svg";

function clocheGuirlande(valeur, centre, largeur) {
  const d = (valeur - centre) / largeur;
  return Math.exp(-0.5 * d * d);
}

function fractGuirlande(valeur) {
  return valeur - Math.floor(valeur);
}

/* Guirlandes décoratives de l'événement : deux emplacements fixes dans la
   page, l'un tout en haut du site (dans le hero) et l'autre à la place du
   trait de la section Projets. Deux festons d'ampoules low-poly filaires
   (facettes et arêtes fines, dans l'esprit des scènes 3D du site),
   modélisées une par une en SVG, sans aucune image. Chaque bandeau reste
   immobile dans la page ; chaque ampoule, suspendue à son cordon, oscille
   doucement autour de son point d'accroche (effet de vent) pendant que les
   lumières varient. */
function dessinerGuirlande(feteId, animer = true) {
  const supports = [...document.querySelectorAll(".fete-decor")];
  if (!supports.length) return;
  const couleurs = AMPOULES_FETES[feteId];
  GUIRLANDE.instances = [];
  const hero = $("presentation");
  const projets = $("projets");
  if (hero) hero.classList.toggle("a-guirlande", !!couleurs);
  if (projets) projets.classList.toggle("a-guirlande", !!couleurs);
  if (!couleurs) {
    GUIRLANDE.fete = "";
    GUIRLANDE.animation = null;
    clearTimeout(GUIRLANDE.minuterie);
    supports.forEach((support) => {
      support.textContent = "";
      support.hidden = true;
    });
    return;
  }
  GUIRLANDE.fete = feteId;
  const NS = NS_SVG;
  supports.forEach((support, iSupport) => {
    support.textContent = "";
    // Afficher avant de mesurer : un élément caché n'a pas de dimensions.
    support.hidden = false;
    const cadre = support.getBoundingClientRect();
    const largeur = Math.max(320, Math.round(cadre.width || window.innerWidth || 1200));
    const hauteur = Math.max(40, Math.round(cadre.height || 70));
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${largeur} ${hauteur}`);
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");

    // Un dégradé de halo (lueur) par couleur ; le verre reste filaire.
    // Identifiants uniques par emplacement pour ne pas mélanger les deux SVG.
    const prefixe = support.id || `guirlande-${iSupport}`;
    const defs = document.createElementNS(NS, "defs");
    couleurs.forEach((couleur, i) => {
      const halo = document.createElementNS(NS, "radialGradient");
      halo.setAttribute("id", `${prefixe}-halo-${i}`);
      const coeur = document.createElementNS(NS, "stop");
      coeur.setAttribute("offset", "0%");
      coeur.setAttribute("stop-color", couleur);
      coeur.setAttribute("stop-opacity", "0.8");
      const milieu = document.createElementNS(NS, "stop");
      milieu.setAttribute("offset", "55%");
      milieu.setAttribute("stop-color", couleur);
      milieu.setAttribute("stop-opacity", "0.18");
      const bord = document.createElementNS(NS, "stop");
      bord.setAttribute("offset", "100%");
      bord.setAttribute("stop-color", couleur);
      bord.setAttribute("stop-opacity", "0");
      halo.append(coeur, milieu, bord);
      defs.append(halo);
    });
    svg.append(defs);

    // Le fil : deux festons tendus d'un bord à l'autre.
    const yFil = Math.round(hauteur * 0.16);
    const creux = Math.round(hauteur * 0.46);
    const demi = largeur / 2;
    const controle = yFil + 2 * creux;
    const fil = document.createElementNS(NS, "path");
    fil.setAttribute("d", `M0,${yFil} Q${demi / 2},${controle} ${demi},${yFil} Q${(demi * 3) / 2},${controle} ${largeur},${yFil}`);
    fil.setAttribute("class", "fil-guirlande");
    svg.append(fil);

    // Les ampoules, une par une, le long des deux festons : chacune est un petit
    // solide low-poly filaire (apex, anneau, arête avant), avec sa douille et
    // son cordon, dans l'esprit des volumes 3D du site.
    const u = Math.max(0.72, Math.min(1, hauteur / 78));
    const espace = Math.max(36, Math.min(54, largeur / 26));
    const parFeston = Math.max(3, Math.round(demi / espace));
    const rayon = Math.max(5.2, Math.min(7.8, hauteur * 0.1));
    const arrondi = (valeur) => valeur.toFixed(1);
    const point = ([px, py]) => `${arrondi(px)} ${arrondi(py)}`;
    const ampoules = [];
    let index = 0;
    for (let feston = 0; feston < 2; feston += 1) {
      for (let k = 0; k < parFeston; k += 1) {
        const t = (k + 0.5) / parFeston;
        const x = feston * demi + t * demi;
        const yBord = yFil + 4 * creux * t * (1 - t);
        const iCouleur = index % couleurs.length;
        const couleur = couleurs[iCouleur];
        const capHaut = yBord + 3.2 * u;
        const capBas = capHaut + 0.5 * rayon;
        const cy = capBas + 1.2 * rayon;
        // Sommets du solide : sommet haut, anneau gauche/droit, arête avant, bas.
        const haut = [x, cy - 1.2 * rayon];
        const gauche = [x - 0.95 * rayon, cy + 0.02 * rayon];
        const droite = [x + 0.95 * rayon, cy + 0.02 * rayon];
        const avant = [x, cy + 0.5 * rayon];
        const bas = [x, cy + 1.35 * rayon];

        const groupe = document.createElementNS(NS, "g");
        groupe.setAttribute("class", "ampoule-modele");
        groupe.style.setProperty("--lueur", "0");
        groupe.style.setProperty("--teinte", couleur);
        // Point d'accroche sur le fil : l'ampoule pivote autour de lui.
        const ancre = `${arrondi(x)} ${arrondi(yBord)}`;
        groupe.setAttribute("transform", `rotate(0 ${ancre})`);

        const halo = document.createElementNS(NS, "circle");
        halo.setAttribute("cx", arrondi(x));
        halo.setAttribute("cy", arrondi(cy));
        halo.setAttribute("r", arrondi(rayon * 2.8));
        halo.setAttribute("fill", `url(#${prefixe}-halo-${iCouleur})`);
        halo.setAttribute("class", "halo-ampoule");

        const cordon = document.createElementNS(NS, "line");
        cordon.setAttribute("x1", arrondi(x));
        cordon.setAttribute("y1", arrondi(yBord));
        cordon.setAttribute("x2", arrondi(x));
        cordon.setAttribute("y2", arrondi(capHaut));
        cordon.setAttribute("class", "cordon-ampoule");

        // Douille : petit trapèze filaire avec sa ligne médiane.
        const douille = document.createElementNS(NS, "path");
        const milieuDouille = (capHaut + capBas) / 2;
        douille.setAttribute("d",
          `M${arrondi(x - 0.34 * rayon)} ${arrondi(capHaut)} `
          + `L${arrondi(x + 0.34 * rayon)} ${arrondi(capHaut)} `
          + `L${arrondi(x + 0.5 * rayon)} ${arrondi(capBas)} `
          + `L${arrondi(x - 0.5 * rayon)} ${arrondi(capBas)} Z `
          + `M${arrondi(x - 0.42 * rayon)} ${arrondi(milieuDouille)} `
          + `L${arrondi(x + 0.42 * rayon)} ${arrondi(milieuDouille)}`);
        douille.setAttribute("class", "douille-ampoule");

        // Facettes (remplies seulement quand l'ampoule s'allume) puis arêtes.
        const facette = (points, classe) => {
          const polygone = document.createElementNS(NS, "polygon");
          polygone.setAttribute("points", points.map(point).join(" "));
          polygone.setAttribute("class", `facette-ampoule ${classe}`);
          return polygone;
        };
        const trait = document.createElementNS(NS, "path");
        trait.setAttribute("d",
          `M${point(haut)} L${point(gauche)} L${point(avant)} L${point(droite)} Z `
          + `M${point(gauche)} L${point(bas)} L${point(droite)} `
          + `M${point(haut)} L${point(avant)} M${point(bas)} L${point(avant)}`);
        trait.setAttribute("class", "trait-ampoule");

        groupe.append(
          halo, cordon, douille,
          facette([haut, gauche, avant], "facette-a"),
          facette([haut, avant, droite], "facette-b"),
          facette([gauche, bas, avant], "facette-b"),
          facette([bas, droite, avant], "facette-a"),
          facette([haut, gauche, avant], "facette-reflet"),
          trait,
        );
        svg.append(groupe);
        ampoules.push({
          groupe,
          support,
          x,
          y: cy,
          ancre,
          lueur: 0,
          cible: 0,
          // Vent : chaque ampoule a sa propre amplitude et sa phase, décalées
          // le long du fil pour que la brise se propage de gauche à droite.
          vent: 9.2 + ((index * 5) % 7) * 0.6,
          phase: (x / largeur) * 4.6 + (index % 3) * 0.16,
        });
        index += 1;
      }
    }
    support.append(svg);
    GUIRLANDE.instances.push({ support, ampoules });
  });
  majCiblesProximite();
  demarrerBoucleGuirlande();
  if (animer) lancerAnimationGuirlande("vague");
}

function aDesAmpoulesGuirlande() {
  return GUIRLANDE.instances.some((instance) => instance.ampoules.length > 0);
}

/* Chaque ampoule s'allume progressivement quand le pointeur s'en approche,
   et s'éteint quand il s'éloigne. */
function majCiblesProximite() {
  if (!GUIRLANDE.instances.length) return;
  const pointeur = GUIRLANDE.pointeur;
  for (const instance of GUIRLANDE.instances) {
    const support = instance.support;
    const visible = !support.hidden && support.isConnected;
    const rect = visible ? support.getBoundingClientRect() : null;
    for (const ampoule of instance.ampoules) {
      if (!pointeur || !rect) {
        ampoule.cible = 0;
        continue;
      }
      const distance = Math.hypot(pointeur.x - (rect.left + ampoule.x), pointeur.y - (rect.top + ampoule.y));
      const approche = Math.max(0, 1 - distance / GUIRLANDE.rayon);
      ampoule.cible = Math.pow(approche, 1.7);
    }
  }
  demarrerBoucleGuirlande();
}

function intensiteAnimationGuirlande(index, total, animation, maintenant) {
  const t = Math.max(0, Math.min(1, (maintenant - animation.debut) / animation.duree));
  const enveloppe = Math.sin(Math.PI * t);
  const rang = total > 1 ? index / (total - 1) : 0.5;
  switch (animation.type) {
    case "vague":
      return enveloppe * clocheGuirlande(rang, -0.15 + t * 1.3, 0.1);
    case "vague-inverse":
      return enveloppe * clocheGuirlande(rang, 1.15 - t * 1.3, 0.1);
    case "double-vague":
      return enveloppe * clocheGuirlande(Math.abs(rang - 0.5), t * 0.68, 0.09);
    case "brise":
      return enveloppe * 0.82 * (
        0.72 * clocheGuirlande(rang, -0.22 + t * 1.42, 0.17)
        + 0.28 * clocheGuirlande(rang, -0.46 + t * 1.42, 0.28)
      );
    case "scintillement": {
      const phase = fractGuirlande(Math.sin((index + 1) * 12.9898 + animation.graine) * 43758.5453);
      const creneau = (t * 2.6 + phase) % 1;
      return enveloppe * (creneau < 0.34 ? Math.sin((creneau / 0.34) * Math.PI) : 0);
    }
    default:
      return 0;
  }
}

function demarrerBoucleGuirlande() {
  if (GUIRLANDE.frame || !aDesAmpoulesGuirlande()) return;
  GUIRLANDE.frame = requestAnimationFrame(boucleGuirlande);
}

function boucleGuirlande(maintenant) {
  GUIRLANDE.frame = 0;
  if (!aDesAmpoulesGuirlande()) return;
  if (GUIRLANDE.animation && maintenant - GUIRLANDE.animation.debut >= GUIRLANDE.animation.duree) {
    GUIRLANDE.animation = null;
    planifierAnimationGuirlande(4500 + Math.random() * 5500);
  }
  const animation = GUIRLANDE.animation;
  const secondes = maintenant / 1000;
  // Souffle lent (accalmie / rafale) et petit renfort pendant les jeux de
  // lumière, pour que le vent et les éclats semblent venir du même souffle.
  let renfort = 0;
  if (animation) {
    const avance = Math.min(1, Math.max(0, (maintenant - animation.debut) / animation.duree));
    renfort = Math.sin(Math.PI * avance);
  }
  const souffle = 0.76 + 0.2 * Math.sin(secondes * 0.33 - 0.8) + 0.1 * Math.sin(secondes * 0.19 + 1.4);
  const force = souffle + 0.42 * renfort;
  for (const instance of GUIRLANDE.instances) {
    const ampoules = instance.ampoules;
    for (let i = 0; i < ampoules.length; i += 1) {
      const ampoule = ampoules[i];
      // Vent : trois ondulations lentes décalées le long du fil ; l'ampoule
      // pivote autour de son accroche, le bandeau lui-même ne bouge pas.
      const angle = ampoule.vent * force * (
        0.62 * Math.sin(secondes * 1.28 - ampoule.phase)
        + 0.28 * Math.sin(secondes * 2.5 - ampoule.phase * 1.55 + 1.1)
        + 0.18 * Math.sin(secondes * 0.55 - ampoule.phase * 0.5 + 0.6)
      );
      ampoule.groupe.setAttribute("transform", `rotate(${angle.toFixed(2)} ${ampoule.ancre})`);
      const eclat = animation ? intensiteAnimationGuirlande(i, ampoules.length, animation, maintenant) : 0;
      const cible = Math.max(ampoule.cible, eclat);
      let lueur = ampoule.lueur + (cible - ampoule.lueur) * 0.22;
      if (Math.abs(cible - lueur) < 0.004) lueur = cible;
      ampoule.lueur = lueur;
      ampoule.groupe.style.setProperty("--lueur", lueur.toFixed(3));
    }
  }
  // Le vent continue tant que les guirlandes sont affichées.
  GUIRLANDE.frame = requestAnimationFrame(boucleGuirlande);
}

function demarrerAnimationGuirlande(type) {
  if (!aDesAmpoulesGuirlande()) return;
  GUIRLANDE.animation = {
    type,
    graine: Math.random() * 100,
    debut: performance.now(),
    duree: ANIMATIONS_GUIRLANDE[type] || 1500,
  };
  demarrerBoucleGuirlande();
}

function lancerAnimationGuirlande(type, delai = 0) {
  clearTimeout(GUIRLANDE.minuterie);
  if (delai > 0) GUIRLANDE.minuterie = window.setTimeout(() => demarrerAnimationGuirlande(type), delai);
  else demarrerAnimationGuirlande(type);
}

function planifierAnimationGuirlande(delai) {
  clearTimeout(GUIRLANDE.minuterie);
  if (!aDesAmpoulesGuirlande()) return;
  const types = Object.keys(ANIMATIONS_GUIRLANDE);
  GUIRLANDE.minuterie = window.setTimeout(() => {
    demarrerAnimationGuirlande(types[Math.floor(Math.random() * types.length)]);
  }, delai);
}

/* Chaque bandeau reste à sa place dans la page (haut du site et trait de la
   section Projets) : le vent fait seulement osciller chaque ampoule sur son
   cordon, et le pointeur allume les ampoules proches. Des jeux de lumière se
   déclenchent aussi de temps en temps, toutes seules. */
function initGuirlande() {
  if (!document.querySelector(".fete-decor")) return;
  const rayon = () => Math.max(104, Math.min(150, Math.round(window.innerWidth * 0.11)));
  GUIRLANDE.rayon = rayon();

  const suivre = (evenement) => {
    GUIRLANDE.pointeur = { x: evenement.clientX, y: evenement.clientY };
    majCiblesProximite();
  };
  window.addEventListener("pointermove", suivre, { passive: true });
  window.addEventListener("pointerdown", suivre, { passive: true });

  // Les guirlandes défilent avec la page : si le pointeur ne bouge pas, la
  // proximité est recalculée pendant le défilement pour que la lumière suive.
  let frameDefilement = 0;
  window.addEventListener("scroll", () => {
    if (!GUIRLANDE.pointeur || frameDefilement) return;
    frameDefilement = requestAnimationFrame(() => {
      frameDefilement = 0;
      if (GUIRLANDE.pointeur) majCiblesProximite();
    });
  }, { passive: true });

  const oublier = () => {
    GUIRLANDE.pointeur = null;
    majCiblesProximite();
  };
  // Au doigt, le navigateur émet pointerleave juste après pointerup : on
  // laisse l'extinction différée (650 ms) faire son effet au lieu d'éteindre
  // aussitôt. Seul le pointeur qui survole vraiment (souris, stylet) éteint
  // en quittant la page.
  const quitter = (evenement) => {
    if (evenement.pointerType === "touch") return;
    oublier();
  };
  document.documentElement.addEventListener("pointerleave", quitter, { passive: true });
  window.addEventListener("blur", oublier);
  document.addEventListener("visibilitychange", () => { if (document.hidden) oublier(); });

  // Au doigt, la lumière suit le contact puis s'éteint après le relâchement.
  const relacher = (evenement) => {
    if (evenement.pointerType === "mouse") return;
    clearTimeout(GUIRLANDE.minuterieTactile);
    GUIRLANDE.minuterieTactile = window.setTimeout(oublier, 650);
  };
  window.addEventListener("pointerup", relacher, { passive: true });
  window.addEventListener("pointercancel", relacher, { passive: true });

  let minuterieRedim = 0;
  window.addEventListener("resize", () => {
    clearTimeout(minuterieRedim);
    minuterieRedim = window.setTimeout(() => {
      GUIRLANDE.rayon = rayon();
      if (GUIRLANDE.fete) dessinerGuirlande(GUIRLANDE.fete, false);
    }, 180);
  }, { passive: true });
}

function applyProfile() {
  const profile = (state.status && state.status.profile) || {};
  const look = (state.status && state.status.appearance) || {};
  const name = profile.name || CONFIG.displayName || "Auguste";
  const slogan = profile.slogan || CONFIG.bio || "Je crée, je teste, je recommence.";
  const location = profile.location || CONFIG.location || "France";
  const username = CONFIG.githubUsername || "BEGY02300";
  // Texte du bouton plein : sombre sur un accent clair, clair sur un accent
  // sombre (un accent noir reste lisible).
  const encreAccent = (couleur) => {
    const canaux = [1, 3, 5].map((i) => parseInt(couleur.slice(i, i + 2), 16) / 255);
    const lin = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const luminance = 0.2126 * lin(canaux[0]) + 0.7152 * lin(canaux[1]) + 0.0722 * lin(canaux[2]);
    return luminance > 0.35 ? "#031016" : "#f5f8fa";
  };

  const nameEl = $("name");
  if (nameEl) {
    nameEl.textContent = name;
    const fete = look.fete && typeof look.fete === "object" ? look.fete : null;
    if (fete && fete.emoji) {
      const ornement = document.createElement("span");
      ornement.className = "hero-fete-emoji";
      ornement.setAttribute("aria-hidden", "true");
      ornement.textContent = " " + fete.emoji;
      nameEl.append(ornement);
    }
  }
  const alias = $("alias");
  if (alias) alias.textContent = username;
  const bio = $("bio");
  // La phrase du hero suit le slogan saisi dans l'admin (Profil) ; les valeurs
  // de profile.js ne servent que de repli quand l'admin n'a rien mis.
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

  // Thème saisonnier (WRC, WEC, F1, MotoGP, GT3, DTM) : son accent prime sur
  // l'accent de base et une pastille annonce la saison en cours.
  const saison = look.saison && typeof look.saison === "object" ? look.saison : null;
  const accentEffectif = /^#[0-9a-f]{6}$/i.test(look.accentEffectif || "") ? look.accentEffectif : look.accent;
  if (accentEffectif && /^#[0-9a-f]{6}$/i.test(accentEffectif)) {
    document.documentElement.style.setProperty("--accent-raw", accentEffectif);
    document.documentElement.style.setProperty("--accent-ink", encreAccent(accentEffectif));
  }
  if (saison && saison.id) {
    document.documentElement.setAttribute("data-saison", String(saison.id));
  } else {
    document.documentElement.removeAttribute("data-saison");
  }

  // Fêtes spéciales (Noël, Halloween, anniversaire) : priorité sur la saison,
  // pastille dédiée et emoji sur le nom (déjà ajouté plus haut).
  const fete = look.fete && typeof look.fete === "object" ? look.fete : null;
  if (fete && fete.id) document.documentElement.setAttribute("data-fete", String(fete.id));
  else document.documentElement.removeAttribute("data-fete");
  const puceFete = $("hero-fete");
  if (puceFete) {
    puceFete.textContent = fete && fete.id ? fete.emoji + " " + fete.message : "";
    puceFete.hidden = !(fete && fete.id);
  }
  dessinerGuirlande(fete && fete.id ? fete.id : "");
  let storedTheme = null;
  try { storedTheme = localStorage.getItem("begy-theme"); } catch { /* stockage indisponible */ }
  if (look.theme && !storedTheme) {
    document.documentElement.setAttribute("data-theme", look.theme === "light" ? "light" : "dark");
  }
  syncThemeButton();
  // Prévient la scène 3D que l'accent ou le thème vient de changer.
  window.dispatchEvent(new CustomEvent("begy:look"));
  // Métadonnées de partage réglées dans le dashboard.
  appliquerSeo(state.status && state.status.seo);
  // Les URL de partage du HTML statique visent la production : on les ramène
  // sur le site réellement ouvert (preview compris).
  appliquerOriginePartage();
  // L'icône de l'onglet suit l'accent (sauf icône personnalisée réglée dans l'admin).
  if (!(state.status && state.status.seo && state.status.seo.favicon)) {
    const accent = (accentEffectif && /^#[0-9a-f]{6}$/i.test(accentEffectif))
      ? accentEffectif
      : getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
    appliquerFaviconAccent(accent);
  }
}

/* Applique les métadonnées de partage réglées dans le dashboard (titre,
   description, alt, canonical, icône et image OpenGraph). Les valeurs vides
   laissent le HTML statique tel quel. */
function appliquerSeo(seo) {
  if (!seo) return;
  const meta = (selecteur, valeur) => {
    if (!valeur) return;
    const el = document.head.querySelector(selecteur);
    if (el) el.setAttribute("content", valeur);
  };
  if (seo.title) document.title = seo.title;
  meta('meta[name="description"]', seo.description);
  meta('meta[property="og:title"]', seo.title);
  meta('meta[property="og:description"]', seo.description);
  meta('meta[property="og:image"]', seo.og);
  meta('meta[property="og:image:alt"]', seo.alt);
  meta('meta[name="twitter:title"]', seo.title);
  meta('meta[name="twitter:description"]', seo.description);
  meta('meta[name="twitter:image"]', seo.og);
  meta('meta[name="twitter:image:alt"]', seo.alt);
  if (seo.canonical) {
    const lien = document.head.querySelector('link[rel="canonical"]');
    if (lien) lien.setAttribute("href", seo.canonical);
  }
  if (seo.favicon) {
    const icone = document.head.querySelector('link[rel="icon"]');
    if (icone) {
      icone.setAttribute("href", seo.favicon);
      icone.setAttribute("type", seo.favicon.endsWith(".svg") ? "image/svg+xml" : "image/png");
    }
  }
}

/* Icône du site dessinée avec la couleur d'accent courante (SVG en data URI) :
   quand l'accent change, l'onglet change aussi, sans fichier à régénérer. */
function appliquerFaviconAccent(accent) {
  const icone = document.head.querySelector('link[rel="icon"]');
  if (!icone || !/^#[0-9a-f]{6}$/i.test(accent || "")) return;
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
    + '<rect width="64" height="64" rx="16" fill="#050b14"/>'
    + '<path d="M17 50 32 14l15 36" fill="none" stroke="' + accent + '" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<path d="M25 37h14" stroke="' + accent + '" stroke-width="5" stroke-linecap="round"/></svg>';
  icone.setAttribute("type", "image/svg+xml");
  icone.setAttribute("href", "data:image/svg+xml," + encodeURIComponent(svg));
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
  window.dispatchEvent(new CustomEvent("begy:look"));
});

/* -------------------------------------------------------------------------
   Mode léger : la scène 3D et les reliefs se coupent seuls sur un appareil
   modeste, ou quand le visiteur a déjà exprimé ce choix. Le réglage système
   « mouvement réduit » reste prioritaire, sans bouton à cliquer.
   ------------------------------------------------------------------------- */

function initMotionPreference() {
  // Le mode « léger » (scène et reliefs masqués) est réservé à un choix
  // explicite d'économie de données. Un appareil modeste n'est plus privé de
  // 3D : il reçoit une scène allégée via data-qualite="reduite". Le réglage
  // « mouvement réduit » reste géré par reduceMotion (image fixe, pas de boucle).
  const economie = Boolean(navigator.connection && navigator.connection.saveData);
  const memoire = Number(navigator.deviceMemory) || 8;
  const coeurs = Number(navigator.hardwareConcurrency) || 8;
  // Safari/Firefox ne donnent ni deviceMemory ni hardwareConcurrency fiables :
  // un petit écran tactile est aussi traité comme modeste (scène allégée).
  const tactilePetitEcran = window.matchMedia("(pointer: coarse)").matches && window.innerWidth <= 1024;
  const modeste = memoire <= 4 || coeurs <= 4 || tactilePetitEcran;
  document.documentElement.dataset.motion = "full";
  document.documentElement.dataset.qualite = modeste || economie ? "reduite" : "haute";
}

/* -------------------------------------------------------------------------
   Relief 3D : inclinaison douce des cartes et badges sous le pointeur.
   Délégation d'événements : les cartes recréées (filtres, recherche) sont
   inclinées sans avoir à réattacher quoi que ce soit. Souris fine seulement.
   ------------------------------------------------------------------------- */

/* Champ de pointeur réutilisable : pour chaque élément du sélecteur, on
   connaît sa position (mise en cache) et on calcule la distance au pointeur.
   L'intensité décroît avec la distance, donc les effets commencent quand on
   s'approche et grandissent en douceur au lieu de démarrer d'un coup au
   survol. Un seul calcul par image, rectangles remesurés après défilement,
   redimensionnement ou re-rendu. */
function champPointeur(selecteur, rayon, appliquer, reinitialiser, unique = false) {
  const pointeurFin = window.matchMedia("(hover: hover) and (pointer: fine)");
  let elements = [];
  let rects = new Map();
  let frame = 0;
  let dernier = null;
  let mesureDirty = true;
  let remesure = 0;

  const autorise = () => pointeurFin.matches && !motionLite();

  function mesurer() {
    elements = [...document.querySelectorAll(selecteur)];
    rects = new Map();
    for (const element of elements) rects.set(element, element.getBoundingClientRect());
    mesureDirty = false;
  }

  function boucle() {
    frame = 0;
    if (!dernier) return;
    if (mesureDirty) mesurer();
    const x = dernier.clientX;
    const y = dernier.clientY;
    // `unique` : un seul élément (le plus proche) réagit à la fois - deux
    // boutons voisins ne peuvent donc pas se chevaucher en se déplaçant.
    let meilleur = null;
    let meilleurRect = null;
    let meilleureForce = 0;
    let meilleureDistance = Infinity;
    for (const element of elements) {
      const rect = rects.get(element);
      if (!rect || !rect.width || !rect.height) { reinitialiser(element); continue; }
      const dx = Math.max(rect.left - x, 0, x - rect.right);
      const dy = Math.max(rect.top - y, 0, y - rect.bottom);
      const distance = Math.hypot(dx, dy);
      const force = Math.max(0, 1 - distance / rayon);
      if (force <= 0.015) { reinitialiser(element); continue; }
      if (unique) {
        if (distance < meilleureDistance) {
          meilleur = element;
          meilleurRect = rect;
          meilleureForce = force;
          meilleureDistance = distance;
        }
      } else {
        appliquer(element, rect, x, y, force);
      }
    }
    if (!unique) return;
    for (const element of elements) {
      if (element !== meilleur) reinitialiser(element);
    }
    // Courbe douce : effet faible de loin, franchement plus fort en approchant.
    if (meilleur) appliquer(meilleur, meilleurRect, x, y, Math.pow(meilleureForce, 1.4));
  }

  function relacher() {
    dernier = null;
    for (const element of elements) reinitialiser(element);
  }

  document.addEventListener("pointermove", (evenement) => {
    if (!autorise()) return;
    dernier = evenement;
    if (!frame) frame = requestAnimationFrame(boucle);
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", relacher, { passive: true });
  window.addEventListener("blur", relacher);
  window.addEventListener("scroll", () => { mesureDirty = true; }, { passive: true });
  window.addEventListener("resize", () => { mesureDirty = true; }, { passive: true });
  new MutationObserver(() => {
    clearTimeout(remesure);
    remesure = setTimeout(() => { mesureDirty = true; }, 180);
  }).observe(document.body, { childList: true, subtree: true });
}

function initTilt() {
  champPointeur("[data-tilt]", 190, (element, rect, x, y, force) => {
    const px = Math.min(1, Math.max(0, (x - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (y - rect.top) / rect.height));
    const max = Math.min(14, Math.max(2, Number(element.dataset.tiltMax) || 8)) * force;
    element.style.setProperty("--rx", ((0.5 - py) * max * 2).toFixed(2) + "deg");
    element.style.setProperty("--ry", ((px - 0.5) * max * 2).toFixed(2) + "deg");
    element.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
    element.style.setProperty("--my", (py * 100).toFixed(1) + "%");
    element.style.setProperty("--lift", (-2 * force).toFixed(1) + "px");
    // Halo extérieur : il se déplace du côté du pointeur et s'intensifie à
    // mesure qu'il s'approche (aucun halo peint à l'intérieur de la carte).
    const dedans = x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    element.style.setProperty("--halo-x", ((x - (rect.left + rect.width / 2)) * 0.07 * force).toFixed(1) + "px");
    element.style.setProperty("--halo-y", ((y - (rect.top + rect.height / 2)) * 0.07 * force).toFixed(1) + "px");
    // Sur le bord ou à côté, le halo reste discret : plein seulement à l'intérieur.
    element.style.setProperty("--halo", (force * (dedans ? 1 : 0.38)).toFixed(3));
    element.classList.add("is-tilting");
  }, (element) => {
    if (!element.style.getPropertyValue("--rx") && !element.classList.contains("is-tilting")) return;
    element.classList.remove("is-tilting");
    element.style.removeProperty("--rx");
    element.style.removeProperty("--ry");
    element.style.removeProperty("--mx");
    element.style.removeProperty("--my");
    element.style.removeProperty("--lift");
    element.style.removeProperty("--halo-x");
    element.style.removeProperty("--halo-y");
    element.style.removeProperty("--halo");
  });
}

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

/* Parallaxe des cartes d'atelier : l'image glisse doucement dans son cadre
   pendant la descente. Coupé si mouvement réduit ou mode léger. Les cartes
   étant recréées à chaque rendu, on interroge le DOM à chaque passe. */
function initExperimentsParallax() {
  let pending = false;
  const update = () => {
    pending = false;
    const coupe = motionLite();
    const vh = window.innerHeight || 1;
    for (const carte of document.querySelectorAll(".experiment-card")) {
      if (coupe) {
        carte.style.setProperty("--par", "0px");
        continue;
      }
      const rect = carte.getBoundingClientRect();
      if (rect.bottom < -80 || rect.top > vh + 80) continue;
      const p = (rect.top + rect.height / 2 - vh / 2) / (vh / 2 + rect.height / 2);
      carte.style.setProperty("--par", (-Math.max(-1, Math.min(1, p)) * 9).toFixed(1) + "px");
    }
  };
  const schedule = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(update);
  };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  window.addEventListener("begy:motion", schedule);
  reduceMotion.addEventListener?.("change", schedule);
  schedule();
}

/* Révélation au défilement : mécanisme unique CSS + IntersectionObserver.
   Les blocs créés après le premier rendu (cartes, colonnes, liens de classes)
   portent data-reveal et sont observés ici, sans dépendre de GSAP. */
let observerRevelations = null;
function revelerNouveaux(racine = document) {
  const cibles = [...racine.querySelectorAll("[data-reveal]:not(.is-in)")];
  if (!cibles.length) return;
  if (!("IntersectionObserver" in window)) {
    cibles.forEach((element) => element.classList.add("is-in"));
    return;
  }
  if (!observerRevelations) {
    observerRevelations = new IntersectionObserver((entrees) => {
      for (const entree of entrees) {
        if (!entree.isIntersecting) continue;
        entree.target.classList.add("is-in");
        observerRevelations.unobserve(entree.target);
      }
    }, { rootMargin: "0px 0px -10% 0px", threshold: 0.08 });
  }
  cibles.forEach((element) => observerRevelations.observe(element));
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
  const decodeTitles = initTitleDecode();
  if (!("IntersectionObserver" in window)) {
    reveal.forEach((el) => el.classList.add("is-in"));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-in");
        decodeTitles(entry.target);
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

/* -------------------------------------------------------------------------
   Immersion (18/12/2026) : curseur d'accent, boutons aimantés, décodage des
   titres. Trois effets légers, coupés en mouvement réduit et en mode léger
   (même garde que la scène 3D), sans impact sur le HTML ni la CSP.
   ------------------------------------------------------------------------- */

function initTitleDecode() {
  const alphabet = "01<>[]{}/\\#%&*+=?ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  function decode(node) {
    const texte = node.data;
    if (!texte.trim()) return;
    const etapes = 24;
    let etape = 0;
    function tic() {
      etape += 1;
      const fixe = Math.floor((etape / etapes) * texte.length);
      let sortie = "";
      for (let i = 0; i < texte.length; i += 1) {
        const caractere = texte[i];
        if (i < fixe || caractere === " ") sortie += caractere;
        else sortie += alphabet[(Math.random() * alphabet.length) | 0];
      }
      node.data = sortie;
      if (etape < etapes) requestAnimationFrame(tic);
      else node.data = texte;
    }
    requestAnimationFrame(tic);
  }
  // Rendue par initScrollUi à l'apparition d'un bloc [data-reveal].
  return function (element) {
    if (motionLite()) return;
    element.querySelectorAll("h2.section-title").forEach((titre) => {
      if (titre.dataset.decode) return;
      titre.dataset.decode = "1";
      titre.childNodes.forEach((noeud) => {
        if (noeud.nodeType === Node.TEXT_NODE) decode(noeud);
      });
    });
  };
}

function initEasterEggs() {
  try {
    console.log(
      "%cBEGY02300 %catelier web, outils et 3D\n%c↑ ↑ ↓ ↓ ← → ← → B A pour le mode atelier.",
      "color:#22d3ee;font-weight:700",
      "color:#8ea6b4",
      "color:#556773;font-family:monospace"
    );
  } catch { /* console indisponible */ }
  const toast = document.createElement("p");
  toast.className = "easter-toast";
  toast.setAttribute("role", "status");
  toast.hidden = true;
  document.body.appendChild(toast);
  const sequence = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
  let index = 0;
  let minuteur = 0;
  document.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const touche = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (touche === sequence[index]) {
      index += 1;
      if (index < sequence.length) return;
      index = 0;
      document.documentElement.classList.add("is-atelier");
      toast.textContent = "Mode atelier : surrégime pendant quelques secondes.";
      toast.hidden = false;
      clearTimeout(minuteur);
      minuteur = setTimeout(() => {
        document.documentElement.classList.remove("is-atelier");
        toast.hidden = true;
      }, 6000);
    } else {
      index = touche === sequence[0] ? 1 : 0;
    }
  });
}

/* Boutons magnétiques : le bouton se décale vers le pointeur, progressivement
   dès qu'il s'approche (champ délégué, donc les boutons créés après le
   chargement en profitent aussi). */
function initDecor3D() {
  /* Décor 3D procédural (navbar, frise, contact, hero) : module chargé à la demande,
     jamais avant le contenu. Chaque zone démarre quand elle approche de l'écran. */
  const cristal = $("nav-cristal");
  if (cristal) {
    const lancer = () => import("./decor3d.js").then((module) => {
      if (module.initNavCristal(cristal)) cristal.closest(".brand")?.classList.add("cristal-3d");
    }).catch(() => { /* WebGL indisponible : le CSS reste */ });
    if ("requestIdleCallback" in window) requestIdleCallback(lancer, { timeout: 2500 });
    else setTimeout(lancer, 1200);
  }
  for (const [id, fabrique] of [
    ["frise-3d", "initFrise"],
    ["contact-divider-3d", "initContactDivider3D"],
    ["contact-3d", "initContact3D"],
    ["hero-canvas", "initHero3D"]
  ]) {
    const canvas = $(id);
    if (!canvas) continue;
    const demarrer = () => import("./decor3d.js").then((module) => {
      const scene = module[fabrique]?.(canvas);
      if (scene && id === "contact-divider-3d") canvas.closest(".contact-divider")?.classList.add("has-3d");
    }).catch(() => {});
    if ("IntersectionObserver" in window) {
      const observateur = new IntersectionObserver(([entree]) => {
        if (!entree.isIntersecting) return;
        observateur.disconnect();
        demarrer();
      }, { rootMargin: "300px" });
      observateur.observe(canvas);
    } else {
      demarrer();
    }
  }
}

function initDiviseurContact() {  const divider = document.querySelector(".contact-divider");
  if (!divider) return;
  const section = divider.closest(".section") || divider.parentElement;
  let frame = 0;
  const maj = () => {
    frame = 0;
    const rect = section.getBoundingClientRect();
    const vh = window.innerHeight || 1;
    // 0 quand la section pointe sous l'écran, 1 quand elle est en haut :
    // l'orbe avance le long du trait à mesure qu'on la regarde.
    const p = Math.max(0, Math.min(1, 1 - rect.top / vh));
    divider.style.setProperty("--p", p.toFixed(3));
    divider.dataset.p = p.toFixed(3);
  };
  const planifier = () => { if (!frame) frame = requestAnimationFrame(maj); };
  window.addEventListener("scroll", planifier, { passive: true });
  window.addEventListener("resize", planifier, { passive: true });
  window.addEventListener("pointermove", (evenement) => {
    divider.style.setProperty("--mx", ((evenement.clientX / (window.innerWidth || 1)) - 0.5).toFixed(3));
    divider.style.setProperty("--my", ((evenement.clientY / (window.innerHeight || 1)) - 0.5).toFixed(3));
  }, { passive: true });
  maj();
}

function initMagnetic() {  const forceMax = 4;
  champPointeur(
    // Les boutons d'en-tête (thème, menu) restent strictement immobiles.
    ".hero-actions .btn, .contact-actions .btn, .about-card .btn, .detail-btn, .experiment-action, .showcase-filter, .dialog-close",
    120,
    (element, rect, x, y, force) => {
      let dx = (x - (rect.left + rect.width / 2)) * 0.1 * force;
      const dy = (y - (rect.top + rect.height / 2)) * 0.1 * force;
      // Répulsion : jamais à moins de 8 px d'un bouton voisin de la même ligne.
      const marge = 8;
      if (element.parentElement) {
        for (const frere of element.parentElement.children) {
          if (frere === element || typeof frere.getBoundingClientRect !== "function") continue;
          const r = frere.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          const memeLigne = Math.abs((r.top + r.height / 2) - (rect.top + rect.height / 2)) < (rect.height + r.height) / 2;
          if (!memeLigne) continue;
          if (dx > 0 && r.left >= rect.right) dx = Math.min(dx, Math.max(0, r.left - rect.right - marge));
          else if (dx < 0 && r.right <= rect.left) dx = Math.max(dx, -Math.max(0, rect.left - r.right - marge));
        }
      }
      const borne = (v) => Math.max(-forceMax, Math.min(forceMax, v)).toFixed(1);
      element.style.transform = `translate(${borne(dx)}px, ${borne(dy)}px)`;
    },
    (element) => { element.style.transform = ""; },
  );
}

function initHeroDepth() {
  const hero = document.querySelector(".hero");
  if (!hero) return;
  let pending = false;
  const update = () => {
    pending = false;
    const coupe = motionLite();
    const vh = window.innerHeight || 1;
    const p = coupe ? 0 : Math.max(0, Math.min(1, window.scrollY / vh));
    hero.style.setProperty("--hero-p", p.toFixed(3));
  };
  const schedule = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(update);
  };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  window.addEventListener("begy:motion", schedule);
  reduceMotion.addEventListener?.("change", schedule);
  schedule();
}

/* Révélation mot à mot des paragraphes marqués [data-split] : chaque mot est
   enveloppé dans un span (le texte lisible ne change pas), l'animation CSS
   part quand le bloc [data-reveal] parent reçoit .is-in. Pas de découpage en
   mouvement réduit : le texte reste d'un seul tenant. */
function initTextSplit() {
  for (const element of document.querySelectorAll("[data-split]")) {
    const mots = element.textContent.trim().split(/\s+/);
    if (mots.length < 2) continue;
    element.textContent = "";
    element.classList.add("is-split");
    mots.forEach((mot, index) => {
      const span = document.createElement("span");
      span.className = "split-word";
      span.style.setProperty("--i", String(Math.min(index, 32)));
      span.textContent = mot;
      element.append(span);
      if (index < mots.length - 1) element.append(document.createTextNode(" "));
    });
  }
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

function projectCoverArt(project) {
  // Couverture générée : chaque projet a une teinte et une trame stables,
  // dans la palette cyan du site. Aucune requête, aucun cadre vide.
  let hash = 0;
  for (const char of String(project.title)) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  const hue = 168 + (hash % 54);
  const angle = hash % 40;
  return h("div", {
    class: "project-cover-art",
    "aria-hidden": "true",
    style: `--cover-h:${hue};--cover-angle:${angle}deg`,
  },
    h("span", { class: "cover-art-grid" }),
    h("span", { class: "cover-art-mono", text: monogram(project.title) }),
    h("span", { class: "cover-art-type", text: TYPE_LABELS[project.type] })
  );
}

function projectCard(project, index) {
  const draft = isPreview && project.hidden;
  const card = h("article", {
    class: "project-card" + (draft ? " is-draft" : ""),
    dataset: { projectId: project.id },
    "data-pinned": String(project.pinned),
    "data-draft": draft ? "true" : null,
    "data-tilt": "",
    "data-tilt-max": "7",
    "data-reveal": "",
    style: `--k:${index}`,
  });
  const cover = h("div", { class: "project-cover-wrap" });
  if (project.coverUrl) {
    const github = /opengraph\.githubassets\.com/i.test(project.coverUrl);
    if (github) {
      // Adresse affichée : celle du dépôt du projet, pas toujours le profil.
      let depot = String(project.sourceRepo || "");
      if (!depot && project.links && project.links.github) {
        try { depot = new URL(project.links.github).pathname.replace(/^\/+|\/+$/g, ""); } catch { depot = ""; }
      }
      cover.classList.add("is-github-preview");
      cover.append(h("div", { class: "cover-chrome", "aria-hidden": "true" },
        h("span", { class: "cover-dot" }),
        h("span", { class: "cover-dot" }),
        h("span", { class: "cover-dot" }),
        h("span", { class: "cover-url", text: "github.com/" + (depot || "BEGY02300") })
      ));
    }
    const img = h("img", {
      class: "project-cover" + (github ? " is-github" : "") + " is-loading", src: project.coverUrl,
      alt: "Aperçu du projet " + project.title,
      loading: "lazy", decoding: "async", fetchpriority: "low",
    });
    // Passation sans coupure : l'aperçu apparaît en fondu au-dessus du fond de
    // la carte au lieu de remplacer d'un coup le cadre vide.
    const montrer = () => {
      img.classList.remove("is-loading");
      img.classList.add("is-loaded");
      // Aperçu GitHub : on épouse le ratio réel de l'image pour ne jamais
      // laisser de bande sombre sur le côté (surtout en thème clair).
      if (github && img.naturalWidth && img.naturalHeight) {
        cover.style.aspectRatio = "auto";
        img.style.aspectRatio = img.naturalWidth + " / " + img.naturalHeight;
        img.style.flex = "none";
        img.style.height = "auto";
      }
    };
    if (img.complete && img.naturalWidth) montrer();
    else img.addEventListener("load", montrer, { once: true });
    img.addEventListener("error", () => {
      img.remove();
      cover.querySelector(".cover-chrome")?.remove();
      cover.prepend(projectCoverArt(project));
    }, { once: true });
    cover.append(img);
  } else {
    cover.append(projectCoverArt(project));
  }
  if (project.pinned) cover.append(h("span", { class: "cover-flag", text: "À la une" }));

  const body = h("div", { class: "project-body" });
  body.append(h("div", { class: "project-badges" },
    h("span", { class: "badge badge-accent", text: TYPE_LABELS[project.type] }),
    project.status !== "en-cours" ? h("span", { class: "badge", text: STATUS_LABELS[project.status] }) : null,
    isPreview && project.hidden ? draftBadge() : null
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

function agrandirImage(src, alt, legende, declencheur) {
  const lightbox = $("lightbox");
  const img = $("lightbox-img");
  const caption = $("lightbox-caption");
  if (!lightbox || !img || !src) return;
  lastLightboxTrigger = declencheur || null;
  img.src = src;
  img.alt = alt || "";
  if (caption) caption.textContent = legende || "";
  openDialog(lightbox);
}

// Image de fiche projet affichée en entier (object-fit: contain) et cliquable
// pour l'agrandir dans la visionneuse, au clavier comme à la souris.
function imageAgrandissable(src, alt, legende, classe) {
  const img = h("img", {
    class: classe || null, src, alt, loading: "lazy", decoding: "async",
    tabindex: "0", role: "button", "aria-label": "Agrandir : " + alt,
  });
  const ouvrir = () => agrandirImage(src, alt, legende, img);
  img.addEventListener("click", ouvrir);
  img.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      ouvrir();
    }
  });
  return img;
}

function openProject(project, trigger) {
  const dialog = $("showcase-detail");
  const body = $("detail-body");
  if (!dialog || !body) return;
  lastDetailTrigger = trigger || null;
  body.textContent = "";
  body.append(h("div", { class: "project-badges" },
    h("span", { class: "badge badge-accent", text: TYPE_LABELS[project.type] }),
    project.status !== "en-cours" ? h("span", { class: "badge", text: STATUS_LABELS[project.status] }) : null,
    isPreview && project.hidden ? draftBadge() : null
  ));
  body.append(h("h3", { class: "detail-title", id: "detail-title", text: project.title }));
  if (project.coverUrl) {
    body.append(imageAgrandissable(project.coverUrl, "Aperçu du projet " + project.title, project.title, "detail-cover"));
  }
  if (project.summary) body.append(h("p", { class: "detail-summary", text: project.summary }));
  // Beaucoup de projets n'ont qu'un résumé côté API : la description vaut alors
  // le même texte, et l'afficher deux fois serait un doublon visible.
  const text = (project.description || "").trim();
  if (text && text !== (project.summary || "").trim()) {
    text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
      .forEach((paragraph) => body.append(h("p", { class: "detail-text", text: paragraph })));
  }
  if (project.images.length) {
    body.append(h("div", { class: "detail-gallery" },
      project.images.map((src, index) => imageAgrandissable(src, "Image " + (index + 1) + " du projet " + project.title, project.title, null))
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

function mouvementAutorise() {
  return !motionLite();
}

function annulerFermeture(dialog) {
  if (!dialog || !dialog._fermeture) return;
  clearTimeout(dialog._fermeture.minuteur);
  if (dialog._fermeture.surFin) dialog.removeEventListener("animationend", dialog._fermeture.surFin);
  dialog._fermeture.animation?.cancel();
  dialog._fermeture = null;
  dialog.classList.remove("is-closing");
  delete dialog.dataset.closing;
}

/* Ouverture « feuille macOS » : le panneau descend du haut de l'écran avec
   un léger rebond avant de se poser. Mouvement réduit ou mode léger :
   ouverture immédiate, sans animation. */
function animerEntree(dialog) {
  if (!mouvementAutorise() || typeof dialog.animate !== "function") return;
  const rect = dialog.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const depart = -(rect.top + rect.height + 48);
  for (const animation of dialog.getAnimations()) animation.cancel();
  // Descente lisible depuis le haut (~320 ms), léger dépassement puis rebond.
  const animation = dialog.animate([
    { opacity: 0, transform: `translateY(${depart}px) scale(0.92)`, filter: "blur(8px)", easing: "cubic-bezier(0.4, 0, 0.6, 1)" },
    { opacity: 1, transform: "translateY(10px) scale(1.008)", filter: "blur(0)", offset: 0.62, easing: "ease-out" },
    { opacity: 1, transform: "translateY(-4px) scale(0.999)", filter: "blur(0)", offset: 0.82, easing: "ease-in-out" },
    { opacity: 1, transform: "translateY(0) scale(1)", filter: "blur(0)" },
  ], { duration: 520 });
  dialog.classList.add("is-opening");
  const nettoyer = () => dialog.classList.remove("is-opening");
  animation.finished.then(nettoyer).catch(nettoyer);
}

function animerSortie(dialog) {
  if (!mouvementAutorise() || typeof dialog.animate !== "function") return null;
  const rect = dialog.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const sortie = -(rect.top + rect.height + 48);
  for (const animation of dialog.getAnimations()) animation.cancel();
  // Remontée : petit temps d'arrêt, puis la feuille repart vers le haut.
  return dialog.animate([
    { opacity: 1, transform: "translateY(0) scale(1)", filter: "blur(0)", easing: "ease-in-out" },
    { opacity: 1, transform: "translateY(-8px) scale(1.004)", filter: "blur(0)", offset: 0.22, easing: "cubic-bezier(0.45, 0, 0.9, 0.62)" },
    { opacity: 0, transform: `translateY(${sortie}px) scale(0.94)`, filter: "blur(8px)" },
  ], { duration: 300 });
}

function openDialog(dialog) {
  if (!dialog) return;
  // Une réouverture pendant l'animation de sortie annule la fermeture.
  annulerFermeture(dialog);
  document.body.classList.add("dialog-open");
  if (typeof dialog.showModal === "function") {
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.setAttribute("open", "");
  }
  if (dialog.id === "showcase-detail") animerEntree(dialog);
}

function closeDialog(dialog) {
  if (!dialog || !dialog.open) return;

  const finaliser = () => {
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
    dialog.classList.remove("is-opening");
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
  };

  // Mouvement réduit ou mode léger : fermeture immédiate, sans animation.
  if (!mouvementAutorise() || dialog.dataset.closing) {
    if (dialog.dataset.closing) return;
    finaliser();
    return;
  }

  dialog.dataset.closing = "1";
  let fini = false;
  const terminer = () => {
    if (fini) return;
    fini = true;
    annulerFermeture(dialog);
    finaliser();
  };

  // Le détail projet remonte en feuille (animation inverse de l'entrée).
  if (dialog.id === "showcase-detail") {
    const animation = animerSortie(dialog);
    if (animation) {
      dialog._fermeture = { animation, minuteur: setTimeout(terminer, 420) };
      animation.finished.then(terminer).catch(() => {});
      return;
    }
  }

  dialog.classList.add("is-closing");
  const surFin = (evenement) => {
    if (evenement.target === dialog) terminer();
  };
  dialog._fermeture = { surFin, minuteur: setTimeout(terminer, 260) };
  dialog.addEventListener("animationend", surFin);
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
  const shell = grid.parentElement;
  clearNotice(shell);
  grid.textContent = "";
  if (state.errors.skills) {
    // Une erreur reste visible : la section n'est pas masquée en douce.
    section.hidden = false;
    showNotice(shell, "Compétences en direct indisponibles.", reload, grid);
    grid.append(h("p", { class: "skills-empty", text: "Impossible de charger les compétences pour le moment." }));
    return;
  }
  const categories = state.skills.filter((category) => category.skills.length > 0);
  section.hidden = categories.length === 0;
  if (!categories.length) return;
  for (const category of categories) {
    const hasDraft = isPreview && category.skills.some((skill) => skill.hidden);
    grid.append(h("div", {
      class: "competence-col" + (hasDraft ? " has-draft" : ""),
      "data-tilt": "",
      "data-tilt-max": "5",
      "data-reveal": "",
    },
      h("h3", { text: category.name }),
      h("ul", { class: "competence-list" },
        category.skills.map((skill) => h("li", {
          class: skill.hidden ? "is-draft" : null,
          "data-draft": skill.hidden ? "true" : null,
        },
          h("span", { class: "competence-label", text: skill.label }),
          skill.hidden ? draftBadge() : null,
          skill.detail ? h("span", { class: "competence-detail", text: skill.detail }) : null
        ))
      )
    ));
  }
}

/* -------------------------------------------------------------------------
   Expérimentations
   ------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------
   Expérimentations
   ------------------------------------------------------------------------- */

function experimentPlaceholder(format) {
  return h("div", { class: "experiment-placeholder", "aria-hidden": "true" },
    h("span", { class: "experiment-format-big", text: "." + format }),
    h("span", { class: "experiment-placeholder-label", text: "Modèle 3D" })
  );
}

function openExperimentPreview(item, trigger) {
  const lightbox = $("lightbox");
  const img = $("lightbox-img");
  const caption = $("lightbox-caption");
  if (!lightbox || !img || !item.posterUrl) return;
  lastLightboxTrigger = trigger;
  img.src = previewUrl(item.posterUrl);
  img.alt = "Aperçu de " + item.title;
  if (caption) caption.textContent = [item.title, item.summary].filter(Boolean).join(" — ");
  openDialog(lightbox);
}

function experimentCard(item) {
  const draft = isPreview && item.hidden;
  const card = h("article", {
    class: "experiment-card" + (draft ? " is-draft" : "") + (item.mobileVisible === false ? " is-mobile-hidden" : ""),
    dataset: { experimentId: item.id },
    "data-draft": draft ? "true" : null,
    "data-tilt": "",
    "data-tilt-max": "4",
    "data-reveal": "",
  });
  const media = h("div", { class: "experiment-media" });
  if (item.posterUrl) {
    const openButton = h("button", {
      type: "button", class: "experiment-media-btn",
      "aria-label": "Agrandir l’aperçu : " + item.title,
      "aria-haspopup": "dialog", "aria-controls": "lightbox",
    },
      h("img", {
        src: previewUrl(item.posterUrl), alt: "",
        loading: "lazy", decoding: "async", width: "480", height: "360",
      })
    );
    openButton.addEventListener("click", () => openExperimentPreview(item, openButton));
    media.append(openButton);
  } else {
    media.append(experimentPlaceholder(item.format));
  }
  if (draft) media.append(draftBadge());
  media.append(h("span", { class: "experiment-format-tag", text: item.format.toUpperCase(), "aria-hidden": "true" }));

  const body = h("div", { class: "experiment-body" });
  body.append(h("h3", { class: "experiment-title", text: item.title }));
  if (item.summary) body.append(h("p", { class: "experiment-summary", text: item.summary }));
  if (item.tags.length) {
    body.append(h("ul", { class: "experiment-tags", "aria-label": "Tags" },
      item.tags.map((tag) => h("li", { text: tag }))
    ));
  }
  const credit = [item.author, item.license].filter(Boolean).join(" · ");
  const foot = h("div", { class: "experiment-foot" });
  foot.append(h("p", {
    class: "experiment-credit" + (credit ? "" : " is-empty"),
    text: credit ? "Crédit : " + credit : "Crédit non renseigné",
  }));
  const actions = h("div", { class: "experiment-actions" });
  if (item.posterUrl) {
    const zoom = h("button", { type: "button", class: "experiment-action", text: "Voir l’aperçu" });
    zoom.addEventListener("click", () => openExperimentPreview(item, zoom));
    actions.append(zoom);
  }
  if (/\.(glb|gltf)(\?|$)/i.test(item.fileUrl) || /\/api\/models\//.test(item.fileUrl)) {
    const voir3d = h("button", { type: "button", class: "experiment-action experiment-3d", text: "Voir en 3D" });
    voir3d.addEventListener("click", () => {
      import("./modelviewer.js")
        .then((module) => module.openModel(previewUrl(item.fileUrl), item.title, {
          animationEnabled: item.animationEnabled,
          animationSpeed: item.animationSpeed,
          animationIntensity: item.animationIntensity,
          interactivePoints: item.interactivePoints,
          sceneText: item.sceneText,
          ambience: item.ambience,
          backgroundColor: item.backgroundColor,
          accentColor: item.accentColor,
          modelColor: item.modelColor,
          textureUrl: item.textureUrl ? previewUrl(item.textureUrl) : "",
        }))
        .catch(() => { /* visionneuse indisponible : le téléchargement reste */ });
    });
    actions.append(voir3d);
  }
  actions.append(h("a", {
    class: "experiment-action experiment-download",
    href: previewUrl(item.fileUrl),
    download: item.id + "." + item.format,
    "aria-label": "Télécharger le modèle " + item.title + " (" + item.format + ")",
  }, "Modèle ." + item.format + " ", h("span", { "aria-hidden": "true", text: "↓" })));
  foot.append(actions);
  card.append(media, body, foot);
  return card;
}

function renderExperiments() {
  const section = $("experimentations");
  const grid = $("experiences-grid");
  const count = $("experiences-count");
  if (!section || !grid) return;
  const shell = grid.parentElement;
  clearNotice(shell);
  if (state.errors.experiments) {
    showNotice(shell, "Expérimentations en direct indisponibles.", reload, grid);
  }
  const drafts = isPreview ? state.experiments.filter((item) => item.hidden).length : 0;
  if (count) {
    count.textContent = state.experiments.length ? String(state.experiments.length) : (state.errors.experiments ? "n/d" : "0");
    count.title = state.errors.experiments
      ? "Donnée en direct indisponible"
      : (drafts ? drafts + " brouillon(s) inclus dans l’aperçu" : "");
  }
  // Une erreur reste visible : on ne la cache pas en masquant la section.
  section.hidden = state.experiments.length === 0 && !state.errors.experiments;
  grid.textContent = "";
  if (!state.experiments.length) {
    if (state.errors.experiments) {
      grid.append(h("p", { class: "experiments-empty", text: "Impossible de charger les expérimentations pour le moment." }));
    }
    return;
  }
  state.experiments.forEach((item) => grid.append(experimentCard(item)));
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
  // Icône de la plateforme reconnue depuis le nom normalisé du compte, sinon
  // monogramme. La couleur reste celle de l'accent du site sur cette page :
  // les marques multicolores sont rendues en monochrome (facettes nuancées).
  const icone = iconePlateforme(account.platform, { monochrome: true });
  return h("span", { class: "mono-letter account-mono", "aria-hidden": "true" }, icone || monogram(account.platform));
}

function renderPreview(account) {
  const preview = $("class-preview");
  if (!preview) return;
  preview.textContent = "";
  if (!account) {
    preview.append(h("p", { class: "accounts-empty", text: "Choisis une catégorie puis un lien." }));
    return;
  }
  const body = h("div", { class: "class-preview-body" },
    h("div", { class: "class-preview-head" },
      h("span", { class: "class-preview-avatar" }, renderAccountThumb(account)),
      h("div", { class: "class-preview-id" },
        h("p", { class: "eyebrow" },
          accountLabel(account.category),
          isPreview && account.hidden ? h("span", { class: "draft-badge", text: "Brouillon" }) : null
        ),
        h("h3", { text: account.platform, title: account.platform }),
        h("p", { class: "class-preview-user", text: account.username, title: account.username })
      )
    ),
    h("p", { class: "class-preview-text", text: "Retrouve-moi sur " + account.platform + " sous le pseudo " + account.username + "." })
  );
  const copier = h("button", { type: "button", class: "btn btn-ghost class-copy", text: "Copier le lien" });
  copier.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(account.url);
      copier.textContent = "Copié ✓";
    } catch {
      copier.textContent = "Copie impossible";
    }
    setTimeout(() => { copier.textContent = "Copier le lien"; }, 1800);
  });
  body.append(h("div", { class: "class-preview-actions" },
    h("a", {
      class: "btn btn-ghost", href: account.url, target: "_blank", rel: "noopener noreferrer",
      text: "Ouvrir le lien ↗", "aria-label": "Ouvrir " + account.platform + " (" + account.username + ")",
    }),
    copier
  ));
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
  // Révélation animée au premier rendu seulement : un changement de catégorie
  // ne doit pas rejouer l'entrée (effet de sauts répétés).
  const premiereFois = list.dataset.revele !== "1";
  list.dataset.revele = "1";
  list.textContent = "";
  const inClass = accountState.visible.filter((account) => account.category === accountState.slug);
  for (const account of inClass) {
    const draft = isPreview && account.hidden;
    const link = h("a", {
      class: "class-link" + (draft ? " is-draft" : ""), href: account.url, target: "_blank", rel: "noopener noreferrer",
    "data-reveal": premiereFois ? "" : null,
      "data-draft": draft ? "true" : null,
      dataset: { accountKey: accountKey(account) },
      "aria-label": account.platform + " - " + account.username + (draft ? " (brouillon)" : ""),
    },
      h("span", { class: "class-link-thumb" }, renderAccountThumb(account)),
      h("span", { class: "class-link-body" },
        h("span", { class: "class-link-platform", text: account.platform }),
        h("span", { class: "class-link-user" },
          account.username,
          draft ? h("span", { class: "draft-badge", text: "Brouillon" }) : null
        )
      )
    );
    link.addEventListener("mouseenter", () => selectAccount(account));
    link.addEventListener("focus", () => selectAccount(account));
    list.append(h("li", {}, link));
  }
  const current = inClass.find((account) => accountKey(account) === accountState.key) || inClass[0] || null;
  selectAccount(current);
  const panel = $("class-panel");
  if (panel && accountState.slug) panel.setAttribute("aria-labelledby", "class-tab-" + accountState.slug);
  // Les liens viennent d'être recréés : on les branche sur la révélation.
  revelerNouveaux();
}

function selectClass(slug) {
  accountState.slug = slug;
  accountState.key = null;
  document.querySelectorAll(".class-tab").forEach((tab) => {
    const selected = tab.dataset.classSlug === slug;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });
  const panel = $("class-panel");
  if (panel && slug) panel.setAttribute("aria-labelledby", "class-tab-" + slug);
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
      "aria-controls": "class-panel",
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
  initTabGlider(tabs);
  renderClassLinks();
}

function renderAccountsUi() {
  const search = $("accounts-search");
  const filter = $("account-filter");

  // Recherche seulement quand la liste devient longue ; sinon elle encombre.
  const showSearch = state.accounts.length > 12;
  if (search) search.hidden = !showSearch;
  if (!showSearch && filter) filter.value = "";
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
   Scène 3D du hero : Three.js n'est téléchargé qu'après le premier rendu.
   ------------------------------------------------------------------------- */

let sceneHero = null;
let sceneDemandee = false;
let bootWriter = null;

/* Ligne du terminal de la console : elle ne dit que l'état réel du système. */
function bootLine(texte) {
  bootWriter?.(texte);
}

function initBootLine() {
  const line = $("boot-line");
  if (!line) return;
  let timer = 0;
  bootWriter = (texte) => {
    clearTimeout(timer);
    if (motionLite()) {
      line.textContent = texte;
      return;
    }
    let index = 0;
    line.textContent = "";
    const pas = () => {
      index += 1;
      line.textContent = texte.slice(0, index);
      if (index < texte.length) timer = setTimeout(pas, 24);
    };
    pas();
  };
  bootWriter("atelier prêt");
}

async function chargerScene3D() {
  // Le hero est fourni par decor3d.js (initHero3D via initDecor3D) : un second
  // renderer WebGL sur le même canvas casserait le rendu.
  sceneDemandee = true;
}

function activerScene(actif) {
  if (!actif) {
    sceneHero?.setEnabled(false);
    bootLine(sceneHero ? "scène 3D en pause" : "animations coupées · mode léger");
    return;
  }
  if (sceneHero) {
    sceneHero.setEnabled(true);
    bootLine("scène 3D active");
  } else if (sceneDemandee) {
    bootLine("scène 3D indisponible");
  } else {
    bootLine("chargement de la scène 3D");
    chargerScene3D();
  }
}

window.addEventListener("begy:motion", (evenement) => activerScene(!evenement.detail.lite));

/* -------------------------------------------------------------------------
   Lottie du pied de page : chargée à la demande, quand la bande d'atelier
   approche de l'écran. Rien n'est téléchargé en mode léger ou en mouvement
   réduit ; l'animation est un simple anneau pointillé (assets/lottie/).
   ------------------------------------------------------------------------- */

function initFooterAtelier() {
  // Le diorama du pied de page est fourni par decor3d.js (initDecor3D).
}

/* Calendrier motorsport (data/motorsport-calendar.json, généré par GitHub) :
   affiche l'événement en cours, ou celui qui commence dans la semaine, avec sa
   catégorie, son circuit, ses dates et la couleur de sa catégorie. Muet si le
   fichier est absent ou si le prochain GP est encore lointain. */
function initEvenementMotorsport() {
  const bloc = $("hero-event");
  if (!bloc) return;
  const mois = (iso, avecMois) => new Intl.DateTimeFormat("fr-FR", {
    day: "numeric", ...(avecMois ? { month: "short" } : {}), timeZone: "UTC",
  }).format(new Date(iso + "T12:00:00Z"));
  const dates = (debut, fin) => {
    const d1 = new Date(debut + "T12:00:00Z");
    const d2 = new Date((fin || debut) + "T12:00:00Z");
    if (debut === (fin || debut)) return mois(debut, true);
    if (d1.getUTCMonth() === d2.getUTCMonth() && d1.getUTCFullYear() === d2.getUTCFullYear()) {
      return mois(debut, false) + "–" + mois(fin, true);
    }
    return mois(debut, true) + " – " + mois(fin, true);
  };
  fetch("/data/motorsport-calendar.json", { headers: { Accept: "application/json" } })
    .then((reponse) => (reponse.ok ? reponse.json() : null))
    .then((calendrier) => {
      const evenement = evenementsVisibles(calendrier)[0];
      if (!evenement) return;
      bloc.style.setProperty("--event-color", evenement.color || "");
      const cat = $("hero-event-cat");
      if (cat) cat.textContent = evenement.championship;
      const nom = $("hero-event-name");
      if (nom) nom.textContent = evenement.event || "";
      const meta = $("hero-event-meta");
      if (meta) {
        const lieu = [evenement.circuit, evenement.country].filter(Boolean).join(", ");
        meta.textContent = (lieu ? lieu + " · " : "") + dates(evenement.start, evenement.end);
      }
      bloc.hidden = false;
    })
    .catch(() => { /* calendrier indisponible : rien affiché */ });
}

/* Wrapped intégré : squelette pendant le chargement de l'iframe (lazy), puis
   fondu/zoom doux. Filet de sécurité : jamais de squelette bloqué. */
function initWrappedFrame() {
  const frame = document.querySelector(".wrapped-frame");
  const iframe = frame && frame.querySelector("iframe");
  if (!frame || !iframe) return;
  let dejaCharge = false;
  try {
    const href = iframe.contentWindow?.location.href || "";
    dejaCharge = href && href !== "about:blank" && iframe.contentDocument?.readyState === "complete";
  } catch { /* origine différente : on attend l'événement load */ }
  if (dejaCharge) return;
  frame.classList.add("is-loading");
  const terminer = () => frame.classList.remove("is-loading");
  iframe.addEventListener("load", () => {
    const href = iframe.contentWindow?.location.href || "";
    if (href && href !== "about:blank") terminer();
  });
  setTimeout(terminer, 8000);
}

/* Flèches et glissement : dès que la section Wrapped est à l'écran, le clavier
   est transmis à l'iframe (même origine) et le tactile y est géré par le
   Wrapped lui-même. Toujours branché, même si l'iframe est déjà chargée. */
function initWrappedKeys() {
  const frame = document.querySelector(".wrapped-frame");
  const iframe = frame && frame.querySelector("iframe");
  if (!frame || !iframe) return;
  let visible = false;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entree]) => { visible = entree.isIntersecting; }, { threshold: 0.15 }).observe(frame);
  } else {
    visible = true;
  }
  document.addEventListener("keydown", (evenement) => {
    if (!visible || evenement.altKey || evenement.ctrlKey || evenement.metaKey) return;
    if (evenement.key !== "ArrowLeft" && evenement.key !== "ArrowRight") return;
    const actif = document.activeElement;
    if (actif && (/^(INPUT|TEXTAREA|SELECT)$/.test(actif.tagName) || actif.closest?.("dialog"))) return;
    evenement.preventDefault();
    iframe.contentWindow?.postMessage({ type: "wrapped:key", key: evenement.key }, location.origin);
  });
}

/* -------------------------------------------------------------------------
   Démarrage
   ------------------------------------------------------------------------- */

function initPreviewBanner() {
  if (!isPreview) return;
  document.documentElement.dataset.preview = "on";
  const exit = h("button", { type: "button", class: "preview-bar-exit", text: "Quitter l’aperçu" });
  exit.addEventListener("click", () => {
    const url = new URL(location.href);
    url.searchParams.delete("preview");
    location.assign(url.pathname + url.search + url.hash);
  });
  const bar = h("div", { class: "preview-bar", role: "status" },
    h("span", { class: "preview-bar-dot", "aria-hidden": "true" }),
    h("span", { class: "preview-bar-text", text: "Aperçu — les brouillons sont visibles · lien valable 1 h" }),
    exit
  );
  document.body.append(bar);
}

initMotionPreference();
initNavigation();
initNavGlider(document.querySelector(".main-nav"));
initScrollUi();
initExperimentsParallax();
initPreviewBanner();
initClock();
initDialogs();
initTilt();
initMagnetic();
initDiviseurContact();
initDecor3D();
initEasterEggs();
initHeroDepth();
initTextSplit();
initBootLine();
initFooterAtelier();
initWrappedFrame();
initWrappedKeys();
initGuirlande();
initEvenementMotorsport();

function renderAll() {
  applyProfile();
  renderProjects();
  renderSkills();
  renderExperiments();
  renderAccountsUi();
  renderAbout();
  syncSectionLinks();
  revelerNouveaux();
}

/* 1. Premier écran : les tableaux de data.js sont peints immédiatement.
      Aucun « Chargement… », aucun compteur « — », même si le réseau traîne.
      Compétences et expérimentations viennent uniquement de la base : leurs
      sections restent masquées tant que l'API n'a pas répondu. */
state.projects = fallbackProjects();
const repliLocal = fallbackAccounts();
state.accounts = repliLocal.accounts;
state.classes = repliLocal.classes;
state.skills = [];
state.experiments = [];
renderAll();
openProjectFromHash();

/* 2. La scène 3D se charge après le premier rendu, quand le navigateur respire :
   après l'événement load, en temps mort, pour ne jamais retarder le contenu. */
function planifierScene3D() {
  // La 3D est décorative et lourde à compiler : elle démarre à la première
  // interaction (presque immédiate pour un visiteur) ou après 8 s sans
  // interaction, en temps mort. Le contenu et le premier écran ne l'attendent
  // jamais.
  let arme = false;
  const interactions = ["pointerdown", "pointermove", "touchstart", "scroll", "keydown", "wheel"];
  const lancer = () => {
    if (arme) return;
    arme = true;
    for (const nom of interactions) window.removeEventListener(nom, lancer);
    if ("requestIdleCallback" in window) requestIdleCallback(() => chargerScene3D(), { timeout: 2000 });
    else setTimeout(() => chargerScene3D(), 300);
  };
  for (const nom of interactions) window.addEventListener(nom, lancer, { passive: true });
  setTimeout(lancer, 1200);
}
planifierScene3D();

/* 3. Le statut Discord est indépendant du reste : il se met à jour tout seul. */
loadPresence();
setInterval(() => { if (!document.hidden) loadPresence(); }, 30000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) loadPresence(); });

/* 4. Réseau : les API publiques remplacent le repli dès qu'elles répondent. */
try {
  await loadAll();
} catch (error) {
  console.warn("Chargement partiel :", error.message);
}
renderAll();
openProjectFromHash();

window.addEventListener("hashchange", () => {
  if (!openProjectFromHash()) {
    const dialog = $("showcase-detail");
    if (dialog?.open) closeDialog(dialog);
  }
});
