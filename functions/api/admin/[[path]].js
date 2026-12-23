// API du dashboard privé. Toutes les routes hors cérémonies d'authentification
// exigent une session valide ; sans session on répond 404 (rien n'est exposé).
// Aucun secret n'est lu ailleurs que dans les variables d'environnement chiffrées.

import {
  attemptKey,
  audit,
  clearCookiesHeaders,
  createSession,
  destroySession,
  enforceCsrf,
  getSession,
  isLocked,
  recordFailure,
  recordSuccess,
  revokeAllSessions,
  sessionCookies,
} from "../../_lib/auth.js";
import {
  CATEGORY_VALUES,
  IMAGE_SOURCES,
  detectPlatformFromUrl,
  isClassSlug,
  normalizeHttpsUrl,
  parsePastedUrls,
  slugifyClassName,
} from "../../_lib/accounts.js";
import { fetchPublicRepos } from "../../_lib/githubRepos.js";
import { SAISONS, estSaisonConnue, lireCouleursSaisons, lirePeriodesSaisons, periodeSaison } from "../../_lib/saisons.js";
import { FETES, borneMinute, estFeteConnue, lirePeriodesFetes, periodeFete } from "../../_lib/fetes.js";
import { PRESENCE_KEYS, readPresenceSettings } from "../../_lib/presence.js";
import { parseLinks, parseTags, validateProject } from "../../_lib/showcase.js";
import { imageStorage } from "../../_lib/storage.js";
import { verifierTurnstile } from "../../_lib/turnstile.js";
import { MAX_GALLERY_IMAGES, MAX_IMAGE_BYTES, sniffImage } from "../../_lib/gallery.js";
import { createPreviewToken } from "../../_lib/preview.js";
import {
  BACKUP_CONFIRM,
  assembleBackupDocument,
  buildRestoreStatements,
  normalizeBackupDocument,
  pruneBackupForAssets,
} from "../../_lib/backup.js";
import {
  categoryView,
  isSkillCategoryId,
  skillView,
  slugifySkillCategory,
  validateSkill,
  validateSkillCategory,
} from "../../_lib/skills.js";
import {
  MAX_EXPERIMENTS,
  MAX_MODEL_BYTES,
  MODEL_KEY_RE,
  experimentAdminView,
  sniffModel,
  validateExperiment,
} from "../../_lib/experiments.js";
import { inHours, jsonResponse, nowISO, randomToken, sha256Hex, timingSafeEqualText } from "../../_lib/util.js";
import {
  credentialCount,
  issueAuthenticationOptions,
  issueRegistrationOptions,
  listCredentials,
  verifyAuthentication,
  verifyRegistration,
} from "../../_lib/webauthn.js";

const CATEGORIES = CATEGORY_VALUES;
const VISIBILITIES = ["public", "private"];
const FORBIDDEN_KEYS = /pass(word)?|passwd|secret|recovery|totp|otp|code/i;

function notFound() {
  return jsonResponse({ error: "Not found" }, 404);
}

async function bodyJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function hasForbiddenKey(body) {
  if (!body || typeof body !== "object") return false;
  return Object.keys(body).some((key) => FORBIDDEN_KEYS.test(key));
}

function validateAccount(body, { partial = false } = {}) {
  const errors = [];
  const clean = {};
  const str = (key, max, required) => {
    const value = body?.[key];
    if (value === undefined) {
      if (required && !partial) errors.push(`${key} est requis`);
      return;
    }
    if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
      errors.push(`${key} invalide (texte de 1 à ${max} caractères)`);
      return;
    }
    clean[key] = value.trim();
  };
  str("platform", 40, true);
  str("username", 80, true);
  str("url", 300, true);
  if (clean.url) {
    // https uniquement : javascript:, data:, http: et tout autre schéma sont refusés.
    // L'URL est normalisée (hôte en minuscules, fragment retiré) sans jamais la fetcher.
    const normalized = normalizeHttpsUrl(clean.url);
    if (!normalized) errors.push("url doit être une adresse https:// valide");
    else clean.url = normalized;
  }
  if (body?.category !== undefined) {
    if (!isClassSlug(body.category)) errors.push("category invalide (classe inconnue)");
    else clean.category = body.category;
  } else if (!partial) clean.category = "autre";
  if (body?.visibility !== undefined) {
    if (!VISIBILITIES.includes(body.visibility)) errors.push("visibility doit être public ou private");
    else clean.visibility = body.visibility;
  } else if (!partial) clean.visibility = "public";
  if (body?.notes !== undefined) {
    if (body.notes !== null && (typeof body.notes !== "string" || body.notes.length > 500)) errors.push("notes trop longues (500 max)");
    else clean.notes = body.notes;
  }
  if (body?.hue !== undefined && body.hue !== null) {
    const hue = Number(body.hue);
    if (!Number.isInteger(hue) || hue < 0 || hue > 359) errors.push("hue doit être un entier entre 0 et 359");
    else clean.hue = hue;
  }
  // Image du lien : monogramme (défaut), avatar GitHub auto, ou image uploadée (galerie KV).
  // Le recadrage manuel est un point focal en pourcentages (0-100), appliqué en object-position.
  if (body?.imageSource !== undefined) {
    if (!IMAGE_SOURCES.includes(body.imageSource)) errors.push("imageSource doit être : " + IMAGE_SOURCES.join(", "));
    else clean.imageSource = body.imageSource;
  } else if (!partial) clean.imageSource = "mono";
  if (body?.imageId !== undefined) {
    if (body.imageId === null || body.imageId === "") clean.imageId = null;
    else if (typeof body.imageId !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(body.imageId)) errors.push("imageId invalide");
    else clean.imageId = body.imageId;
  } else if (!partial) clean.imageId = null;
  for (const [key, cleanKey] of [["imageFocusX", "imageFocusX"], ["imageFocusY", "imageFocusY"]]) {
    if (body?.[key] !== undefined) {
      const value = Number(body[key]);
      if (!Number.isInteger(value) || value < 0 || value > 100) errors.push(`${key} doit être un entier entre 0 et 100`);
      else clean[cleanKey] = value;
    } else if (!partial) clean[cleanKey] = 50;
  }
  if (clean.imageSource === "gallery" && (clean.imageId === null || clean.imageId === undefined)) {
    errors.push("Choisis une image uploadée pour la source « gallery » (ou repasse en monogramme)");
  }
  return { clean, errors };
}

// Invalidation du cache edge de l'endpoint public sur ce colo ; le TTL de 60 s
// couvre le reste des colos (mise à jour visible en moins d'une minute).
async function invalidatePublicAccounts(request) {
  try {
    const url = new URL("/api/public/accounts", request.url);
    await caches.default.delete(url);
  } catch {
    /* Cache API indisponible (tests locaux) : le TTL court prend le relais. */
  }
}

async function invalidatePublicCache(request, pathname) {
  try {
    const url = new URL(pathname, request.url);
    await caches.default.delete(url);
  } catch { /* le TTL court prend le relais */ }
}

// Vérifie la présence des binaires KV (images/modèles) avant une restauration :
// une seule liste paginée, avec repli lecture par clé si list() échoue.
async function readKvAvailability(kv, keys) {
  const unique = [...new Set((keys || []).filter(Boolean))];
  const map = new Map();
  if (!kv) return { kvAvailable: false, keyAvailability: map };
  try {
    const present = new Set();
    let cursor = "";
    for (let page = 0; page < 50; page++) {
      const listing = await kv.list(cursor ? { cursor } : {});
      for (const entry of listing?.keys || []) if (entry?.name) present.add(entry.name);
      if (listing?.list_complete !== false || !listing?.cursor) break;
      cursor = listing.cursor;
    }
    for (const key of unique) map.set(key, present.has(key));
    return { kvAvailable: true, keyAvailability: map };
  } catch {
    for (const key of unique) {
      try {
        map.set(key, Boolean(await kv.get(key, { type: "arrayBuffer" })));
      } catch {
        map.set(key, false);
      }
    }
    return { kvAvailable: true, keyAvailability: map };
  }
}

const BACKUP_PUBLIC_PATHS = [
  "/api/public/accounts",
  "/api/public/showcase",
  "/api/public/skills",
  "/api/public/experiments",
  "/api/public/status",
  "/api/public/presence",
  "/api/public/gallery",
  "/api/public/projects",
];

async function listClasses(db) {
  try {
    const { results } = await db.prepare("SELECT slug, name, sort_order FROM account_classes ORDER BY sort_order ASC, created_at ASC").all();
    return results || [];
  } catch {
    return [];
  }
}

async function classExists(db, slug) {
  if (!isClassSlug(slug)) return false;
  try {
    const row = await db.prepare("SELECT slug FROM account_classes WHERE slug = ?").bind(slug).first();
    return Boolean(row);
  } catch {
    return false;
  }
}

async function ensureClass(db, slug, name) {
  if (!isClassSlug(slug)) return false;
  if (await classExists(db, slug)) return true;
  const maxRow = await db.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM account_classes").first().catch(() => null);
  await db.prepare("INSERT INTO account_classes (slug, name, sort_order, created_at) VALUES (?, ?, ?, ?)")
    .bind(slug, String(name || slug).slice(0, 60), (maxRow?.m ?? -1) + 1, nowISO())
    .run();
  return true;
}

async function uniqueClassSlug(db, base) {
  let slug = slugifyClassName(base);
  let suffix = 2;
  while (await classExists(db, slug)) {
    slug = `${slugifyClassName(base).slice(0, 34)}-${suffix++}`;
    if (suffix > 50) break;
  }
  return slug;
}

async function getSettingsMap(db) {
  try {
    const { results } = await db.prepare("SELECT key, value FROM settings").all();
    const map = {};
    for (const row of results || []) map[row.key] = row.value;
    return map;
  } catch {
    return {};
  }
}

async function setSetting(db, key, value) {
  await db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).bind(key, value).run();
}

async function imagesExist(db, ids) {
  for (const id of ids || []) {
    const row = await db.prepare("SELECT id FROM gallery_items WHERE id = ?").bind(id).first();
    if (!row) return false;
  }
  return true;
}

async function syncProjectImages(db, projectId, imageIds) {
  await db.prepare("DELETE FROM project_images WHERE project_id = ?").bind(projectId).run();
  const statements = (imageIds || []).map((imageId, i) =>
    db.prepare("INSERT INTO project_images (project_id, image_id, sort_order) VALUES (?, ?, ?)").bind(projectId, imageId, i)
  );
  if (statements.length) await db.batch(statements);
}

async function nextSortOrder(db) {
  const maxRow = await db.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM accounts").first();
  return (maxRow?.m ?? -1) + 1;
}

