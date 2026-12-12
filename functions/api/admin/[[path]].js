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
  detectPlatformFromUrl,
  normalizeHttpsUrl,
  parsePastedUrls,
} from "../../_lib/accounts.js";
import { MAX_GALLERY_IMAGES, MAX_IMAGE_BYTES, sniffImage } from "../../_lib/gallery.js";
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
    if (!CATEGORIES.includes(body.category)) errors.push("category doit être : " + CATEGORIES.join(", "));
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

async function nextSortOrder(db) {
  const maxRow = await db.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM accounts").first();
  return (maxRow?.m ?? -1) + 1;
}

async function insertAccount(db, clean, sortOrder) {
  const id = randomToken(16);
  const now = nowISO();
  await db.prepare(
    "INSERT INTO accounts (id, platform, username, url, category, visibility, notes, hue, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(id, clean.platform, clean.username, clean.url, clean.category, clean.visibility, clean.notes ?? null, clean.hue ?? null, sortOrder, now, now)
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
      if (!String(candidate.platform || "").trim() || !String(candidate.username || "").trim() || !CATEGORIES.includes(candidate.category)) {
        const detected = detectPlatformFromUrl(String(candidate.url || ""));
        if (!String(candidate.platform || "").trim()) candidate.platform = detected.platform;
        if (!String(candidate.username || "").trim()) candidate.username = detected.username;
        if (!CATEGORIES.includes(candidate.category)) candidate.category = detected.category;
      }
      const { clean, errors: errs } = validateAccount(candidate);
      if (errs.length) {
        errors.push({ index, error: errs.join(" · ") });
        continue;
      }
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
    const fields = Object.keys(clean);
    if (!fields.length) return jsonResponse({ error: "Rien à modifier" }, 400);
    const sets = fields.map((f) => `${f} = ?`).join(", ");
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
    await env.GALLERY_KV.put(key, bytes, { metadata: { contentType: sniffed.type } });
    const maxRow = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM gallery_items").first();
    await env.DB.prepare(
      "INSERT INTO gallery_items (id, storage_key, caption, visibility, sort_order, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
      .bind(id, key, caption || null, visibility, (maxRow?.m ?? -1) + 1, bytes.length, nowISO())
      .run();
    await audit(env.DB, request, "gallery_uploaded", key.slice(0, 16));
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
    return jsonResponse({ ok: true });
  }
  if (segments[0] === "gallery" && segments[1] && request.method === "DELETE") {
    if (!(await requireCsrf(context, session))) return jsonResponse({ error: "CSRF refusé" }, 403);
    const row = await env.DB.prepare("SELECT storage_key FROM gallery_items WHERE id = ?").bind(segments[1]).first();
    await env.DB.prepare("DELETE FROM gallery_items WHERE id = ?").bind(segments[1]).run();
    if (row?.storage_key && env.GALLERY_KV) {
      const remaining = await env.DB.prepare("SELECT COUNT(*) AS n FROM gallery_items WHERE storage_key = ?").bind(row.storage_key).first();
      if (!remaining?.n) {
        try {
          await env.GALLERY_KV.delete(row.storage_key);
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

  return notFound();
}

// Exportés pour les tests (les Pages Functions ignorent les exports superflus).
export { generateRecoveryCodes, hasForbiddenKey, validateAccount };
