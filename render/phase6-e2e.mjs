// Test E2E local Phase 6 (refonte) contre `wrangler pages dev` (D1 fraîche 0001+0002+0003).
// Usage : node render/phase6-e2e.mjs [baseUrl]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = (process.argv[2] || "http://localhost:8795").replace(/\/$/, "");
const OUT_DIR = path.join(process.env.TEMP || ROOT, "opencode", "phase6");
fs.mkdirSync(OUT_DIR, { recursive: true });

const devVars = Object.fromEntries(
  fs.readFileSync(path.join(ROOT, ".dev.vars"), "utf8")
    .split(/\r?\n/).filter((l) => l.includes("="))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
);
const ADMIN_PATH = devVars.ADMIN_PATH;
const SETUP_TOKEN = devVars.SETUP_TOKEN;
if (!ADMIN_PATH || !SETUP_TOKEN) { console.error("ADMIN_PATH/SETUP_TOKEN manquants dans .dev.vars"); process.exit(1); }
const executablePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: Boolean(ok) });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

const browser = await chromium.launch({ executablePath, args: ["--no-sandbox"] });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("pageerror", (err) => console.log("[pageerror]", err.message));
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2", transport: "usb", hasResidentKey: true,
      hasUserVerification: true, isUserVerified: true,
      automaticPresenceSimulation: true, isConfirmed: true,
    },
  });

  await page.goto(BASE + ADMIN_PATH, { waitUntil: "load", timeout: 30000 });
  await page.waitForSelector("#setup-section:not(.hidden)", { timeout: 15000 }).catch(() => null);
  check("base fraîche : setup proposé", (await page.locator("#setup-section:not(.hidden)").count()) === 1);
  await page.fill("#setup-token", SETUP_TOKEN);
  await page.click("#setup-btn");
  await page.waitForSelector("#dashboard-view:not(.hidden)", { timeout: 30000 });
  const csrf = (await context.cookies()).find((c) => c.name === "begy_csrf")?.value || "";
  const H = { "x-csrf-token": csrf };
  check("session dashboard créée", Boolean(csrf));

  // Données semées : compte public, image publique, projet manuel tagué.
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const uploadRes = await context.request.post(BASE + "/api/admin/gallery", {
    headers: H,
    multipart: { file: { name: "exp.png", mimeType: "image/png", buffer: png }, caption: "expérience atelier", visibility: "public" },
  });
  check("image d'expérimentation uploadée", uploadRes.status() === 201);
  const accRes = await context.request.post(BASE + "/api/admin/accounts", {
    headers: H,
    data: { platform: "GitHub", username: "BEGY02300", url: "https://github.com/BEGY02300", category: "dev", visibility: "public" },
  });
  check("compte public semé", accRes.status() === 201);
  const acc2Res = await context.request.post(BASE + "/api/admin/accounts", {
    headers: H,
    data: { platform: "Steam", username: "BEGY02300", url: "https://steamcommunity.com/id/begy02300", category: "jeux", visibility: "public" },
  });
  check("second compte public semé (deux catégories)", acc2Res.status() === 201);
  const projRes = await context.request.post(BASE + "/api/admin/showcase", {
    headers: H,
    data: {
      title: "Projet Refonte", summary: "Résumé refonte", description: "Description refonte.",
      type: "code", status: "en-cours", tags: ["TypeScript", "three.js"], visible: true,
    },
  });
  check("projet manuel semé", projRes.status() === 201);

  // Sidebar + vue d'ensemble + fil d'Ariane.
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector(".admin-side nav a[href='#admin-classes']", { timeout: 60000 });
  await page.waitForTimeout(1500);
  const overviewText = await page.textContent("#overview-stats");
  check("vue d'ensemble : statistiques affichées", /Comptes/.test(overviewText || "") && /Projets visibles/.test(overviewText || ""));
  await page.locator(".admin-side nav a[href='#admin-classes']").click();
  await page.waitForTimeout(300);
  const crumb = await page.textContent("#crumb-current");
  check("sidebar : navigation + fil d'Ariane mis à jour", (crumb || "").trim() === "Classes");

  // Profil éditable puis relu sur le site public.
  await page.locator(".admin-side nav a[href='#admin-profil']").click();
  await page.fill("#profile-form input[name='name']", "Auguste Nouveau");
  await page.fill("#profile-form input[name='slogan']", "Je crée, je teste, je recommence.");
  await page.fill("#profile-form input[name='location']", "Lyon, France");
  await page.evaluate(() => { document.querySelector("#global-msg").textContent = ""; });
  await page.click("#profile-save");
  await page.waitForFunction(() => {
    const el = document.querySelector("#global-msg");
    return el && /Profil enregistré/.test(el.textContent || "");
  }, null, { timeout: 20000 }).catch(() => null);
  const pubStatus = await context.request.get(BASE + "/api/public/status").then((r) => r.json()).catch(() => ({}));
  check("profil sauvegardé et relu par l'API publique",
    pubStatus.profile?.name === "Auguste Nouveau" && pubStatus.profile?.location === "Lyon, France");

  // Apparence réelle : accent + thème par défaut enregistrés, relus par l'API et appliqués au site.
  const appearanceRes = await context.request.put(BASE + "/api/admin/appearance", {
    headers: H,
    data: { accent: "#ff8800", theme: "light" },
  });
  const pubAppearance = await context.request.get(BASE + "/api/public/status").then((r) => r.json()).catch(() => ({}));
  check("apparence sauvegardée et relue par l'API publique",
    appearanceRes.ok() && pubAppearance.appearance?.accent === "#ff8800" && pubAppearance.appearance?.theme === "light");
  const badAppearance = await context.request.put(BASE + "/api/admin/appearance", {
    headers: H,
    data: { accent: "javascript:alert(1)", theme: "dark" },
  });
  check("accent invalide refusé (400)", badAppearance.status() === 400, `HTTP ${badAppearance.status()}`);

  // Modale de confirmation (action sensible) : ouverture puis annulation.
  await page.locator(".admin-side nav a[href='#admin-securite']").click();
  await page.waitForTimeout(300);
  await page.locator("#device-list button", { hasText: "Supprimer cet appareil" }).first().click();
  const dialogOpen = await page.locator("#confirm-dialog[open]").count();
  await page.click("#confirm-cancel");
  await page.waitForTimeout(300);
  const dialogClosed = await page.locator("#confirm-dialog[open]").count();
  check("confirmation des actions sensibles : modale ouverte puis annulée", dialogOpen === 1 && dialogClosed === 0);

  await context.request.put(BASE + "/api/admin/appearance", { headers: H, data: { accent: "#22d3ee", theme: "dark" } });
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector(".admin-side nav a[href='#admin-classes']", { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.locator(".admin-side nav a[href='#admin-overview']").click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT_DIR, "dashboard-1280.png") });

  // Site public : sections uniques, compétences + expériences + à propos.
  const homePage = await context.newPage();
  await homePage.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
  await homePage.waitForFunction(() => {
    const el = document.querySelector("#name");
    return el && el.textContent.includes("Auguste Nouveau");
  }, null, { timeout: 20000 }).catch(() => null);
  const heroName = await homePage.textContent("#name");
  check("site : nom du profil dashboard affiché dans le hero", (heroName || "").includes("Auguste Nouveau"));
  const accentApplied = await homePage.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--accent").trim().toLowerCase());
  check("site : accent lu depuis les réglages du dashboard", accentApplied === "#22d3ee", `--accent=${accentApplied}`);
  await homePage.waitForSelector("#competences:not([hidden])", { timeout: 30000 }).catch(() => null);
  await homePage.waitForSelector("#experimentations:not([hidden])", { timeout: 30000 }).catch(() => null);
  const sectionState = await homePage.evaluate(() => ({
    projets: document.querySelectorAll("#projets").length,
    vitrine: document.querySelectorAll("#vitrine").length,
    jeux: document.querySelectorAll("#jeux").length,
    competencesHidden: document.querySelector("#competences")?.hidden,
    competencesText: document.querySelector("#competences-grid")?.textContent || "",
    firstCardTags: [...document.querySelectorAll(".project-card .project-tags li")].map((li) => li.textContent).slice(0, 8),
    experiencesHidden: document.querySelector("#experimentations")?.hidden,
    aboutText: document.querySelector("#about-text")?.textContent || "",
  }));
  check("site : une seule section projets, aucun doublon vitrine/jeux",
    sectionState.projets === 1 && sectionState.vitrine === 0 && sectionState.jeux === 0 &&
    sectionState.competencesHidden === false && sectionState.competencesText.includes("cloudflare-pages"));
  check("site : tags du projet semé visibles dans la vitrine",
    sectionState.firstCardTags.includes("TypeScript"));
  check("site : expérimentations + à propos alimentés",
    sectionState.experiencesHidden === false && sectionState.aboutText.includes("Je crée"));

  // Onglets de comptes : clic et clavier, jamais au survol.
  await homePage.waitForSelector(".class-tab", { timeout: 30000 });
  const tabState = () => homePage.evaluate(() => ({
    labels: [...document.querySelectorAll(".class-tab")].map((tab) => tab.dataset.classSlug),
    selected: [...document.querySelectorAll(".class-tab")].findIndex((tab) => tab.getAttribute("aria-selected") === "true"),
    preview: document.querySelector("#class-preview")?.textContent || "",
    active: document.activeElement?.dataset?.classSlug || null,
  }));
  const platforms = { dev: "GitHub", jeux: "Steam" };
  const tabs0 = await tabState();
  check("site : deux catégories de comptes", tabs0.labels.length === 2, tabs0.labels.join(","));
  await homePage.locator(".class-tab").nth(1).hover();
  await homePage.waitForTimeout(300);
  const tabsHover = await tabState();
  check("site : le survol d'un onglet ne change pas la catégorie",
    tabsHover.selected === tabs0.selected, `resté sur ${tabs0.labels[tabsHover.selected]}`);
  await homePage.locator(".class-tab").nth(1).click();
  await homePage.waitForTimeout(300);
  const tabsClick = await tabState();
  const secondSlug = tabs0.labels[1];
  check("site : clic sur un onglet = catégorie et panneau changés",
    tabsClick.selected === 1 && tabsClick.preview.includes(platforms[secondSlug] || ""),
    `sélection=${tabsClick.labels[tabsClick.selected]}`);
  await homePage.keyboard.press("ArrowLeft");
  await homePage.waitForTimeout(300);
  const tabsKey = await tabState();
  const firstSlug = tabs0.labels[0];
  check("site : flèches clavier sur les onglets",
    tabsKey.selected === 0 && tabsKey.active === firstSlug && tabsKey.preview.includes(platforms[firstSlug] || ""),
    `sélection=${tabsKey.labels[tabsKey.selected]} focus=${tabsKey.active}`);

  // Captures responsive (thème sombre par défaut).
  const viewports = [
    [1920, 1080], [1440, 900], [1024, 768], [768, 1024], [390, 844],
  ];
  for (const [w, h] of viewports) {
    const shotContext = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce" });
    const shotPage = await shotContext.newPage();
    await shotPage.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
    await shotPage.waitForTimeout(1200);
    await shotPage.screenshot({ path: path.join(OUT_DIR, `home-${w}x${h}.png`) });
    const overflow = await shotPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    check(`capture ${w}x${h} sans débordement horizontal`, !overflow);
    await shotContext.close();
  }

  await homePage.close();
  await context.close();
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} vérifications OK`);
if (failed.length) process.exit(1);
