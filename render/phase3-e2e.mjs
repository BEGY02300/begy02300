// Test E2E local Phase 3 (présence, classes, vitrine) contre `wrangler pages dev`.
// Usage : node render/phase3-e2e.mjs [baseUrl]  (base D1 locale fraîche requise : 0001 + 0002)
// Lit ADMIN_PATH/SETUP_TOKEN dans .dev.vars (jamais affichés), authenticateur virtuel.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = (process.argv[2] || "http://localhost:8792").replace(/\/$/, "");
const OUT_DIR = path.join(process.env.TEMP || ROOT, "opencode", "phase3");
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

async function adminAccounts(request) {
  const res = await request.get(BASE + "/api/admin/accounts");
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
  await page.waitForSelector("#dashboard-view:not(.hidden)", { timeout: 20000 });
  const csrf = (await context.cookies()).find((c) => c.name === "begy_csrf")?.value || "";
  const H = { "x-csrf-token": csrf };
  check("session dashboard créée", Boolean(csrf));

  /* ----- Classes ----- */
  const classesRes = await context.request.get(BASE + "/api/admin/classes");
  const classesData = await classesRes.json().catch(() => ({}));
  const defaultSlugs = (classesData.classes || []).map((c) => c.slug);
  check("classes initiales seedées (0002)", ["reseaux", "jeux", "dev", "autre"].every((s) => defaultSlugs.includes(s)));

  const videoClass = await context.request.post(BASE + "/api/admin/classes", { headers: H, data: { name: "Vidéo" } });
  const videoBody = await videoClass.json().catch(() => ({}));
  check("création de classe Vidéo (201, slug video)", videoClass.status() === 201 && videoBody.slug === "video", `HTTP ${videoClass.status()}`);

  const tempClassRes = await context.request.post(BASE + "/api/admin/classes", { headers: H, data: { name: "TempClasse" } });
  const tempClass = await tempClassRes.json().catch(() => ({}));
  const accInTemp = await context.request.post(BASE + "/api/admin/accounts", {
    headers: H,
    data: { platform: "TempPlat", username: "dans-temp-classe", url: "https://example.com/temp-classe", category: tempClass.slug, visibility: "public" },
  });
  check("compte dans la classe temporaire créé", accInTemp.status() === 201);
  const delClass = await context.request.post(BASE + "/api/admin/classes/delete", {
    headers: H,
    data: { slug: tempClass.slug, reassignTo: "jeux" },
  });
  const delClassBody = await delClass.json().catch(() => ({}));
  const accountsAfterDel = await adminAccounts(context.request);
  const movedAccount = accountsAfterDel.find((a) => a.username === "dans-temp-classe");
  check("suppression de classe : comptes réaffectés, pas supprimés",
    delClass.status() === 200 && movedAccount && movedAccount.category === "jeux",
    `moved=${delClassBody.moved ?? "?"}`);

  // Classe uniquement privée : ni son nom ni son slug dans la réponse publique.
  const secretClassRes = await context.request.post(BASE + "/api/admin/classes", { headers: H, data: { name: "ClasseSecreteXYZ" } });
  const secretClass = await secretClassRes.json().catch(() => ({}));
  await context.request.post(BASE + "/api/admin/accounts", {
    headers: H,
    data: { platform: "PrivePlat", username: "prive-dans-classe-secrete", url: "https://example.com/prive2", category: secretClass.slug, visibility: "private" },
  });
  const pubAccRes = await context.request.get(BASE + "/api/public/accounts");
  const pubAccText = await pubAccRes.text();
  check("classe privée absente de la réponse publique",
    !pubAccText.includes("ClasseSecreteXYZ") && !pubAccText.includes(secretClass.slug) && !pubAccText.includes("prive-dans-classe-secrete"));

  // Vue d'ensemble UI : compteurs + recherche/filtre par classe.
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("#dashboard-view:not(.hidden)", { timeout: 60000 });
  await page.waitForSelector("#class-list .item", { timeout: 60000 });
  const countsText = await page.textContent("#acc-counts");
  await page.fill("#acc-search", "dans-temp-classe");
  await page.waitForTimeout(400);
  const filteredCount = await page.locator("#account-list .item[data-account-id]").count();
  await page.fill("#acc-search", "");
  check("vue d'ensemble : compteurs affichés et recherche fonctionnelle",
    /compte\(s\)/.test(countsText || "") && filteredCount === 1, `compteurs: ${(countsText || "").slice(0, 60)}`);
  await page.screenshot({ path: path.join(OUT_DIR, "dashboard-phase3.png"), fullPage: true });

  /* ----- Présence ----- */
  const settingsRes = await context.request.get(BASE + "/api/admin/presence");
  const settings0 = await settingsRes.json().catch(() => ({}));
  check("présence : réglages par défaut (Spotify off)", settings0.enabled === true && settings0.showSpotify === false);

  const future = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
  const putManual = await context.request.put(BASE + "/api/admin/presence", {
    headers: H,
    data: { manualText: "concentré", manualUntil: future },
  });
  const pubPres1Res = await context.request.get(BASE + "/api/public/presence");
  const pubPres1 = await pubPres1Res.json().catch(() => ({}));
  check("statut manuel prioritaire publié",
    putManual.ok() && pubPres1.manual && pubPres1.manual.text === "concentré");

  const pastManual = await context.request.put(BASE + "/api/admin/presence", {
    headers: H,
    data: { manualUntil: new Date(Date.now() - 1000).toISOString() },
  });
  check("statut manuel expiré refusé à la saisie (400)", pastManual.status() === 400);

  // UI : interrupteur général via le dashboard.
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("#presence-enabled", { timeout: 15000 });
  await page.waitForFunction(() => {
    const el = document.querySelector("#presence-manual-text");
    return el && el.value === "concentré";
  }, null, { timeout: 20000 });
  await page.uncheck("#presence-enabled");
  await page.fill("#presence-manual-text", "");
  await page.click("#presence-save");
  await page.waitForFunction(() => {
    const el = document.querySelector("#global-msg");
    return el && /enregistrés/.test(el.textContent || "");
  }, null, { timeout: 15000 }).catch(() => null);
  await page.waitForTimeout(500);
  const pubPres2 = await context.request.get(BASE + "/api/public/presence").then((r) => r.json()).catch(() => ({}));
  check("interrupteur général : présence coupée immédiatement", pubPres2.enabled === false && pubPres2.presence === null);
  await page.check("#presence-enabled");
  await page.click("#presence-save");
  await page.waitForTimeout(500);

  // Panne simulée côté client : notre endpoint en 500 -> rien, jamais de faux statut.
  const outageContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await outageContext.route("**/api/public/presence", (route) => route.fulfill({
    status: 500, contentType: "application/json", body: JSON.stringify({ error: "panne simulée" }),
  }));
  const outagePage = await outageContext.newPage();
  await outagePage.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
  await outagePage.waitForTimeout(1500);
  const outageText = (await outagePage.textContent("#presence-text")) || "";
  check("panne présence simulée : aucun faux statut affiché", outageText.trim() === "");
  await outageContext.close();

  // Réponse filtrée simulée : manuel prioritaire sur le jeu.
  const manualContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await manualContext.route("**/api/public/presence", (route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({
      enabled: true,
      manual: { text: "concentré jusqu'à 18 h", until: new Date(Date.now() + 3600000).toISOString() },
      presence: { status: "online", game: { name: "JeuServeur" }, spotify: null },
    }),
  }));
  const manualPage = await manualContext.newPage();
  await manualPage.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
  await manualPage.waitForFunction(() => {
    const el = document.querySelector("#presence-text");
    return el && el.textContent.includes("concentré");
  }, null, { timeout: 15000 });
  check("site : statut manuel affiché en priorité", true);
  await manualContext.close();

  /* ----- Vitrine : images ----- */
  const png1x1 = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const upload = await context.request.post(BASE + "/api/admin/gallery", {
    headers: H,
    multipart: { file: { name: "test.png", mimeType: "image/png", buffer: png1x1 }, caption: "couverture test", visibility: "public" },
  });
  const uploadBody = await upload.json().catch(() => ({}));
  const coverId = uploadBody.id;
  check("image valide acceptée (201)", upload.status() === 201 && Boolean(coverId), `HTTP ${upload.status()}`);

  const badImage = await context.request.post(BASE + "/api/admin/gallery", {
    headers: H,
    multipart: { file: { name: "faux.png", mimeType: "image/png", buffer: Buffer.from("pas une image") }, caption: "faux", visibility: "public" },
  });
  check("image invalide refusée (400)", badImage.status() === 400, `HTTP ${badImage.status()}`);

  const bigImage = await context.request.post(BASE + "/api/admin/gallery", {
    headers: H,
    multipart: {
      file: { name: "gros.png", mimeType: "image/png", buffer: Buffer.concat([png1x1, Buffer.alloc(2_100_000)]) },
      caption: "trop gros", visibility: "public",
    },
  });
  check("image trop lourde refusée (413)", bigImage.status() === 413, `HTTP ${bigImage.status()}`);

  /* ----- Vitrine : projets ----- */
  const badLink = await context.request.post(BASE + "/api/admin/showcase", {
    headers: H,
    data: { title: "Lien piégé", links: { github: "javascript:alert(1)" } },
  });
  check("lien javascript: d'un projet refusé (400)", badLink.status() === 400, `HTTP ${badLink.status()}`);

  const xssTitle = "<script>alert(1)</script> \"projet\"";
  const createdProject = await context.request.post(BASE + "/api/admin/showcase", {
    headers: H,
    data: {
      title: xssTitle, summary: "Résumé \"avec\" des guillemets",
      description: "Description longue du projet de test.\n\nDeuxième paragraphe.",
      type: "impression3d", status: "en-cours", tags: ["pla", "test"],
      links: { github: "https://github.com/BEGY02300/begy02300" },
      coverImageId: coverId, imageIds: [coverId], visible: true,
    },
  });
  const createdBody = await createdProject.json().catch(() => ({}));
  check("projet manuel créé (201)", createdProject.status() === 201, `HTTP ${createdProject.status()}`);

  await context.request.post(BASE + "/api/admin/showcase", {
    headers: H,
    data: { title: "ProjetMasqueXYZ", summary: "ne doit pas paraître", visible: false },
  });

  const items0 = await showcaseItems(context.request);
  const synthesized = items0.find((p) => p.synthesized);
  let enrichOk = false;
  if (synthesized) {
    const enriched = await context.request.put(BASE + "/api/admin/showcase/" + encodeURIComponent(synthesized.id), {
      headers: H,
      data: { description: "Description enrichie du dépôt.", pinned: true },
    });
    enrichOk = enriched.ok();
  }
  check("dépôt GitHub enrichissable depuis la liste auto", enrichOk);

  const pubShowRes = await context.request.get(BASE + "/api/public/showcase");
  const pubShowText = await pubShowRes.text();
  check("vitrine publique : projet visible, masqué absent, aucune clé interne",
    pubShowRes.ok() && pubShowText.includes("Description longue") && !pubShowText.includes("ProjetMasqueXYZ")
      && !pubShowText.includes("source_repo") && !pubShowText.includes("cover_image_id"));

  const homePage = await context.newPage();
  await homePage.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
  await homePage.waitForSelector("#vitrine:not([hidden])", { timeout: 20000 });
  const xssState = await homePage.evaluate((expectedTitle) => {
    const section = document.querySelector("#vitrine");
    return {
      hasText: section.textContent.includes(expectedTitle),
      scriptsInside: section.querySelectorAll("script").length,
    };
  }, xssTitle);
  check("vitrine publique : titre <script> affiché comme texte", xssState.hasText && xssState.scriptsInside === 0);
  // Détail en volet ouvert sur le projet hostile (bouton de sa carte).
  await homePage.locator(".showcase-card", { hasText: "Description longue" in {} ? "" : "PLA" }).first().locator("button.showcase-detail-btn").click().catch(async () => {
    await homePage.locator("button.showcase-detail-btn").first().click();
  });
  await homePage.waitForSelector("#showcase-detail:not([hidden])", { timeout: 10000 });
  const detailText = await homePage.textContent("#showcase-detail");
  check("volet de détail : description longue visible", (detailText || "").includes("Deuxième paragraphe"));
  await homePage.screenshot({ path: path.join(OUT_DIR, "vitrine-detail.png") });
  await homePage.close();

  /* ----- Zéro projet visible : section masquée, puis captures 1/6/30 ----- */
  async function hideAllProjects() {
    let items = await showcaseItems(context.request);
    for (const item of items) {
      if (item.synthesized) {
        await context.request.put(BASE + "/api/admin/showcase/" + encodeURIComponent(item.id), { headers: H, data: { visible: false } });
      } else {
        await context.request.delete(BASE + "/api/admin/showcase/" + encodeURIComponent(item.id), { headers: H });
      }
    }
    items = await showcaseItems(context.request);
    for (const item of items) {
      if (item.synthesized) {
        await context.request.put(BASE + "/api/admin/showcase/" + encodeURIComponent(item.id), { headers: H, data: { visible: false } });
      }
    }
  }

  await hideAllProjects();
  const zeroShowPage = await context.newPage();
  await zeroShowPage.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
  await zeroShowPage.waitForTimeout(1000);
  const vitrineHidden = await zeroShowPage.evaluate(() => document.querySelector("#vitrine")?.hidden);
  check("0 projet visible : section vitrine masquée", vitrineHidden === true);
  await zeroShowPage.close();

  async function seedShowcase(count) {
    await hideAllProjects();
    let created = 0;
    for (let i = 1; i <= count; i++) {
      const res = await context.request.post(BASE + "/api/admin/showcase", {
        headers: H,
        data: {
          title: "Projet " + i,
          summary: "Résumé du projet " + i,
          description: "Description détaillée du projet " + i + ".",
          type: i % 3 === 0 ? "impression3d" : i % 3 === 1 ? "code" : "simulation",
          status: i % 2 === 0 ? "termine" : "en-cours",
          tags: ["tag" + i],
          links: { github: "https://github.com/BEGY02300/projet-" + i },
          pinned: i === 1,
          visible: true,
          coverImageId: i === 1 ? coverId : null,
          imageIds: i === 1 ? [coverId] : [],
        },
      });
      if (res.ok()) created++;
    }
    return created;
  }

  for (const count of [1, 6, 30]) {
    const created = await seedShowcase(count);
    const pub = await context.request.get(BASE + "/api/public/showcase").then((r) => r.json()).catch(() => ({}));
    const publicCount = (pub.projects || []).length;
    check(`graine ${count} projet(s) : ${publicCount} visible(s) en public`, created === count && publicCount === count);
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
        await shotPage.waitForSelector("#vitrine:not([hidden])", { timeout: 20000 });
        await shotPage.locator("#vitrine").screenshot({
          path: path.join(OUT_DIR, `vitrine-${count}-${width}-${theme}.png`),
        });
        await shotContext.close();
        check(`capture vitrine ${count} projet(s) ${width}px ${theme}`, true);
      }
    }
  }

  await context.close();
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} vérifications OK`);
if (failed.length) process.exit(1);
