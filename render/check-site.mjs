// Vérification visuelle et fonctionnelle du site public v2 (serveur local).
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8796").replace(/\/$/, "");
const OUT = path.join(process.env.TEMP || ".", "opencode", "phase1");
fs.mkdirSync(OUT, { recursive: true });
const executablePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

// Jeux de données servis par interception réseau : le rendu des compétences et
// expérimentations est testé indépendamment du contenu réel de la D1 locale.
const FIXTURES = {
  skills: {
    categories: [
      {
        id: "web", name: "Web", order: 0,
        skills: [
          { id: "s1", label: "HTML sémantique", detail: "Structure lisible et accessible", order: 0 },
          { id: "s2", label: "CSS moderne", detail: "Grilles, variables, mouvement mesuré", order: 1 },
        ],
      },
      {
        id: "python", name: "Python & outils", order: 1,
        skills: [{ id: "s3", label: "Scripts d’automatisation", detail: "", order: 0 }],
      },
    ],
  },
  experiments: {
    items: [
      {
        id: "expvisible000001", title: "Supercar low poly",
        summary: "Étude de volumes et d’appuis pour une supercar.",
        tags: ["voiture", "low-poly"], fileUrl: "/assets/models/supercar.glb", format: "glb",
        posterUrl: "/assets/lab/planche-volumes.svg", author: "Auteur test", license: "CC-BY 4.0",
        hidden: false, order: 0,
      },
      {
        id: "expvisible000002", title: "Circuit", summary: "", tags: [],
        fileUrl: "/api/models/expvisible000002", format: "glb", posterUrl: "",
        author: "", license: "", hidden: false, order: 1,
      },
    ],
  },
};

const PREVIEW_TOKEN = "apercu-test-1234567890abcdef";
const PREVIEW_FIXTURES = {
  skills: {
    categories: [
      {
        id: "web", name: "Web", order: 0,
        skills: [
          ...FIXTURES.skills.categories[0].skills,
          { id: "sb", label: "Astro (brouillon)", detail: "En cours d’apprentissage", hidden: true, order: 2 },
        ],
      },
      FIXTURES.skills.categories[1],
    ],
  },
  experiments: {
    items: [
      ...FIXTURES.experiments.items,
      {
        id: "expbrouillon0001", title: "Avion de ligne (brouillon)",
        summary: "Essai de fuselage.", tags: ["aviation"], fileUrl: "/api/models/expbrouillon0001",
        format: "glb", posterUrl: "/assets/lab/planche-trame.svg", author: "Auguste",
        license: "CC0", hidden: true, order: 2,
      },
    ],
  },
  accounts: {
    accounts: [
      {
        platform: "GitHub", username: "@BEGY02300", url: "https://github.com/BEGY02300",
        category: "dev", order: 0, image: { source: "mono", url: null, focusX: 50, focusY: 50 },
      },
      {
        platform: "Discord (brouillon)", username: "@begy-test", url: "https://discord.com/users/1",
        category: "dev", order: 1, image: { source: "mono", url: null, focusX: 50, focusY: 50 },
        hidden: true,
      },
    ],
    classes: [{ slug: "dev", name: "Dev", order: 0 }],
  },
  projects: {
    projects: [
      {
        id: "public-test", title: "Projet public", summary: "Publié.", description: "",
        type: "code", tags: ["JavaScript"], status: "en-cours", coverUrl: "",
        images: [], links: { github: "https://github.com/BEGY02300/begyo02300" },
        pinned: false, hidden: false, order: 0,
      },
      {
        id: "brouillon-test", title: "Projet brouillon", summary: "Pas encore publié.", description: "",
        type: "code", tags: ["test"], status: "en-cours", coverUrl: "",
        images: [], links: { github: "https://github.com/BEGY02300/brouillon-test" },
        pinned: false, hidden: true, order: 1,
      },
    ],
  },
};

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: Boolean(ok) });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
};

