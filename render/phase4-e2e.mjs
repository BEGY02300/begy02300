// Test E2E local Phase 4 (panneau catégories, image par lien, vitrine hover) contre `wrangler pages dev`.
// Usage : node render/phase4-e2e.mjs [baseUrl]  (D1 locale fraîche requise : 0001 + 0002 + 0003)
// Lit ADMIN_PATH/SETUP_TOKEN dans .dev.vars (jamais affichés), authenticateur virtuel.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = (process.argv[2] || "http://localhost:8793").replace(/\/$/, "");
const OUT_DIR = path.join(process.env.TEMP || ROOT, "opencode", "phase4");
fs.mkdirSync(OUT_DIR, { recursive: true });

const devVars = Object.fromEntries(
  fs.readFileSync(path.join(ROOT, ".dev.vars"), "utf8")
    .split(/\r?\n/).filter((l) => l.includes("="))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
);
const ADMIN_PATH = devVars.ADMIN_PATH;
const SETUP_TOKEN = devVars.SETUP_TOKEN;
if (!ADMIN_PATH || !SETUP_TOKEN) { console.error("ADMIN_PATH/SETUP_TOKEN manquants dans .dev.vars"); process.exit(1); }

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
].filter(Boolean);
const executablePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));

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

  // Images : une publique (cover), une privée (fallback monogramme en public).
  const png1x1 = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  async function upload(caption, visibility, suffixByte) {
    const res = await context.request.post(BASE + "/api/admin/gallery", {
      headers: H,
      multipart: { file: { name: "img.png", mimeType: "image/png", buffer: Buffer.concat([png1x1, Buffer.from([suffixByte])]) }, caption, visibility },
    });
    const body = await res.json().catch(() => ({}));
    return body.id || null;
  }
  const publicImageId = await upload("image publique test", "public", 1);
  const privateImageId = await upload("image privée test", "private", 2);
  check("images uploadées (publique + privée)", Boolean(publicImageId && privateImageId && publicImageId !== privateImageId));

  // Classe personnalisée Vidéo.
  const videoClass = await context.request.post(BASE + "/api/admin/classes", { headers: H, data: { name: "Vidéo" } });
  const videoBody = await videoClass.json().catch(() => ({}));
  check("classe Vidéo créée et sauvegardée", videoClass.status() === 201 && videoBody.slug === "video");

  async function createAccount(data) {
    const res = await context.request.post(BASE + "/api/admin/accounts", { headers: H, data });
    const body = await res.json().catch(() => ({}));
    return { status: res.status(), id: body.id };
  }

  const gh = await createAccount({
    platform: "GitHub", username: "BEGY02300", url: "https://github.com/BEGY02300",
    category: "dev", visibility: "public", imageSource: "github",
  });
  const steam = await createAccount({
    platform: "Steam", username: "steam-user", url: "https://steamcommunity.com/id/steam-user",
    category: "jeux", visibility: "public", imageSource: "gallery", imageId: publicImageId,
    imageFocusX: 20, imageFocusY: 80,
  });
  const twitch = await createAccount({
    platform: "Twitch", username: "twitch-user", url: "https://www.twitch.tv/twitch-user",
    category: "video", visibility: "public",
  });
  const youtube = await createAccount({
    platform: "YouTube", username: "youtube-user", url: "https://www.youtube.com/@youtube-user",
    category: "video", visibility: "public", imageSource: "gallery", imageId: privateImageId,
  });
  await createAccount({
    platform: "Instagram", username: "insta-user", url: "https://www.instagram.com/insta-user/",
    category: "reseaux", visibility: "public",
  });
  await createAccount({
    platform: "Xbox", username: "xbox-user", url: "https://www.xbox.com/en-US/play/profile/xbox-user",
    category: "jeux", visibility: "public",
  });
  await createAccount({
    platform: "PrivePlat", username: "compte-prive-cache", url: "https://example.com/prive",
    category: "dev", visibility: "private",
  });
  check("comptes créés (github, gallery, vidéo, privé)", [gh, steam, twitch, youtube].every((r) => r.status === 201));

  const pub = await publicAccounts(context.request);
  const byUser = Object.fromEntries(pub.map((a) => [a.username, a]));
  check("API publique : avatar GitHub auto",
    byUser["BEGY02300"]?.image?.source === "github" &&
    byUser["BEGY02300"]?.image?.url === "https://github.com/BEGY02300.png");
  check("API publique : image uploadée + focale conservées",
    byUser["steam-user"]?.image?.source === "gallery" &&
    byUser["steam-user"]?.image?.url === `/api/gallery/${publicImageId}` &&
    byUser["steam-user"]?.image?.focusX === 20 && byUser["steam-user"]?.image?.focusY === 80);
  check("API publique : image privée retombe en monogramme",
    byUser["youtube-user"]?.image?.source === "mono" && byUser["youtube-user"]?.image?.url === null);
  check("API publique : compte privé absent", !byUser["compte-prive-cache"]);

  // Éditeur dashboard : recadrage manuel puis retour monogramme, sauvegardés.
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("#dashboard-view:not(.hidden)", { timeout: 60000 });
  await page.waitForSelector(`#account-list .item[data-account-id="${steam.id}"]`, { timeout: 60000 });
  const steamItem = page.locator(`#account-list .item[data-account-id="${steam.id}"]`);
  await steamItem.evaluate((item) => {
    const range = item.querySelectorAll('input[type="range"]')[0];
    range.value = "10";
    range.dispatchEvent(new Event("input", { bubbles: true }));
    range.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await steamItem.locator("button", { hasText: "Enregistrer" }).first().click();
  await page.waitForFunction(() => {
    const el = document.querySelector("#global-msg");
    return el && /Compte enregistré/.test(el.textContent || "");
  }, null, { timeout: 20000 }).catch(() => null);
  const pubAfterCrop = await publicAccounts(context.request);
  const steamAfterCrop = pubAfterCrop.find((a) => a.username === "steam-user");
  check("recadrage manuel sauvegardé (focale X=10)",
    steamAfterCrop?.image?.focusX === 10 && steamAfterCrop?.image?.focusY === 80);

  await page.evaluate(() => { document.querySelector("#global-msg").textContent = ""; });
  await steamItem.evaluate((item) => {
    const selects = item.querySelectorAll("select");
    const source = selects[selects.length - 2];
    source.value = "mono";
    source.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await steamItem.locator("button", { hasText: "Enregistrer" }).first().click();
  await page.waitForFunction(() => {
    const el = document.querySelector("#global-msg");
    return el && /Compte enregistré/.test(el.textContent || "");
  }, null, { timeout: 20000 }).catch(() => null);
  const pubAfterMono = await publicAccounts(context.request);
  check("retour monogramme sauvegardé",
    pubAfterMono.find((a) => a.username === "steam-user")?.image?.source === "mono");
  await page.screenshot({ path: path.join(OUT_DIR, "dashboard-phase4.png"), fullPage: true });

  // Panneau catégories du site public (croquis) : survol onglet -> liens -> aperçu.
  const homePage = await context.newPage();
  await homePage.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
  await homePage.waitForSelector("#comptes:not([hidden])", { timeout: 30000 });
  await homePage.waitForSelector(".class-tab[data-class-slug='video']", { timeout: 15000 });
  await homePage.locator(".class-tab[data-class-slug='video']").hover();
  await homePage.waitForTimeout(400);
  const videoLinksText = await homePage.textContent("#class-links");
  const videoPreviewText = await homePage.textContent("#class-preview");
  check("survol catégorie Vidéo : ses liens dans le panneau",
    (videoLinksText || "").includes("twitch-user") && (videoLinksText || "").includes("youtube-user"));
  check("aperçu du premier lien de la catégorie", (videoPreviewText || "").includes("Twitch"));
  await homePage.locator(".class-link", { hasText: "youtube-user" }).hover();
  await homePage.waitForTimeout(300);
  const afterLinkHover = await homePage.textContent("#class-preview");
  check("survol d'un lien : aperçu mis à jour (YouTube)", (afterLinkHover || "").includes("YouTube"));

  // Vitrine : masquer les dépôts auto, créer 2 code + 2 impression 3D, survol du filtre.
  const showcaseRes = await context.request.get(BASE + "/api/admin/showcase");
  const showcaseData = await showcaseRes.json().catch(() => ({}));
  for (const item of showcaseData.projects || []) {
    if (item.synthesized) {
      await context.request.put(BASE + "/api/admin/showcase/" + encodeURIComponent(item.id), { headers: H, data: { visible: false } });
    }
  }
  async function createProject(title, type) {
    const res = await context.request.post(BASE + "/api/admin/showcase", {
      headers: H,
      data: {
        title, summary: "Résumé " + title, description: "Description longue " + title + ".",
        type, status: "en-cours", tags: ["test"], visible: true,
        coverImageId: publicImageId, imageIds: [publicImageId],
        links: { github: "https://github.com/BEGY02300/test" },
      },
    });
    return res.ok();
  }
  const made = [
    await createProject("ProjetCode1", "code"),
    await createProject("ProjetCode2", "code"),
    await createProject("Projet3D1", "impression3d"),
    await createProject("Projet3D2", "impression3d"),
  ];
  check("projets vitrine créés (2 code + 2 impression 3D)", made.every(Boolean));

  await homePage.reload({ waitUntil: "load" });
  await homePage.waitForSelector("#vitrine:not([hidden])", { timeout: 30000 });
  await homePage.waitForSelector(".showcase-filter", { timeout: 15000 });
  await homePage.locator(".showcase-filter", { hasText: "Impression 3D" }).hover();
  await homePage.waitForTimeout(600);
  const filteredCards = await homePage.locator(".showcase-card").count();
  const detailVisible = await homePage.locator("#showcase-detail:not([hidden])").count();
  const detailText = detailVisible ? await homePage.textContent("#showcase-detail") : "";
  check("survol filtre Impression 3D : grille filtrée + aperçu projet",
    filteredCards === 2 && detailVisible === 1 && (detailText || "").includes("Projet3D1"));

  // Captures panneau catégories (6 comptes publics semés) en 360/768/1280 clair+sombre.
  for (const width of [360, 768, 1280]) {
    for (const theme of ["light", "dark"]) {
      const shotContext = await browser.newContext({
        viewport: { width, height: 900 },
        colorScheme: theme,
        reducedMotion: "reduce",
      });
      await shotContext.addInitScript((value) => {
        try { localStorage.setItem("begy-theme", value); } catch (e) { /* ignore */ }
      }, theme);
      const shotPage = await shotContext.newPage();
      await shotPage.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
      await shotPage.waitForSelector("#comptes:not([hidden])", { timeout: 30000 });
      await shotPage.locator(".class-tab[data-class-slug='video']").hover();
      await shotPage.waitForTimeout(300);
      await shotPage.locator("#class-panel").screenshot({
        path: path.join(OUT_DIR, `categories-${width}-${theme}.png`),
      });
      if (width === 1280 && theme === "light") {
        await shotPage.screenshot({ path: path.join(OUT_DIR, "site-haut-1280-light.png") });
      }
      await shotContext.close();
      check(`capture panneau catégories ${width}px ${theme}`, true);
    }
  }

  await homePage.close();
  await context.close();
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} vérifications OK`);
if (failed.length) process.exit(1);
