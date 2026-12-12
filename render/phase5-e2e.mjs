// Test E2E local Phase 5 (tags propres, auto-remplissage GitHub, recadrage visuel).
// Usage : node render/phase5-e2e.mjs [baseUrl]  (D1 locale fraîche requise : 0001 + 0002 + 0003)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = (process.argv[2] || "http://localhost:8794").replace(/\/$/, "");
const OUT_DIR = path.join(process.env.TEMP || ROOT, "opencode", "phase5");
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
async function publicAccounts(request) {
  const res = await request.get(BASE + "/api/public/accounts");
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data.accounts) ? data.accounts : [];
}
async function showcaseItems(request) {
  const res = await request.get(BASE + "/api/admin/showcase");
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data.projects) ? data.projects : [];
}

const browser = await chromium.launch({ executablePath, args: ["--no-sandbox"] });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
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

  // Image publique pour le recadrage visuel.
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const uploadRes = await context.request.post(BASE + "/api/admin/gallery", {
    headers: H,
    multipart: { file: { name: "crop.png", mimeType: "image/png", buffer: png }, caption: "image recadrage", visibility: "public" },
  });
  const uploadBody = await uploadRes.json().catch(() => ({}));
  const imageId = uploadBody.id;
  check("image uploadée pour le recadrage", uploadRes.status() === 201 && Boolean(imageId));

  const steamRes = await context.request.post(BASE + "/api/admin/accounts", {
    headers: H,
    data: {
      platform: "Steam", username: "steam-crop", url: "https://steamcommunity.com/id/steam-crop",
      category: "jeux", visibility: "public", imageSource: "gallery", imageId,
      imageFocusX: 30, imageFocusY: 70,
    },
  });
  const steamBody = await steamRes.json().catch(() => ({}));
  check("compte Steam avec image créé", steamRes.status() === 201);

  // Recadrage VISUEL : glisser le repère sur l'aperçu dans l'éditeur du compte.
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("#dashboard-view:not(.hidden)", { timeout: 60000 });
  await page.waitForSelector(`#account-list .item[data-account-id="${steamBody.id}"] .crop-box`, { timeout: 60000 });
  const item = page.locator(`#account-list .item[data-account-id="${steamBody.id}"]`);
  const cropBox = item.locator(".crop-box");
  await cropBox.scrollIntoViewIfNeeded();
  await cropBox.evaluate((box) => {
    const rect = box.getBoundingClientRect();
    const make = (x, y) => new PointerEvent("pointerdown", {
      bubbles: true, pointerId: 7,
      clientX: rect.left + rect.width * x,
      clientY: rect.top + rect.height * y,
    });
    box.dispatchEvent(make(0.3, 0.7));
    box.dispatchEvent(new PointerEvent("pointermove", {
      bubbles: true, pointerId: 7,
      clientX: rect.left + rect.width * 0.8,
      clientY: rect.top + rect.height * 0.25,
    }));
    box.dispatchEvent(new PointerEvent("pointerup", {
      bubbles: true, pointerId: 7,
      clientX: rect.left + rect.width * 0.8,
      clientY: rect.top + rect.height * 0.25,
    }));
  });
  await page.waitForTimeout(300);
  const sliderValues = await item.evaluate((el) => {
    const ranges = el.querySelectorAll('input[type="range"]');
    return { x: Number(ranges[0].value), y: Number(ranges[1].value) };
  });
  check("glisser sur l'image : curseurs synchronisés",
    sliderValues.x >= 70 && sliderValues.x <= 90 && sliderValues.y >= 15 && sliderValues.y <= 35,
    `x=${sliderValues.x} y=${sliderValues.y}`);
  await page.screenshot({ path: path.join(OUT_DIR, "dashboard-recadrage.png") });
  await page.evaluate(() => { document.querySelector("#global-msg").textContent = ""; });
  await item.locator("button", { hasText: "Enregistrer" }).first().click();
  await page.waitForFunction(() => {
    const el = document.querySelector("#global-msg");
    return el && /Compte enregistré/.test(el.textContent || "");
  }, null, { timeout: 20000 }).catch(() => null);
  const pubAfterDrag = await publicAccounts(context.request);
  const steamPub = pubAfterDrag.find((a) => a.username === "steam-crop");
  check("recadrage visuel sauvegardé et relu en public",
    steamPub?.image?.focusX >= 70 && steamPub?.image?.focusX <= 90 &&
    steamPub?.image?.focusY >= 15 && steamPub?.image?.focusY <= 35,
    `focus=${steamPub?.image?.focusX}/${steamPub?.image?.focusY}`);

  // Tags propres + auto-remplissage GitHub dans l'éditeur vitrine.
  let synthesized = null;
  for (let attempt = 0; attempt < 3 && !synthesized; attempt++) {
    const items = await showcaseItems(context.request);
    synthesized = items.find((p) => p.synthesized) || null;
    if (!synthesized) await page.waitForTimeout(3000);
  }
  check("dépôt GitHub synthétisé présent dans la vitrine admin", Boolean(synthesized), synthesized?.title || "GitHub injoignable");
  if (synthesized) {
    await page.reload({ waitUntil: "load" });
    await page.waitForSelector("#dashboard-view:not(.hidden)", { timeout: 60000 });
    await page.waitForSelector(`#showcase-list .item[data-project-id="${synthesized.id}"]`, { timeout: 60000 });
    const tagsValue = await page.evaluate((itemId) => {
      const item = document.querySelector(`#showcase-list .item[data-project-id="${itemId}"]`);
      if (!item) return null;
      const labels = [...item.querySelectorAll("label")];
      const tagLabel = labels.find((l) => l.textContent.includes("Tags"));
      const input = tagLabel ? tagLabel.querySelector("input") : null;
      return input ? input.value : null;
    }, synthesized.id);
    check("éditeur : tags affichés en texte simple (pas de JSON)",
      tagsValue !== null && !tagsValue.includes("[") && !tagsValue.includes("\""),
      `tags="${tagsValue}"`);

    const enrich = await context.request.put(BASE + "/api/admin/showcase/" + encodeURIComponent(synthesized.id), {
      headers: H,
      data: { visible: true },
    });
    check("enrichissement minimal accepté (auto-remplissage serveur)", enrich.ok());
    const itemsAfter = await showcaseItems(context.request);
    const enriched = itemsAfter.find((p) => p.sourceRepo === synthesized.sourceRepo);
    check("auto-remplissage : description + tags + couverture GitHub",
      Boolean(enriched && enriched.description && enriched.tags.length > 0 && enriched.coverImageId === "auto:github"),
      `tags=${JSON.stringify(enriched?.tags || [])} cover=${enriched?.coverImageId || "?"}`);

    const pubShow = await context.request.get(BASE + "/api/public/showcase").then((r) => r.json()).catch(() => ({}));
    const pubProject = (pubShow.projects || []).find((p) => p.title === synthesized.title);
    check("public : couverture automatique GitHub + description",
      Boolean(pubProject && (pubProject.coverUrl || "").startsWith("https://opengraph.githubassets.com/") && pubProject.description));
  }

  // Captures finales site (panneau + vitrine) en clair puis sombre.
  for (const theme of ["light", "dark"]) {
    const shotContext = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      colorScheme: theme,
      reducedMotion: "reduce",
    });
    await shotContext.addInitScript((value) => {
      try { localStorage.setItem("begy-theme", value); } catch (e) { /* ignore */ }
    }, theme);
    const shotPage = await shotContext.newPage();
    await shotPage.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
    await shotPage.waitForSelector("#vitrine:not([hidden])", { timeout: 30000 });
    await shotPage.locator("#vitrine").screenshot({ path: path.join(OUT_DIR, `vitrine-1280-${theme}.png`) });
    if (theme === "light") {
      await shotPage.locator("#class-panel").screenshot({ path: path.join(OUT_DIR, "categories-1280-light.png") }).catch(() => null);
    }
    await shotContext.close();
    check(`capture vitrine 1280 ${theme}`, true);
  }

  await context.close();
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} vérifications OK`);
if (failed.length) process.exit(1);