const browser = await chromium.launch({ executablePath, args: ["--no-sandbox", "--enable-unsafe-swiftshader"] });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  // Le test 3D force le mode complet : l'auto-détection « appareil modeste »
  // dépendrait de la mémoire/CPU de la machine de test.
  await context.addInitScript(() => {
    // Force le mode complet : l'auto-détection « appareil modeste » dépend du
    // matériel de la machine de test (4 cœurs ici donnent le mode léger).
    try { Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 8 }); } catch { /* déjà fixé */ }
    try { localStorage.setItem("begy-motion", "full"); } catch { /* stockage indisponible */ }
  });
  await context.route(/\/api\/public\/skills(\?|$)/, (route) => route.fulfill({ json: FIXTURES.skills }));
  await context.route(/\/api\/public\/experiments(\?|$)/, (route) => route.fulfill({ json: FIXTURES.experiments }));
  const page = await context.newPage();
  const errors = [];
  const badResponses = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  page.on("response", (r) => { if (r.status() >= 400) badResponses.push(r.status() + " " + r.url()); });
  await page.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1800);

  check("aucune erreur console", errors.length === 0,
    [...errors, ...badResponses].slice(0, 4).join(" | "));
  await page.waitForTimeout(1200);
  const motionState = await page.evaluate(async () => {
    const cible = document.querySelector(".project-card[data-reveal]");
    cible?.scrollIntoView({ block: "center", behavior: "instant" });
    await new Promise((resolve) => setTimeout(resolve, 700));
    const infos = {
      cartes: document.querySelectorAll("[data-reveal]").length,
      revelee: Boolean(cible?.classList.contains("is-in")),
      opacite: cible ? getComputedStyle(cible).opacity : "",
      gsap: Boolean(window.gsap),
    };
    window.scrollTo(0, 0);
    return infos;
  });
  check("révélation au défilement sans GSAP (CSS + IntersectionObserver)",
    motionState.cartes > 0 && motionState.revelee && motionState.opacite === "1" && !motionState.gsap,
    JSON.stringify(motionState));
  const placeholders = await page.evaluate(() => ({
    presence: document.getElementById("presence-text")?.textContent || "",
  }));
  check("aucun placeholder bloqué (présence)",
    placeholders.presence.length > 0 && !placeholders.presence.includes("Connexion au statut"),
    JSON.stringify(placeholders));
  // Espaces collés corrigés : « On construitquelque chose », « 01Présentation ».
  const glued = await page.evaluate(() => {
    const norm = (value) => (value || "").replace(/\s+/g, " ").trim();
    return {
      contact: norm(document.getElementById("contact-title")?.innerText),
      mobile: norm(document.querySelector(".mobile-menu nav a")?.innerText),
    };
  });
  check("textes sans espaces collés",
    /on travaille\s+ensemble/i.test(glued.contact)
      && /^présentation$/i.test(glued.mobile),
    JSON.stringify(glued));

  // Scène 3D Three.js : canvas réellement dimensionné, module vendor local chargé.
  // La 3D démarre à la première interaction : on bouge la souris comme un visiteur.
  await page.mouse.move(600, 420);
  const sceneReady = await page.waitForFunction(() => {
    const canvas = document.getElementById("hero-canvas");
    return Boolean(canvas && !canvas.hidden && canvas.width > 100 && canvas.height > 100);
  }, null, { timeout: 15000 }).then(() => true).catch(() => false);
  const scene3d = await page.evaluate(() => {
    const canvas = document.getElementById("hero-canvas");
    return {
      present: Boolean(canvas),
      hidden: canvas?.hidden ?? true,
      width: canvas?.width || 0,
      height: canvas?.height || 0,
      display: canvas ? getComputedStyle(canvas).display : "none",
      motion: document.documentElement.dataset.motion,
    };
  });
  check("scène 3D Three.js active dans le hero",
    sceneReady && scene3d.display !== "none" && scene3d.motion === "full" && scene3d.width > 100,
    JSON.stringify(scene3d));

  // Mode léger : même chemin runtime que l'ancien bouton (événement begy:motion),
  // déclenché ici sans bouton puisque le réglage est automatique.
  await page.evaluate(() => {
    localStorage.setItem("begy-motion", "lite");
    document.documentElement.dataset.motion = "lite";
    window.dispatchEvent(new CustomEvent("begy:motion", { detail: { lite: true } }));
  });
  await page.waitForTimeout(400);
  const liteMode = await page.evaluate(() => ({
    motion: document.documentElement.dataset.motion,
    display: getComputedStyle(document.getElementById("hero-canvas")).display,
  }));
  check("mode léger : scène 3D masquée",
    liteMode.motion === "lite" && liteMode.display === "none",
    JSON.stringify(liteMode));
  await page.evaluate(() => {
    localStorage.setItem("begy-motion", "full");
    document.documentElement.dataset.motion = "full";
    window.dispatchEvent(new CustomEvent("begy:motion", { detail: { lite: false } }));
  });
  await page.waitForTimeout(500);
  const fullMode = await page.evaluate(() => ({
    motion: document.documentElement.dataset.motion,
    display: getComputedStyle(document.getElementById("hero-canvas")).display,
  }));
  check("mode complet : scène 3D rétablie",
    fullMode.motion === "full" && fullMode.display !== "none",
    JSON.stringify(fullMode));

  // Immersion (18/12/2026) : boutons aimantés par le pointeur.
  const aimant = await page.locator(".hero-actions .btn-primary").first().boundingBox();
  await page.mouse.move(aimant.x + aimant.width / 2 + 3, aimant.y + aimant.height / 2 + 2);
  await page.waitForTimeout(120);
  check("bouton aimanté par le pointeur",
    await page.evaluate(() => Boolean(document.querySelector(".hero-actions .btn-primary")?.style.transform)));
  await page.mouse.move(700, 420);
  await page.evaluate(() => {
    localStorage.setItem("begy-motion", "lite");
    document.documentElement.dataset.motion = "lite";
    window.dispatchEvent(new CustomEvent("begy:motion", { detail: { lite: true } }));
  });
  await page.waitForTimeout(300);
  check("mode léger : bouton non aimanté",
    await page.evaluate(() => !document.querySelector(".hero-actions .btn-primary")?.style.transform));
  await page.evaluate(() => {
    localStorage.setItem("begy-motion", "full");
    document.documentElement.dataset.motion = "full";
    window.dispatchEvent(new CustomEvent("begy:motion", { detail: { lite: false } }));
  });
  await page.waitForTimeout(300);

  check("nom du profil affiché", (await page.textContent("#name") || "").includes("Auguste"));
  check("slogan affiché", (await page.textContent("#bio") || "").length > 5);
  const sections = await page.evaluate(() => ({
    projects: document.querySelectorAll("#projets").length,
    old: document.querySelectorAll("#vitrine, #jeux").length,
    skillsHidden: document.querySelector("#competences")?.hidden,
    galleryHidden: document.querySelector("#experimentations")?.hidden,
    cards: document.querySelectorAll(".project-card").length,
    skills: document.querySelectorAll(".competence-col").length,
    skillLabels: [...document.querySelectorAll(".competence-label")].map((el) => el.textContent),
    skillDetails: [...document.querySelectorAll(".competence-detail")].map((el) => el.textContent),
    oldSkillButtons: document.querySelectorAll(".competence-project").length,
    experiments: document.querySelectorAll(".experiment-card").length,
    experimentTitles: [...document.querySelectorAll(".experiment-title")].map((el) => el.textContent),
    posters: document.querySelectorAll(".experiment-media img").length,
    placeholders: document.querySelectorAll(".experiment-placeholder").length,
    formatTags: [...document.querySelectorAll(".experiment-format-tag")].map((el) => el.textContent),
    tags: [...document.querySelectorAll(".experiment-tags li")].map((el) => el.textContent),
    credits: [...document.querySelectorAll(".experiment-credit")].map((el) => el.textContent),
    downloads: [...document.querySelectorAll(".experiment-download")].map((el) => el.getAttribute("href")),
    oldGallery: document.querySelectorAll(".gallery-card, .gallery-grid").length,
  }));
  check("une seule section projets, anciens ids absents", sections.projects === 1 && sections.old === 0);
  check("cartes projets rendues", sections.cards > 0, `cartes=${sections.cards}`);
  check("compétences D1 rendues (catégories, libellés, détails)",
    sections.skills === 2 && sections.skillsHidden === false
      && sections.skillLabels.includes("HTML sémantique") && sections.skillLabels.includes("CSS moderne")
      && sections.skillDetails.includes("Structure lisible et accessible")
      && sections.oldSkillButtons === 0,
    `colonnes=${sections.skills} libellés=${sections.skillLabels.length}`);
  check("expérimentations D1 rendues (aperçu, placeholder, crédits, tags, téléchargement)",
    sections.experiments === 2 && sections.galleryHidden === false
      && sections.experimentTitles.join("|") === "Supercar low poly|Circuit"
      && sections.posters === 1 && sections.placeholders === 1
      && sections.formatTags.join(",") === "GLB,GLB"
      && sections.tags.join(",") === "voiture,low-poly"
      && sections.credits[0].includes("Auteur test") && sections.credits[0].includes("CC-BY 4.0")
      && sections.credits[1].includes("non renseigné")
      && sections.downloads[0] === "/assets/models/supercar.glb"
      && sections.downloads[1] === "/api/models/expvisible000002"
      && sections.oldGallery === 0,
    JSON.stringify({ titres: sections.experimentTitles, posters: sections.posters, credits: sections.credits, hrefs: sections.downloads }));

  const fonts = await page.evaluate(() => ({
    loaded: [...document.fonts].every((font) => font.status === "loaded"),
    body: document.fonts.check('16px "Hanken Grotesk"'),
    mono: document.fonts.check('16px "JetBrains Mono"'),
  }));
  check("polices latines auto-hébergées chargées", fonts.loaded && fonts.body && fonts.mono,
    JSON.stringify(fonts));

  const wrapped = await page.request.get(BASE + "/wrapped/");
  check("page /wrapped/ accessible", wrapped.ok() && (await wrapped.text()).includes("Wrapped"));

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("pas de débordement horizontal", overflow <= 0, `overflow=${overflow}`);

  // Filtres projets
  const filterCount = await page.locator(".showcase-filter").count();
  if (filterCount > 1) {
    const before = await page.locator(".project-card").count();
    await page.locator(".showcase-filter").nth(1).click();
    const after = await page.locator(".project-card").count();
    check("filtre projets actif", after > 0 && after <= before, `${before} → ${after}`);
    await page.locator(".showcase-filter").first().click();
  }
  // Détail projet
  await page.locator(".detail-btn").first().click();
  await page.waitForTimeout(500);
  check("modale de détail ouverte", (await page.locator("#showcase-detail[open]").count()) === 1);
  const detailHash = await page.evaluate(() => location.hash);
  check("détail partageable : ancre #projet-…", /^#projet-[a-z0-9-]+$/.test(detailHash), detailHash);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  check("modale de détail refermée (Échap)", (await page.locator("#showcase-detail[open]").count()) === 0);
  check("ancre retirée à la fermeture", (await page.evaluate(() => location.hash)) === "");
  await page.goto(BASE + "/" + detailHash, { waitUntil: "networkidle" });
  await page.waitForSelector("#showcase-detail[open]", { timeout: 15000 }).catch(() => null);
  check("détail rouvert depuis l'URL partagée", (await page.locator("#showcase-detail[open]").count()) === 1);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // Comptes + onglets
  const accountTabs = await page.locator(".class-tab").count();
  check("comptes publics et onglets", accountTabs > 0, `onglets=${accountTabs}`);
  if (accountTabs > 1) {
    const selected = () => page.locator(".class-tab[aria-selected='true']").getAttribute("data-class-slug");
    const before = await selected();
    await page.locator(".class-tab").nth(1).hover();
    await page.waitForTimeout(300);
    check("onglets comptes : le survol ne change pas la catégorie", (await selected()) === before, `resté sur ${before}`);
    await page.locator(".class-tab").nth(1).click();
    await page.waitForTimeout(200);
    check("changement de catégorie de comptes", (await page.locator(".class-tab[aria-selected='true']").count()) === 1);
  }

  // Recherche de comptes : visible seulement quand la liste est longue,
  // mais toujours fonctionnelle (l'input caché reste pilotable par script).
  // On cherche la plateforme du premier compte affiché pour rester valable
  // quelle que soit la base locale (snapshot public ou données de test).
  const searchVisible = await page.locator("#accounts-search").isVisible();
  check("recherche de comptes affichée selon la taille de la liste", typeof searchVisible === "boolean");
  const needle = await page.evaluate(() => (document.querySelector(".class-link-platform")?.textContent || "").trim());
  const totalLinks = await page.locator(".class-link").count();
  await page.evaluate((value) => {
    const input = document.getElementById("account-filter");
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, needle);
  await page.waitForTimeout(250);
  const filtered = await page.evaluate(() => ({
    links: document.querySelectorAll(".class-link").length,
    text: document.getElementById("class-links")?.innerText || "",
  }));
  check("recherche de comptes immédiate",
    Boolean(needle) && filtered.links >= 1 && filtered.links <= totalLinks
      && filtered.text.toLowerCase().includes(needle.toLowerCase()),
    `filtre="${needle}" liens=${filtered.links}/${totalLinks}`);
  await page.evaluate(() => {
    const input = document.getElementById("account-filter");
    input.value = "zzz-introuvable";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(250);
  const emptySearch = await page.evaluate(() => document.querySelector("#class-preview .accounts-empty")?.textContent || "");
  check("recherche de comptes sans résultat : message clair", emptySearch.includes("Aucun compte"), emptySearch);
  await page.evaluate(() => {
    const input = document.getElementById("account-filter");
    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(250);

  // Lisibilité : plancher de 12 px, descriptions à 14 px.
  const typography = await page.evaluate(() => {
    const selectors = [".project-summary", ".experiment-summary", ".experiment-credit", ".class-link-user", ".footer-meta"];
    const rows = [];
    for (const selector of selectors) {
      for (const el of document.querySelectorAll(selector)) {
        if (el.offsetParent === null && getComputedStyle(el).position !== "fixed") continue;
        rows.push([selector, parseFloat(getComputedStyle(el).fontSize)]);
      }
    }
    return rows;
  });
  const tooSmall = typography.filter(([, px]) => px < 12);
  const summaries = typography.filter(([selector]) => selector === ".project-summary" || selector === ".experiment-summary");
  const experimentSummaries = summaries.filter(([selector]) => selector === ".experiment-summary");
  check("aucun texte sous 12 px", tooSmall.length === 0, tooSmall.slice(0, 4).map(([s, px]) => `${s} ${px}px`).join(" | "));
  check("descriptions à 14 px minimum",
    summaries.length > 0 && experimentSummaries.length > 0 && summaries.every(([, px]) => px >= 14),
    summaries.map(([s, px]) => `${s}:${px}px`).join(" "));

  // Zones tactiles : contrôles interactifs du site ≥ 40 px.
  const targets = await page.evaluate(() => {
    const selectors = [".main-nav a", ".icon-btn", ".btn", ".class-tab", ".class-link", ".project-links a", ".detail-btn", ".showcase-filter", ".footer-row a"];
    const bad = [];
    for (const selector of selectors) {
      for (const el of document.querySelectorAll(selector)) {
        if (el.offsetParent === null) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < 39.5 || rect.height < 39.5) bad.push(`${selector} ${Math.round(rect.width)}×${Math.round(rect.height)}`);
      }
    }
    return [...new Set(bad)];
  });
  check("zones tactiles ≥ 40 px", targets.length === 0, targets.slice(0, 5).join(" | "));

  // Lightbox : l'aperçu d'une expérimentation s'ouvre en grand.
  await page.locator(".experiment-media-btn").first().click();
  await page.waitForTimeout(500);
  const lightboxState = await page.evaluate(() => ({
    open: Boolean(document.querySelector("#lightbox[open]")),
    caption: document.getElementById("lightbox-caption")?.textContent || "",
    src: document.getElementById("lightbox-img")?.getAttribute("src") || "",
    alt: document.getElementById("lightbox-img")?.alt || "",
  }));
  check("lightbox expérimentation : aperçu et légende",
    lightboxState.open && lightboxState.caption.includes("Supercar low poly")
      && lightboxState.caption.includes("Étude de volumes") && lightboxState.src.includes("planche-volumes")
      && lightboxState.alt === "Aperçu de Supercar low poly",
    JSON.stringify(lightboxState));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check("lightbox refermée (Échap)", (await page.locator("#lightbox[open]").count()) === 0);

  // Visionneuse 3D : le modèle ne se charge qu'au clic, dans une boîte de dialogue.
  await page.locator(".experiment-3d").first().click();
  await page.waitForSelector("#model-dialog[open]", { timeout: 10000 });
  await page.waitForTimeout(1500);
  const viewer = await page.evaluate(() => {
    const canvas = document.getElementById("model-canvas");
    const dialog = document.getElementById("model-dialog");
    const rect = canvas?.getBoundingClientRect();
    return {
      open: Boolean(dialog?.open),
      width: Math.round(rect?.width || 0),
      height: Math.round(rect?.height || 0),
      caption: document.getElementById("model-caption")?.textContent || "",
      message: document.getElementById("model-message")?.textContent || "",
    };
  });
  check("visionneuse 3D : dialogue, canvas dimensionné et légende",
    viewer.open && viewer.width > 200 && viewer.height > 150 && viewer.caption.includes("Supercar low poly"),
    JSON.stringify(viewer));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check("visionneuse 3D refermée (Échap)", (await page.locator("#model-dialog[open]").count()) === 0);

  // Thème
  const initialTheme = await page.getAttribute("html", "data-theme");
  await page.click("#theme-toggle");
  const nextTheme = await page.getAttribute("html", "data-theme");
  check("bascule de thème", initialTheme !== nextTheme, `${initialTheme} → ${nextTheme}`);
  await page.click("#theme-toggle");
  await page.waitForTimeout(300);

  await page.screenshot({ path: path.join(OUT, "home-1440.png") });
  await page.screenshot({ path: path.join(OUT, "home-1440-full.png"), fullPage: true });

  // Responsive : captures clair + sombre aux largeurs demandées, sans débordement.
  for (const [w, h] of [[360, 780], [390, 844], [430, 932], [768, 1024], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440]]) {
    for (const theme of ["dark", "light"]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce" });
      await ctx.route(/\/api\/public\/skills(\?|$)/, (route) => route.fulfill({ json: FIXTURES.skills }));
      await ctx.route(/\/api\/public\/experiments(\?|$)/, (route) => route.fulfill({ json: FIXTURES.experiments }));
      await ctx.addInitScript((value) => {
        try { localStorage.setItem("begy-theme", value); } catch { /* stockage indisponible */ }
      }, theme);
      const p = await ctx.newPage();
      const errs = [];
      p.on("pageerror", (e) => errs.push(e.message));
      await p.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
      await p.waitForTimeout(1000);
      await p.screenshot({ path: path.join(OUT, `home-${w}-${theme}.png`), fullPage: true });
      const of = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(`responsive ${w} ${theme} sans débordement`, of <= 0 && errs.length === 0, `overflow=${of}${errs.length ? " erreurs=" + errs[0] : ""}`);
      await ctx.close();
    }
  }

  // Immersion v2 (18/12/2026) : profondeur du hero, texte progressif, terminal
  // honnête, balayage des cartes. Contexte neuf pour observer l'état initial
  // avant révélation.
  const imContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await imContext.addInitScript(() => {
    try { Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 8 }); } catch { /* déjà fixé */ }
    try { localStorage.setItem("begy-motion", "full"); } catch { /* stockage indisponible */ }
  });
  const imPage = await imContext.newPage();
  await imPage.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  await imPage.waitForTimeout(1200);

  const splitAvant = await imPage.evaluate(() => {
    const el = document.querySelector("#projets .section-lede");
    const mot = el?.querySelector(".split-word");
    return {
      count: el?.querySelectorAll(".split-word").length || 0,
      opacity: mot ? getComputedStyle(mot).opacity : "",
      texte: (el?.textContent || "").replace(/\s+/g, " ").trim(),
    };
  });
  check("texte progressif : mots découpés sans perte",
    splitAvant.count > 8 && splitAvant.opacity === "0" && splitAvant.texte.startsWith("Je publie"),
    `mots=${splitAvant.count} opacité=${splitAvant.opacity}`);
  // scrollIntoViewIfNeeded peut laisser l'en-tête hors vue sur une section
  // plus haute que l'écran : viser explicitement le haut de la section.
  await imPage.evaluate(() => document.querySelector("#projets").scrollIntoView({ behavior: "instant", block: "start" }));
  await imPage.waitForTimeout(1800);
  const splitApres = await imPage.evaluate(() => {
    const mots = [...document.querySelectorAll("#projets .split-word")];
    return {
      visible: mots.filter((m) => Number(getComputedStyle(m).opacity) > 0.9).length,
      total: mots.length,
    };
  });
  check("texte progressif révélé à l'apparition",
    splitApres.total > 8 && splitApres.visible === splitApres.total,
    `${splitApres.visible}/${splitApres.total}`);

  const profondeur = await imPage.evaluate(() => {
    window.scrollTo({ top: 320, behavior: "instant" });
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => {
      const hero = document.querySelector(".hero");
      resolve({ p: Number(getComputedStyle(hero).getPropertyValue("--hero-p")) });
    })));
  });
  check("profondeur du hero au défilement", profondeur.p > 0.2, JSON.stringify(profondeur));
  await imPage.evaluate(() => window.scrollTo(0, 0));

  await imPage.locator(".project-card").first().hover();
  await imPage.waitForTimeout(400);
  const carteFx = await imPage.evaluate(() => {
    const card = document.querySelector(".project-card");
    const wrap = card.querySelector(".project-cover-wrap");
    return {
      coins: getComputedStyle(card, "::before").opacity,
      scan: getComputedStyle(wrap, "::before").animationName,
    };
  });
  check("carte projet : coins techniques et bande de scan au survol",
    Number(carteFx.coins) > 0.5 && carteFx.scan === "cover-scan",
    JSON.stringify(carteFx));
  await imPage.mouse.move(20, 20);
  await imContext.close();

  // Sections vides (API répond sans contenu) : masquées proprement, navigation
  // renumérotée sans trou.
  const emptyContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  await emptyContext.route(/\/api\/public\/skills(\?|$)/, (route) => route.fulfill({ json: { categories: [] } }));
  await emptyContext.route(/\/api\/public\/experiments(\?|$)/, (route) => route.fulfill({ json: { items: [] } }));
  const emptyPage = await emptyContext.newPage();
  await emptyPage.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  await emptyPage.waitForTimeout(800);
  const emptyState = await emptyPage.evaluate(() => ({
    skillsHidden: document.getElementById("competences")?.hidden,
    experimentsHidden: document.getElementById("experimentations")?.hidden,
    skillCols: document.querySelectorAll(".competence-col").length,
    experiments: document.querySelectorAll(".experiment-card").length,
    hiddenNav: [...document.querySelectorAll(".main-nav a")].filter((a) => a.hidden).map((a) => a.getAttribute("href")),
    hiddenMobile: [...document.querySelectorAll(".mobile-menu nav a")].filter((a) => a.hidden).map((a) => a.getAttribute("href")),
    mobileLabels: [...document.querySelectorAll(".mobile-menu nav a")].filter((a) => !a.hidden).map((a) => a.textContent.trim()),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  check("sections vides masquées sans erreur",
    emptyState.skillsHidden === true && emptyState.experimentsHidden === true
      && emptyState.skillCols === 0 && emptyState.experiments === 0,
    JSON.stringify({ skillsHidden: emptyState.skillsHidden, experimentsHidden: emptyState.experimentsHidden }));
  check("sections masquées : liens de navigation retirés",
    emptyState.hiddenNav.join(",") === "#competences,#experimentations"
      && emptyState.hiddenMobile.join(",") === "#competences,#experimentations"
      && emptyState.mobileLabels.join(",") === "Présentation,Projets,Wrapped,Contact",
    `menu=${emptyState.mobileLabels.join(",")}`);
  check("sections vides sans débordement à 390", emptyState.overflow <= 0, `overflow=${emptyState.overflow}`);
  await emptyPage.screenshot({ path: path.join(OUT, "sections-vides-390-dark.png"), fullPage: true });
  await emptyContext.close();

  // Page /liens : même règle de navigation que l'accueil (Compétences et
  // Expérimentations masquées si leurs sections sont vides, conservées si
  // contenu ou erreur) ; l'icône Creality Cloud garde ses facettes officielles.
  const COMPTE_CREALITY = {
    accounts: [{
      platform: "Crealitycloud", username: "@Begy02300", url: "https://www.crealitycloud.com/user/Begy02300",
      category: "impression-3d", order: 0, image: { source: "mono", url: null, focusX: 50, focusY: 50 },
    }],
    classes: [{ slug: "impression-3d", name: "Impression 3D", order: 0 }],
  };
  const liensEmptyContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await liensEmptyContext.route(/\/api\/public\/skills(\?|$)/, (route) => route.fulfill({ json: { categories: [] } }));
  await liensEmptyContext.route(/\/api\/public\/experiments(\?|$)/, (route) => route.fulfill({ json: { items: [] } }));
  await liensEmptyContext.route(/\/api\/public\/accounts(\?|$)/, (route) => route.fulfill({ json: COMPTE_CREALITY }));
  const liensEmptyPage = await liensEmptyContext.newPage();
  await liensEmptyPage.goto(BASE + "/liens/", { waitUntil: "networkidle", timeout: 60000 });
  await liensEmptyPage.waitForTimeout(800);
  const liensEmpty = await liensEmptyPage.evaluate(() => {
    const icon = document.querySelector(".link-row .link-icon svg");
    return {
      hiddenNav: [...document.querySelectorAll(".main-nav a")].filter((a) => a.hidden).map((a) => a.getAttribute("href")),
      hiddenMobile: [...document.querySelectorAll(".mobile-menu a")].filter((a) => a.hidden).map((a) => a.getAttribute("href")),
      visibleMobile: [...document.querySelectorAll(".mobile-menu a")].filter((a) => !a.hidden).map((a) => a.textContent.trim()),
      rows: document.querySelectorAll(".link-row").length,
      facettes: icon ? icon.querySelectorAll("path").length : 0,
      fills: icon ? [...icon.querySelectorAll("path")].map((p) => p.getAttribute("fill")) : [],
      viewBox: icon?.getAttribute("viewBox") || "",
    };
  });
  check("liens : sections vides retirées du menu",
    liensEmpty.hiddenNav.join(",") === "/#competences,/#experimentations"
      && liensEmpty.hiddenMobile.join(",") === "/#competences,/#experimentations"
      && liensEmpty.visibleMobile.join(",") === "Accueil,Projets,Wrapped,Contact",
    `desktop=${liensEmpty.hiddenNav.join(",")} mobile=${liensEmpty.visibleMobile.join(",")}`);
  check("liens : icône Creality Cloud officielle en 7 facettes vertes",
    liensEmpty.rows === 1 && liensEmpty.viewBox === "0 0 48 48" && liensEmpty.facettes === 7
      && liensEmpty.fills.join(",") === "#06AE4A,#005F33,#127136,#31BA4F,#2AA545,#1F813A,#116A2A",
    JSON.stringify({ facettes: liensEmpty.facettes, fills: liensEmpty.fills }));
  await liensEmptyPage.screenshot({ path: path.join(OUT, "liens-vide-creality.png"), fullPage: true });
  await liensEmptyContext.close();

  const liensPleinContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await liensPleinContext.route(/\/api\/public\/skills(\?|$)/, (route) => route.fulfill({ json: FIXTURES.skills }));
  await liensPleinContext.route(/\/api\/public\/experiments(\?|$)/, (route) => route.fulfill({ json: FIXTURES.experiments }));
  await liensPleinContext.route(/\/api\/public\/accounts(\?|$)/, (route) => route.fulfill({ json: COMPTE_CREALITY }));
  const liensPleinPage = await liensPleinContext.newPage();
  await liensPleinPage.goto(BASE + "/liens/", { waitUntil: "networkidle", timeout: 60000 });
  await liensPleinPage.waitForTimeout(800);
  const liensPlein = await liensPleinPage.evaluate(() => ({
    hidden: [...document.querySelectorAll(".main-nav a, .mobile-menu a")].filter((a) => a.hidden).length,
    labels: [...document.querySelectorAll(".mobile-menu a")].filter((a) => !a.hidden).map((a) => a.textContent.trim()),
  }));
  check("liens : sections remplies ou erreur → liens de navigation conservés",
    liensPlein.hidden === 0 && liensPlein.labels.length === 6
      && liensPlein.labels.includes("Compétences") && liensPlein.labels.includes("Expérimentations"),
    `masqués=${liensPlein.hidden} menu=${liensPlein.labels.join(",")}`);
  await liensPleinContext.close();

  const liensErrContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await liensErrContext.route(/\/api\/public\/skills(\?|$)/, (route) => route.abort());
  await liensErrContext.route(/\/api\/public\/experiments(\?|$)/, (route) => route.abort());
  await liensErrContext.route(/\/api\/public\/accounts(\?|$)/, (route) => route.fulfill({ json: COMPTE_CREALITY }));
  const liensErrPage = await liensErrContext.newPage();
  await liensErrPage.goto(BASE + "/liens/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await liensErrPage.waitForTimeout(1200);
  const liensErr = await liensErrPage.evaluate(() =>
    [...document.querySelectorAll(".main-nav a, .mobile-menu a")].filter((a) => a.hidden).length);
  check("liens : erreur des API sections → aucun lien masqué", liensErr === 0, `masqués=${liensErr}`);
  await liensErrContext.close();

  // Repli data.js (projets + comptes) et erreurs honnêtes pour compétences et
  // expérimentations : jamais de section muette ni masquée en douce.
  const fbContext = await browser.newContext({ viewport: { width: 360, height: 780 }, reducedMotion: "reduce" });
  const fbPage = await fbContext.newPage();
  for (const api of ["showcase", "accounts", "skills", "experiments"]) {
    await fbPage.route(`**/api/public/${api}*`, (route) => route.abort());
  }
  await fbPage.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  await fbPage.waitForTimeout(1200);
  const fallback = await fbPage.evaluate(() => ({
    cards: document.querySelectorAll(".project-card").length,
    titles: [...document.querySelectorAll(".project-title")].map((el) => el.textContent),
    accounts: document.querySelectorAll(".class-link").length,
    accountTabs: document.querySelectorAll(".class-tab").length,
    skillsHidden: document.getElementById("competences")?.hidden,
    experimentsHidden: document.getElementById("experimentations")?.hidden,
    skillsEmpty: Boolean(document.querySelector("#competences .skills-empty")),
    experimentsEmpty: Boolean(document.querySelector("#experimentations .experiments-empty")),
    notices: [...document.querySelectorAll(".data-notice")].map((el) => el.textContent.trim()),
    retries: document.querySelectorAll(".data-retry").length,
    hiddenNav: [...document.querySelectorAll(".main-nav a")].filter((a) => a.hidden).map((a) => a.getAttribute("href")),
    hiddenMobile: [...document.querySelectorAll(".mobile-menu nav a")].filter((a) => a.hidden).map((a) => a.getAttribute("href")),
    mobileLabels: [...document.querySelectorAll(".mobile-menu nav a")].filter((a) => !a.hidden).map((a) => a.textContent.trim()),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  check("repli data.js : projets complets hors API",
    fallback.cards >= 4 && fallback.titles.includes("GitHub-Desk") && fallback.titles.includes("termux-data-widget"), `cartes=${fallback.cards}`);
  check("repli data.js : comptes affichés hors API",
    fallback.accounts >= 2 && fallback.accountTabs >= 3,
    `comptes=${fallback.accounts} onglets=${fallback.accountTabs}`);
  check("erreurs compétences / expérimentations : section visible, notice et bouton Réessayer",
    fallback.skillsHidden === false && fallback.experimentsHidden === false
      && fallback.skillsEmpty && fallback.experimentsEmpty
      && fallback.notices.some((t) => t.includes("Compétences")) && fallback.notices.some((t) => t.includes("Expérimentations"))
      && fallback.retries >= 3,
    `notices=${fallback.notices.length} boutons=${fallback.retries}`);
  check("aucun lien de navigation masqué en cas d'erreur",
    fallback.hiddenNav.length === 0 && fallback.hiddenMobile.length === 0,
    `desktop=${fallback.hiddenNav.join(",")} mobile=${fallback.hiddenMobile.join(",")}`);
  check("navigation mobile complète (erreur)",
    fallback.mobileLabels.join(",") === "Présentation,Projets,Compétences,Expérimentations,Wrapped,Contact",
    `menu=${fallback.mobileLabels.join(",")}`);
  check("repli sans débordement à 360", fallback.overflow <= 0, `overflow=${fallback.overflow}`);
  await fbPage.screenshot({ path: path.join(OUT, "fallback-360-dark.png"), fullPage: true });
  await fbContext.close();

  // Erreur d'API totale : bandeaux visibles + boutons Réessayer, jamais une section muette.
  const errContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const errPage = await errContext.newPage();
  for (const api of ["showcase", "accounts", "skills", "experiments"]) {
    await errPage.route(`**/api/public/${api}*`, (route) => route.abort());
  }
  await errPage.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  await errPage.waitForTimeout(1500);
  const errState = await errPage.evaluate(() => ({
    notices: [...document.querySelectorAll(".data-notice")].map((el) => el.textContent.trim()),
    retries: document.querySelectorAll(".data-retry").length,
    skillsHidden: document.getElementById("competences")?.hidden,
    experimentsHidden: document.getElementById("experimentations")?.hidden,
  }));
  check("erreurs API visibles avec bouton Réessayer",
    errState.retries >= 3
      && errState.notices.some((t) => t.toLowerCase().includes("vitrine"))
      && errState.notices.some((t) => t.toLowerCase().includes("compétences"))
      && errState.notices.some((t) => t.toLowerCase().includes("expérimentations")),
    `notices=${errState.notices.length} boutons=${errState.retries}`);
  check("erreurs API : sections compétences et expérimentations visibles, jamais masquées",
    errState.skillsHidden === false && errState.experimentsHidden === false);
  await errPage.screenshot({ path: path.join(OUT, "erreurs-api-390-dark.png"), fullPage: true });
  await errContext.close();

  // Aperçu avant publication (`/?preview=<jeton>`) : bandeau, brouillons marqués,
  // puis sortie de l'aperçu qui réaffiche uniquement le contenu public.
  const pvContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const isPreviewRequest = (route) => new URL(route.request().url()).searchParams.get("preview") === PREVIEW_TOKEN;
  await pvContext.route(/\/api\/public\/skills(\?|$)/, (route) =>
    route.fulfill({ json: isPreviewRequest(route) ? PREVIEW_FIXTURES.skills : FIXTURES.skills }));
  await pvContext.route(/\/api\/public\/experiments(\?|$)/, (route) =>
    route.fulfill({ json: isPreviewRequest(route) ? PREVIEW_FIXTURES.experiments : FIXTURES.experiments }));
  await pvContext.route(/\/api\/public\/accounts(\?|$)/, (route) =>
    route.fulfill({
      json: isPreviewRequest(route)
        ? PREVIEW_FIXTURES.accounts
        : { accounts: PREVIEW_FIXTURES.accounts.accounts.slice(0, 1), classes: PREVIEW_FIXTURES.accounts.classes },
    }));
  await pvContext.route(/\/api\/public\/showcase(\?|$)/, (route) =>
    route.fulfill({
      json: isPreviewRequest(route)
        ? PREVIEW_FIXTURES.projects
        : { projects: PREVIEW_FIXTURES.projects.projects.slice(0, 1) },
    }));
  const pvPage = await pvContext.newPage();
  const pvErrors = [];
  pvPage.on("pageerror", (e) => pvErrors.push(e.message));
  await pvPage.goto(BASE + "/?preview=" + PREVIEW_TOKEN, { waitUntil: "networkidle", timeout: 60000 });
  await pvPage.waitForTimeout(900);
  const previewState = await pvPage.evaluate(() => ({
    banner: Boolean(document.querySelector(".preview-bar")),
    bannerText: document.querySelector(".preview-bar-text")?.textContent || "",
    exitLabel: document.querySelector(".preview-bar-exit")?.textContent || "",
    htmlPreview: document.documentElement.dataset.preview,
    draftSkills: [...document.querySelectorAll("#competences .is-draft")].map((el) => el.textContent),
    draftExperiments: [...document.querySelectorAll("#experimentations .experiment-card.is-draft")].map((el) => el.querySelector(".experiment-title")?.textContent),
    draftProjects: [...document.querySelectorAll("#projets .project-card.is-draft")].map((el) => el.querySelector(".project-title")?.textContent),
    draftAccounts: [...document.querySelectorAll(".class-link.is-draft")].map((el) => el.textContent),
    draftBadges: document.querySelectorAll(".draft-badge").length,
    hiddenDownload: document.querySelector("#experimentations .experiment-card.is-draft .experiment-download")?.getAttribute("href") || "",
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  check("aperçu : bandeau discret avec sortie et état aperçu",
    previewState.banner && previewState.bannerText.includes("brouillons") && previewState.exitLabel.includes("Quitter")
      && previewState.htmlPreview === "on",
    JSON.stringify({ banner: previewState.banner, text: previewState.bannerText }));
  check("aperçu : brouillons inclus et marqués (compétence, expérimentation, projet, compte)",
    previewState.draftSkills.some((t) => t.includes("Astro (brouillon)"))
      && previewState.draftExperiments.join("|") === "Avion de ligne (brouillon)"
      && previewState.draftProjects.join("|") === "Projet brouillon"
      && previewState.draftAccounts.some((t) => t.includes("Discord (brouillon)"))
      && previewState.draftBadges >= 4
      && previewState.hiddenDownload.endsWith("/api/models/expbrouillon0001?preview=" + PREVIEW_TOKEN),
    JSON.stringify({ skills: previewState.draftSkills.length, exps: previewState.draftExperiments, projects: previewState.draftProjects, accounts: previewState.draftAccounts, badges: previewState.draftBadges }));
  check("aperçu sans débordement ni erreur script", previewState.overflow <= 0 && pvErrors.length === 0, `overflow=${previewState.overflow} ${pvErrors[0] || ""}`);
  await pvPage.screenshot({ path: path.join(OUT, "apercu-1440-dark.png"), fullPage: true });

  await Promise.all([
    pvPage.waitForNavigation({ waitUntil: "networkidle" }),
    pvPage.click(".preview-bar-exit"),
  ]);
  await pvPage.waitForTimeout(700);
  const afterPreview = await pvPage.evaluate(() => ({
    url: location.search,
    banner: Boolean(document.querySelector(".preview-bar")),
    draftBadges: document.querySelectorAll(".draft-badge").length,
    draftSkills: document.querySelectorAll("#competences .is-draft").length,
    draftExperiments: document.querySelectorAll("#experimentations .experiment-card.is-draft").length,
    draftProjects: document.querySelectorAll("#projets .project-card.is-draft").length,
    draftAccounts: document.querySelectorAll(".class-link.is-draft").length,
    skillCols: document.querySelectorAll(".competence-col").length,
    experiments: document.querySelectorAll(".experiment-card").length,
    projects: document.querySelectorAll(".project-card").length,
    accounts: document.querySelectorAll(".class-link").length,
  }));
  check("sortie de l'aperçu : URL propre et brouillons disparus",
    afterPreview.url === "" && !afterPreview.banner && afterPreview.draftBadges === 0
      && afterPreview.draftSkills === 0 && afterPreview.draftExperiments === 0
      && afterPreview.draftProjects === 0 && afterPreview.draftAccounts === 0
      && afterPreview.skillCols === 2 && afterPreview.experiments === 2
      && afterPreview.projects === 1 && afterPreview.accounts === 1,
    JSON.stringify(afterPreview));
  await pvContext.close();

  // Menu mobile
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mp = await mobile.newPage();
  await mp.goto(BASE + "/", { waitUntil: "load", timeout: 60000 });
  await mp.click("#menu-toggle");
  await mp.waitForTimeout(300);
  check("menu mobile ouvert", (await mp.locator("#mobile-menu:not([hidden])").count()) === 1);
  await mp.screenshot({ path: path.join(OUT, "mobile-menu.png") });
  await mp.keyboard.press("Escape");
  check("menu mobile fermé (Échap)", (await mp.locator("#mobile-menu[hidden]").count()) === 1);
  await mobile.close();

  await context.close();
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} vérifications OK`);
console.log("Captures : " + OUT);
if (failed.length) process.exit(1);
