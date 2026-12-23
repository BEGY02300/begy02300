/* ==========================================================================
   Page liens - Auguste (BEGY02300)
   Les comptes publics viennent de /api/public/accounts (D1). Les icônes de
   plateformes sont des tracés Simple Icons embarqués (CC0, voir CREDITS.md).
   ========================================================================== */

import { initNavGlider } from "/assets/js/nav-glider.js";
import { initFond3D } from "/assets/js/fond3d.js";
import { appliquerOriginePartage } from "/assets/js/partage.js";
import { iconePlateforme } from "/assets/js/icones-plateformes.js";
import { couleurPlateforme } from "/assets/js/plateformes.js";





const SVG_NS = "http://www.w3.org/2000/svg";

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === "text") node.textContent = value;
    else if (key === "style") node.setAttribute("style", value);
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

function monogram(text) {
  return String(text || "?").trim().split(/\s+/).map((word) => word[0] || "").join("").slice(0, 2).toUpperCase() || "?";
}

function platformIcon(platform) {
  const couleur = couleurPlateforme(platform);
  const svg = iconePlateforme(platform);
  if (!svg) {
    return h("span", {
      class: "link-mono", "aria-hidden": "true", text: monogram(platform),
      style: `color:${couleur};border-color:${couleur}`,
    });
  }
  // Les marques multicolores (Creality Cloud) gardent leurs couleurs officielles.
  if (svg.getAttribute("data-couleurs-fixes") !== "1") svg.querySelector("path")?.setAttribute("fill", couleur);
  return svg;
}

function groupAccounts(data) {
  const accounts = Array.isArray(data?.accounts) ? data.accounts : [];
  const classes = Array.isArray(data?.classes) ? data.classes : [];
  const order = new Map(classes.map((entry, index) => [entry.slug, Number.isFinite(entry.order) ? entry.order : index]));
  const names = new Map(classes.map((entry) => [entry.slug, entry.name]));
  const groups = new Map();
  for (const account of accounts) {
    const slug = String(account.category || "autre");
    if (!groups.has(slug)) groups.set(slug, []);
    groups.get(slug).push(account);
  }
  return [...groups.entries()]
    .sort((a, b) => (order.get(a[0]) ?? 99) - (order.get(b[0]) ?? 99))
    .map(([slug, list]) => ({ slug, name: names.get(slug) || slug, accounts: list }));
}

function render(data) {
  const root = document.getElementById("links-groups");
  if (!root) return;
  root.textContent = "";
  let index = 0;
  for (const group of groupAccounts(data)) {
    const list = h("div", { class: "links-list" });
    for (const account of group.accounts) {
      const url = httpsUrl(account.url);
      if (!url) continue;
      const row = h("a", {
        class: "link-row",
        href: url,
        target: "_blank",
        rel: "noopener noreferrer",
        style: `--i:${index++}`,
        "aria-label": account.platform + " - " + account.username,
      });
      row.append(
        h("span", { class: "link-icon" }, platformIcon(account.platform)),
        h("span", { class: "link-text" },
          h("span", { class: "link-platform", text: account.platform }),
          h("span", { class: "link-user", text: account.username })
        ),
        h("span", { class: "link-arrow", "aria-hidden": "true", text: "↗" })
      );
      list.append(row);
    }
    if (list.childElementCount) {
      root.append(h("section", { class: "links-group" }, h("h2", { text: group.name }), list));
    }
  }
  if (!root.childElementCount) root.append(h("p", { class: "links-empty", text: "Aucun compte public pour l'instant." }));
  const meta = document.getElementById("links-meta");
  if (meta) {
    const groupes = root.querySelectorAll(".links-group").length;
    const total = root.querySelectorAll(".link-row").length;
    meta.textContent = total
      ? `${total} compte${total > 1 ? "s" : ""} · ${groupes} catégorie${groupes > 1 ? "s" : ""} · tenu à jour depuis le dashboard`
      : "Page tenue à jour depuis le dashboard";
  }
}

function renderError(message) {
  const root = document.getElementById("links-groups");
  if (!root) return;
  root.textContent = "";
  const retry = h("button", { type: "button", class: "btn btn-ghost", text: "Réessayer" });
  retry.addEventListener("click", () => start());
  root.append(h("p", { class: "links-empty", text: message }), retry);
}

async function loadAccounts() {
  const options = { headers: { Accept: "application/json" } };
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") options.signal = AbortSignal.timeout(8000);
  const response = await fetch("/api/public/accounts", options);
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.json();
}

async function start() {
  try {
    render(await loadAccounts());
    document.documentElement.classList.add("links-ready");
  } catch {
    renderError("Impossible de charger les liens pour le moment.");
  }
}

/* Thème : même choix mémorisé que le reste du site, appliqué sans script inline
   (la CSP de la page n'autorise que les scripts externes). */
