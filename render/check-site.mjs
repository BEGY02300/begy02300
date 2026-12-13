// Vérification visuelle et fonctionnelle du site public v2 (serveur local).
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8796").replace(/\/$/, "");
const OUT = path.join(process.env.TEMP || ".", "opencode", "site-v2");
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
  check("expérimentations rendues", sections.gallery > 0 && sections.galleryHidden === false, `images=${sections.gallery}`);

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
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  check("modale de détail refermée (Échap)", (await page.locator("#showcase-detail[open]").count()) === 0);

  // Comptes + onglets
  const accountTabs = await page.locator(".class-tab").count();
  check("comptes publics et onglets", accountTabs > 0, `onglets=${accountTabs}`);
  if (accountTabs > 1) {
    await page.locator(".class-tab").nth(1).click();
    await page.waitForTimeout(200);
    check("changement de catégorie de comptes", (await page.locator(".class-tab[aria-selected='true']").count()) === 1);
  }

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

  // Responsive : captures + débordement
  for (const [w, h] of [[1920, 1080], [1024, 768], [768, 1024], [390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce" });
    const p = await ctx.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
    await p.waitForTimeout(1200);
    await p.screenshot({ path: path.join(OUT, `home-${w}x${h}.png`), fullPage: true });
    const of = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`responsive ${w}x${h} sans débordement`, of <= 0 && errs.length === 0, `overflow=${of}${errs.length ? " erreurs=" + errs[0] : ""}`);
    await ctx.close();
  }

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
