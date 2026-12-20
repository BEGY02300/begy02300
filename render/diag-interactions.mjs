// Diagnostic ponctuel des interactions (3D, dialogue projet, Wrapped).
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE = (process.argv[2] || "http://127.0.0.1:8797").replace(/\/$/, "");
const OUT = path.join(process.cwd(), "verif");
fs.mkdirSync(OUT, { recursive: true });
const executablePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const browser = await chromium.launch({ executablePath, args: ["--no-sandbox", "--enable-unsafe-swiftshader"] });
const results = [];
const ok = (nom, valeur, detail = "") => {
  results.push({ nom, ok: Boolean(valeur), detail });
  console.log(`${valeur ? "OK " : "KO "} ${nom}${detail ? " - " + detail : ""}`);
};

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const erreurs = [];
  page.on("pageerror", (e) => erreurs.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") erreurs.push("console: " + m.text()); });
  await page.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  await page.mouse.move(600, 420);
  await page.waitForFunction(() => document.getElementById("hero-canvas")?.dataset.engine, null, { timeout: 12000 });
  await page.waitForTimeout(1200);

  const etat = await page.evaluate(() => ({
    motion: document.documentElement.dataset.motion,
    qualite: document.documentElement.dataset.qualite,
    canvas: (() => { const c = document.getElementById("hero-canvas"); const r = c.getBoundingClientRect(); return { w: c.width, h: c.height, cw: Math.round(r.width), display: getComputedStyle(c).display, engine: c.dataset.engine }; })(),
    nav: [...document.querySelectorAll(".main-nav a")].map((a) => a.textContent.trim()),
  }));
  ok("scène 3D chargée sur appareil 4 cœurs", etat.canvas.engine && etat.canvas.display !== "none", JSON.stringify(etat));

  const canvas = page.locator("#hero-canvas");
  await page.mouse.move(880, 420);
  await page.waitForTimeout(700);
  const shotA = await canvas.screenshot();
  await page.mouse.move(1150, 250);
  await page.waitForTimeout(700);
  const shotB = await canvas.screenshot();
  ok("la 3D suit la souris (captures différentes)", !shotA.equals(shotB), `${shotA.length} -> ${shotB.length} o`);
  await page.evaluate(() => window.scrollTo({ top: 360, behavior: "instant" }));
  await page.waitForTimeout(700);
  const shotC = await canvas.screenshot();
  ok("la 3D bouge au défilement", !shotB.equals(shotC), `${shotB.length} -> ${shotC.length} o`);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, "diag-hero-1440.png") });

  // Dialogue projet : ouverture animée, fermeture animée, focus rendu.
  await page.locator("#projets").scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  const details = page.locator(".detail-btn").first();
  await details.click();
  const animOuverture = await page.evaluate(() => {
    const d = document.getElementById("showcase-detail");
    return { open: d.open, anims: d.getAnimations().map((a) => ({ etat: a.playState, duree: a.effect?.getTiming().duration })) };
  });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, "diag-dialog-150ms.png") });
  await page.waitForTimeout(140);
  await page.screenshot({ path: path.join(OUT, "diag-dialog-300ms.png") });
  ok("ouverture du projet animée (feuille macOS)", animOuverture.open && animOuverture.anims.some((a) => a.etat === "running" && (a.duree || 0) >= 500), JSON.stringify(animOuverture));
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, "diag-dialog-open.png") });
  const hashOuvert = await page.evaluate(() => location.hash);
  ok("projet ouvert avec ancre partageable", /^#projet-/.test(hashOuvert), hashOuvert);

  await page.keyboard.press("Escape");
  const pendantFermeture = await page.evaluate(() => {
    const d = document.getElementById("showcase-detail");
    return { open: d.open, closing: d.dataset.closing || null, anims: d.getAnimations().length };
  });
  await page.waitForTimeout(450);
  const apresFermeture = await page.evaluate(() => {
    const d = document.getElementById("showcase-detail");
    return { open: d.open, hash: location.hash, focus: document.activeElement?.className || document.activeElement?.tagName };
  });
  ok("fermeture animée puis <dialog> refermé", pendantFermeture.open && pendantFermeture.closing === "1" && !apresFermeture.open && apresFermeture.hash === "", JSON.stringify({ pendantFermeture, apresFermeture }));
  ok("focus rendu au bouton Détails", /detail-btn/.test(apresFermeture.focus), apresFermeture.focus);

  // Wrapped intégré : présent dans la page, navigable, sans lien sortant.
  await page.locator("#wrapped").scrollIntoViewIfNeeded();
  await page.waitForTimeout(1000);
  const wrapped = await page.evaluate(() => {
    const section = document.getElementById("wrapped");
    const frame = section?.querySelector("iframe");
    return {
      existe: Boolean(section),
      iframe: frame ? { src: frame.getAttribute("src"), w: Math.round(frame.getBoundingClientRect().width), h: Math.round(frame.getBoundingClientRect().height) } : null,
      liensSortants: section ? [...section.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")).filter((h) => !h.startsWith("#")) : [],
      navWrapped: [...document.querySelectorAll(".main-nav a")].some((a) => a.getAttribute("href") === "#wrapped"),
      textePleinEcran: /plein écran/i.test(section?.textContent || ""),
    };
  });
  const cadre = page.frameLocator("#wrapped iframe");
  const slide1 = await cadre.locator(".slide.on h1").textContent({ timeout: 8000 }).catch(() => "");
  await cadre.locator("#next").click();
  await page.waitForTimeout(250);
  const slide2 = await cadre.locator(".slide.on h2").textContent().catch(() => "");
  ok("Wrapped intégré (iframe, 6 slides) et navigable sur place", wrapped.iframe && wrapped.iframe.w > 600 && wrapped.iframe.h > 300 && !wrapped.textePleinEcran && wrapped.liensSortants.length === 0 && wrapped.navWrapped, JSON.stringify(wrapped));
  ok("les flèches du Wrapped changent de slide dans la page", Boolean(slide1 && slide2 && slide1 !== slide2), `${slide1} -> ${slide2}`);
  await page.screenshot({ path: path.join(OUT, "diag-wrapped-1440.png") });

  ok("aucune erreur console", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
  await context.close();

  // Mobile 390 : scène compacte + Wrapped lisible.
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const mp = await mobile.newPage();
  const errM = [];
  mp.on("pageerror", (e) => errM.push(e.message));
  mp.on("console", (m) => { if (m.type() === "error") errM.push(m.text()); });
  await mp.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  await mp.tap("body").catch(() => {});
  await mp.waitForTimeout(3500);
  const etatMobile = await mp.evaluate(() => ({
    motion: document.documentElement.dataset.motion,
    qualite: document.documentElement.dataset.qualite,
    canvas: (() => { const c = document.getElementById("hero-canvas"); const r = c.getBoundingClientRect(); return { w: c.width, h: c.height, cw: Math.round(r.width), ch: Math.round(r.height), display: getComputedStyle(c).display, engine: c.dataset.engine || null }; })(),
  }));
  ok("mobile : scène compacte visible", etatMobile.motion === "full" && etatMobile.qualite === "reduite" && etatMobile.canvas.engine && etatMobile.canvas.display !== "none", JSON.stringify(etatMobile));
  await mp.screenshot({ path: path.join(OUT, "diag-hero-390.png") });
  await mp.locator("#wrapped").scrollIntoViewIfNeeded();
  await mp.waitForTimeout(900);
  await mp.screenshot({ path: path.join(OUT, "diag-wrapped-390.png") });
  ok("mobile : aucune erreur console", errM.length === 0, errM.slice(0, 3).join(" | "));
  await mobile.close();

  // Mouvement réduit : la scène 3D du hero reste animée (choix du site), le
  // reste de l'interface reste sobre.
  const reduit = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const rp = await reduit.newPage();
  await rp.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  await rp.waitForTimeout(3800);
  const cR = rp.locator("#hero-canvas");
  const rA = await cR.screenshot();
  await rp.waitForTimeout(700);
  const rB = await cR.screenshot();
  ok("mouvement réduit : la scène 3D du hero reste animée", rA.length > 8000 && !rA.equals(rB), `${rA.length} o / ${rB.length} o`);
  await rp.screenshot({ path: path.join(OUT, "diag-reduced-1440.png") });
  await reduit.close();

  const ko = results.filter((r) => !r.ok).length;
  console.log(`\n${ko} KO / ${results.length} points`);
  process.exitCode = ko ? 1 : 0;
} finally {
  await browser.close();
}
