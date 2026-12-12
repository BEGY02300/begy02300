// Test E2E local des comptes publics contre `wrangler pages dev` (D1 locale fraîche).
// Usage : node render/accounts-e2e.mjs [baseUrl]
// Lit ADMIN_PATH/SETUP_TOKEN dans .dev.vars (jamais affichés), authenticateur virtuel.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = (process.argv[2] || "http://localhost:8791").replace(/\/$/, "");
const OUT_DIR = path.join(process.env.TEMP || ROOT, "opencode", "phase2-comptes");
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
const PRIVATE_MARKER = "NOTE-PRIVEE-INTROUVABLE-XYZ";

async function adminAccounts(request) {
  const res = await request.get(BASE + "/api/admin/accounts");
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data.accounts) ? data.accounts : [];
}
async function publicAccounts(request) {
  const res = await request.get(BASE + "/api/public/accounts");
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { /* ignore */ }
  return { status: res.status(), headers: res.headers(), text, accounts: Array.isArray(data.accounts) ? data.accounts : [] };
}
async function deleteAllAccounts(request, csrf) {
  const all = await adminAccounts(request);
  for (const acc of all) {
    await request.delete(BASE + "/api/admin/accounts/" + encodeURIComponent(acc.id), { headers: { "x-csrf-token": csrf } });
  }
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

  // Inscription de la passkey virtuelle (base locale fraîche requise).
  await page.goto(BASE + ADMIN_PATH, { waitUntil: "load", timeout: 30000 });
  await page.waitForSelector("#setup-section:not(.hidden)", { timeout: 15000 }).catch(() => null);
  const setupVisible = await page.locator("#setup-section:not(.hidden)").count();
  check("base fraîche : setup proposé", setupVisible === 1);
  await page.fill("#setup-token", SETUP_TOKEN);
  await page.fill("#setup-label", "PC (test comptes)");
  await page.click("#setup-btn");
  await page.waitForSelector("#dashboard-view:not(.hidden)", { timeout: 20000 });
  check("session dashboard créée", true);
  const csrf = (await context.cookies()).find((c) => c.name === "begy_csrf")?.value || "";
  check("cookie CSRF présent", Boolean(csrf));
  const H = { "x-csrf-token": csrf };

  // Refus des schémas non https.
  const badJs = await context.request.post(BASE + "/api/admin/accounts", {
    headers: H,
    data: { platform: "X", username: "y", url: "javascript:alert(1)", category: "dev", visibility: "public" },
  });
  check("URL javascript: refusée (400)", badJs.status() === 400, `HTTP ${badJs.status()}`);
  const badHttp = await context.request.post(BASE + "/api/admin/accounts", {
    headers: H,
    data: { platform: "X", username: "y", url: "http://github.com/y", category: "dev", visibility: "public" },
  });
  check("URL http: refusée (400)", badHttp.status() === 400, `HTTP ${badHttp.status()}`);

  // Compte public « hostile » + compte privé avec note secrète.
  const xssUsername = "A\"B<script>alert(2)</script>";
  const createdXss = await context.request.post(BASE + "/api/admin/accounts", {
    headers: H,
    data: {
      platform: "PlateformeTest", username: xssUsername, url: "https://example.com/profil-xss",
      category: "dev", visibility: "public", notes: PRIVATE_MARKER,
    },
  });
  const xssBody = await createdXss.json().catch(() => ({}));
  check("création compte public hostile (201)", createdXss.status() === 201, `HTTP ${createdXss.status()}`);

  const createdPrivate = await context.request.post(BASE + "/api/admin/accounts", {
    headers: H,
    data: {
      platform: "PriveXYZ", username: "pseudo-prive-xyz", url: "https://example.com/prive",
      category: "reseaux", visibility: "private", notes: PRIVATE_MARKER,
    },
  });
  check("création compte privé (201)", createdPrivate.status() === 201, `HTTP ${createdPrivate.status()}`);

  const pub1 = await publicAccounts(context.request);
  const keysOk = pub1.accounts.every((a) => Object.keys(a).sort().join(",") === "category,order,platform,url,username");
  check(
    "API publique : public seul, champs sûrs, note et privé absents",
    pub1.status === 200 && pub1.accounts.length === 1 && keysOk
      && !pub1.text.includes(PRIVATE_MARKER) && !pub1.text.includes("pseudo-prive-xyz") && !pub1.text.includes("PriveXYZ")
      && /s-maxage=60/.test(pub1.headers["cache-control"] || ""),
  );

  // Rendu public : le pseudo hostile est du texte, jamais du HTML exécuté.
  const home = await context.newPage();
  await home.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
  await home.waitForSelector("#comptes:not([hidden])", { timeout: 15000 });
  const xssRender = await home.evaluate((expected) => {
    const section = document.querySelector("#comptes");
    return {
      hasText: section && section.textContent.includes(expected),
      scriptsInside: section ? section.querySelectorAll("script").length : -1,
      hasPrivate: section ? section.textContent.includes("pseudo-prive-xyz") : true,
    };
  }, xssUsername);
  check("site public : pseudo <script> affiché comme texte",
    xssRender.hasText && xssRender.scriptsInside === 0 && !xssRender.hasPrivate);
  await home.close();

  // Ajout en masse via l'UI (collage multilignes), détection + refus d'une ligne.
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("#dashboard-view:not(.hidden)", { timeout: 15000 });
  await page.fill("#account-paste", [
    "https://github.com/BulkUser",
    "https://www.twitch.tv/bulkuser",
    "",
    "https://example.org/page-bulk",
    "javascript:alert(3)",
  ].join("\n"));
  await page.click("#bulk-add");
  await page.waitForFunction(() => {
    const msg = document.querySelector("#global-msg");
    return msg && /ajouté/.test(msg.textContent || "");
  }, null, { timeout: 15000 });
  const afterBulk = await adminAccounts(context.request);
  const bulkGithub = afterBulk.find((a) => a.platform === "GitHub" && a.username === "BulkUser");
  const bulkTwitch = afterBulk.find((a) => a.platform === "Twitch" && a.username === "bulkuser");
  const bulkLien = afterBulk.find((a) => a.platform === "Lien");
  check("ajout en masse UI : GitHub/Twitch/Lien créés, détection appliquée",
    Boolean(bulkGithub && bulkGithub.category === "dev" && bulkTwitch && bulkTwitch.category === "reseaux" && bulkLien));
  await page.screenshot({ path: path.join(OUT_DIR, "dashboard-comptes.png"), fullPage: true });

  // Modification visible en public.
  const put = await context.request.put(BASE + "/api/admin/accounts/" + encodeURIComponent(xssBody.id), {
    headers: H,
    data: { username: "PseudoModifie" },
  });
  const pub2 = await publicAccounts(context.request);
  check("modification visible sur l'API publique",
    put.ok() && pub2.accounts.some((a) => a.username === "PseudoModifie") && !pub2.accounts.some((a) => a.username === xssUsername));

  // Réordonnancement via l'API, puis via le glisser-déposer du dashboard.
  const publicsBefore = (await adminAccounts(context.request)).filter((a) => a.visibility === "public");
  const ids = publicsBefore.map((a) => a.id);
  const swapped = [...ids];
  [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
  await context.request.post(BASE + "/api/admin/accounts/reorder", { headers: H, data: { ids: swapped } });
  const pub3 = await publicAccounts(context.request);
  check("réordonnancement API visible en public",
    pub3.accounts[0].username === publicsBefore[1].username && pub3.accounts[1].username === publicsBefore[0].username);

  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("#account-list .item[data-account-id]", { timeout: 15000 });
  const orderBeforeDrag = await page.locator("#account-list .item[data-account-id]").evaluateAll(
    (els) => els.map((el) => el.dataset.accountId)
  );
  await page.evaluate(() => {
    const items = [...document.querySelectorAll("#account-list .item[data-account-id]")];
    const dt = new DataTransfer();
    items[0].dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: dt }));
    items[1].dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer: dt }));
  });
  await page.waitForTimeout(800);
  const orderAfterDrag = (await adminAccounts(context.request)).map((a) => a.id);
  check("glisser-déposer du dashboard : ordre persisté",
    orderAfterDrag[0] === orderBeforeDrag[1] && orderAfterDrag[1] === orderBeforeDrag[0]);

  // Suppression annulable (UI) puis définitive après 10 s.
  const temp = await context.request.post(BASE + "/api/admin/accounts", {
    headers: H,
    data: { platform: "TempSupp", username: "a-supprimer", url: "https://example.com/temp", category: "autre", visibility: "public" },
  });
  const tempBody = await temp.json().catch(() => ({}));
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector(`#account-list .item[data-account-id="${tempBody.id}"]`, { timeout: 15000 });
  await page.locator(`#account-list .item[data-account-id="${tempBody.id}"] button`, { hasText: "Supprimer" }).click();
  await page.waitForSelector(".undo-bar", { timeout: 5000 });
  await page.locator(".undo-bar button", { hasText: "Annuler" }).click();
  await page.waitForTimeout(400);
  const afterUndo = await adminAccounts(context.request);
  check("suppression annulée dans les 10 s : compte toujours là", afterUndo.some((a) => a.id === tempBody.id));
  await page.locator(`#account-list .item[data-account-id="${tempBody.id}"] button`, { hasText: "Supprimer" }).click();
  await page.waitForTimeout(10500);
  const afterDelete = await adminAccounts(context.request);
  const pubAfterDelete = await publicAccounts(context.request);
  check("suppression définitive après 10 s : absente dashboard + public",
    !afterDelete.some((a) => a.id === tempBody.id) && !pubAfterDelete.accounts.some((a) => a.username === "a-supprimer"));

  // Export (téléchargement) puis import avec une entrée piégée refusée.
  const downloadPromise = page.waitForEvent("download", { timeout: 10000 }).catch(() => null);
  await page.click("#export-accounts");
  const download = await downloadPromise;
  let exportOk = false;
  if (download) {
    const stream = await download.createReadStream();
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    try {
      const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      exportOk = Array.isArray(parsed.accounts) && parsed.accounts.length > 0;
    } catch { exportOk = false; }
  }
  check("export JSON télécharge la sauvegarde", exportOk);

  const imported = await context.request.post(BASE + "/api/admin/accounts/import", {
    headers: H,
    data: {
      accounts: [
        { platform: "Importe", username: "import-ok", url: "https://example.com/import", category: "autre", visibility: "public" },
        { platform: "Piege", username: "non", url: "https://example.com/piege", password: "hunter2" },
      ],
    },
  });
  const importBody = await imported.json().catch(() => ({}));
  const pubAfterImport = await publicAccounts(context.request);
  check("import JSON : valide créé, mot de passe refusé",
    imported.status() === 201 && (importBody.created || []).length === 1 && (importBody.errors || []).length === 1
      && pubAfterImport.accounts.some((a) => a.username === "import-ok"));

  // Zéro compte public : les trois sections sont masquées.
  await deleteAllAccounts(context.request, csrf);
  const zeroPage = await context.newPage();
  await zeroPage.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
  await zeroPage.waitForTimeout(800);
  const hiddenState = await zeroPage.evaluate(() => ({
    comptes: document.querySelector("#comptes")?.hidden,
    hero: document.querySelector("#hero-profiles")?.hidden,
    jeux: document.querySelector("#jeux")?.hidden,
  }));
  check("0 compte : Comptes / Mes profils / Mes plateformes masqués",
    hiddenState.comptes === true && hiddenState.hero === true && hiddenState.jeux === true);
  await zeroPage.close();

  // Échec API : dernière version en cache navigateur, puis rien sans cache.
  await context.request.post(BASE + "/api/admin/accounts", {
    headers: H,
    data: { platform: "CacheTest", username: "depuis-cache", url: "https://example.com/cache", category: "dev", visibility: "public" },
  });
  const cachePage = await context.newPage();
  await cachePage.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
  await cachePage.waitForSelector("#comptes:not([hidden])", { timeout: 15000 });
  await cachePage.route("**/api/public/accounts", (route) => route.abort());
  await cachePage.reload({ waitUntil: "load" });
  await cachePage.waitForTimeout(800);
  const fromCache = await cachePage.evaluate(() => {
    const el = document.querySelector("#comptes");
    return { hidden: el?.hidden, has: el ? el.textContent.includes("depuis-cache") : false };
  });
  check("API en échec : dernière version en cache affichée", fromCache.hidden === false && fromCache.has);
  await cachePage.evaluate(() => localStorage.removeItem("begy-public-accounts-v1"));
  await cachePage.reload({ waitUntil: "load" });
  await cachePage.waitForTimeout(800);
  const noCache = await cachePage.evaluate(() => document.querySelector("#comptes")?.hidden);
  check("API en échec sans cache : rien, jamais de faux contenu", noCache === true);
  await cachePage.close();

  // Captures + recherche : 1, 6, 30 comptes × 360/768/1280 × clair/sombre.
  const urlCycle = [
    "https://github.com/user", "https://www.twitch.tv/user", "https://www.youtube.com/@user",
    "https://steamcommunity.com/id/user", "https://www.instagram.com/user", "https://www.reddit.com/user/user",
    "https://x.com/user", "https://open.spotify.com/user/user", "https://example.org/user", "https://discord.com/users/1125783712316002424",
  ];
  async function seedCount(count) {
    await deleteAllAccounts(context.request, csrf);
    const lines = [];
    for (let i = 1; i <= count; i++) lines.push(urlCycle[(i - 1) % urlCycle.length] + i);
    const res = await context.request.post(BASE + "/api/admin/accounts/bulk", {
      headers: H,
      data: { text: lines.join("\n"), visibility: "public" },
    });
    const body = await res.json().catch(() => ({}));
    return (body.created || []).length;
  }

  for (const count of [1, 6, 30]) {
    const createdCount = await seedCount(count);
    check(`graine ${count} compte(s) via l'ajout en masse`, createdCount === count, `${createdCount} créés`);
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
        const searchVisible = await shotPage.locator("#accounts-search:not([hidden])").count();
        await shotPage.locator("#comptes").screenshot({
          path: path.join(OUT_DIR, `comptes-${count}-${width}-${theme}.png`),
        });
        if (width === 360 && theme === "light") {
          await shotPage.screenshot({ path: path.join(OUT_DIR, `site-${count}-360-light.png`), fullPage: false });
        }
        await shotContext.close();
        check(`capture ${count} compte(s) ${width}px ${theme} (recherche ${count > 12 ? "visible" : "masquée"})`,
          searchVisible === (count > 12 ? 1 : 0));
      }
    }
    if (count === 30) {
      const searchContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const searchPage = await searchContext.newPage();
      await searchPage.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
      await searchPage.waitForSelector("#accounts-search:not([hidden])", { timeout: 15000 });
      await searchPage.fill("#account-filter", "user7");
      await searchPage.waitForTimeout(400);
      const filtered = await searchPage.locator("#accounts-groups .account-card").count();
      await searchPage.fill("#account-filter", "");
      await searchPage.waitForTimeout(400);
      const restored = await searchPage.locator("#accounts-groups .account-card").count();
      check("recherche >12 comptes : filtre puis restauration", filtered >= 1 && filtered < 30 && restored === 30,
        `${filtered} puis ${restored} cartes`);
      await searchContext.close();
    }
  }

  await context.close();
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} vérifications OK`);
if (failed.length) process.exit(1);
