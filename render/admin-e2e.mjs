// Test E2E du dashboard privé contre `wrangler pages dev` (D1 locale).
// Usage : node render/admin-e2e.mjs [baseUrl]
// Lit SETUP_TOKEN et ADMIN_PATH dans .dev.vars (jamais affichés).
// Utilise un authenticateur WebAuthn virtuel (CDP Chromium) : aucun matériel requis.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = (process.argv[2] || "http://localhost:8788").replace(/\/$/, "");
const OUT_DIR = path.join(process.env.TEMP || ROOT, "opencode", "phase1");
fs.mkdirSync(OUT_DIR, { recursive: true });

const devVars = Object.fromEntries(
  fs
    .readFileSync(path.join(ROOT, ".dev.vars"), "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    })
);
const ADMIN_PATH = devVars.ADMIN_PATH;
const SETUP_TOKEN = devVars.SETUP_TOKEN;
if (!ADMIN_PATH || !SETUP_TOKEN) {
  console.error("ADMIN_PATH/SETUP_TOKEN manquants dans .dev.vars");
  process.exit(1);
}

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
].filter(Boolean);
const executablePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

const browser = await chromium.launch({ executablePath, args: ["--no-sandbox"] });
try {
  const context = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const page = await context.newPage();
  page.on("pageerror", (err) => console.log("[pageerror]", err.message));

  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "usb",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
      isConfirmed: true,
    },
  });

  // 1) Page secrète : vue connexion + formulaire d'installation visible (DB vide).
  await page.goto(BASE + ADMIN_PATH, { waitUntil: "load", timeout: 30000 });
  await page.waitForSelector("#setup-section:not(.hidden)", { timeout: 15000 });
  await page.screenshot({ path: path.join(OUT_DIR, "admin-login.png") });
  check("page secrète accessible, setup proposé (DB vide)", true);

  // 2) Enregistrement de la passkey avec le jeton d'installation.
  await page.fill("#setup-token", SETUP_TOKEN);
  await page.fill("#setup-label", "PC (test virtuel)");
  await page.click("#setup-btn");
  try {
    await page.waitForSelector("#dashboard-view:not(.hidden)", { timeout: 20000 });
  } catch (err) {
    console.log("SETUP_MSG:", await page.textContent("#global-msg"));
    await page.screenshot({ path: path.join(OUT_DIR, "admin-setup-error.png"), fullPage: true });
    throw err;
  }
  const msgText = await page.textContent("#global-msg");
  check("enregistrement passkey + session créée", true);
  check("8 codes de secours affichés une fois", /[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}/.test(msgText || ""), `${(msgText.match(/[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}/g) || []).length} codes vus`);

  // Rechargement : le message (et les codes) a disparu, la session tient.
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("#dashboard-view:not(.hidden)", { timeout: 15000 });
  await page.screenshot({ path: path.join(OUT_DIR, "admin-dashboard.png"), fullPage: true });
  check("session persistante après rechargement", true);

  const cookies = await context.cookies();
  const csrfCookie = cookies.find((c) => c.name === "begy_csrf");
  const csrf = csrfCookie?.value || "";
  check("cookie CSRF présent", Boolean(csrf));

  // 3) Accès sans session = 404 (contexte frais + /admin).
  const anon = await browser.newContext();
  const r1 = await anon.request.get(BASE + "/api/admin/accounts");
  check("sans session : GET /api/admin/accounts = 404", r1.status() === 404, `HTTP ${r1.status()}`);
  const r2 = await anon.request.get(BASE + "/admin");
  check("sans session : /admin = 404", r2.status() === 404, `HTTP ${r2.status()}`);
  await anon.close();

  // 4) Cookie falsifié refusé.
  const forged = await browser.newContext();
  await forged.addCookies([
    { name: "begy_admin", value: "jeton-fabrique-1234567890", url: BASE },
    { name: "begy_csrf", value: "csrf-fabrique-1234567890", url: BASE },
  ]);
  const r3 = await forged.request.get(BASE + "/api/admin/accounts");
  check("cookie falsifié refusé (404)", r3.status() === 404, `HTTP ${r3.status()}`);
  await forged.close();

  // 5) Mauvaise origine refusée sur une écriture (cookies explicites : avec une
  // fausse Origin, le jar de cookies retiendrait SameSite=Strict, on force donc
  // l'en-tête Cookie pour tester la vérification d'origine elle-même).
  const allCookies = await context.cookies();
  const cookieHeader = allCookies
    .filter((c) => c.name === "begy_admin" || c.name === "begy_csrf")
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");
  const badOrigin = await context.request.post(BASE + "/api/admin/status", {
    headers: { "Content-Type": "application/json", "x-csrf-token": csrf, Origin: "https://evil.example", Cookie: cookieHeader },
    data: { text: "pirate" },
  });
  const afterBadOrigin = await context.request.get(BASE + "/api/public/status");
  const afterBadOriginText = await afterBadOrigin.text();
  check(
    "mauvaise origine refusée, aucune écriture (403 ou 404 + statut inchangé)",
    (badOrigin.status() === 403 || badOrigin.status() === 404) && !afterBadOriginText.includes("pirate"),
    `HTTP ${badOrigin.status()}`
  );

  // 6) Setup impossible une fois la première passkey posée.
  const setupAgain = await context.request.post(BASE + "/api/admin/auth/setup/options", {
    headers: { "x-setup-token": SETUP_TOKEN, "Content-Type": "application/json" },
    data: {},
  });
  check("setup désactivé après la 1re passkey (403)", setupAgain.status() === 403, `HTTP ${setupAgain.status()}`);

  // 8) CRUD compte + refus des mots de passe + exposition publique sans notes.
  const created = await context.request.post(BASE + "/api/admin/accounts", {
    headers: { "x-csrf-token": csrf },
    data: {
      platform: "TestPlateforme",
      username: "pseudo-test",
      url: "https://example.com/profil",
      category: "dev",
      visibility: "public",
      notes: "note privee a ne jamais exposer xyz",
    },
  });
  check("création de compte (201)", created.status() === 201, `HTTP ${created.status()}`);

  const withPassword = await context.request.post(BASE + "/api/admin/accounts", {
    headers: { "x-csrf-token": csrf },
    data: { platform: "X", username: "y", url: "https://example.com", password: "hunter2" },
  });
  const withPasswordBody = await withPassword.text();
  check("mot de passe refusé (400, expliqué)", withPassword.status() === 400 && /jamais de mots de passe/.test(withPasswordBody), `HTTP ${withPassword.status()}`);

  const pub = await context.request.get(BASE + "/api/public/accounts");
  const pubText = await pub.text();
  check("endpoint public : compte présent, note absente", pub.ok() && pubText.includes("pseudo-test") && !pubText.includes("note privee a ne jamais exposer"));

  // 9) Statut du moment : écriture admin puis lecture publique.
  const putStatus = await context.request.put(BASE + "/api/admin/status", {
    headers: { "x-csrf-token": csrf },
    data: { text: "Statut de test E2E" },
  });
  const pubStatus = await context.request.get(BASE + "/api/public/status");
  const pubStatusText = await pubStatus.text();
  check("statut publié via le dashboard", putStatus.ok() && pubStatusText.includes("Statut de test E2E"));

  // 10) Galerie KV de bout en bout : envoi valide, refus des formats piégés, lecture publique.
  const png1x1 = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64"
  );
  const upload = await context.request.post(BASE + "/api/admin/gallery", {
    headers: { "x-csrf-token": csrf },
    multipart: { file: { name: "test.png", mimeType: "image/png", buffer: png1x1 }, caption: "test galerie kv", visibility: "public" },
  });
  const uploadBody = await upload.json().catch(() => ({}));
  const galleryId = uploadBody.id;
  check("galerie KV : envoi valide accepté (201)", upload.status() === 201 && Boolean(galleryId), `HTTP ${upload.status()}`);

  const oversize = await context.request.post(BASE + "/api/admin/gallery", {
    headers: { "x-csrf-token": csrf },
    multipart: {
      file: { name: "gros.png", mimeType: "image/png", buffer: Buffer.concat([png1x1, Buffer.alloc(2_100_000)]) },
      caption: "trop gros",
      visibility: "public",
    },
  });
  check("galerie : image trop lourde refusée (413)", oversize.status() === 413, `HTTP ${oversize.status()}`);

  const fakeJpeg = await context.request.post(BASE + "/api/admin/gallery", {
    headers: { "x-csrf-token": csrf },
    multipart: {
      file: { name: "faux.jpg", mimeType: "image/jpeg", buffer: Buffer.from("ceci n'est pas un jpeg") },
      caption: "faux",
      visibility: "public",
    },
  });
  check("galerie : faux jpeg refusé par les octets magiques (400)", fakeJpeg.status() === 400, `HTTP ${fakeJpeg.status()}`);

  const svgUpload = await context.request.post(BASE + "/api/admin/gallery", {
    headers: { "x-csrf-token": csrf },
    multipart: {
      file: { name: "pic.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>") },
      caption: "svg",
      visibility: "public",
    },
  });
  check("galerie : SVG refusé (400)", svgUpload.status() === 400, `HTTP ${svgUpload.status()}`);

  const anonUpload = await browser.newContext();
  const anonUploadRes = await anonUpload.request.post(BASE + "/api/admin/gallery", {
    multipart: { file: { name: "test.png", mimeType: "image/png", buffer: png1x1 }, caption: "pirate", visibility: "public" },
  });
  check("galerie : envoi sans session refusé (404)", anonUploadRes.status() === 404, `HTTP ${anonUploadRes.status()}`);
  await anonUpload.close();

  const pubGallery = await context.request.get(BASE + "/api/public/gallery");
  const pubGalleryText = await pubGallery.text();
  check("galerie publique : légende présente, aucune clé de stockage exposée", pubGallery.ok() && pubGalleryText.includes("test galerie kv") && !pubGalleryText.includes("storage_key"));

  const anonReader = await browser.newContext();
  const pubImage = await anonReader.request.get(BASE + "/api/gallery/" + galleryId);
  check(
    "galerie publique : image lisible sans session (200, bon type)",
    pubImage.status() === 200 && (pubImage.headers()["content-type"] || "").startsWith("image/png"),
    `HTTP ${pubImage.status()} ${pubImage.headers()["content-type"]}`
  );
  await anonReader.close();

  // Preuve visuelle : recharger pour que l'UI reflète le compte et le statut créés via l'API.
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("#dashboard-view:not(.hidden)", { timeout: 15000 });
  await page.waitForFunction(() => document.querySelectorAll("#account-list .item").length > 0, null, { timeout: 15000 });
  await page.screenshot({ path: path.join(OUT_DIR, "admin-dashboard-filled.png"), fullPage: true });
  check("dashboard peuplé après rechargement (compte de test visible)", true);

  // 10b) Suppression : la ligne D1 et la valeur KV disparaissent ensemble.
  const delRes = await context.request.delete(BASE + "/api/admin/gallery/" + galleryId, {
    headers: { "x-csrf-token": csrf },
  });
  const afterDelete = await context.request.get(BASE + "/api/gallery/" + galleryId);
  const pubAfterDelete = await context.request.get(BASE + "/api/public/gallery");
  const pubAfterDeleteText = await pubAfterDelete.text();
  check(
    "galerie : suppression efface l'image (D1 + KV)",
    delRes.status() === 200 && afterDelete.status() === 404 && !pubAfterDeleteText.includes("test galerie kv"),
    `DELETE ${delRes.status()} puis GET ${afterDelete.status()}`
  );

  // 11) Déconnexion puis reconnexion par passkey.
  await page.click("#logout-btn");
  await page.waitForSelector("#login-view:not(.hidden)", { timeout: 15000 });
  await page.click("#passkey-btn");
  await page.waitForSelector("#dashboard-view:not(.hidden)", { timeout: 20000 });
  check("reconnexion par passkey après logout", true);

  // 12) Verrouillage après tentatives de connexion invalides (en dernier : le
  // verrouillage par IP bloquerait aussi notre propre reconnexion au-dessus).
  const attacker = await browser.newContext();
  let lockedStatus = 0;
  for (let i = 0; i < 7; i++) {
    const r = await attacker.request.post(BASE + "/api/admin/auth/login/verify", {
      data: {
        challengeId: "inexistant",
        credential: { id: "eA", rawId: "eA", type: "public-key", response: { authenticatorData: "eA", clientDataJSON: "eA", signature: "eA" } },
      },
    });
    lockedStatus = r.status();
    if (lockedStatus === 429) break;
  }
  check("verrouillage après échecs répétés (429)", lockedStatus === 429, `dernier HTTP ${lockedStatus}`);
  await attacker.close();

  await context.close();
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} vérifications OK`);
if (failed.length) process.exit(1);