async function insertAccount(db, clean, sortOrder) {
  const id = randomToken(16);
  const now = nowISO();
  await db.prepare(
    "INSERT INTO accounts (id, platform, username, url, category, visibility, notes, hue, sort_order, created_at, updated_at, image_source, image_id, image_focus_x, image_focus_y) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(id, clean.platform, clean.username, clean.url, clean.category, clean.visibility, clean.notes ?? null, clean.hue ?? null, sortOrder, now, now, clean.imageSource || "mono", clean.imageId ?? null, clean.imageFocusX ?? 50, clean.imageFocusY ?? 50)
    .run();
  return id;
}

async function requireSession(context) {
  const { request, env } = context;
  if (!env.DB) return null;
  return getSession(env.DB, request);
}

async function requireCsrf(context, session) {
  return enforceCsrf(context.request, session);
}

function generateRecoveryCodes() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const codes = [];
  for (let i = 0; i < 8; i++) {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    const raw = [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`);
  }
  return codes;
}

async function storeRecoveryCodes(db, codes) {
  const createdAt = nowISO();
  await db.prepare("DELETE FROM recovery_codes WHERE used_at IS NULL").run();
  for (const code of codes) {
    await db
      .prepare("INSERT INTO recovery_codes (id, code_hash, created_at) VALUES (?, ?, ?)")
      .bind(randomToken(16), await sha256Hex(code), createdAt)
      .run();
  }
}

async function skillCategoryExists(db, id) {
  if (!isSkillCategoryId(id)) return false;
  try {
    const row = await db.prepare("SELECT id FROM skill_categories WHERE id = ?").bind(id).first();
    return Boolean(row);
  } catch {
    return false;
  }
}

async function uniqueSkillCategoryId(db, base) {
  const root = slugifySkillCategory(base);
  let id = root;
  let suffix = 2;
  while (await skillCategoryExists(db, id)) {
    id = `${root.slice(0, 38)}-${suffix++}`;
    if (suffix > 50) break;
  }
  return id;
}

// Supprime les octets KV d'un modèle uploadé quand plus aucune pièce ne le référence.
async function releaseUnusedModelKey(db, env, key) {
  if (!key || !env.GALLERY_KV) return;
  try {
    const still = await db.prepare("SELECT COUNT(*) AS n FROM experiments WHERE model_key = ?").bind(key).first();
    if (!(still?.n > 0)) await env.GALLERY_KV.delete(key);
  } catch {
    /* nettoyage au mieux : la ligne D1 fait foi */
  }
}

async function checkSetupToken(context, body) {
  const { request, env } = context;
  if (!env.SETUP_TOKEN) return { ok: false, status: 503, error: "Configuration incomplète" };
  const provided = request.headers.get("x-setup-token") || body?.setup_token || "";
  if (!(await timingSafeEqualText(provided, env.SETUP_TOKEN))) {
    return { ok: false, status: 401, error: "Jeton d'installation invalide" };
  }
  return { ok: true };
}

async function startSessionResponse(context, session) {
  return jsonResponse(
    { authenticated: true, csrfToken: session.csrfToken, expiresAt: session.expiresAt },
    200,
    sessionCookies(session)
  );
}

export async function onRequest(context) {
  const { request, env } = context;
  const segments = context.params.path || [];
  const route = segments.join("/");

  if (!env.DB) return jsonResponse({ error: "Base de données non configurée" }, 503);

  // --- Statut public des cérémonies (utilisé par la page secrète pour afficher le formulaire setup) ---
  if (request.method === "GET" && route === "auth/status") {
    const count = await credentialCount(env.DB);
    return jsonResponse({ hasCredentials: count > 0, setupAvailable: count === 0 && Boolean(env.SETUP_TOKEN) });
  }

  // --- Enregistrement initial (une seule fois, protégé par SETUP_TOKEN) ---
  if (request.method === "POST" && route === "auth/setup/options") {
    if ((await credentialCount(env.DB)) > 0) return jsonResponse({ error: "Enregistrement initial désactivé" }, 403);
    const key = await attemptKey(request, "setup");
    if (await isLocked(env.DB, key)) return jsonResponse({ error: "Trop de tentatives" }, 429);
    // Anti-bot invisible : vérifié côté serveur, jamais côté client seul.
    const antiBot = await verifierTurnstile(request, env, "admin");
    if (!antiBot.ok) return jsonResponse({ error: antiBot.error }, 403);
    const body = await bodyJson(request);
    const check = await checkSetupToken(context, body);
    if (!check.ok) {
      if (check.status === 401) await recordFailure(env.DB, key, { maxFailures: 5, lockMinutes: 15 });
      return jsonResponse({ error: check.error }, check.status);
    }
    const rpID = new URL(request.url).hostname;
    const { options, challengeId } = await issueRegistrationOptions(env.DB, rpID);
    return jsonResponse({ options, challengeId });
  }

  if (request.method === "POST" && route === "auth/setup/verify") {
    if ((await credentialCount(env.DB)) > 0) return jsonResponse({ error: "Enregistrement initial désactivé" }, 403);
    const key = await attemptKey(request, "setup");
    if (await isLocked(env.DB, key)) return jsonResponse({ error: "Trop de tentatives" }, 429);
    const body = await bodyJson(request);
    if (!body?.credential) return jsonResponse({ error: "Identifiant manquant" }, 400);
    const check = await checkSetupToken(context, body);
    if (!check.ok) {
      if (check.status === 401) await recordFailure(env.DB, key, { maxFailures: 5, lockMinutes: 15 });
      return jsonResponse({ error: check.error }, check.status);
    }
    try {
      const url = new URL(request.url);
      const stored = await verifyRegistration(env.DB, {
        challengeId: body.challengeId,
        credential: body.credential,
        rpID: url.hostname,
        origin: url.origin,
      });
      const label = typeof body.label === "string" && body.label.trim() ? body.label.trim().slice(0, 60) : "Appareil";
      await env.DB.prepare(
        "INSERT INTO credentials (id, public_key, counter, transports, label, created_at) VALUES (?, ?, ?, ?, ?, ?)"
      )
        .bind(stored.credentialID, stored.publicKey, stored.counter, stored.transports ? JSON.stringify(stored.transports) : null, label, nowISO())
        .run();
      const codes = generateRecoveryCodes();
      await storeRecoveryCodes(env.DB, codes);
      await recordSuccess(env.DB, key);
      await audit(env.DB, request, "credential_registered", label);
      const session = await createSession(env.DB, { userAgent: request.headers.get("User-Agent") || "" });
      return jsonResponse(
        { authenticated: true, csrfToken: session.csrfToken, expiresAt: session.expiresAt, recoveryCodes: codes },
        200,
        sessionCookies(session)
      );
    } catch (err) {
      await recordFailure(env.DB, key, { maxFailures: 5, lockMinutes: 15 });
      await audit(env.DB, request, "setup_failed", String(err.stack || err.message).slice(0, 290));
      return jsonResponse({ error: "Enregistrement refusé" }, err.status || 401);
    }
  }

  // --- Connexion par passkey ---
  if (request.method === "POST" && route === "auth/login/options") {
    if ((await credentialCount(env.DB)) === 0) return notFound();
    const key = await attemptKey(request, "login");
    if (await isLocked(env.DB, key)) return jsonResponse({ error: "Trop de tentatives, réessaie plus tard" }, 429);
    const antiBot = await verifierTurnstile(request, env, "admin");
    if (!antiBot.ok) return jsonResponse({ error: antiBot.error }, 403);
    const rpID = new URL(request.url).hostname;
    const { options, challengeId } = await issueAuthenticationOptions(env.DB, rpID);
    return jsonResponse({ options, challengeId });
  }

  if (request.method === "POST" && route === "auth/login/verify") {
    const key = await attemptKey(request, "login");
    if (await isLocked(env.DB, key)) return jsonResponse({ error: "Trop de tentatives, réessaie plus tard" }, 429);
    const body = await bodyJson(request);
    if (!body?.credential) return jsonResponse({ error: "Identifiant manquant" }, 400);
    try {
      const url = new URL(request.url);
      await verifyAuthentication(env.DB, {
        challengeId: body.challengeId,
        credential: body.credential,
        rpID: url.hostname,
        origin: url.origin,
      });
      await recordSuccess(env.DB, key);
      await audit(env.DB, request, "login_success");
      const session = await createSession(env.DB, { userAgent: request.headers.get("User-Agent") || "" });
      return startSessionResponse(context, session);
    } catch (err) {
      const { locked } = await recordFailure(env.DB, key, { maxFailures: 5, lockMinutes: 15 });
      await audit(env.DB, request, "login_failed", String(err.stack || err.message).slice(0, 290));
      return jsonResponse(
        { error: locked ? "Trop de tentatives, réessaie plus tard" : "Connexion refusée" },
        locked ? 429 : err.status || 401
      );
    }
  }

  // --- Connexion par code de secours (usage unique) ---
  if (request.method === "POST" && route === "auth/recovery") {
    const key = await attemptKey(request, "recovery");
    if (await isLocked(env.DB, key)) return jsonResponse({ error: "Trop de tentatives, réessaie plus tard" }, 429);
    const antiBot = await verifierTurnstile(request, env, "admin");
    if (!antiBot.ok) return jsonResponse({ error: antiBot.error }, 403);
    const body = await bodyJson(request);
    const code = String(body?.code || "").toUpperCase().replace(/[^A-Z2-9]/g, "");
    if (!code) return jsonResponse({ error: "Code manquant" }, 400);
    const hash = await sha256Hex(code);
    const row = await env.DB.prepare("SELECT id FROM recovery_codes WHERE code_hash = ? AND used_at IS NULL").bind(hash).first();
    if (!row) {
      const { locked } = await recordFailure(env.DB, key, { maxFailures: 5, lockMinutes: 30 });
      await audit(env.DB, request, "recovery_failed");
      return jsonResponse({ error: locked ? "Trop de tentatives" : "Code invalide" }, locked ? 429 : 401);
    }
    await env.DB.prepare("UPDATE recovery_codes SET used_at = ? WHERE id = ?").bind(nowISO(), row.id).run();
    await recordSuccess(env.DB, key);
    await audit(env.DB, request, "recovery_used");
    const session = await createSession(env.DB, { userAgent: request.headers.get("User-Agent") || "" });
    return startSessionResponse(context, session);
  }

  // --- Routes protégées : session requise, sinon 404 ---
  const session = await requireSession(context);
  if (!session) return notFound();

  if (request.method === "GET" && route === "auth/me") {
    return jsonResponse({ authenticated: true, expiresAt: session.expires_at });
  }

  if (request.method === "POST" && route === "auth/logout") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    await destroySession(env.DB, request);
    await audit(env.DB, request, "logout");
    return jsonResponse({ authenticated: false }, 200, clearCookiesHeaders());
  }

  if (request.method === "POST" && route === "auth/recovery-codes/regenerate") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const codes = generateRecoveryCodes();
    await storeRecoveryCodes(env.DB, codes);
    await audit(env.DB, request, "recovery_codes_regenerated");
    return jsonResponse({ recoveryCodes: codes });
  }

  // --- Aperçu avant publication : jeton court pour voir les brouillons ---
  if (route === "preview-token" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const preview = await createPreviewToken(env.DB);
    await audit(env.DB, request, "preview_started", preview.expiresAt);
    return jsonResponse({ token: preview.token, url: preview.url, expiresAt: preview.expiresAt });
  }

  // --- Sauvegarde / restauration complète du contenu (D1 + références KV) ---
  if (route === "backup" && request.method === "GET") {
    try {
      const [accountsRes, classesRes, projectsRes, projectImagesRes, overridesRes, skillCategoriesRes, skillsRes, experimentsRes, galleryRes] =
        await Promise.all([
          env.DB.prepare("SELECT * FROM accounts ORDER BY sort_order ASC, created_at ASC").all(),
          env.DB.prepare("SELECT * FROM account_classes ORDER BY sort_order ASC, created_at ASC").all(),
          env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC, created_at ASC").all(),
          env.DB.prepare("SELECT project_id, image_id FROM project_images ORDER BY project_id, sort_order ASC").all(),
          env.DB.prepare("SELECT * FROM project_overrides").all(),
          env.DB.prepare("SELECT * FROM skill_categories ORDER BY sort_order ASC, created_at ASC").all(),
          env.DB.prepare("SELECT * FROM skills ORDER BY sort_order ASC, created_at ASC").all(),
          env.DB.prepare("SELECT * FROM experiments ORDER BY sort_order ASC, created_at ASC").all(),
          env.DB.prepare("SELECT * FROM gallery_items ORDER BY sort_order ASC, created_at ASC").all(),
        ]);
      const document = assembleBackupDocument({
        classes: classesRes.results || [],
        accounts: accountsRes.results || [],
        projects: projectsRes.results || [],
        projectImages: projectImagesRes.results || [],
        projectOverrides: overridesRes.results || [],
        skillCategories: skillCategoriesRes.results || [],
        skills: skillsRes.results || [],
        experiments: experimentsRes.results || [],
        gallery: galleryRes.results || [],
        settingsMap: await getSettingsMap(env.DB),
      });
      return jsonResponse(document);
    } catch {
      return jsonResponse({ error: "Sauvegarde indisponible : applique les migrations 0001 à 0005" }, 503);
    }
  }

  if (route === "backup/restore" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonResponse({ error: "Requête invalide" }, 400);
    }
    if (body.confirm !== BACKUP_CONFIRM) {
      return jsonResponse({ error: `Confirmation requise (confirm: "${BACKUP_CONFIRM}")` }, 400);
    }
    const { errors, value } = normalizeBackupDocument(body.backup, { validateAccount });
    if (errors.length) {
      return jsonResponse({ error: "Restauration refusée : " + errors.join(" ; ") }, 400);
    }
    const kv = await readKvAvailability(env.GALLERY_KV, [
      ...value.gallery.map((item) => item.storageKey),
      ...value.experiments.map((item) => item.modelKey).filter(Boolean),
    ]);
    const pruned = pruneBackupForAssets(value, kv);
    const statements = buildRestoreStatements(env.DB, pruned.value);
    try {
      await env.DB.batch(statements);
    } catch {
      return jsonResponse(
        { error: "Restauration refusée : écriture D1 impossible (schéma incomplet ou migrations 0001 à 0005 manquantes)" },
        500
      );
    }
    for (const path of BACKUP_PUBLIC_PATHS) await invalidatePublicCache(request, path);
    const restored = {
      classes: pruned.value.classes.length,
      accounts: pruned.value.accounts.length,
      projects: pruned.value.projects.length,
      projectOverrides: pruned.value.projectOverrides.length,
      skillCategories: pruned.value.skillCategories.length,
      skills: pruned.value.skills.length,
      experiments: pruned.value.experiments.length,
      gallery: pruned.value.gallery.length,
    };
    await audit(
      env.DB,
      request,
      "backup_restored",
      `accounts:${restored.accounts} experiments:${restored.experiments} gallery:${restored.gallery}`
    );
    return jsonResponse({ ok: true, restored, warnings: pruned.warnings });
  }

  // --- Comptes ---
  if (route === "accounts" && request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM accounts ORDER BY sort_order ASC, created_at ASC").all();
    return jsonResponse({ accounts: results || [] });
  }

  if (route === "accounts" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    if (hasForbiddenKey(body)) {
      return jsonResponse(
        { error: "Refusé : ce dashboard ne stocke jamais de mots de passe ni de codes de récupération. Garde-les dans ton gestionnaire de mots de passe." },
        400
      );
    }
    const { clean, errors } = validateAccount(body || {});
    if (errors.length) return jsonResponse({ error: errors.join(" · ") }, 400);
    if (!(await classExists(env.DB, clean.category))) {
      return jsonResponse({ error: "Classe inconnue : crée-la d'abord dans le dashboard" }, 400);
    }
    if (clean.imageSource === "gallery" && !(await imagesExist(env.DB, [clean.imageId]))) {
      return jsonResponse({ error: "Image uploadée introuvable" }, 400);
    }
    const id = await insertAccount(env.DB, clean, await nextSortOrder(env.DB));
    await audit(env.DB, request, "account_created", clean.platform);
    await invalidatePublicAccounts(request);
    return jsonResponse({ id }, 201);
  }

  if (route === "accounts/reorder" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    if (!Array.isArray(body?.ids)) return jsonResponse({ error: "ids manquants" }, 400);
    const statements = body.ids
      .filter((id) => typeof id === "string")
      .map((id, i) => env.DB.prepare("UPDATE accounts SET sort_order = ? WHERE id = ?").bind(i, id));
    if (statements.length) await env.DB.batch(statements);
    await invalidatePublicAccounts(request);
    return jsonResponse({ ok: true });
  }

  // Ajout en masse : une URL par ligne, plateforme/pseudo/catégorie détectés
  // depuis le seul texte des URL (aucune requête vers ces sites).
  if (route === "accounts/bulk" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    if (hasForbiddenKey(body)) {
      return jsonResponse(
        { error: "Refusé : ce dashboard ne stocke jamais de mots de passe ni de codes de récupération. Garde-les dans ton gestionnaire de mots de passe." },
        400
      );
    }
    let entries = [];
    if (Array.isArray(body?.urls)) {
      entries = body.urls.map((raw, i) => ({ line: i + 1, raw: String(raw || ""), detected: detectPlatformFromUrl(String(raw || "")) }));
    } else if (typeof body?.text === "string") {
      entries = parsePastedUrls(body.text);
    }
    entries = entries.filter((e) => e.raw.trim());
    if (!entries.length) return jsonResponse({ error: "Aucune URL à ajouter" }, 400);
    if (entries.length > 200) return jsonResponse({ error: "Trop de lignes (200 max par envoi)" }, 400);
    const visibility = VISIBILITIES.includes(body?.visibility) ? body.visibility : "public";
    const created = [];
    const errors = [];
    let order = await nextSortOrder(env.DB);
    for (const entry of entries) {
      const detected = entry.detected;
      let hostFallback = "";
      try { hostFallback = new URL(entry.raw).hostname; } catch { /* validé plus bas */ }
      const candidate = {
        platform: detected.platform,
        username: detected.username || hostFallback,
        url: entry.raw,
        category: detected.category,
        visibility,
        hue: null,
        notes: null,
      };
      const { clean, errors: errs } = validateAccount(candidate);
      if (errs.length) {
        errors.push({ line: entry.line, url: entry.raw, error: errs.join(" · ") });
        continue;
      }
      await ensureClass(env.DB, clean.category, detected.className);
      const id = await insertAccount(env.DB, clean, order++);
      created.push({ id, platform: clean.platform, username: clean.username, url: clean.url, category: clean.category });
    }
    if (created.length) {
      await audit(env.DB, request, "accounts_bulk_created", String(created.length));
      await invalidatePublicAccounts(request);
    }
    return jsonResponse({ created, errors }, created.length ? 201 : 400);
  }

  // Import d'une sauvegarde JSON exportée depuis le dashboard (mêmes refus qu'à la saisie).
  if (route === "accounts/import" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    const items = Array.isArray(body?.accounts) ? body.accounts : Array.isArray(body) ? body : null;
    if (!items) return jsonResponse({ error: "Format attendu : { accounts: [...] }" }, 400);
    if (items.length > 500) return jsonResponse({ error: "Trop de comptes (500 max par import)" }, 400);
    const created = [];
    const errors = [];
    let order = await nextSortOrder(env.DB);
    for (let index = 0; index < items.length; index++) {
      const item = items[index];
      if (hasForbiddenKey(item)) {
        errors.push({ index, error: "Champ de mot de passe ou de code refusé" });
        continue;
      }
      const candidate = { ...(item || {}) };
      if (!String(candidate.platform || "").trim() || !String(candidate.username || "").trim() || !isClassSlug(candidate.category)) {
        const detected = detectPlatformFromUrl(String(candidate.url || ""));
        if (!String(candidate.platform || "").trim()) candidate.platform = detected.platform;
        if (!String(candidate.username || "").trim()) candidate.username = detected.username;
        if (!isClassSlug(candidate.category)) candidate.category = detected.category;
      }
      const { clean, errors: errs } = validateAccount(candidate);
      if (errs.length) {
        errors.push({ index, error: errs.join(" · ") });
        continue;
      }
      if (clean.imageSource === "gallery" && !(await imagesExist(env.DB, [clean.imageId]))) {
        // Sauvegarde importée sans l'image correspondante : repli monogramme plutôt qu'un échec.
        clean.imageSource = "mono";
        clean.imageId = null;
      }
      await ensureClass(env.DB, clean.category, candidate.category);
      const id = await insertAccount(env.DB, clean, order++);
      created.push(id);
    }
    if (created.length) {
      await audit(env.DB, request, "accounts_imported", String(created.length));
      await invalidatePublicAccounts(request);
    }
    return jsonResponse({ created, errors }, created.length ? 201 : 400);
  }

  if (segments[0] === "accounts" && segments[1] && request.method === "PUT") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    if (hasForbiddenKey(body)) {
      return jsonResponse(
        { error: "Refusé : ce dashboard ne stocke jamais de mots de passe ni de codes de récupération. Garde-les dans ton gestionnaire de mots de passe." },
        400
      );
    }
    const { clean, errors } = validateAccount(body || {}, { partial: true });
    if (errors.length) return jsonResponse({ error: errors.join(" · ") }, 400);
    if (clean.category !== undefined && !(await classExists(env.DB, clean.category))) {
      return jsonResponse({ error: "Classe inconnue : crée-la d'abord dans le dashboard" }, 400);
    }
    if (clean.imageSource === "gallery" && clean.imageId && !(await imagesExist(env.DB, [clean.imageId]))) {
      return jsonResponse({ error: "Image uploadée introuvable" }, 400);
    }
    const columnMap = {
      platform: "platform", username: "username", url: "url", category: "category",
      visibility: "visibility", notes: "notes", hue: "hue",
      imageSource: "image_source", imageId: "image_id",
      imageFocusX: "image_focus_x", imageFocusY: "image_focus_y",
    };
    const fields = Object.keys(clean).filter((f) => columnMap[f]);
    if (!fields.length) return jsonResponse({ error: "Rien à modifier" }, 400);
    const sets = fields.map((f) => `${columnMap[f]} = ?`).join(", ");
    await env.DB.prepare(`UPDATE accounts SET ${sets}, updated_at = ? WHERE id = ?`)
      .bind(...fields.map((f) => clean[f]), nowISO(), segments[1])
      .run();
    await invalidatePublicAccounts(request);
    return jsonResponse({ ok: true });
  }

  if (segments[0] === "accounts" && segments[1] && request.method === "DELETE") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    await env.DB.prepare("DELETE FROM accounts WHERE id = ?").bind(segments[1]).run();
    await audit(env.DB, request, "account_deleted", segments[1]);
    await invalidatePublicAccounts(request);
    return jsonResponse({ ok: true });
  }

  // --- Classes de comptes (créées par l'utilisateur) ---
  if (route === "classes" && request.method === "GET") {
    return jsonResponse({ classes: await listClasses(env.DB) });
  }
  if (route === "classes" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    const name = String(body?.name || "").trim().slice(0, 60);
    if (!name) return jsonResponse({ error: "Nom de classe requis" }, 400);
    const slug = await uniqueClassSlug(env.DB, name);
    const maxRow = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM account_classes").first().catch(() => null);
    await env.DB.prepare("INSERT INTO account_classes (slug, name, sort_order, created_at) VALUES (?, ?, ?, ?)")
      .bind(slug, name, (maxRow?.m ?? -1) + 1, nowISO()).run();
    await audit(env.DB, request, "class_created", slug);
    await invalidatePublicCache(request, "/api/public/accounts");
    return jsonResponse({ slug, name }, 201);
  }
  if (route === "classes/reorder" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    if (!Array.isArray(body?.slugs)) return jsonResponse({ error: "slugs manquants" }, 400);
    const statements = [];
    body.slugs.forEach((slug, i) => {
      if (typeof slug === "string" && isClassSlug(slug)) {
        statements.push(env.DB.prepare("UPDATE account_classes SET sort_order = ? WHERE slug = ?").bind(i, slug));
      }
    });
    if (statements.length) await env.DB.batch(statements).catch(() => null);
    await audit(env.DB, request, "classes_reordered", "");
    await invalidatePublicCache(request, "/api/public/accounts");
    return jsonResponse({ ok: true });
  }
  if (route === "classes/delete" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    const slug = String(body?.slug || "");
    const reassignTo = String(body?.reassignTo || "");
    if (!isClassSlug(slug) || !isClassSlug(reassignTo) || slug === reassignTo) {
      return jsonResponse({ error: "Choisis une autre classe de destination" }, 400);
    }
    if (slug === "autre") return jsonResponse({ error: "La classe Autre protège les comptes sans classe et ne peut pas être supprimée" }, 400);
    if (!(await classExists(env.DB, slug)) || !(await classExists(env.DB, reassignTo))) {
      return jsonResponse({ error: "Classe introuvable" }, 400);
    }
    const moved = await env.DB.prepare("UPDATE accounts SET category = ?, updated_at = ? WHERE category = ?")
      .bind(reassignTo, nowISO(), slug).run();
    await env.DB.prepare("DELETE FROM account_classes WHERE slug = ?").bind(slug).run();
    await audit(env.DB, request, "class_deleted", `${slug} -> ${reassignTo}`);
    await invalidatePublicCache(request, "/api/public/accounts");
    return jsonResponse({ ok: true, moved: moved?.meta?.changes ?? 0 });
  }
  if (segments[0] === "classes" && segments[1] && request.method === "PUT") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    const name = String(body?.name || "").trim().slice(0, 60);
    if (!name) return jsonResponse({ error: "Nom de classe requis" }, 400);
    if (!(await classExists(env.DB, segments[1]))) return jsonResponse({ error: "Classe introuvable" }, 404);
    await env.DB.prepare("UPDATE account_classes SET name = ? WHERE slug = ?").bind(name, segments[1]).run();
    await audit(env.DB, request, "class_renamed", segments[1]);
    await invalidatePublicCache(request, "/api/public/accounts");
    return jsonResponse({ ok: true });
  }

  // --- Présence Discord (réglages servis par /api/public/presence) ---
  if (route === "presence" && request.method === "GET") {
    return jsonResponse(readPresenceSettings(await getSettingsMap(env.DB)));
  }
  if (route === "presence" && request.method === "PUT") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    const current = readPresenceSettings(await getSettingsMap(env.DB));
    const next = { ...current };
    const errors = [];
    if (body?.enabled !== undefined) next.enabled = Boolean(body.enabled);
    if (body?.showGame !== undefined) next.showGame = Boolean(body.showGame);
    if (body?.showSpotify !== undefined) next.showSpotify = Boolean(body.showSpotify);
    if (body?.discordId !== undefined) {
      const id = String(body.discordId || "").trim();
      if (!/^\d{17,20}$/.test(id)) errors.push("ID Discord invalide (17 à 20 chiffres)");
      else next.discordId = id;
    }
    if (body?.hiddenGames !== undefined) {
      const raw = Array.isArray(body.hiddenGames)
        ? body.hiddenGames
        : typeof body.hiddenGames === "string" ? body.hiddenGames.split(/[\n,;]/) : null;
      if (!raw) errors.push("hiddenGames invalide");
      else next.hiddenGames = raw.map((v) => String(v || "").trim().slice(0, 60)).filter(Boolean).slice(0, 50);
    }
    if (body?.manualText !== undefined) next.manualText = String(body.manualText || "").trim().slice(0, 80);
    if (body?.manualUntil !== undefined) {
      const raw = body.manualUntil === null ? "" : String(body.manualUntil || "").trim();
      if (!raw) next.manualUntil = "";
      else {
        const until = new Date(raw);
        if (Number.isNaN(until.getTime())) errors.push("Date du statut manuel invalide");
        else if (until.getTime() <= Date.now()) errors.push("La date du statut manuel doit être dans le futur");
        else next.manualUntil = until.toISOString();
      }
    }
    if (errors.length) return jsonResponse({ error: errors.join(" · ") }, 400);
    await setSetting(env.DB, PRESENCE_KEYS.enabled, next.enabled ? "1" : "0");
    await setSetting(env.DB, PRESENCE_KEYS.showGame, next.showGame ? "1" : "0");
    await setSetting(env.DB, PRESENCE_KEYS.showSpotify, next.showSpotify ? "1" : "0");
    await setSetting(env.DB, PRESENCE_KEYS.discordId, next.discordId);
    await setSetting(env.DB, PRESENCE_KEYS.hiddenGames, JSON.stringify(next.hiddenGames));
    await setSetting(env.DB, PRESENCE_KEYS.manualText, next.manualText);
    await setSetting(env.DB, PRESENCE_KEYS.manualUntil, next.manualUntil);
    await audit(env.DB, request, "presence_settings_updated", next.enabled ? "on" : "off");
    await invalidatePublicCache(request, "/api/public/presence");
    return jsonResponse(next);
  }

  // --- Profil public (nom, slogan, lieu : lus par le site via /api/public/status) ---
  if (route === "profile" && request.method === "GET") {
    const map = await getSettingsMap(env.DB);
    return jsonResponse({
      name: map.profile_name || "",
      slogan: map.profile_slogan || "",
      location: map.profile_location || "",
    });
  }
  if (route === "profile" && request.method === "PUT") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    const name = String(body?.name || "").trim().slice(0, 60);
    const slogan = String(body?.slogan || "").trim().slice(0, 160);
    const location = String(body?.location || "").trim().slice(0, 80);
    if (!name) return jsonResponse({ error: "Le nom affiché est requis" }, 400);
    await setSetting(env.DB, "profile_name", name);
    await setSetting(env.DB, "profile_slogan", slogan);
    await setSetting(env.DB, "profile_location", location);
    await invalidatePublicCache(request, "/api/public/status");
    await audit(env.DB, request, "profile_updated", name);
    return jsonResponse({ name, slogan, location });
  }

  // --- Apparence publique (accent + thème par défaut + thème saisonnier, lus par le site) ---
  const formatJourMois = ([mois, jour]) => String(mois).padStart(2, "0") + "-" + String(jour).padStart(2, "0");
  if (route === "appearance" && request.method === "GET") {
    const map = await getSettingsMap(env.DB);
    const periodesSaisons = lirePeriodesSaisons(map.saison_periodes);
    const periodesFetes = lirePeriodesFetes(map.fete_periodes);
    return jsonResponse({
      accent: map.appearance_accent || "#22d3ee",
      theme: map.appearance_theme === "light" ? "light" : "dark",
      saison: estSaisonConnue(map.appearance_saison) ? String(map.appearance_saison).trim().toLowerCase() : "auto",
      ogSaison: estSaisonConnue(map.og_saison) ? String(map.og_saison).trim().toLowerCase() : "auto",
      saisonCouleurs: lireCouleursSaisons(map.saison_couleurs),
      // Dates effectives (réglées ou d'origine) de chaque thème, pour l'admin.
      saisonPeriodes: Object.fromEntries(SAISONS.map((saison) => {
        const [debut, fin] = periodeSaison(saison, periodesSaisons);
        return [saison.id, { debut: formatJourMois(debut), fin: formatJourMois(fin) }];
      })),
      fetePeriodes: Object.fromEntries(FETES.filter((fete) => fete.periode).map((fete) => {
        const [debut, fin] = periodeFete(fete, periodesFetes);
        return [fete.id, { debut: formatJourMois(debut), fin: formatJourMois(fin) }];
      })),
      fete: {
        mode: estFeteConnue(map.fete_mode) ? String(map.fete_mode).trim().toLowerCase() : "auto",
        debut: borneMinute(map.fete_debut),
        fin: borneMinute(map.fete_fin, "fin"),
        anniversaire: /^\d{4}-\d{2}-\d{2}$/.test(map.fete_anniversaire || "") ? map.fete_anniversaire : "",
      },
    });
  }
  if (route === "appearance" && request.method === "PUT") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    const accent = String(body?.accent || "").trim();
    const theme = String(body?.theme || "").trim();
    const saison = String(body?.saison || "auto").trim().toLowerCase();
    const ogSaison = String(body?.ogSaison || "auto").trim().toLowerCase();
    if (!/^#[0-9a-fA-F]{6}$/.test(accent)) return jsonResponse({ error: "Couleur d'accent invalide (format #RRGGBB)" }, 400);
    if (!["dark", "light"].includes(theme)) return jsonResponse({ error: "Thème invalide (dark ou light)" }, 400);
    if (!estSaisonConnue(saison)) return jsonResponse({ error: "Thème saisonnier inconnu" }, 400);
    if (!estSaisonConnue(ogSaison)) return jsonResponse({ error: "Élément saisonnier de partage inconnu" }, 400);
    const saisonCouleurs = {};
    if (body?.saisonCouleurs !== undefined) {
      if (!body.saisonCouleurs || typeof body.saisonCouleurs !== "object" || Array.isArray(body.saisonCouleurs)) {
        return jsonResponse({ error: "Couleurs de saison invalides (objet attendu)" }, 400);
      }
      for (const [cle, valeur] of Object.entries(body.saisonCouleurs)) {
        if (!SAISONS.some((s) => s.id === cle)) return jsonResponse({ error: "Saison inconnue : " + cle }, 400);
        const couleur = String(valeur || "").trim().toLowerCase();
        if (!couleur) continue; // vide = couleur d'origine (auto)
        if (!/^#[0-9a-f]{6}$/.test(couleur)) return jsonResponse({ error: "Couleur de saison invalide pour " + cle }, 400);
        saisonCouleurs[cle] = couleur;
      }
    }
    await setSetting(env.DB, "appearance_accent", accent.toLowerCase());
    await setSetting(env.DB, "appearance_theme", theme);
    await setSetting(env.DB, "appearance_saison", saison);
    await setSetting(env.DB, "og_saison", ogSaison);
    await setSetting(env.DB, "saison_couleurs", JSON.stringify(saisonCouleurs));
    const feteMode = String(body?.fete?.mode || "auto").trim().toLowerCase();
    if (!estFeteConnue(feteMode)) return jsonResponse({ error: "Fête inconnue" }, 400);
    const feteDebut = borneMinute(body?.fete?.debut);
    const feteFin = borneMinute(body?.fete?.fin, "fin");
    if ((body?.fete?.debut && !feteDebut) || (body?.fete?.fin && !feteFin)) return jsonResponse({ error: "Plage de fête invalide (AAAA-MM-JJ ou AAAA-MM-JJTHH:MM)" }, 400);
    if (feteDebut && feteFin && feteFin < feteDebut) return jsonResponse({ error: "La fin de la plage doit suivre son début" }, 400);
    const anniversaire = String(body?.fete?.anniversaire || "").trim();
    if (anniversaire && !/^\d{4}-\d{2}-\d{2}$/.test(anniversaire)) return jsonResponse({ error: "Date d'anniversaire invalide" }, 400);
    // Dates personnalisées des thèmes (MM-JJ), validées thème par thème.
    const lirePeriodesEnvoyees = (valeur, ids, libelle) => {
      const periodes = {};
      if (valeur === undefined) return null;
      if (!valeur || typeof valeur !== "object" || Array.isArray(valeur)) throw new Error(libelle + " : objet attendu");
      for (const [cle, entree] of Object.entries(valeur)) {
        if (!ids.includes(cle)) throw new Error(libelle + " : identifiant inconnu " + cle);
        const debut = String(entree?.debut || "").trim();
        const fin = String(entree?.fin || "").trim();
        if (!/^\d{2}-\d{2}$/.test(debut) || !/^\d{2}-\d{2}$/.test(fin)) throw new Error(libelle + " : format MM-JJ attendu pour " + cle);
        if (debut > fin) throw new Error(libelle + " : la fin doit suivre le début pour " + cle);
        periodes[cle] = { debut, fin };
      }
      return periodes;
    };
    let saisonPeriodes;
    let fetePeriodes;
    try {
      saisonPeriodes = lirePeriodesEnvoyees(body?.saisonPeriodes, SAISONS.map((s) => s.id), "Dates des saisons");
      fetePeriodes = lirePeriodesEnvoyees(body?.fetePeriodes, FETES.filter((f) => f.periode).map((f) => f.id), "Dates des fêtes");
    } catch (erreur) {
      return jsonResponse({ error: erreur.message }, 400);
    }
    await setSetting(env.DB, "fete_mode", feteMode);
    await setSetting(env.DB, "fete_debut", feteDebut);
    await setSetting(env.DB, "fete_fin", feteFin);
    await setSetting(env.DB, "fete_anniversaire", anniversaire);
    if (saisonPeriodes) await setSetting(env.DB, "saison_periodes", JSON.stringify(saisonPeriodes));
    if (fetePeriodes) await setSetting(env.DB, "fete_periodes", JSON.stringify(fetePeriodes));
    await invalidatePublicCache(request, "/api/public/status");
    await audit(env.DB, request, "appearance_updated", theme + " · saison " + saison);
    return jsonResponse({ accent: accent.toLowerCase(), theme, saison, ogSaison, saisonCouleurs, saisonPeriodes: saisonPeriodes || undefined, fetePeriodes: fetePeriodes || undefined, fete: { mode: feteMode, debut: feteDebut, fin: feteFin, anniversaire } });
  }

  // --- Identité & SEO (titre, description, alt, canonical, images) ---
  if (route === "identite" && request.method === "GET") {
    const map = await getSettingsMap(env.DB);
    return jsonResponse({
      title: map.seo_title || "",
      description: map.seo_description || "",
      alt: map.seo_alt || "",
      canonical: map.seo_canonical || "",
      favicon: map.image_favicon || "",
      og: map.image_og || "",
    });
  }
  if (route === "identite" && request.method === "PUT") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    const title = String(body?.title || "").trim().slice(0, 70);
    const description = String(body?.description || "").trim().slice(0, 160);
    const alt = String(body?.alt || "").trim().slice(0, 120);
    const canonical = String(body?.canonical || "").trim().slice(0, 200);
    if (canonical && !/^https:\/\/[^\s]+$/.test(canonical)) {
      return jsonResponse({ error: "Canonical invalide (URL https attendue)" }, 400);
    }
    const imageValide = (valeur) => {
      if (!valeur) return true;
      if (/^\/api\/gallery\/[A-Za-z0-9_-]+$/.test(valeur)) return true;
      return /^\/assets\/[A-Za-z0-9._/-]{1,160}\.(png|jpe?g|webp|svg|avif)$/.test(valeur) && !valeur.includes("..");
    };
    const favicon = String(body?.favicon || "").trim().slice(0, 200);
    const og = String(body?.og || "").trim().slice(0, 200);
    if (!imageValide(favicon) || !imageValide(og)) {
      return jsonResponse({ error: "Image invalide (image de la galerie ou fichier /assets/…)" }, 400);
    }
    await setSetting(env.DB, "seo_title", title);
    await setSetting(env.DB, "seo_description", description);
    await setSetting(env.DB, "seo_alt", alt);
    await setSetting(env.DB, "seo_canonical", canonical);
    await setSetting(env.DB, "image_favicon", favicon);
    await setSetting(env.DB, "image_og", og);
    await invalidatePublicCache(request, "/api/public/status");
    await audit(env.DB, request, "identite_updated", title.slice(0, 60));
    return jsonResponse({ title, description, alt, canonical, favicon, og });
  }

  // --- Statut du moment ---
  if (route === "status" && request.method === "GET") {
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'status_text'").first();
    return jsonResponse({ text: row?.value || "" });
  }
  if (route === "status" && request.method === "PUT") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    const text = String(body?.text || "").trim().slice(0, 140);
    await env.DB.prepare(
      "INSERT INTO settings (key, value) VALUES ('status_text', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    )
      .bind(text)
      .run();
    await invalidatePublicCache(request, "/api/public/status");
    return jsonResponse({ text });
  }

  // --- Projets (surcouches sur la liste GitHub publique) ---
  if (route === "projects" && request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM project_overrides").all();
    return jsonResponse({ overrides: results || [] });
  }
  if (route === "projects/reorder" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    if (!Array.isArray(body?.names)) return jsonResponse({ error: "names manquants" }, 400);
    const statements = body.names
      .filter((n) => typeof n === "string")
      .map((name, i) =>
        env.DB.prepare(
          "INSERT INTO project_overrides (repo_name, sort_order) VALUES (?, ?) ON CONFLICT(repo_name) DO UPDATE SET sort_order = excluded.sort_order"
        ).bind(name, i)
      );
    if (statements.length) await env.DB.batch(statements);
    await invalidatePublicCache(request, "/api/public/showcase");
    await invalidatePublicCache(request, "/api/public/projects");
    return jsonResponse({ ok: true });
  }
  if (segments[0] === "projects" && segments[1] && request.method === "PUT") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    const name = decodeURIComponent(segments[1]);
    const pinned = body?.pinned ? 1 : 0;
    const hidden = body?.hidden ? 1 : 0;
    const existing = await env.DB.prepare("SELECT sort_order FROM project_overrides WHERE repo_name = ?").bind(name).first();
    await env.DB.prepare(
      "INSERT INTO project_overrides (repo_name, pinned, hidden, sort_order) VALUES (?, ?, ?, ?) ON CONFLICT(repo_name) DO UPDATE SET pinned = excluded.pinned, hidden = excluded.hidden"
    )
      .bind(name, pinned, hidden, existing?.sort_order ?? null)
      .run();
    await invalidatePublicCache(request, "/api/public/showcase");
    await invalidatePublicCache(request, "/api/public/projects");
    return jsonResponse({ ok: true });
  }

  // --- Vitrine de projets (manuels + GitHub enrichissables) ---
  const toAdminProject = (row, imageIds, synthesized = false) => ({
    id: row.id,
    sourceRepo: row.source_repo || row.sourceRepo || null,
    title: row.title || "",
    summary: row.summary || "",
    description: row.description || "",
    type: row.type || "autre",
    tags: parseTags(row.tags),
    status: row.status || "en-cours",
    coverImageId: row.cover_image_id ?? row.coverImageId ?? null,
    imageIds: imageIds || [],
    links: parseLinks(row.links),
    pinned: Boolean(row.pinned),
    visible: row.visible === undefined ? true : Boolean(row.visible),
    sortOrder: Number(row.sort_order ?? row.sortOrder) || 0,
    synthesized,
  });
  const loadShowcaseItems = async () => {
    const [{ results: rows }, { results: imageRows }, { results: overrideRows }] = await Promise.all([
      env.DB.prepare("SELECT * FROM projects").all(),
      env.DB.prepare("SELECT project_id, image_id FROM project_images ORDER BY project_id, sort_order ASC").all(),
      env.DB.prepare("SELECT * FROM project_overrides").all().catch(() => ({ results: [] })),
    ]);
    const imagesByProject = new Map();
    for (const r of imageRows || []) {
      if (!imagesByProject.has(r.project_id)) imagesByProject.set(r.project_id, []);
      imagesByProject.get(r.project_id).push(r.image_id);
    }
    const overrides = new Map((overrideRows || []).map((r) => [r.repo_name, r]));
    const byRepo = new Map((rows || []).filter((p) => p.source_repo).map((p) => [p.source_repo, p]));
    const { ok, repos } = await fetchPublicRepos(env, overrides, { includeHidden: true });
    const items = [];
    const seen = new Set();
    if (ok) {
      repos.forEach((repo, index) => {
        const row = byRepo.get(repo.name);
        const override = overrides.get(repo.name);
        if (row) {
          const item = toAdminProject(row, imagesByProject.get(row.id) || []);
          if (!item.summary && repo.description) item.summary = repo.description;
          if (!item.description && repo.description) item.description = repo.description;
          if (!item.tags.length) item.tags = [repo.language, ...(repo.topics || [])].filter(Boolean);
          if (!item.links.github) item.links.github = repo.url;
          if (!item.links.site && repo.homepageUrl) item.links.site = parseLinks({ site: repo.homepageUrl }).site || item.links.site;
          items.push(item);
          seen.add(row.id);
        } else {
          items.push(toAdminProject({
            id: `repo:${repo.name}`, source_repo: repo.name, title: repo.name,
            summary: repo.description || "", description: repo.description || "", type: "code",
            tags: JSON.stringify([repo.language, ...(repo.topics || [])].filter(Boolean)), status: "en-cours",
            cover_image_id: "auto:github", links: JSON.stringify(parseLinks({ github: repo.url, site: repo.homepageUrl || "" })),
            pinned: Boolean(override?.pinned), visible: !override?.hidden,
            sort_order: override?.sort_order ?? 1000 + index,
          }, [], true));
        }
      });
    }
    for (const row of rows || []) {
      if (row.source_repo || seen.has(row.id)) continue;
      items.push(toAdminProject(row, imagesByProject.get(row.id) || []));
    }
    if (!ok) {
      for (const row of rows || []) {
        if (row.source_repo && !seen.has(row.id)) items.push(toAdminProject(row, imagesByProject.get(row.id) || []));
      }
    }
    items.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return a.title.localeCompare(b.title, "fr");
    });
    return { items, githubOk: ok, repos, overrides };
  };
  const projectSets = (clean) => {
    const columnMap = {
      title: "title", summary: "summary", description: "description", type: "type",
      status: "status", pinned: "pinned", visible: "visible",
      coverImageId: "cover_image_id", sourceRepo: "source_repo",
    };
    const fields = [];
    const values = [];
    for (const [key, column] of Object.entries(columnMap)) {
      if (clean[key] !== undefined) { fields.push(`${column} = ?`); values.push(clean[key]); }
    }
    if (clean.tags !== undefined) { fields.push("tags = ?"); values.push(JSON.stringify(clean.tags)); }
    if (clean.links !== undefined) { fields.push("links = ?"); values.push(JSON.stringify(clean.links)); }
    return { fields, values };
  };

  if (route === "showcase" && request.method === "GET") {
    const { items, githubOk } = await loadShowcaseItems();
    return jsonResponse({ projects: items, githubOk });
  }
  if (route === "showcase" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    if (hasForbiddenKey(body)) {
      return jsonResponse({ error: "Refusé : ce dashboard ne stocke jamais de mots de passe ni de codes de récupération." }, 400);
    }
    const { clean, errors } = validateProject(body || {});
    if (errors.length) return jsonResponse({ error: errors.join(" · ") }, 400);
    if (clean.sourceRepo) return jsonResponse({ error: "Un projet GitHub se crée en l'enrichissant depuis la liste, pas à la main ici." }, 400);
    if (clean.coverImageId && clean.coverImageId !== "auto:github" && !(await imagesExist(env.DB, [clean.coverImageId]))) return jsonResponse({ error: "Image de couverture introuvable" }, 400);
    if (clean.imageIds && !(await imagesExist(env.DB, clean.imageIds))) return jsonResponse({ error: "Image de galerie introuvable" }, 400);
    const id = randomToken(16);
    const now = nowISO();
    const maxRow = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM projects").first().catch(() => null);
    await env.DB.prepare(
      "INSERT INTO projects (id, title, summary, description, type, tags, status, cover_image_id, pinned, visible, links, source_repo, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(id, clean.title, clean.summary, clean.description, clean.type, JSON.stringify(clean.tags), clean.status, clean.coverImageId, clean.pinned, clean.visible, JSON.stringify(clean.links), null, (maxRow?.m ?? -1) + 1, now, now).run();
    if (clean.imageIds) await syncProjectImages(env.DB, id, clean.imageIds);
    await audit(env.DB, request, "showcase_created", clean.title);
    await invalidatePublicCache(request, "/api/public/showcase");
    return jsonResponse({ id }, 201);
  }
  if (route === "showcase/reorder" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    if (!Array.isArray(body?.ids)) return jsonResponse({ error: "ids manquants" }, 400);
    let reposByName = null;
    for (let index = 0; index < body.ids.length; index++) {
      const rawId = String(body.ids[index] || "");
      if (rawId.startsWith("repo:")) {
        const repoName = rawId.slice(5);
        let row = await env.DB.prepare("SELECT id FROM projects WHERE source_repo = ?").bind(repoName).first().catch(() => null);
        if (!row) {
          if (!reposByName) {
            const overrides = new Map(((await env.DB.prepare("SELECT * FROM project_overrides").all().catch(() => ({ results: [] }))).results || []).map((r) => [r.repo_name, r]));
            const { repos } = await fetchPublicRepos(env, overrides, { includeHidden: true });
            reposByName = new Map(repos.map((r) => [r.name, r]));
          }
          const repo = reposByName.get(repoName);
          if (!repo) continue;
          const newId = randomToken(16);
          const now = nowISO();
          await env.DB.prepare(
            "INSERT INTO projects (id, title, summary, description, type, tags, status, cover_image_id, pinned, visible, links, source_repo, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
          ).bind(newId, repo.name, repo.description || "", null, "code", JSON.stringify(repo.language ? [repo.language] : []), "en-cours", null, 0, 1, JSON.stringify(parseLinks({ github: repo.url, site: repo.homepageUrl || "" })), repoName, index, now, now).run();
          row = { id: newId };
        }
        await env.DB.prepare("UPDATE projects SET sort_order = ?, updated_at = ? WHERE id = ?").bind(index, nowISO(), row.id).run();
      } else if (rawId) {
        await env.DB.prepare("UPDATE projects SET sort_order = ?, updated_at = ? WHERE id = ?").bind(index, nowISO(), rawId).run();
      }
    }
    await audit(env.DB, request, "showcase_reordered", String(body.ids.length));
    await invalidatePublicCache(request, "/api/public/showcase");
    return jsonResponse({ ok: true });
  }
  if (segments[0] === "showcase" && segments[1] && request.method === "PUT") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    if (hasForbiddenKey(body)) {
      return jsonResponse({ error: "Refusé : ce dashboard ne stocke jamais de mots de passe ni de codes de récupération." }, 400);
    }
    const rawId = decodeURIComponent(segments[1] || "");
    let projectId = rawId;
    let existing = null;
    if (rawId.startsWith("repo:")) {
      const repoName = rawId.slice(5);
      existing = await env.DB.prepare("SELECT * FROM projects WHERE source_repo = ?").bind(repoName).first().catch(() => null);
      if (!existing) {
        const overrides = new Map(((await env.DB.prepare("SELECT * FROM project_overrides").all().catch(() => ({ results: [] }))).results || []).map((r) => [r.repo_name, r]));
        const { repos } = await fetchPublicRepos(env, overrides, { includeHidden: true });
        const repo = repos.find((r) => r.name === repoName);
        const defaults = {
          title: repo?.name || repoName,
          summary: repo?.description || "",
          description: repo?.description || "",
          type: "code",
          tags: [repo?.language, ...(repo?.topics || [])].filter(Boolean),
          coverImageId: "auto:github",
          links: { github: repo?.url || "", site: repo?.homepageUrl || "" },
          pinned: Boolean(overrides.get(repoName)?.pinned),
          visible: !overrides.get(repoName)?.hidden,
          sourceRepo: repoName,
        };
        const merged = { ...defaults, ...(body || {}) };
        if (!String(merged.description || "").trim()) merged.description = defaults.description || "";
        if (!String(merged.summary || "").trim()) merged.summary = defaults.summary || "";
        const { clean, errors } = validateProject(merged);
        if (errors.length) return jsonResponse({ error: errors.join(" · ") }, 400);
        if (clean.coverImageId && clean.coverImageId !== "auto:github" && !(await imagesExist(env.DB, [clean.coverImageId]))) return jsonResponse({ error: "Image de couverture introuvable" }, 400);
        if (clean.imageIds && !(await imagesExist(env.DB, clean.imageIds))) return jsonResponse({ error: "Image de galerie introuvable" }, 400);
        projectId = randomToken(16);
        const now = nowISO();
        const maxRow = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM projects").first().catch(() => null);
        await env.DB.prepare(
          "INSERT INTO projects (id, title, summary, description, type, tags, status, cover_image_id, pinned, visible, links, source_repo, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        ).bind(projectId, clean.title, clean.summary, clean.description, clean.type, JSON.stringify(clean.tags), clean.status, clean.coverImageId, clean.pinned, clean.visible, JSON.stringify(clean.links), repoName, (maxRow?.m ?? -1) + 1, now, now).run();
        if (clean.imageIds) await syncProjectImages(env.DB, projectId, clean.imageIds);
        await audit(env.DB, request, "showcase_enriched", repoName);
        await invalidatePublicCache(request, "/api/public/showcase");
        return jsonResponse({ id: projectId });
      }
      projectId = existing.id;
    } else {
      existing = await env.DB.prepare("SELECT * FROM projects WHERE id = ?").bind(rawId).first().catch(() => null);
      if (!existing) return jsonResponse({ error: "Projet introuvable" }, 404);
    }
    const { clean, errors } = validateProject(body || {}, { partial: true });
    if (errors.length) return jsonResponse({ error: errors.join(" · ") }, 400);
    if (clean.coverImageId && clean.coverImageId !== "auto:github" && !(await imagesExist(env.DB, [clean.coverImageId]))) return jsonResponse({ error: "Image de couverture introuvable" }, 400);
    if (clean.imageIds && !(await imagesExist(env.DB, clean.imageIds))) return jsonResponse({ error: "Image de galerie introuvable" }, 400);
    const { fields, values } = projectSets(clean);
    if (!fields.length && clean.imageIds === undefined) return jsonResponse({ error: "Rien à modifier" }, 400);
    if (fields.length) {
      await env.DB.prepare(`UPDATE projects SET ${fields.join(", ")}, updated_at = ? WHERE id = ?`)
        .bind(...values, nowISO(), projectId).run();
    } else {
      await env.DB.prepare("UPDATE projects SET updated_at = ? WHERE id = ?").bind(nowISO(), projectId).run();
    }
    if (clean.imageIds !== undefined) await syncProjectImages(env.DB, projectId, clean.imageIds);
    await audit(env.DB, request, "showcase_updated", projectId);
    await invalidatePublicCache(request, "/api/public/showcase");
    return jsonResponse({ ok: true, id: projectId });
  }
  if (segments[0] === "showcase" && segments[1] && request.method === "DELETE") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const rawId = decodeURIComponent(segments[1] || "");
    const projectId = rawId.startsWith("repo:")
      ? (await env.DB.prepare("SELECT id FROM projects WHERE source_repo = ?").bind(rawId.slice(5)).first().catch(() => null))?.id
      : rawId;
    if (projectId) {
      await env.DB.prepare("DELETE FROM project_images WHERE project_id = ?").bind(projectId).run();
      await env.DB.prepare("DELETE FROM projects WHERE id = ?").bind(projectId).run();
    }
    await audit(env.DB, request, "showcase_deleted", rawId);
    await invalidatePublicCache(request, "/api/public/showcase");
    return jsonResponse({ ok: true });
  }

  // --- Compétences : catégories et compétences saisies à la main ---
  if (route === "skills" && request.method === "GET") {
    try {
      const [{ results: categories }, { results: skills }] = await Promise.all([
        env.DB.prepare("SELECT * FROM skill_categories ORDER BY sort_order ASC, created_at ASC").all(),
        env.DB.prepare("SELECT * FROM skills ORDER BY sort_order ASC, created_at ASC").all(),
      ]);
      return jsonResponse({
        categories: (categories || []).map(categoryView),
        skills: (skills || []).map(skillView),
      });
    } catch {
      return jsonResponse({ error: "Tables compétences absentes : applique la migration 0004" }, 503);
    }
  }
  if (route === "skills/categories" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    const { name, error } = validateSkillCategory(body);
    if (error) return jsonResponse({ error }, 400);
    const id = await uniqueSkillCategoryId(env.DB, name);
    const maxRow = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM skill_categories").first();
    await env.DB.prepare("INSERT INTO skill_categories (id, name, sort_order, created_at) VALUES (?, ?, ?, ?)")
      .bind(id, name, (maxRow?.m ?? -1) + 1, nowISO())
      .run();
    await audit(env.DB, request, "skill_category_created", id);
    await invalidatePublicCache(request, "/api/public/skills");
    return jsonResponse({ id, name }, 201);
  }
  if (route === "skills/categories/reorder" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    if (!Array.isArray(body?.ids)) return jsonResponse({ error: "ids manquants" }, 400);
    const statements = [];
    body.ids.forEach((id, i) => {
      if (isSkillCategoryId(id)) {
        statements.push(env.DB.prepare("UPDATE skill_categories SET sort_order = ? WHERE id = ?").bind(i, id));
      }
    });
    if (statements.length) await env.DB.batch(statements);
    await invalidatePublicCache(request, "/api/public/skills");
    return jsonResponse({ ok: true });
  }
  if (segments[0] === "skills" && segments[1] === "categories" && segments[2] && request.method === "PUT") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const id = segments[2];
    if (!(await skillCategoryExists(env.DB, id))) return jsonResponse({ error: "Catégorie introuvable" }, 404);
    const body = await bodyJson(request);
    const { name, error } = validateSkillCategory(body);
    if (error) return jsonResponse({ error }, 400);
    await env.DB.prepare("UPDATE skill_categories SET name = ? WHERE id = ?").bind(name, id).run();
    await audit(env.DB, request, "skill_category_renamed", id);
    await invalidatePublicCache(request, "/api/public/skills");
    return jsonResponse({ ok: true, id, name });
  }
  if (segments[0] === "skills" && segments[1] === "categories" && segments[2] && request.method === "DELETE") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const id = segments[2];
    if (!(await skillCategoryExists(env.DB, id))) return jsonResponse({ error: "Catégorie introuvable" }, 404);
    const countRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM skills WHERE category_id = ?").bind(id).first();
    if ((countRow?.n || 0) > 0) {
      return jsonResponse({ error: "Catégorie non vide : déplace ou supprime d'abord ses compétences" }, 409);
    }
    await env.DB.prepare("DELETE FROM skill_categories WHERE id = ?").bind(id).run();
    await audit(env.DB, request, "skill_category_deleted", id);
    await invalidatePublicCache(request, "/api/public/skills");
    return jsonResponse({ ok: true });
  }
  if (route === "skills" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    const { clean, errors } = validateSkill(body || {});
    if (errors.length) return jsonResponse({ error: errors.join(" · ") }, 400);
    if (!(await skillCategoryExists(env.DB, clean.categoryId))) {
      return jsonResponse({ error: "Catégorie inconnue" }, 400);
    }
    const maxRow = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM skills WHERE category_id = ?").bind(clean.categoryId).first();
    const id = randomToken(12);
    const now = nowISO();
    await env.DB.prepare(
      "INSERT INTO skills (id, category_id, label, detail, visible, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(id, clean.categoryId, clean.label, clean.detail || "", clean.visible, (maxRow?.m ?? -1) + 1, now, now).run();
    await audit(env.DB, request, "skill_created", clean.label);
    await invalidatePublicCache(request, "/api/public/skills");
    return jsonResponse({ id }, 201);
  }
  if (route === "skills/reorder" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    if (!Array.isArray(body?.ids)) return jsonResponse({ error: "ids manquants" }, 400);
    const statements = [];
    body.ids.forEach((id, i) => {
      if (typeof id === "string" && /^[A-Za-z0-9_-]{6,40}$/.test(id)) {
        statements.push(env.DB.prepare("UPDATE skills SET sort_order = ? WHERE id = ?").bind(i, id));
      }
    });
    if (statements.length) await env.DB.batch(statements);
    await invalidatePublicCache(request, "/api/public/skills");
    return jsonResponse({ ok: true });
  }
  if (segments[0] === "skills" && segments[1] && segments[1] !== "categories" && request.method === "PUT") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const id = segments[1];
    const existing = await env.DB.prepare("SELECT * FROM skills WHERE id = ?").bind(id).first();
    if (!existing) return jsonResponse({ error: "Compétence introuvable" }, 404);
    const body = await bodyJson(request);
    const { clean, errors } = validateSkill(body || {}, { partial: true });
    if (errors.length) return jsonResponse({ error: errors.join(" · ") }, 400);
    if (clean.categoryId !== undefined && !(await skillCategoryExists(env.DB, clean.categoryId))) {
      return jsonResponse({ error: "Catégorie inconnue" }, 400);
    }
    const map = { categoryId: "category_id", label: "label", detail: "detail", visible: "visible" };
    const fields = Object.keys(clean).filter((key) => map[key]);
    if (!fields.length) return jsonResponse({ error: "Rien à modifier" }, 400);
    const sets = fields.map((key) => `${map[key]} = ?`).join(", ");
    await env.DB.prepare(`UPDATE skills SET ${sets}, updated_at = ? WHERE id = ?`)
      .bind(...fields.map((key) => clean[key]), nowISO(), id)
      .run();
    await invalidatePublicCache(request, "/api/public/skills");
    return jsonResponse({ ok: true });
  }
  if (segments[0] === "skills" && segments[1] && segments[1] !== "categories" && request.method === "DELETE") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    await env.DB.prepare("DELETE FROM skills WHERE id = ?").bind(segments[1]).run();
    await audit(env.DB, request, "skill_deleted", segments[1]);
    await invalidatePublicCache(request, "/api/public/skills");
    return jsonResponse({ ok: true });
  }

  // --- Pièces 3D / expérimentations (fichier local ou uploadé en KV) ---
  if (route === "experiments" && request.method === "GET") {
    try {
      const { results } = await env.DB.prepare("SELECT * FROM experiments ORDER BY sort_order ASC, created_at ASC").all();
      const items = (results || []).map(experimentAdminView);
      return jsonResponse({
        items,
        storage: {
          count: items.length,
          maxItems: MAX_EXPERIMENTS,
          maxBytes: MAX_MODEL_BYTES,
          uploaded: items.filter((item) => item.modelKey).length,
        },
      });
    } catch {
      return jsonResponse({ error: "Table expérimentations absente : applique les migrations 0004 et 0005" }, 503);
    }
  }
  if (route === "experiments/upload" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    if (!env.GALLERY_KV) return jsonResponse({ error: "Stockage des modèles non configuré (GALLERY_KV)" }, 503);
    let form;
    try {
      form = await request.formData();
    } catch {
      return jsonResponse({ error: "Formulaire multipart invalide" }, 400);
    }
    const file = form.get("file");
    if (!file || typeof file === "string") return jsonResponse({ error: "Fichier modèle manquant" }, 400);
    if (file.size > MAX_MODEL_BYTES) return jsonResponse({ error: "Modèle trop lourd (3 Mio max)" }, 413);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length > MAX_MODEL_BYTES) return jsonResponse({ error: "Modèle trop lourd (3 Mio max)" }, 413);
    const sniffed = sniffModel(bytes, file.name || "");
    if (!sniffed) {
      return jsonResponse({ error: "Format refusé : seuls les vrais modèles glTF 2.0 (.glb ou .gltf JSON) sont acceptés" }, 400);
    }
    const key = "exp/" + (await sha256Hex(bytes));
    await env.GALLERY_KV.put(key, bytes, { metadata: { contentType: sniffed.mime } });
    await audit(env.DB, request, "experiment_upload", `${sniffed.format}:${bytes.length}`);
    return jsonResponse({ modelKey: key, format: sniffed.format, size: bytes.length }, 201);
  }
  if (route === "experiments" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    const { clean, errors } = validateExperiment(body || {});
    if (errors.length) return jsonResponse({ error: errors.join(" · ") }, 400);
    const countRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM experiments").first();
    if ((countRow?.n || 0) >= MAX_EXPERIMENTS) {
      return jsonResponse({ error: `Limite de ${MAX_EXPERIMENTS} pièces atteinte` }, 409);
    }
    if (clean.modelKey) {
      if (!env.GALLERY_KV) return jsonResponse({ error: "Stockage des modèles non configuré" }, 503);
      const stored = await env.GALLERY_KV.get(clean.modelKey, { type: "arrayBuffer" });
      if (!stored) return jsonResponse({ error: "Fichier modèle uploadé introuvable" }, 400);
    }
    if (clean.posterUrl) {
      const galleryMatch = /^\/api\/gallery\/([A-Za-z0-9_-]{8,64})$/.exec(clean.posterUrl);
      if (galleryMatch && !(await imagesExist(env.DB, [galleryMatch[1]]))) {
        return jsonResponse({ error: "Image de galerie introuvable" }, 400);
      }
    }
    if (clean.textureUrl) {
      const galleryMatch = /^\/api\/gallery\/([A-Za-z0-9_-]{8,64})$/.exec(clean.textureUrl);
      if (galleryMatch && !(await imagesExist(env.DB, [galleryMatch[1]]))) {
        return jsonResponse({ error: "Image de galerie introuvable (texture)" }, 400);
      }
    }
    const maxRow = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM experiments").first();
    const id = randomToken(12);
    const now = nowISO();
    await env.DB.prepare(
      `INSERT INTO experiments (id, title, summary, tags, file_url, model_key, model_format, poster_url, author, license, visible, animation_enabled, animation_speed, animation_intensity, interactive_points, mobile_visible, scene_text, ambience, background_color, accent_color, model_color, texture_url, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id, clean.title, clean.summary || "", JSON.stringify(clean.tags || []),
      clean.fileUrl || null, clean.modelKey || null, clean.modelKey ? clean.modelFormat || "glb" : null,
      clean.posterUrl || null, clean.author || "", clean.license || "", clean.visible,
      clean.animationEnabled, clean.animationSpeed, clean.animationIntensity,
      JSON.stringify(clean.interactivePoints || []), clean.mobileVisible, clean.sceneText,
      clean.ambience, clean.backgroundColor, clean.accentColor, clean.modelColor, clean.textureUrl,
      (maxRow?.m ?? -1) + 1, now, now
    ).run();
    await audit(env.DB, request, "experiment_created", clean.title);
    await invalidatePublicCache(request, "/api/public/experiments");
    return jsonResponse({ id }, 201);
  }
  if (route === "experiments/reorder" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    if (!Array.isArray(body?.ids)) return jsonResponse({ error: "ids manquants" }, 400);
    const statements = [];
    body.ids.forEach((id, i) => {
      if (typeof id === "string" && /^[A-Za-z0-9_-]{6,64}$/.test(id)) {
        statements.push(env.DB.prepare("UPDATE experiments SET sort_order = ? WHERE id = ?").bind(i, id));
      }
    });
    if (statements.length) await env.DB.batch(statements);
    await invalidatePublicCache(request, "/api/public/experiments");
    return jsonResponse({ ok: true });
  }
  if (segments[0] === "experiments" && segments[1] && request.method === "PUT") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const id = segments[1];
    const existing = await env.DB.prepare("SELECT * FROM experiments WHERE id = ?").bind(id).first();
    if (!existing) return jsonResponse({ error: "Pièce introuvable" }, 404);
    const body = await bodyJson(request);
    const { clean, errors } = validateExperiment(body || {}, { partial: true });
    if (errors.length) return jsonResponse({ error: errors.join(" · ") }, 400);
    if (clean.fileUrl && clean.modelKey) {
      return jsonResponse({ error: "Choisis soit un fichier uploadé, soit un fichier local, pas les deux" }, 400);
    }
    let nextFileUrl = existing.file_url || null;
    let nextModelKey = existing.model_key || null;
    let nextModelFormat = existing.model_format || null;
    if (clean.fileUrl) {
      nextFileUrl = clean.fileUrl;
      nextModelKey = null;
      nextModelFormat = null;
    } else if (clean.fileUrl === null && clean.modelKey === undefined) {
      nextFileUrl = null;
    }
    if (clean.modelKey) {
      if (!env.GALLERY_KV) return jsonResponse({ error: "Stockage des modèles non configuré" }, 503);
      const stored = await env.GALLERY_KV.get(clean.modelKey, { type: "arrayBuffer" });
      if (!stored) return jsonResponse({ error: "Fichier modèle uploadé introuvable" }, 400);
      nextModelKey = clean.modelKey;
      nextModelFormat = clean.modelFormat || "glb";
      nextFileUrl = null;
    } else if (clean.modelKey === null && clean.fileUrl === undefined) {
      nextModelKey = null;
      nextModelFormat = null;
    }
    if (!nextFileUrl && !nextModelKey) {
      return jsonResponse({ error: "Un fichier de modèle est requis (upload .glb/.gltf ou fichier local /assets/models/…)" }, 400);
    }
    if (clean.posterUrl) {
      const galleryMatch = /^\/api\/gallery\/([A-Za-z0-9_-]{8,64})$/.exec(clean.posterUrl);
      if (galleryMatch && !(await imagesExist(env.DB, [galleryMatch[1]]))) {
        return jsonResponse({ error: "Image de galerie introuvable" }, 400);
      }
    }
    if (clean.textureUrl) {
      const galleryMatch = /^\/api\/gallery\/([A-Za-z0-9_-]{8,64})$/.exec(clean.textureUrl);
      if (galleryMatch && !(await imagesExist(env.DB, [galleryMatch[1]]))) {
        return jsonResponse({ error: "Image de galerie introuvable (texture)" }, 400);
      }
    }
    const columnMap = {
      title: "title",
      summary: "summary",
      author: "author",
      license: "license",
      visible: "visible",
      animationEnabled: "animation_enabled",
      animationSpeed: "animation_speed",
      animationIntensity: "animation_intensity",
      interactivePoints: "interactive_points",
      mobileVisible: "mobile_visible",
      sceneText: "scene_text",
      ambience: "ambience",
      backgroundColor: "background_color",
      accentColor: "accent_color",
      modelColor: "model_color",
      textureUrl: "texture_url",
      posterUrl: "poster_url",
      tags: "tags",
    };
    const fields = [];
    const values = [];
    for (const key of Object.keys(clean)) {
      const column = columnMap[key];
      if (!column) continue;
      let value = clean[key];
      if (key === "tags" || key === "interactivePoints") value = JSON.stringify(value || []);
      if (key === "posterUrl") value = value || null;
      if (key === "textureUrl") value = value || "";
      fields.push(`${column} = ?`);
      values.push(value);
    }
    fields.push("file_url = ?", "model_key = ?", "model_format = ?", "updated_at = ?");
    values.push(nextFileUrl, nextModelKey, nextModelFormat, nowISO(), id);
    await env.DB.prepare(`UPDATE experiments SET ${fields.join(", ")} WHERE id = ?`).bind(...values).run();
    if (existing.model_key && existing.model_key !== nextModelKey) {
      await releaseUnusedModelKey(env.DB, env, existing.model_key);
    }
    await audit(env.DB, request, "experiment_updated", id);
    await invalidatePublicCache(request, "/api/public/experiments");
    return jsonResponse({ ok: true, id });
  }
  if (segments[0] === "experiments" && segments[1] && request.method === "DELETE") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const id = segments[1];
    const existing = await env.DB.prepare("SELECT model_key FROM experiments WHERE id = ?").bind(id).first();
    if (!existing) return jsonResponse({ error: "Pièce introuvable" }, 404);
    await env.DB.prepare("DELETE FROM experiments WHERE id = ?").bind(id).run();
    await releaseUnusedModelKey(env.DB, env, existing.model_key);
    await audit(env.DB, request, "experiment_deleted", id);
    await invalidatePublicCache(request, "/api/public/experiments");
    return jsonResponse({ ok: true });
  }

  // --- Galerie (stockage KV, métadonnées en D1) ---
  if (route === "gallery" && request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM gallery_items ORDER BY sort_order ASC, created_at ASC").all();
    const items = results || [];
    return jsonResponse({
      items,
      storage: {
        count: items.length,
        totalBytes: items.reduce((sum, r) => sum + (r.size_bytes || 0), 0),
        maxImages: MAX_GALLERY_IMAGES,
        maxBytesPerImage: MAX_IMAGE_BYTES,
      },
    });
  }
  if (route === "gallery" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    if (!env.GALLERY_KV) return jsonResponse({ error: "Stockage d'images non configuré (namespace KV GALLERY_KV)" }, 503);
    let form;
    try {
      form = await request.formData();
    } catch {
      return jsonResponse({ error: "Formulaire multipart invalide" }, 400);
    }
    const file = form.get("file");
    if (!file || typeof file === "string") return jsonResponse({ error: "Fichier image manquant" }, 400);
    if (file.size > MAX_IMAGE_BYTES) {
      return jsonResponse({ error: "Image trop lourde après compression (2 Mo max)" }, 413);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length > MAX_IMAGE_BYTES) {
      return jsonResponse({ error: "Image trop lourde après compression (2 Mo max)" }, 413);
    }
    const sniffed = sniffImage(bytes);
    if (!sniffed) {
      return jsonResponse(
        { error: "Format refusé : seuls JPEG, PNG et WebP réels sont acceptés (vérification des octets magiques ; SVG et textes refusés)" },
        400
      );
    }
    const key = await sha256Hex(bytes);
    const existing = await env.DB.prepare("SELECT id FROM gallery_items WHERE storage_key = ?").bind(key).first();
    if (existing) return jsonResponse({ id: existing.id, duplicate: true }, 200);
    const countRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM gallery_items").first();
    if ((countRow?.n || 0) >= MAX_GALLERY_IMAGES) {
      return jsonResponse({ error: `Galerie pleine (${MAX_GALLERY_IMAGES} images max)` }, 409);
    }
    const caption = String(form.get("caption") || "").trim().slice(0, 200);
    const visibility = VISIBILITIES.includes(form.get("visibility")) ? form.get("visibility") : "public";
    const id = randomToken(16);
    await imageStorage(env).put(key, bytes, sniffed.type);
    const maxRow = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM gallery_items").first();
    await env.DB.prepare(
      "INSERT INTO gallery_items (id, storage_key, caption, visibility, sort_order, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
      .bind(id, key, caption || null, visibility, (maxRow?.m ?? -1) + 1, bytes.length, nowISO())
      .run();
    await audit(env.DB, request, "gallery_uploaded", key.slice(0, 16));
    await invalidatePublicCache(request, "/api/public/gallery");
    return jsonResponse({ id }, 201);
  }
  if (segments[0] === "gallery" && segments[1] && request.method === "PUT") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const body = await bodyJson(request);
    const caption = String(body?.caption || "").trim().slice(0, 200);
    const visibility = VISIBILITIES.includes(body?.visibility) ? body.visibility : "public";
    const sortOrder = Number.isInteger(body?.sortOrder) ? body.sortOrder : null;
    await env.DB.prepare("UPDATE gallery_items SET caption = ?, visibility = ?, sort_order = COALESCE(?, sort_order) WHERE id = ?")
      .bind(caption || null, visibility, sortOrder, segments[1])
      .run();
    await invalidatePublicCache(request, "/api/public/gallery");
    return jsonResponse({ ok: true });
  }
  if (segments[0] === "gallery" && segments[1] && request.method === "DELETE") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const row = await env.DB.prepare("SELECT storage_key FROM gallery_items WHERE id = ?").bind(segments[1]).first();
    await env.DB.prepare("UPDATE projects SET cover_image_id = NULL WHERE cover_image_id = ?").bind(segments[1]).run().catch(() => null);
    await env.DB.prepare("UPDATE accounts SET image_source = 'mono', image_id = NULL WHERE image_id = ?").bind(segments[1]).run().catch(() => null);
    await env.DB.prepare("DELETE FROM project_images WHERE image_id = ?").bind(segments[1]).run().catch(() => null);
    await invalidatePublicCache(request, "/api/public/showcase");
    await invalidatePublicCache(request, "/api/public/gallery");
    await env.DB.prepare("DELETE FROM gallery_items WHERE id = ?").bind(segments[1]).run();
    if (row?.storage_key && env.GALLERY_KV) {
      const remaining = await env.DB.prepare("SELECT COUNT(*) AS n FROM gallery_items WHERE storage_key = ?").bind(row.storage_key).first();
      if (!remaining?.n) {
        try {
          await imageStorage(env).delete(row.storage_key);
        } catch {
          // la suppression KV est un nettoyage : la ligne D1 fait foi
        }
      }
    }
    return jsonResponse({ ok: true });
  }

  // --- Sécurité ---
  if (route === "security" && request.method === "GET") {
    const credentials = await listCredentials(env.DB);
    const { results: log } = await env.DB.prepare("SELECT event, detail, created_at FROM audit_log ORDER BY id DESC LIMIT 50").all();
    const remaining = await env.DB.prepare("SELECT COUNT(*) AS n FROM recovery_codes WHERE used_at IS NULL").first();
    const sessions = await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions").first();
    return jsonResponse({
      credentials,
      recoveryCodesRemaining: remaining?.n || 0,
      sessions: sessions?.n || 0,
      auditLog: log || [],
    });
  }
  if (segments[0] === "credentials" && segments[1] && request.method === "DELETE") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    await env.DB.prepare("DELETE FROM credentials WHERE id = ?").bind(segments[1]).run();
    await audit(env.DB, request, "credential_deleted", segments[1]);
    return jsonResponse({ ok: true });
  }
  if (route === "sessions/revoke-all" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    await revokeAllSessions(env.DB);
    await audit(env.DB, request, "sessions_revoked_all");
    return jsonResponse({ ok: true }, 200, clearCookiesHeaders());
  }

  // --- Régénération du Wrapped (workflow GitHub) ---
  if (route === "wrapped/regenerate" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    if (!env.GH_DISPATCH_TOKEN) return jsonResponse({ error: "Jeton de dispatch manquant (GH_DISPATCH_TOKEN)" }, 503);
    const upstream = await fetch(
      "https://api.github.com/repos/BEGY02300/begy02300/actions/workflows/update-profile.yml/dispatches",
      {
        method: "POST",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${env.GH_DISPATCH_TOKEN}`,
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "begy02300-dashboard",
        },
        body: JSON.stringify({
          ref: "main",
          inputs: { source_repo: "dashboard", event_type: "admin-regenerate", sender: "dashboard" },
        }),
      }
    );
    if (!upstream.ok) return jsonResponse({ error: "Dispatch refusé par GitHub", status: upstream.status }, 502);
    await audit(env.DB, request, "wrapped_regenerate_requested");
    return jsonResponse({ dispatched: true }, 202);
  }

  // --- Régénération de l'image de partage (workflow de déploiement GitHub) ---
  if (route === "og/regenerate" && request.method === "POST") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    if (!env.GH_DISPATCH_TOKEN) return jsonResponse({ error: "Jeton de dispatch manquant (GH_DISPATCH_TOKEN)" }, 503);
    const upstream = await fetch(
      "https://api.github.com/repos/BEGY02300/begy02300/actions/workflows/deploy.yml/dispatches",
      {
        method: "POST",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${env.GH_DISPATCH_TOKEN}`,
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "begy02300-dashboard",
        },
        body: JSON.stringify({ ref: "main" }),
      }
    );
    if (!upstream.ok) return jsonResponse({ error: "Dispatch refusé par GitHub", status: upstream.status }, 502);
    await audit(env.DB, request, "og_regenerate_requested");
    return jsonResponse({ dispatched: true }, 202);
  }

  return notFound();
}

// Exportés pour les tests (les Pages Functions ignorent les exports superflus).
export { generateRecoveryCodes, hasForbiddenKey, validateAccount };
