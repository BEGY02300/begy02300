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

  // 10c) Compétences, expérimentations, jeton d'aperçu : CRUD admin, upload
  // de modèle en KV, brouillons visibles uniquement avec le jeton d'aperçu.
  const anonApi = await browser.newContext();
  const anonSkills = await anonApi.request.get(BASE + "/api/admin/skills");
  const anonExps = await anonApi.request.get(BASE + "/api/admin/experiments");
  const anonToken = await anonApi.request.post(BASE + "/api/admin/preview-token", { data: {} });
  check(
    "compétences / expérimentations / aperçu : sans session = 404",
    anonSkills.status() === 404 && anonExps.status() === 404 && anonToken.status() === 404,
    `HTTP ${anonSkills.status()} ${anonExps.status()} ${anonToken.status()}`
  );
  await anonApi.close();

  // Jeton d'aperçu (une seule fois avant de le régénérer plus bas).
  const noCsrfPreview = await context.request.post(BASE + "/api/admin/preview-token", { data: {} });
  check("aperçu : jeton refusé sans CSRF (403)", noCsrfPreview.status() === 403, `HTTP ${noCsrfPreview.status()}`);
  const tokenRes = await context.request.post(BASE + "/api/admin/preview-token", {
    headers: { "x-csrf-token": csrf },
    data: {},
  });
  const tokenBody = await tokenRes.json().catch(() => ({}));
  const previewToken = tokenBody.token || "";
  check(
    "aperçu : jeton court généré, valable 1 h",
    tokenRes.status() === 200 && /^[A-Za-z0-9_-]{32}$/.test(previewToken)
      && String(tokenBody.url || "") === "/?preview=" + previewToken
      && Date.parse(tokenBody.expiresAt) > Date.now() + 50 * 60 * 1000,
    `HTTP ${tokenRes.status()} expiration ${tokenBody.expiresAt}`
  );

  // Compétences : catégories + compétences (dont un brouillon).
  const adminGetSkills = await context.request.get(BASE + "/api/admin/skills");
  const adminSkills0 = await adminGetSkills.json().catch(() => ({}));
  check(
    "compétences : lecture admin initiale vide",
    adminGetSkills.status() === 200 && Array.isArray(adminSkills0.categories)
      && Array.isArray(adminSkills0.skills) && adminSkills0.categories.length === 0,
    `HTTP ${adminGetSkills.status()}`
  );

  const noCsrfSkill = await context.request.post(BASE + "/api/admin/skills/categories", { data: { name: "Sans CSRF" } });
  check("compétences : écriture refusée sans CSRF (403)", noCsrfSkill.status() === 403, `HTTP ${noCsrfSkill.status()}`);

  const catWebRes = await context.request.post(BASE + "/api/admin/skills/categories", {
    headers: { "x-csrf-token": csrf },
    data: { name: "Web test" },
  });
  const catWeb = await catWebRes.json().catch(() => ({}));
  const catIaRes = await context.request.post(BASE + "/api/admin/skills/categories", {
    headers: { "x-csrf-token": csrf },
    data: { name: "IA locale test" },
  });
  const catIa = await catIaRes.json().catch(() => ({}));
  check(
    "compétences : catégories créées (201)",
    catWebRes.status() === 201 && catIaRes.status() === 201 && catWeb.id === "web-test" && catIa.id === "ia-locale-test",
    `${catWeb.id}, ${catIa.id}`
  );

  const badSkill = await context.request.post(BASE + "/api/admin/skills", {
    headers: { "x-csrf-token": csrf },
    data: { categoryId: "web-test", label: "" },
  });
  const unknownSkill = await context.request.post(BASE + "/api/admin/skills", {
    headers: { "x-csrf-token": csrf },
    data: { categoryId: "inconnue", label: "X" },
  });
  check(
    "compétences : libellé vide ou catégorie inconnue refusés (400)",
    badSkill.status() === 400 && unknownSkill.status() === 400,
    `HTTP ${badSkill.status()} ${unknownSkill.status()}`
  );

  const skillVisibleRes = await context.request.post(BASE + "/api/admin/skills", {
    headers: { "x-csrf-token": csrf },
    data: { categoryId: "web-test", label: "HTML sémantique test", detail: "Balises et structure", visible: true },
  });
  const skillVisible = await skillVisibleRes.json().catch(() => ({}));
  const skillHiddenRes = await context.request.post(BASE + "/api/admin/skills", {
    headers: { "x-csrf-token": csrf },
    data: { categoryId: "web-test", label: "Astro brouillon", detail: "En cours d’apprentissage", visible: false },
  });
  const skillHidden = await skillHiddenRes.json().catch(() => ({}));
  const skillIaRes = await context.request.post(BASE + "/api/admin/skills", {
    headers: { "x-csrf-token": csrf },
    data: { categoryId: "ia-locale-test", label: "Ollama test", detail: "Modèles en local", visible: true },
  });
  const skillIa = await skillIaRes.json().catch(() => ({}));
  check(
    "compétences : créations (visible, brouillon, autre catégorie)",
    skillVisibleRes.status() === 201 && skillHiddenRes.status() === 201 && skillIaRes.status() === 201
      && Boolean(skillVisible.id) && Boolean(skillHidden.id) && Boolean(skillIa.id),
    `HTTP ${skillVisibleRes.status()} ${skillHiddenRes.status()} ${skillIaRes.status()}`
  );

  const renameCat = await context.request.put(BASE + "/api/admin/skills/categories/ia-locale-test", {
    headers: { "x-csrf-token": csrf },
    data: { name: "IA locale (test)" },
  });
  const editSkill = await context.request.put(BASE + "/api/admin/skills/" + skillVisible.id, {
    headers: { "x-csrf-token": csrf },
    data: { label: "HTML sémantique vérifié", detail: "Balises, structure et accessibilité" },
  });
  const reorderCats = await context.request.post(BASE + "/api/admin/skills/categories/reorder", {
    headers: { "x-csrf-token": csrf },
    data: { ids: ["ia-locale-test", "web-test"] },
  });
  const reorderSkills = await context.request.post(BASE + "/api/admin/skills/reorder", {
    headers: { "x-csrf-token": csrf },
    data: { ids: [skillHidden.id, skillVisible.id, skillIa.id] },
  });
  const adminSkillsAfter = await (await context.request.get(BASE + "/api/admin/skills")).json();
  check(
    "compétences : renommage, édition et réordonnancement persistés",
    renameCat.status() === 200 && editSkill.status() === 200 && reorderCats.status() === 200 && reorderSkills.status() === 200
      && adminSkillsAfter.categories.map((c) => c.id).join(",") === "ia-locale-test,web-test"
      && adminSkillsAfter.categories[0].name === "IA locale (test)"
      && adminSkillsAfter.skills.map((s) => s.id).join(",") === [skillHidden.id, skillVisible.id, skillIa.id].join(",")
      && adminSkillsAfter.skills[1].label === "HTML sémantique vérifié",
    JSON.stringify(adminSkillsAfter.categories.map((c) => c.id))
  );
  const deleteBusyCategory = await context.request.delete(BASE + "/api/admin/skills/categories/web-test", {
    headers: { "x-csrf-token": csrf },
  });
  check("compétences : suppression d'une catégorie non vide refusée (409)", deleteBusyCategory.status() === 409, `HTTP ${deleteBusyCategory.status()}`);
  const catEmptyRes = await context.request.post(BASE + "/api/admin/skills/categories", {
    headers: { "x-csrf-token": csrf },
    data: { name: "Catégorie vide test" },
  });
  const catEmpty = await catEmptyRes.json().catch(() => ({}));
  const deleteEmptyCategory = await context.request.delete(BASE + "/api/admin/skills/categories/" + catEmpty.id, {
    headers: { "x-csrf-token": csrf },
  });
  check(
    "compétences : catégorie vide supprimable (200)",
    catEmptyRes.status() === 201 && deleteEmptyCategory.status() === 200,
    `HTTP ${deleteEmptyCategory.status()}`
  );

  // Expérimentations : upload de modèle (KV), pièce locale, pièce masquée.
  const adminGetExps = await context.request.get(BASE + "/api/admin/experiments");
  const adminExps0 = await adminGetExps.json().catch(() => ({}));
  check(
    "expérimentations : lecture admin initiale vide + stockage annoncé",
    adminGetExps.status() === 200 && Array.isArray(adminExps0.items) && adminExps0.items.length === 0
      && adminExps0.storage?.maxItems === 24 && adminExps0.storage?.maxBytes === 3 * 1024 * 1024,
    JSON.stringify(adminExps0.storage)
  );

  function glbBuffer() {
    const json = Buffer.from(JSON.stringify({ asset: { version: "2.0" }, scenes: [] }), "utf8");
    const pad = (4 - (json.length % 4)) % 4;
    const chunkLength = json.length + pad;
    const total = 12 + 8 + chunkLength;
    const buf = Buffer.alloc(total, 0x20);
    buf.writeUInt32LE(0x46546c67, 0);
    buf.writeUInt32LE(2, 4);
    buf.writeUInt32LE(total, 8);
    buf.writeUInt32LE(chunkLength, 12);
    buf.writeUInt32LE(0x4e4f534a, 16);
    json.copy(buf, 20);
    return buf;
  }
  const glb = glbBuffer();
  const noCsrfUpload = await context.request.post(BASE + "/api/admin/experiments/upload", {
    multipart: { file: { name: "piece.glb", mimeType: "model/gltf-binary", buffer: glb } },
  });
  check("expérimentations : upload refusé sans CSRF (403)", noCsrfUpload.status() === 403, `HTTP ${noCsrfUpload.status()}`);
  const uploadModel = await context.request.post(BASE + "/api/admin/experiments/upload", {
    headers: { "x-csrf-token": csrf },
    multipart: { file: { name: "piece.glb", mimeType: "model/gltf-binary", buffer: glb } },
  });
  const modelUpload = await uploadModel.json().catch(() => ({}));
  check(
    "expérimentations : vrai GLB accepté et stocké en KV (201)",
    uploadModel.status() === 201 && /^exp\/[a-f0-9]{64}$/.test(modelUpload.modelKey || "") && modelUpload.format === "glb"
      && modelUpload.size === glb.length,
    `HTTP ${uploadModel.status()} taille ${modelUpload.size}`
  );
  const fakeModel = await context.request.post(BASE + "/api/admin/experiments/upload", {
    headers: { "x-csrf-token": csrf },
    multipart: { file: { name: "faux.glb", mimeType: "model/gltf-binary", buffer: Buffer.from("pas un modele glTF") } },
  });
  check("expérimentations : faux fichier modèle refusé (400)", fakeModel.status() === 400, `HTTP ${fakeModel.status()}`);
  const bigModel = await context.request.post(BASE + "/api/admin/experiments/upload", {
    headers: { "x-csrf-token": csrf },
    multipart: { file: { name: "enorme.glb", mimeType: "model/gltf-binary", buffer: Buffer.alloc(3 * 1024 * 1024 + 1) } },
  });
  check("expérimentations : modèle > 3 Mio refusé (413)", bigModel.status() === 413, `HTTP ${bigModel.status()}`);

  const posterUpload = await context.request.post(BASE + "/api/admin/gallery", {
    headers: { "x-csrf-token": csrf },
    multipart: {
      file: { name: "apercu-prive.png", mimeType: "image/png", buffer: png1x1 },
      caption: "aperçu privé test",
      visibility: "private",
    },
  });
  const posterBody = await posterUpload.json().catch(() => ({}));
  const posterId = posterBody.id || "";
  check("expérimentations : image d'aperçu privée envoyée en galerie", posterUpload.status() === 201 && Boolean(posterId), `HTTP ${posterUpload.status()}`);

  const localExpRes = await context.request.post(BASE + "/api/admin/experiments", {
    headers: { "x-csrf-token": csrf },
    data: {
      title: "Pièce locale test",
      summary: "Rendu local de test",
      tags: "test, local",
      fileUrl: "/assets/models/supercar.glb",
      posterUrl: "",
      author: "Auguste",
      license: "CC0",
      visible: true,
    },
  });
  const localExp = await localExpRes.json().catch(() => ({}));
  const hiddenExpRes = await context.request.post(BASE + "/api/admin/experiments", {
    headers: { "x-csrf-token": csrf },
    data: {
      title: "Pièce masquée test",
      summary: "Brouillon 3D",
      tags: "brouillon",
      modelKey: modelUpload.modelKey,
      modelFormat: "glb",
      posterUrl: "/api/gallery/" + posterId,
      author: "Auteur test",
      license: "CC-BY 4.0",
      visible: false,
    },
  });
  const hiddenExp = await hiddenExpRes.json().catch(() => ({}));
  check(
    "expérimentations : pièce locale visible + pièce masquée sur modèle uploadé (201)",
    localExpRes.status() === 201 && hiddenExpRes.status() === 201 && Boolean(localExp.id) && Boolean(hiddenExp.id),
    `HTTP ${localExpRes.status()} ${hiddenExpRes.status()}`
  );

  const noSource = await context.request.post(BASE + "/api/admin/experiments", {
    headers: { "x-csrf-token": csrf },
    data: { title: "Sans fichier" },
  });
  const twoSources = await context.request.post(BASE + "/api/admin/experiments", {
    headers: { "x-csrf-token": csrf },
    data: { title: "Double source", fileUrl: "/assets/models/a.glb", modelKey: modelUpload.modelKey },
  });
  const badPoster = await context.request.post(BASE + "/api/admin/experiments", {
    headers: { "x-csrf-token": csrf },
    data: { title: "Poster pirate", fileUrl: "/assets/models/a.glb", posterUrl: "https://evil.example/x.png" },
  });
  const missingUpload = await context.request.post(BASE + "/api/admin/experiments", {
    headers: { "x-csrf-token": csrf },
    data: { title: "Clé inconnue", modelKey: "exp/" + "0".repeat(64) },
  });
  check(
    "expérimentations : source manquante, double source, poster externe, upload inconnu refusés (400)",
    noSource.status() === 400 && twoSources.status() === 400 && badPoster.status() === 400 && missingUpload.status() === 400,
    `HTTP ${noSource.status()} ${twoSources.status()} ${badPoster.status()} ${missingUpload.status()}`
  );

  const editLocalExp = await context.request.put(BASE + "/api/admin/experiments/" + localExp.id, {
    headers: { "x-csrf-token": csrf },
    data: {
      title: "Pièce locale modifiée", summary: "Rendu local modifié",
      animationEnabled: false, animationSpeed: 2.5, animationIntensity: 0.5,
      mobileVisible: false, sceneText: "Vue éclatée",
      interactivePoints: [{ label: "Roue", x: 32, y: 68, url: "https://exemple.fr/roue", description: "Pièce" }],
      ambience: "nuit", backgroundColor: "#050B14", accentColor: "#38BDF8",
      modelColor: "#ABCDEF", textureUrl: "/api/gallery/" + posterId,
    },
  });
  const badLookPut = await context.request.put(BASE + "/api/admin/experiments/" + localExp.id, {
    headers: { "x-csrf-token": csrf },
    data: { accentColor: "rouge", textureUrl: "https://evil.example/texture.png" },
  });
  const conflictPut = await context.request.put(BASE + "/api/admin/experiments/" + localExp.id, {
    headers: { "x-csrf-token": csrf },
    data: { fileUrl: "/assets/models/autre.glb", modelKey: modelUpload.modelKey },
  });
  const editHiddenExp = await context.request.put(BASE + "/api/admin/experiments/" + hiddenExp.id, {
    headers: { "x-csrf-token": csrf },
    data: { summary: "Brouillon 3D modifié" },
  });
  const reorderExps = await context.request.post(BASE + "/api/admin/experiments/reorder", {
    headers: { "x-csrf-token": csrf },
    data: { ids: [hiddenExp.id, localExp.id] },
  });
  const adminExpsAfter = await (await context.request.get(BASE + "/api/admin/experiments")).json();
  check(
    "expérimentations : édition, conflit de sources refusé, réordonnancement et stockage à jour",
    editLocalExp.status() === 200 && conflictPut.status() === 400 && badLookPut.status() === 400
      && editHiddenExp.status() === 200 && reorderExps.status() === 200
      && adminExpsAfter.items.map((i) => i.id).join(",") === [hiddenExp.id, localExp.id].join(",")
      && adminExpsAfter.items[0].visible === false && adminExpsAfter.items[0].modelKey === modelUpload.modelKey
      && adminExpsAfter.items[0].summary === "Brouillon 3D modifié"
      && adminExpsAfter.items[0].ambience === "studio"
      && adminExpsAfter.items[1].title === "Pièce locale modifiée"
      && adminExpsAfter.items[1].animationEnabled === false
      && adminExpsAfter.items[1].animationSpeed === 2.5 && adminExpsAfter.items[1].animationIntensity === 0.5
      && adminExpsAfter.items[1].mobileVisible === false
      && adminExpsAfter.items[1].sceneText === "Vue éclatée"
      && adminExpsAfter.items[1].interactivePoints?.[0]?.label === "Roue"
      && adminExpsAfter.items[1].ambience === "nuit"
      && adminExpsAfter.items[1].backgroundColor === "#050b14"
      && adminExpsAfter.items[1].accentColor === "#38bdf8"
      && adminExpsAfter.items[1].modelColor === "#abcdef"
      && adminExpsAfter.items[1].textureUrl === "/api/gallery/" + posterId
      && adminExpsAfter.storage.count === 2 && adminExpsAfter.storage.uploaded === 1,
    JSON.stringify({ storage: adminExpsAfter.storage, edited: adminExpsAfter.items[1] })
  );

  // 10d) Sauvegarde / restauration complète du contenu (D1, références KV).
  const backupExport = await context.request.get(BASE + "/api/admin/backup");
  const backupDoc = await backupExport.json().catch(() => ({}));
  const backupText = JSON.stringify(backupDoc);
  check(
    "sauvegarde : export complet versionné, sans jeton ni secret",
    backupExport.status() === 200 && backupDoc.format === "begy-dashboard-backup" && backupDoc.version === 1
      && backupDoc.classes.length === 4 && backupDoc.accounts.length === 1
      && backupDoc.skillCategories.length === 2 && backupDoc.skills.length === 3
      && backupDoc.experiments.length === 2 && backupDoc.gallery.length === 1
      && Boolean(backupDoc.settings?.profile) && backupDoc.settings.appearance.accent === "#22d3ee"
      && !backupText.includes("preview_token") && !backupText.includes("webauthn")
      && !backupText.includes("csrf") && !backupText.includes("code_hash"),
    JSON.stringify({ sections: Object.keys(backupDoc), exps: backupDoc.experiments?.length })
  );

  const profileBefore = await (await context.request.get(BASE + "/api/admin/profile")).json();
  const tempProfile = await context.request.put(BASE + "/api/admin/profile", {
    headers: { "x-csrf-token": csrf },
    data: { name: "Profil temporaire", slogan: "À remplacer", location: "Nulle part" },
  });
  const tempCatRes = await context.request.post(BASE + "/api/admin/skills/categories", {
    headers: { "x-csrf-token": csrf },
    data: { name: "Catégorie temporaire" },
  });
  const tempCat = await tempCatRes.json().catch(() => ({}));
  const tempAccountRes = await context.request.post(BASE + "/api/admin/accounts", {
    headers: { "x-csrf-token": csrf },
    data: { platform: "TempPlateforme", username: "temporaire", url: "https://example.com/temporaire", category: "dev", visibility: "public" },
  });
  check(
    "sauvegarde : contenu modifié après l'export (profil, catégorie, compte)",
    tempProfile.status() === 200 && tempCatRes.status() === 201 && tempAccountRes.status() === 201,
    `HTTP ${tempProfile.status()} ${tempCatRes.status()} ${tempAccountRes.status()}`
  );

  const invalidDoc = JSON.parse(JSON.stringify(backupDoc));
  invalidDoc.accounts[0].url = "javascript:alert(1)";
  const noCsrfRestore = await context.request.post(BASE + "/api/admin/backup/restore", {
    data: { backup: backupDoc, confirm: "RESTORE" },
  });
  const noConfirmRestore = await context.request.post(BASE + "/api/admin/backup/restore", {
    headers: { "x-csrf-token": csrf },
    data: { backup: backupDoc },
  });
  const invalidRestore = await context.request.post(BASE + "/api/admin/backup/restore", {
    headers: { "x-csrf-token": csrf },
    data: { backup: invalidDoc, confirm: "RESTORE" },
  });
  const skillsAfterRefusals = await (await context.request.get(BASE + "/api/admin/skills")).json();
  check(
    "restauration : refusée sans CSRF (403), sans confirmation ou fichier invalide (400), aucune écriture",
    noCsrfRestore.status() === 403 && noConfirmRestore.status() === 400 && invalidRestore.status() === 400
      && skillsAfterRefusals.categories.some((c) => c.id === tempCat.id),
    `HTTP ${noCsrfRestore.status()} ${noConfirmRestore.status()} ${invalidRestore.status()}`
  );

  const anonBackup = await browser.newContext();
  const anonExport = await anonBackup.request.get(BASE + "/api/admin/backup");
  const anonRestore = await anonBackup.request.post(BASE + "/api/admin/backup/restore", {
    data: { backup: backupDoc, confirm: "RESTORE" },
  });
  check(
    "sauvegarde / restauration : sans session = 404",
    anonExport.status() === 404 && anonRestore.status() === 404,
    `HTTP ${anonExport.status()} ${anonRestore.status()}`
  );
  await anonBackup.close();

  // Interface : export téléchargé puis restauration du fichier via Paramètres.
  await page.evaluate(() => { location.hash = "#admin-parametres"; });
  await page.waitForSelector("#admin-parametres.is-current", { timeout: 10000 });
  const [backupDownload] = await Promise.all([
    page.waitForEvent("download", { timeout: 15000 }),
    page.click("#backup-export"),
  ]);
  const downloadedPath = await backupDownload.path();
  const downloaded = JSON.parse(fs.readFileSync(downloadedPath, "utf8"));
  check(
    "dashboard : export de sauvegarde téléchargeable depuis Paramètres",
    downloaded.format === "begy-dashboard-backup" && downloaded.version === 1
      && Array.isArray(downloaded.accounts) && Array.isArray(downloaded.experiments)
      && /^begy-sauvegarde-\d{4}-\d{2}-\d{2}\.json$/.test(backupDownload.suggestedFilename()),
    backupDownload.suggestedFilename()
  );

  await page.setInputFiles("#backup-import", {
    name: "sauvegarde-test.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backupDoc), "utf8"),
  });
  await page.waitForSelector("#confirm-dialog[open]", { timeout: 10000 });
  await page.click("#confirm-ok");
  await page.waitForFunction(
    () => (document.getElementById("global-msg")?.textContent || "").includes("Sauvegarde restaurée"),
    null,
    { timeout: 20000 }
  );
  await page.waitForTimeout(1200);

  const profileAfter = await (await context.request.get(BASE + "/api/admin/profile")).json();
  const skillsAfterRestore = await (await context.request.get(BASE + "/api/admin/skills")).json();
  const accountsAfterRestore = await (await context.request.get(BASE + "/api/admin/accounts")).json();
  const expsAfterRestore = await (await context.request.get(BASE + "/api/admin/experiments")).json();
  const previewAfterRestore = await (await context.request.get(BASE + "/api/public/skills?preview=" + previewToken)).json();
  const hiddenSkillStill = (previewAfterRestore.categories || []).some((c) =>
    (c.skills || []).some((s) => s.id === skillHidden.id)
  );
  check(
    "restauration : contenu remplacé (profil, catégorie et compte temporaires disparus), jeton d'aperçu conservé",
    profileAfter.name === (profileBefore.name || "") && profileAfter.slogan === (profileBefore.slogan || "")
      && !skillsAfterRestore.categories.some((c) => c.id === tempCat.id) && skillsAfterRestore.skills.length === 3
      && accountsAfterRestore.accounts.length === 1 && accountsAfterRestore.accounts[0].platform === "TestPlateforme"
      && expsAfterRestore.items.length === 2
      && expsAfterRestore.items.map((i) => i.id).join(",") === [hiddenExp.id, localExp.id].join(",")
      && expsAfterRestore.items[1].sceneText === "Vue éclatée"
      && previewAfterRestore.preview === true && hiddenSkillStill,
    JSON.stringify({ profil: profileAfter, cats: skillsAfterRestore.categories.map((c) => c.id), comptes: accountsAfterRestore.accounts.length })
  );

  // Lecture publique : sans jeton, aucun brouillon ; avec jeton, brouillons marqués et sans cache.
  const pubReader = await browser.newContext();
  const pubNoTokenSkills = await (await pubReader.request.get(BASE + "/api/public/skills")).json();
  const pubNoTokenExps = await (await pubReader.request.get(BASE + "/api/public/experiments")).json();
  const webSkillsPublic = (pubNoTokenSkills.categories.find((c) => c.id === "web-test") || {}).skills || [];
  check(
    "public sans jeton : compétence brouillon et pièce masquée absentes",
    pubNoTokenSkills.categories.map((c) => c.id).join(",") === "ia-locale-test,web-test"
      && webSkillsPublic.length === 1 && webSkillsPublic[0].label === "HTML sémantique vérifié"
      && (pubNoTokenExps.items || []).length === 1 && pubNoTokenExps.items[0].title === "Pièce locale modifiée"
      && pubNoTokenExps.items[0].sceneText === "Vue éclatée" && pubNoTokenExps.items[0].mobileVisible === false,
    JSON.stringify({ skills: webSkillsPublic.map((s) => s.label), exps: (pubNoTokenExps.items || []).map((i) => i.title) })
  );
  const pubExpDetail = pubNoTokenExps.items?.[0] || {};
  check(
    "public sans jeton : paramètres 3D persistés (ambiance, couleurs, texture, points, animations)",
    pubExpDetail.animationEnabled === false && pubExpDetail.animationSpeed === 2.5 && pubExpDetail.animationIntensity === 0.5
      && pubExpDetail.ambience === "nuit" && pubExpDetail.backgroundColor === "#050b14"
      && pubExpDetail.accentColor === "#38bdf8" && pubExpDetail.modelColor === "#abcdef"
      && pubExpDetail.textureUrl === "/api/gallery/" + posterId
      && pubExpDetail.interactivePoints?.[0]?.url === "https://exemple.fr/roue",
    JSON.stringify(pubExpDetail)
  );
  const pubModelNoToken = await pubReader.request.get(BASE + "/api/models/" + hiddenExp.id);
  const pubPosterNoToken = await pubReader.request.get(BASE + "/api/gallery/" + posterId);
  const badgeToken = await pubReader.request.get(BASE + "/api/public/skills?preview=faux-jeton-1234567890");
  check(
    "public sans jeton valide : modèle masqué, aperçu privé et faux jeton refusés",
    pubModelNoToken.status() === 404 && pubPosterNoToken.status() === 404 && badgeToken.status() === 200
      && (badgeToken.headers()["cache-control"] || "").includes("s-maxage=60")
      && !(await badgeToken.text()).includes("Astro brouillon"),
    `HTTP modèle ${pubModelNoToken.status()} poster ${pubPosterNoToken.status()} faux jeton ${badgeToken.status()}`
  );

  const privSkillsRes = await pubReader.request.get(BASE + "/api/public/skills?preview=" + previewToken);
  const privSkills = await privSkillsRes.json().catch(() => ({}));
  const privExpsRes = await pubReader.request.get(BASE + "/api/public/experiments?preview=" + previewToken);
  const privExps = await privExpsRes.json().catch(() => ({}));
  const privWeb = (privSkills.categories || []).find((c) => c.id === "web-test") || {};
  const privHiddenSkill = (privWeb.skills || []).find((s) => s.label === "Astro brouillon");
  const privHiddenExp = (privExps.items || []).find((i) => i.id === hiddenExp.id);
  check(
    "aperçu API : brouillons inclus et marqués, réponses non mises en cache",
    privSkillsRes.status() === 200 && privSkills.preview === true && privHiddenSkill?.hidden === true
      && privExpsRes.status() === 200 && privExps.items.length === 2 && privHiddenExp?.hidden === true
      && privHiddenExp?.fileUrl === "/api/models/" + hiddenExp.id
      && privExpsRes.headers()["cache-control"] === "private, no-store"
      && privExpsRes.headers()["x-robots-tag"] === "noindex, nofollow"
      && privSkillsRes.headers()["vary"] === "Cookie",
    `HTTP ${privSkillsRes.status()} ${privExpsRes.status()}`
  );
  const privModel = await pubReader.request.get(BASE + "/api/models/" + hiddenExp.id + "?preview=" + previewToken);
  const privModelBuffer = await privModel.body();
  const privPoster = await pubReader.request.get(BASE + "/api/gallery/" + posterId + "?preview=" + previewToken);
  check(
    "aperçu API : modèle KV et image privée servis avec le jeton, sans cache",
    privModel.status() === 200 && (privModel.headers()["content-type"] || "") === "model/gltf-binary"
      && privModelBuffer.length === glb.length
      && (privModel.headers()["cache-control"] || "").includes("private, no-store")
      && privPoster.status() === 200 && (privPoster.headers()["content-type"] || "").startsWith("image/png"),
    `HTTP modèle ${privModel.status()} poster ${privPoster.status()}`
  );

  // Page publique en aperçu : bandeau, brouillons visibles et marqués, image privée chargée.
  const pvBrowser = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const pvPage = await pvBrowser.newPage();
  const pvErrors = [];
  pvPage.on("pageerror", (err) => pvErrors.push(err.message));
  await pvPage.goto(BASE + "/?preview=" + previewToken, { waitUntil: "load", timeout: 30000 });
  await pvPage.waitForSelector(".preview-bar", { timeout: 15000 });
  await pvPage.waitForSelector(".experiment-card.is-draft", { timeout: 15000 });
  // L'image d'aperçu est en chargement différé : on l'amène dans le viewport.
  await pvPage.locator(".experiment-card.is-draft").scrollIntoViewIfNeeded();
  await pvPage.waitForFunction(() => {
    const img = document.querySelector(".experiment-card.is-draft .experiment-media img");
    return Boolean(img && img.complete && img.naturalWidth > 0);
  }, null, { timeout: 15000 }).catch(() => {});
  await pvPage.waitForTimeout(500);
  const pvView = await pvPage.evaluate(() => {
    const draftExp = document.querySelector(".experiment-card.is-draft");
    const img = draftExp?.querySelector(".experiment-media img");
    return {
      banner: document.querySelector(".preview-bar-text")?.textContent || "",
      barFixed: getComputedStyle(document.querySelector(".preview-bar")).position,
      draftSkill: document.querySelector("#competences .competence-list li.is-draft")?.textContent || "",
      draftExpTitle: draftExp?.querySelector(".experiment-title")?.textContent || "",
      draftBadges: document.querySelectorAll(".draft-badge").length,
      posterSrc: img?.getAttribute("src") || "",
      posterLoaded: Boolean(img && img.complete && img.naturalWidth > 0),
      visibleExp: [...document.querySelectorAll(".experiment-card:not(.is-draft) .experiment-title")].map((el) => el.textContent),
      visibleSkill: [...document.querySelectorAll("#competences .competence-list li:not(.is-draft) .competence-label")].map((el) => el.textContent),
      hiddenSkillAbsent: !document.querySelector("#competences")?.textContent.includes("Astro brouillon"),
    };
  });
  check(
    "site en aperçu : bandeau, compétence et pièce brouillons marquées, visible aussi présent",
    pvView.banner.includes("brouillons") && pvView.barFixed === "fixed"
      && pvView.draftSkill.includes("Astro brouillon") && pvView.draftExpTitle === "Pièce masquée test"
      && pvView.draftBadges >= 2
      && pvView.visibleExp.join("|") === "Pièce locale modifiée"
      && pvView.visibleSkill.includes("HTML sémantique vérifié")
      && pvErrors.length === 0,
    JSON.stringify({ draftSkill: pvView.draftSkill, draftExp: pvView.draftExpTitle, visibleExp: pvView.visibleExp, errors: pvErrors })
  );
  check(
    "site en aperçu : image d'aperçu privée chargée via le jeton",
    pvView.posterSrc.includes("/api/gallery/" + posterId + "?preview=" + previewToken) && pvView.posterLoaded,
    `src=${pvView.posterSrc} chargée=${pvView.posterLoaded}`
  );
  await pvPage.screenshot({ path: path.join(OUT_DIR, "admin-preview-public.png"), fullPage: true });

  // Dashboard : les modules Compétences et Expérimentations affichent les données,
  // et le bouton « Prévisualiser » prépare un lien d'aperçu.
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("#dashboard-view:not(.hidden)", { timeout: 15000 });
  await page.waitForFunction(() => document.querySelectorAll("#experiment-list .item").length >= 2, null, { timeout: 15000 });
  await page.waitForTimeout(400);
  const adminUi = await page.evaluate(() => ({
    skillCats: document.querySelectorAll("#skill-category-list > *").length,
    skillItems: document.querySelectorAll("#skill-list .item").length,
    expItems: document.querySelectorAll("#experiment-list .item").length,
    storage: document.getElementById("experiments-storage")?.textContent || "",
    expEditText: document.querySelector("#experiment-list .item")?.textContent || "",
    expEditColors: document.querySelectorAll('#experiment-list .item input[type="color"]').length,
    previewBtn: Boolean(document.getElementById("preview-btn")),
    previewNav: Boolean(document.querySelector('a[href="#admin-experimentations"]')),
  }));
  check(
    "dashboard : modules compétences et expérimentations remplis",
    adminUi.skillCats >= 2 && adminUi.skillItems >= 3 && adminUi.expItems === 2
      && adminUi.storage.includes("Pièces : 2/24") && adminUi.previewBtn && adminUi.previewNav
      && adminUi.expEditText.includes("Ambiance") && adminUi.expEditText.includes("Texture du modèle")
      && adminUi.expEditText.includes("Points interactifs") && adminUi.expEditText.includes("Texte de scène")
      && adminUi.expEditColors >= 2,
    JSON.stringify({ ...adminUi, expEditText: undefined })
  );
  await page.screenshot({ path: path.join(OUT_DIR, "admin-phase1-modules.png"), fullPage: true });
  await page.click("#preview-btn");
  await page.waitForSelector("#preview-link a", { timeout: 10000 });
  const previewHref = await page.getAttribute("#preview-link a", "href");
  const freshToken = new URL(previewHref, BASE).searchParams.get("preview") || "";
  check(
    "dashboard : bouton Prévisualiser génère un lien d'aperçu (nouveau jeton)",
    /^https?:\/\/.+\/\?preview=[A-Za-z0-9_-]{32}$/.test(previewHref || "") && freshToken !== previewToken,
    `lien ${previewHref ? "présent" : "absent"}`
  );
  await page.waitForTimeout(600);
  for (const extra of context.pages().filter((p) => p !== page)) await extra.close();

  // Page publique sans jeton : brouillons invisibles, bandeau absent.
  await pvPage.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
  await pvPage.waitForSelector("#competences .competence-col", { timeout: 15000 });
  await pvPage.waitForSelector("#experimentations .experiment-card", { timeout: 15000 });
  await pvPage.waitForTimeout(500);
  const pubView = await pvPage.evaluate(() => ({
    banner: Boolean(document.querySelector(".preview-bar")),
    draftBadges: document.querySelectorAll(".draft-badge").length,
    draftSkillAbsent: !document.querySelector("#competences")?.textContent.includes("Astro brouillon"),
    draftExpAbsent: !document.querySelector("#experimentations")?.textContent.includes("Pièce masquée test"),
    visibleSkill: document.querySelector("#competences")?.textContent.includes("HTML sémantique vérifié") || false,
    visibleExp: [...document.querySelectorAll(".experiment-card .experiment-title")].map((el) => el.textContent),
    mobileHidden: Boolean(document.querySelector(".experiment-card:not(.is-draft).is-mobile-hidden")),
  }));
  check(
    "site public sans jeton : aucun brouillon, aucun bandeau, paramètres mobiles appliqués",
    !pubView.banner && pubView.draftBadges === 0 && pubView.draftSkillAbsent && pubView.draftExpAbsent
      && pubView.visibleSkill && pubView.visibleExp.join("|") === "Pièce locale modifiée"
      && pubView.mobileHidden,
    JSON.stringify(pubView)
  );
  // Visionneuse 3D : les paramètres administrés sont appliqués (texte, points, fond).
  await pvPage.locator(".experiment-card:not(.is-draft) .experiment-3d").click();
  await pvPage.waitForSelector("#model-dialog[open]", { timeout: 15000 });
  await pvPage.waitForFunction(() => {
    const node = document.getElementById("model-scene-text");
    return Boolean(node && !node.hidden && node.textContent === "Vue éclatée");
  }, null, { timeout: 10000 }).catch(() => {});
  const viewer3d = await pvPage.evaluate(() => {
    const dialog = document.getElementById("model-dialog");
    const stage = dialog?.querySelector(".model-stage");
    const point = dialog?.querySelector(".model-point");
    return {
      open: Boolean(dialog?.open),
      sceneText: document.getElementById("model-scene-text")?.textContent || "",
      sceneHidden: Boolean(document.getElementById("model-scene-text")?.hidden),
      points: dialog?.querySelectorAll(".model-point").length || 0,
      pointHref: point?.getAttribute("href") || "",
      pointTarget: point?.getAttribute("target") || "",
      pointTitle: point?.getAttribute("title") || "",
      bg: stage?.style.getPropertyValue("--model-bg") || "",
    };
  });
  check(
    "site public sans jeton : visionneuse 3D applique texte, points interactifs et fond",
    viewer3d.open && !viewer3d.sceneHidden && viewer3d.sceneText === "Vue éclatée"
      && viewer3d.points === 1 && viewer3d.pointHref === "https://exemple.fr/roue"
      && viewer3d.pointTarget === "_blank" && viewer3d.pointTitle === "Pièce"
      && viewer3d.bg === "#050b14" && pvErrors.length === 0,
    JSON.stringify({ ...viewer3d, pvErrors })
  );
  await pvBrowser.close();

  // Suppressions : compétence brouillon, puis pièce masquée (l'accès modèle disparaît).
  const delHiddenSkill = await context.request.delete(BASE + "/api/admin/skills/" + skillHidden.id, {
    headers: { "x-csrf-token": csrf },
  });
  const delHiddenExp = await context.request.delete(BASE + "/api/admin/experiments/" + hiddenExp.id, {
    headers: { "x-csrf-token": csrf },
  });
  const afterDelModel = await pubReader.request.get(BASE + "/api/models/" + hiddenExp.id + "?preview=" + freshToken);
  const afterDelExps = await (await context.request.get(BASE + "/api/admin/experiments")).json();
  const afterDelSkills = await (await context.request.get(BASE + "/api/admin/skills")).json();
  check(
    "suppressions : compétence et pièce retirées, modèle supprimé inaccessible",
    delHiddenSkill.status() === 200 && delHiddenExp.status() === 200
      && afterDelModel.status() === 404 && afterDelExps.items.length === 1
      && afterDelExps.storage.uploaded === 0
      && !afterDelSkills.skills.some((s) => s.id === skillHidden.id),
    `HTTP ${delHiddenSkill.status()} ${delHiddenExp.status()} modèle ${afterDelModel.status()}`
  );
  await pubReader.close();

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
