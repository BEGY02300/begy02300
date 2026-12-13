// Captures de revue du dashboard v2 (serveur local, base fraîche).
// Usage : node render/admin-v2-shots.mjs [baseUrl]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = (process.argv[2] || "http://localhost:8798").replace(/\/$/, "");
const OUT = path.join(process.env.TEMP || ROOT, "opencode", "admin-v2");
fs.mkdirSync(OUT, { recursive: true });

const devVars = Object.fromEntries(
  fs.readFileSync(path.join(ROOT, ".dev.vars"), "utf8")
    .split(/\r?\n/).filter((l) => l.includes("="))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
);
const ADMIN_PATH = devVars.ADMIN_PATH;
const SETUP_TOKEN = devVars.SETUP_TOKEN;

const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", args: ["--no-sandbox"] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });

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

const SIZES = [[1920, 1080], [1440, 900], [1024, 768], [768, 1024], [390, 844]];
const loginResponsive = [];
for (const [w, h] of SIZES) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(250);
  loginResponsive.push(await page.evaluate((size) => ({
    size,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }), `${w}x${h}`));
  if (w === 390) await page.screenshot({ path: path.join(OUT, "login-390.png") });
}
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(250);
await page.screenshot({ path: path.join(OUT, "login-1440.png") });

await page.fill("#setup-token", SETUP_TOKEN);
await page.click("#setup-btn");
await page.waitForSelector("#dashboard-view:not(.hidden)", { timeout: 30000 });
await page.waitForTimeout(1500);
const csrf = (await context.cookies()).find((c) => c.name === "begy_csrf")?.value || "";
const H = { "x-csrf-token": csrf };

// Données de démonstration (base locale uniquement).
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
await context.request.post(BASE + "/api/admin/gallery", {
  headers: H,
  multipart: { file: { name: "exp.png", mimeType: "image/png", buffer: png }, caption: "Essai d'impression — boîtier", visibility: "public" },
});
for (const account of [
  { platform: "GitHub", username: "BEGY02300", url: "https://github.com/BEGY02300", category: "dev", visibility: "public", notes: "Compte principal" },
  { platform: "Discord", username: "begy02300", url: "https://discord.com/users/1125783712316002424", category: "reseaux", visibility: "public" },
  { platform: "Steam", username: "Begy", url: "https://steamcommunity.com/id/begy02300", category: "jeux", visibility: "private" },
]) {
  await context.request.post(BASE + "/api/admin/accounts", { headers: H, data: account });
}
await context.request.post(BASE + "/api/admin/showcase", {
  headers: H,
  data: {
    title: "Boîtier imprimé en 3D", summary: "Un boîtier sur mesure pour un montage électronique.",
    description: "Conception paramétrique, impression PETG, ajustements au dixième.",
    type: "impression3d", status: "termine", tags: ["Fusion 360", "PETG", "impression 3D"], visible: true,
  },
});
await page.reload({ waitUntil: "load" });
await page.waitForSelector(".admin-side nav a[href='#admin-classes']", { timeout: 30000 });
await page.waitForTimeout(1200);

const modules = [
  ["admin-overview", "overview"], ["admin-profil", "profil"], ["admin-statut", "statut"],
  ["admin-presence", "presence"], ["admin-classes", "classes"], ["admin-comptes", "comptes"],
  ["admin-projets", "projets"], ["admin-vitrine", "vitrine"], ["admin-galerie", "galerie"],
  ["admin-competences", "competences"], ["admin-wrapped", "wrapped"], ["admin-apparence", "apparence"],
  ["admin-parametres", "parametres"], ["admin-securite", "securite"],
];
const report = [];
for (const [id, slug] of modules) {
  await page.locator(`.admin-side nav a[href='#${id}']`).click();
  await page.waitForTimeout(450);
  const state = await page.evaluate(() => ({
    visible: document.querySelectorAll(".admin-module.is-current").length,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    crumb: document.querySelector("#crumb-current")?.textContent,
  }));
  report.push({ module: slug, ...state });
  await page.screenshot({ path: path.join(OUT, `dashboard-${slug}.png`), fullPage: true });
}

// Mobile : drawer puis module Comptes.
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(400);
await page.locator("#side-open").click();
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, "mobile-drawer.png") });
await page.locator(".admin-side nav a[href='#admin-comptes']").click();
await page.waitForTimeout(500);
const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
await page.screenshot({ path: path.join(OUT, "mobile-comptes.png"), fullPage: true });

// Responsive du dashboard aux cinq tailles de la mission.
const dashboardResponsive = [];
for (const [w, h] of SIZES) {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(() => {
    if (location.hash !== "#admin-overview") location.hash = "#admin-overview";
    else window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
  await page.waitForTimeout(400);
  dashboardResponsive.push(await page.evaluate((size) => ({
    size,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    modules: document.querySelectorAll(".admin-module.is-current").length,
  }), `${w}x${h}`));
  if (w === 1920 || w === 1024) {
    await page.screenshot({ path: path.join(OUT, `dashboard-overview-${w}.png`) });
  }
}

await context.close();
await browser.close();
console.log(JSON.stringify({ report, mobileOverflow, loginResponsive, dashboardResponsive, errors: errors.slice(0, 8) }, null, 2));
console.log("Captures : " + OUT);
