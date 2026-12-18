// Vérification visuelle et fonctionnelle du site public v2 (serveur local).
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8796").replace(/\/$/, "");
const OUT = path.join(process.env.TEMP || ".", "opencode", "phase1");
fs.mkdirSync(OUT, { recursive: true });
const executablePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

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
    try { localStorage.setItem("begy-motion", "full"); } catch { /* stockage indisponible */ }
  });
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
  const placeholders = await page.evaluate(() => ({
    count: document.getElementById("projects-count")?.textContent || "",
    time: document.getElementById("local-time")?.textContent || "",
    hero: document.getElementById("hero-projects")?.textContent || "",
    presence: document.getElementById("presence-text")?.textContent || "",
  }));
  check("aucun placeholder bloqué (compteur, heure, vitrine, présence)",
    placeholders.count !== "—" && /^\d{2}:\d{2}$/.test(placeholders.time)
      && !placeholders.hero.includes("Chargement") && !placeholders.presence.includes("Connexion au statut"),
    JSON.stringify(placeholders));
  // Espaces collés corrigés : « Basé àFrance », « On construitquelque chose », « 01Présentation ».
  const glued = await page.evaluate(() => {
    const norm = (value) => (value || "").replace(/\s+/g, " ").trim();
    return {
      facts: norm(document.querySelector(".hero-facts")?.innerText),
      contact: norm(document.getElementById("contact-title")?.innerText),
      mobile: norm(document.querySelector(".mobile-menu nav a")?.innerText),
      count: norm(document.querySelector("#projets .count-pill")?.innerText),
      pieces: norm(document.querySelector("#experimentations .count-pill")?.innerText),
    };
  });
  // innerText renvoie le texte transformé par `text-transform: uppercase`.
  check("textes sans espaces collés",
    /basé à\s+france/i.test(glued.facts)
      && !/basé àfrance/i.test(glued.facts)
      && /on construit\s+quelque chose/i.test(glued.contact)
      && /^01\s+présentation$/i.test(glued.mobile),
    JSON.stringify({ facts: glued.facts, contact: glued.contact, mobile: glued.mobile }));
  check("compteurs par défaut sans tiret cadratin",
    /^\d+ projets publiés$/i.test(glued.count) && /^\d+ pièces$/i.test(glued.pieces),
    `${glued.count} | ${glued.pieces}`);

  // Scène 3D Three.js : canvas réellement dimensionné, module vendor local chargé.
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

  // Mode léger : un clic coupe la scène 3D, un second la rétablit.
  await page.click("#motion-toggle");
  await page.waitForTimeout(400);
  const liteMode = await page.evaluate(() => ({
    motion: document.documentElement.dataset.motion,
    pressed: document.getElementById("motion-toggle")?.getAttribute("aria-pressed"),
    display: getComputedStyle(document.getElementById("hero-canvas")).display,
  }));
  check("mode léger : scène 3D masquée",
    liteMode.motion === "lite" && liteMode.pressed === "true" && liteMode.display === "none",
    JSON.stringify(liteMode));
  await page.click("#motion-toggle");
  await page.waitForTimeout(500);
  const fullMode = await page.evaluate(() => ({
    motion: document.documentElement.dataset.motion,
    pressed: document.getElementById("motion-toggle")?.getAttribute("aria-pressed"),
    display: getComputedStyle(document.getElementById("hero-canvas")).display,
  }));
  check("mode complet : scène 3D rétablie",
    fullMode.motion === "full" && fullMode.pressed === "false" && fullMode.display !== "none",
    JSON.stringify(fullMode));

  // Immersion (18/12/2026) : curseur d'accent, anneau réactif, aimant.
  await page.mouse.move(700, 420);
  await page.waitForTimeout(120);
  const curseur = await page.evaluate(() => ({
    actif: document.documentElement.classList.contains("cursor-on"),
    dot: Boolean(document.querySelector(".cursor-dot")),
    ring: Boolean(document.querySelector(".cursor-ring")),
    transform: document.querySelector(".cursor-ring")?.style.transform || "",
  }));
  check("curseur d'accent actif au pointeur fin",
    curseur.actif && curseur.dot && curseur.ring && curseur.transform.includes("translate3d"),
    JSON.stringify(curseur));
  const lien = await page.locator(".main-nav a").first().boundingBox();
  await page.mouse.move(lien.x + lien.width / 2, lien.y + lien.height / 2);
  await page.waitForTimeout(120);
  check("anneau élargi sur un élément interactif",
    await page.evaluate(() => document.documentElement.classList.contains("cursor-hot")));
  const aimant = await page.locator(".hero-actions .btn-primary").first().boundingBox();
  await page.mouse.move(aimant.x + aimant.width / 2 + 3, aimant.y + aimant.height / 2 + 2);
  await page.waitForTimeout(120);
  check("bouton aimanté par le pointeur",
    await page.evaluate(() => Boolean(document.querySelector(".hero-actions .btn-primary")?.style.transform)));
  await page.mouse.move(700, 420);
  await page.click("#motion-toggle");
  await page.waitForTimeout(300);
  check("mode léger : curseur d'accent coupé",
    await page.evaluate(() => !document.documentElement.classList.contains("cursor-on")));
  await page.click("#motion-toggle");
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
    gallery: document.querySelectorAll(".gallery-card").length,
  }));
  check("une seule section projets, anciens ids absents", sections.projects === 1 && sections.old === 0);
  check("cartes projets rendues", sections.cards > 0, `cartes=${sections.cards}`);
  check("compétences rendues", sections.skills > 0 && sections.skillsHidden === false, `colonnes=${sections.skills}`);
  const skillButtons = await page.locator(".competence-project").count();
  check("compétences reliées aux projets", skillButtons > 0, `liens=${skillButtons}`);
  if (skillButtons) {
    await page.locator(".competence-project").first().click();
    await page.waitForTimeout(400);
    check("compétence : clic sur un projet ouvre son détail", (await page.locator("#showcase-detail[open]").count()) === 1);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  check("expérimentations rendues", sections.gallery > 0 && sections.galleryHidden === false, `images=${sections.gallery}`);

  const fonts = await page.evaluate(() => ({
    loaded: [...document.fonts].every((font) => font.status === "loaded"),
    display: document.fonts.check('16px "Big Shoulders Display"'),
    body: document.fonts.check('16px "Hanken Grotesk"'),
    mono: document.fonts.check('16px "JetBrains Mono"'),
    aliasFont: getComputedStyle(document.querySelector(".hero-wordmark .wm-letter")).fontFamily,
  }));
  check("polices latines auto-hébergées chargées", fonts.loaded && fonts.display && fonts.body && fonts.mono, fonts.aliasFont);

  const wrapped = await page.request.get(BASE + "/wrapped/");
  check("page /wrapped/ accessible", wrapped.ok() && (await wrapped.text()).includes("Wrapped"));

  const hero = await page.evaluate(() => {
    const mark = document.querySelector(".hero-wordmark");
    const rect = mark.getBoundingClientRect();
    return {
      text: Math.round(rect.width),
      box: Math.round(mark.parentElement.getBoundingClientRect().width),
      height: Math.round(rect.height),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  check("wordmark BEGY02300 rendu et contenu",
    hero.text > 100 && hero.text <= hero.box + 1 && hero.height > 40 && hero.overflow <= 0,
    `largeur=${hero.text}px boîte=${hero.box}px hauteur=${hero.height}px`);
  // Les <use> clonent le lettrage : sans propriétés héritées sur le SVG,
  // le BEGY retombait à 16 px (bug vu en production le 18/12/2026).
  const glyph = await page.evaluate(() => {
    const box = document.querySelector(".wm-front use").getBBox();
    return { w: Math.round(box.width), h: Math.round(box.height), font: getComputedStyle(document.querySelector(".wm-front use")).fontSize };
  });
  check("wordmark : lettrage dimensionné (pas la taille par défaut)",
    glyph.w > 200 && glyph.h > 100 && parseFloat(glyph.font) > 100,
    `glyphe=${glyph.w}×${glyph.h} police=${glyph.font}`);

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

  // Recherche de comptes : toujours visible et filtrée dès la première frappe.
  // On cherche la plateforme du premier compte affiché pour rester valable
  // quelle que soit la base locale (snapshot public ou données de test).
  const searchVisible = await page.locator("#accounts-search").isVisible();
  check("recherche de comptes toujours visible", searchVisible);
  const needle = await page.evaluate(() => (document.querySelector(".class-link-platform")?.textContent || "").trim());
  const totalLinks = await page.locator(".class-link").count();
  await page.fill("#account-filter", needle);
  await page.waitForTimeout(250);
  const filtered = await page.evaluate(() => ({
    links: document.querySelectorAll(".class-link").length,
    text: document.getElementById("class-links")?.innerText || "",
  }));
  check("recherche de comptes immédiate",
    searchVisible && Boolean(needle) && filtered.links >= 1 && filtered.links <= totalLinks
      && filtered.text.toLowerCase().includes(needle.toLowerCase()),
    `filtre="${needle}" liens=${filtered.links}/${totalLinks}`);
  await page.fill("#account-filter", "zzz-introuvable");
  await page.waitForTimeout(250);
  const emptySearch = await page.evaluate(() => document.querySelector("#class-preview .accounts-empty")?.textContent || "");
  check("recherche de comptes sans résultat : message clair", emptySearch.includes("Aucun compte"), emptySearch);
  await page.fill("#account-filter", "");
  await page.waitForTimeout(250);

  // Lisibilité : plancher de 12 px, descriptions à 14 px.
  const typography = await page.evaluate(() => {
    const selectors = [".project-summary", ".about-pillars p", ".domain-desc", ".gallery-card figcaption", ".class-link-user", ".footer-meta", ".console-empty"];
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
  const summaries = typography.filter(([selector]) => selector === ".project-summary");
  check("aucun texte sous 12 px", tooSmall.length === 0, tooSmall.slice(0, 4).map(([s, px]) => `${s} ${px}px`).join(" | "));
  check("descriptions à 14 px minimum", summaries.length > 0 && summaries.every(([, px]) => px >= 14),
    summaries.map(([, px]) => `${px}px`).join(" "));

  // Zones tactiles : contrôles interactifs du site ≥ 40 px.
  const targets = await page.evaluate(() => {
    const selectors = [".main-nav a", ".icon-btn", ".btn", ".class-tab", ".class-link", ".project-links a", ".detail-btn", ".showcase-filter", ".footer-row a", ".about-extra"];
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

  // Lightbox
  await page.locator(".gallery-card").first().click();
  await page.waitForTimeout(500);
  check("lightbox expérimentation", (await page.locator("#lightbox[open]").count()) === 1);
  await page.keyboard.press("Escape");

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
      if (w === 360 && theme === "dark") {
        const fit = await p.evaluate(() => {
          const mark = document.querySelector(".hero-wordmark");
          return { text: Math.round(mark.getBoundingClientRect().width), box: Math.round(mark.parentElement.getBoundingClientRect().width) };
        });
        check("wordmark BEGY02300 contenu à 360", fit.text <= fit.box + 1 && fit.text > 50, `largeur=${fit.text}px boîte=${fit.box}px`);
      }
      await ctx.close();
    }
  }

  // Immersion v2 (18/12/2026) : profondeur du hero, texte progressif, terminal
  // honnête, balayage des cartes. Contexte neuf pour observer l'état initial
  // avant révélation.
  const imContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await imContext.addInitScript(() => {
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
    splitAvant.count > 8 && splitAvant.opacity === "0" && splitAvant.texte.startsWith("Voici les projets"),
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
      resolve({
        p: Number(getComputedStyle(hero).getPropertyValue("--hero-p")),
        console: getComputedStyle(document.querySelector(".hero-console")).translate,
      });
    })));
  });
  check("profondeur du hero au défilement",
    profondeur.p > 0.2 && profondeur.console !== "none" && profondeur.console.includes("px"),
    JSON.stringify(profondeur));
  await imPage.evaluate(() => window.scrollTo(0, 0));

  const bootPret = await imPage.waitForFunction(
    () => /3D/.test(document.getElementById("boot-line")?.textContent || ""),
    null, { timeout: 12000 },
  ).then(() => true).catch(() => false);
  check("terminal de la console : état réel de la scène",
    bootPret && /active/.test(await imPage.textContent("#boot-line")),
    await imPage.textContent("#boot-line"));
  await imPage.click("#motion-toggle");
  await imPage.waitForTimeout(900);
  check("terminal : scène en pause en mode léger",
    /pause/.test(await imPage.textContent("#boot-line")),
    await imPage.textContent("#boot-line"));
  await imPage.click("#motion-toggle");
  await imPage.waitForTimeout(400);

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

  // Repli hors API : les tableaux de data.js prennent le relais. Toutes les
  // sections restent visibles et numérotées, y compris « Expérimentations »
  // quand la galerie D1 est vide.
  const fbContext = await browser.newContext({ viewport: { width: 360, height: 780 }, reducedMotion: "reduce" });
  const fbPage = await fbContext.newPage();
  await fbPage.route("**/api/public/showcase", (route) => route.abort());
  await fbPage.route("**/api/public/gallery", (route) => route.fulfill({ json: { items: [] } }));
  await fbPage.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  await fbPage.waitForTimeout(1200);
  const fallback = await fbPage.evaluate(() => ({
    cards: document.querySelectorAll(".project-card").length,
    titles: [...document.querySelectorAll(".project-title")].map((el) => el.textContent),
    gallery: document.querySelectorAll(".gallery-card").length,
    galleryHidden: document.getElementById("experimentations")?.hidden,
    skills: document.querySelectorAll(".competence-col").length,
    hiddenNav: [...document.querySelectorAll(".main-nav a")].filter((a) => a.hidden).map((a) => a.getAttribute("href")),
    hiddenMobile: [...document.querySelectorAll(".mobile-menu nav a")].filter((a) => a.hidden).map((a) => a.getAttribute("href")),
    mobileNumbers: [...document.querySelectorAll(".mobile-menu nav a")].filter((a) => !a.hidden).map((a) => a.querySelector("span")?.textContent),
    indexes: [...document.querySelectorAll("main > section[id]:not([hidden]) .index")].map((el) => el.textContent),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  check("repli data.js : projets complets hors API",
    fallback.cards >= 4 && fallback.titles.includes("GitHub-Desk") && fallback.titles.includes("termux-data-widget"), `cartes=${fallback.cards}`);
  check("expérimentations visibles même sans galerie D1",
    fallback.gallery >= 4 && fallback.galleryHidden === false, `pièces=${fallback.gallery}`);
  check("compétences visibles en repli", fallback.skills > 0, `colonnes=${fallback.skills}`);
  check("aucun lien de navigation masqué",
    fallback.hiddenNav.length === 0 && fallback.hiddenMobile.length === 0,
    `desktop=${fallback.hiddenNav.join(",")} mobile=${fallback.hiddenMobile.join(",")}`);
  check("numérotation des sections sans trou",
    fallback.mobileNumbers.join(",") === "01,02,03,04,05,06"
      && fallback.indexes.join("|").startsWith("01 / Sélection|02 / Savoir-faire|03 / Atelier|04 / Le contexte|05 / Contact"),
    `menu=${fallback.mobileNumbers.join(",")} index=${fallback.indexes.join("|")}`);
  check("repli sans débordement à 360", fallback.overflow <= 0, `overflow=${fallback.overflow}`);
  await fbPage.screenshot({ path: path.join(OUT, "fallback-360-dark.png"), fullPage: true });
  await fbContext.close();

  // Erreur d'API : bandeau visible + bouton Réessayer, jamais une section muette.
  const errContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const errPage = await errContext.newPage();
  await errPage.route("**/api/public/showcase", (route) => route.abort());
  await errPage.route("**/api/public/gallery", (route) => route.abort());
  await errPage.route("**/api/public/accounts", (route) => route.abort());
  await errPage.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  await errPage.waitForTimeout(1500);
  const errState = await errPage.evaluate(() => ({
    notices: [...document.querySelectorAll(".data-notice")].map((el) => el.textContent.trim()),
    retries: document.querySelectorAll(".data-retry").length,
    galleryHidden: document.getElementById("experimentations")?.hidden,
  }));
  check("erreurs API visibles avec bouton Réessayer",
    errState.retries >= 2
      && errState.notices.some((t) => t.toLowerCase().includes("vitrine"))
      && errState.notices.some((t) => t.toLowerCase().includes("expérimentations")),
    `notices=${errState.notices.length} boutons=${errState.retries}`);
  check("erreur galerie : section visible, jamais masquée", errState.galleryHidden === false);
  await errPage.screenshot({ path: path.join(OUT, "erreurs-api-390-dark.png"), fullPage: true });
  await errContext.close();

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
