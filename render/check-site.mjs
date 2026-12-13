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

const browser = await chromium.launch({ executablePath, args: ["--no-sandbox"] });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  await page.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1800);

  check("aucune erreur console", errors.length === 0, errors.slice(0, 4).join(" | "));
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
    aliasFont: getComputedStyle(document.getElementById("alias")).fontFamily,
  }));
  check("polices latines auto-hébergées chargées", fonts.loaded && fonts.display && fonts.body && fonts.mono, fonts.aliasFont);

  const wrapped = await page.request.get(BASE + "/wrapped/");
  check("page /wrapped/ accessible", wrapped.ok() && (await wrapped.text()).includes("Wrapped"));

  const hero = await page.evaluate(() => {
    const alias = document.getElementById("alias");
    const range = document.createRange();
    range.selectNodeContents(alias);
    return {
      text: Math.round(range.getBoundingClientRect().width),
      box: alias.clientWidth,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  check("titre BEGY02300 contenu", hero.text <= hero.box + 1 && hero.overflow <= 0, `texte=${hero.text}px boîte=${hero.box}px`);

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
    const selectors = [".main-nav a", ".icon-btn", ".btn", ".class-tab", ".class-link", ".project-links a", ".detail-btn", ".showcase-filter", ".footer-row a", ".about-extra", ".console-links a"];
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
          const alias = document.getElementById("alias");
          const range = document.createRange();
          range.selectNodeContents(alias);
          return { text: Math.round(range.getBoundingClientRect().width), box: alias.clientWidth };
        });
        check("titre BEGY02300 contenu à 360", fit.text <= fit.box + 1, `texte=${fit.text}px boîte=${fit.box}px`);
      }
      await ctx.close();
    }
  }

  // Sections vides : liens de navigation masqués et numérotation resserrée.
  // On bloque la vitrine (donc pas de compétences dérivées) et on renvoie une
  // galerie réellement vide (pas une erreur : une erreur doit rester visible).
  const fbContext = await browser.newContext({ viewport: { width: 360, height: 780 }, reducedMotion: "reduce" });
  const fbPage = await fbContext.newPage();
  await fbPage.route("**/api/public/showcase", (route) => route.abort());
  await fbPage.route("**/api/public/gallery", (route) => route.fulfill({ json: { items: [] } }));
  await fbPage.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  await fbPage.waitForTimeout(1200);
  const fallback = await fbPage.evaluate(() => ({
    cards: document.querySelectorAll(".project-card").length,
    titles: [...document.querySelectorAll(".project-title")].map((el) => el.textContent),
    hiddenNav: [...document.querySelectorAll(".main-nav a")].filter((a) => a.hidden).map((a) => a.getAttribute("href")),
    hiddenMobile: [...document.querySelectorAll(".mobile-menu nav a")].filter((a) => a.hidden).map((a) => a.getAttribute("href")),
    mobileNumbers: [...document.querySelectorAll(".mobile-menu nav a")].filter((a) => !a.hidden).map((a) => a.querySelector("span")?.textContent),
    indexes: [...document.querySelectorAll("main > section[id]:not([hidden]) .index")].map((el) => el.textContent),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  check("repli profile.js.repositories", fallback.cards >= 1 && fallback.titles.includes("GitHub-Desk"), `cartes=${fallback.cards}`);
  check("liens des sections vides masqués",
    fallback.hiddenNav.includes("#experimentations") && fallback.hiddenMobile.includes("#experimentations"),
    `desktop=${fallback.hiddenNav.join(",")} mobile=${fallback.hiddenMobile.join(",")}`);
  check("numérotation des sections sans trou",
    fallback.mobileNumbers.join(",") === "01,02,03,04,05" && fallback.indexes.join("|").startsWith("01 / Sélection|02 / Savoir-faire"),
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