function initTheme() {
  const button = document.getElementById("theme-toggle");
  try {
    const saved = localStorage.getItem("begy-theme");
    if (saved === "light" || saved === "dark") document.documentElement.setAttribute("data-theme", saved);
  } catch { /* stockage indisponible */ }
  const sync = () => button?.setAttribute("aria-pressed", String(document.documentElement.getAttribute("data-theme") === "dark"));
  button?.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("begy-theme", next); } catch { /* choix non stocké */ }
    sync();
  });
  sync();
}

initTheme();

/* Menu mobile : même comportement que l'accueil (la page /liens/ n'utilise
   pas site.js), le bouton reste au même endroit que sur le site. */
function initNavigation() {
  const button = document.getElementById("menu-toggle");
  const menu = document.getElementById("mobile-menu");
  if (!button || !menu) return;
  const close = () => {
    if (menu.hidden) return;
    menu.hidden = true;
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-label", "Ouvrir le menu");
  };
  button.addEventListener("click", () => {
    const open = menu.hidden;
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
    if (open) menu.querySelector("a")?.focus();
  });
  menu.querySelectorAll("a").forEach((lien) => lien.addEventListener("click", close));
  document.addEventListener("keydown", (evenement) => {
    if (evenement.key === "Escape") close();
  });
  document.addEventListener("click", (evenement) => {
    if (menu.hidden) return;
    if (menu.contains(evenement.target) || button.contains(evenement.target)) return;
    close();
  });
  window.matchMedia("(min-width: 1025px)").addEventListener("change", (evenement) => {
    if (evenement.matches) close();
  });
}
initNavigation();

/* Apparence réglée dans le dashboard : accent du site et icône de l'onglet,
   appliqués ici comme sur l'accueil (la page /liens/ n'utilise pas site.js). */
async function initApparence() {
  let status = null;
  try {
    const reponse = await fetch("/api/public/status?_=" + Date.now(), { headers: { Accept: "application/json" } });
    if (reponse.ok) status = await reponse.json();
  } catch { /* réglages indisponibles : valeurs du CSS conservées */ }
  const accent = status?.appearance?.accentEffectif || status?.appearance?.accent;
  const theme = status?.appearance?.theme;
  const saison = status?.appearance?.saison;
  let choisi = null;
  try { choisi = localStorage.getItem("begy-theme"); } catch { /* stockage indisponible */ }
  if ((theme === "light" || theme === "dark") && !choisi) document.documentElement.setAttribute("data-theme", theme);
  if (saison?.id) document.documentElement.setAttribute("data-saison", String(saison.id));
  const couleur = /^#[0-9a-f]{6}$/i.test(accent || "") ? accent : null;
  if (couleur) {
    document.documentElement.style.setProperty("--accent-raw", couleur);
    const canaux = [1, 3, 5].map((i) => parseInt(couleur.slice(i, i + 2), 16) / 255);
    const lin = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const luminance = 0.2126 * lin(canaux[0]) + 0.7152 * lin(canaux[1]) + 0.0722 * lin(canaux[2]);
    document.documentElement.style.setProperty("--accent-ink", luminance > 0.35 ? "#031016" : "#f5f8fa");
  }
  if (status?.seo?.favicon) return;
  const effective = couleur || "#22d3ee";
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
    + '<rect width="64" height="64" rx="16" fill="#050b14"/>'
    + '<path d="M17 50 32 14l15 36" fill="none" stroke="' + effective + '" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<path d="M25 37h14" stroke="' + effective + '" stroke-width="5" stroke-linecap="round"/></svg>';
  const icone = document.head.querySelector('link[rel="icon"]');
  if (icone) {
    icone.setAttribute("type", "image/svg+xml");
    icone.setAttribute("href", "data:image/svg+xml," + encodeURIComponent(svg));
  }
}
initApparence();
appliquerOriginePartage();

/* Même règle que l'accueil : « Compétences » et « Expérimentations » ne
   figurent dans le menu que si leur section a du contenu public (mêmes API,
   contenu à jour). En cas d'erreur, les liens restent visibles. */
async function initSectionsNavigation() {
  const options = { headers: { Accept: "application/json" } };
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    options.signal = AbortSignal.timeout(8000);
  }
  const lire = async (chemin) => {
    try {
      const reponse = await fetch(chemin + "?_=" + Date.now(), options);
      if (!reponse.ok) return null;
      return await reponse.json();
    } catch { return null; }
  };
  const [skills, experiments] = await Promise.all([
    lire("/api/public/skills"),
    lire("/api/public/experiments"),
  ]);
  const vides = {
    competences: Array.isArray(skills?.categories) && skills.categories.length === 0,
    experimentations: Array.isArray(experiments?.items) && experiments.items.length === 0,
  };
  for (const [section, vide] of Object.entries(vides)) {
    if (!vide) continue;
    for (const link of document.querySelectorAll(`.main-nav a[href="/#${section}"], .mobile-menu a[href="/#${section}"]`)) {
      link.hidden = true;
    }
  }
}

initNavGlider(document.querySelector(".main-nav"));
initFond3D(document.getElementById("fond-3d"));
initSectionsNavigation();
start();
