// Sessions, CSRF et limitation des tentatives pour le dashboard privé.
// Le jeton de session n'existe qu'en cookie (HttpOnly) ; seule son empreinte
// SHA-256 est stockée en base, idem pour le jeton CSRF.

import {
  b64urlEncode,
  hashIp,
  inHours,
  inMinutes,
  nowISO,
  parseCookies,
  randomToken,
  sha256Hex,
  timingSafeEqualText,
} from "./util.js";

export const SESSION_COOKIE = "begy_admin";
export const SESSION_COOKIE_ATTRS = "HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=43200";

export async function createSession(db, { userAgent = "" } = {}) {
  const token = randomToken(32);
  const csrfToken = randomToken(32);
  const id = randomToken(16);
  const createdAt = nowISO();
  const expiresAt = inHours(12);
  await db
    .prepare(
      "INSERT INTO sessions (id, token_hash, csrf_hash, created_at, expires_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(id, await sha256Hex(token), await sha256Hex(csrfToken), createdAt, expiresAt, createdAt, userAgent.slice(0, 200))
    .run();
  return {
    token,
    csrfToken,
    expiresAt,
    cookie: `${SESSION_COOKIE}=${token}; ${SESSION_COOKIE_ATTRS}`,
    // Cookie CSRF lisible par le JS de la page admin (double-submit) : sans
    // HttpOnly volontairement, il survit aux rechargements de la page.
    csrfCookie: `begy_csrf=${csrfToken}; Secure; SameSite=Strict; Path=/; Max-Age=43200`,
  };
}

export async function getSession(db, request) {
  const token = parseCookies(request)[SESSION_COOKIE];
  if (!token) return null;
  const row = await db
    .prepare("SELECT * FROM sessions WHERE token_hash = ?")
    .bind(await sha256Hex(token))
    .first();
  if (!row) return null;
  if (row.expires_at <= nowISO()) {
    await db.prepare("DELETE FROM sessions WHERE id = ?").bind(row.id).run();
    return null;
  }
  await db.prepare("UPDATE sessions SET last_seen_at = ? WHERE id = ?").bind(nowISO(), row.id).run();
  return { ...row, token };
}

export async function destroySession(db, request) {
  const token = parseCookies(request)[SESSION_COOKIE];
  if (!token) return;
  await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256Hex(token)).run();
}

export async function revokeAllSessions(db) {
  await db.prepare("DELETE FROM sessions").run();
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`;
}

export function clearCsrfCookie() {
  return "begy_csrf=; Secure; SameSite=Strict; Path=/; Max-Age=0";
}

// Deux en-têtes Set-Cookie distincts : les fusionner par une virgule casse
// le stockage du second cookie par les navigateurs.
export function sessionCookies(session) {
  const h = new Headers();
  h.append("Set-Cookie", session.cookie);
  h.append("Set-Cookie", session.csrfCookie);
  return h;
}

export function clearCookiesHeaders() {
  const h = new Headers();
  h.append("Set-Cookie", clearSessionCookie());
  h.append("Set-Cookie", clearCsrfCookie());
  return h;
}

// CSRF : en-tête personnalisé obligatoire + origine même site si présente.
export async function enforceCsrf(request, session) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return true;
  const origin = request.headers.get("Origin");
  let originOk = true;
  if (origin) {
    try {
      originOk = new URL(origin).host === new URL(request.url).host;
    } catch {
      originOk = false;
    }
  }
  const provided = request.headers.get("x-csrf-token") || "";
  const cookieToken = parseCookies(request)["begy_csrf"] || "";
  const cookieOk = Boolean(provided && cookieToken) && (await timingSafeEqualText(provided, cookieToken));
  const hashOk =
    Boolean(provided && session?.csrf_hash) &&
    (await timingSafeEqualText(await sha256Hex(provided), session.csrf_hash));
  if (!originOk || !provided || !cookieOk) return false;
  return hashOk;
}

// --- Limitation des tentatives (par clé hachée, ex. IP) ---

export async function attemptKey(request, scope) {
  return `${scope}:${await hashIp(request)}`;
}

export async function isLocked(db, key) {
  const row = await db.prepare("SELECT locked_until FROM login_attempts WHERE key = ?").bind(key).first();
  return Boolean(row?.locked_until && row.locked_until > nowISO());
}

export async function recordFailure(db, key, { maxFailures = 5, lockMinutes = 15 } = {}) {
  const row = await db
    .prepare("SELECT failures FROM login_attempts WHERE key = ?")
    .bind(key)
    .first();
  const failures = (row?.failures || 0) + 1;
  const lockedUntil = failures >= maxFailures ? inMinutes(lockMinutes) : null;
  await db
    .prepare(
      `INSERT INTO login_attempts (key, failures, locked_until, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET failures = excluded.failures, locked_until = excluded.locked_until, updated_at = excluded.updated_at`
    )
    .bind(key, lockedUntil ? 0 : failures, lockedUntil, nowISO())
    .run();
  return { failures, locked: Boolean(lockedUntil) };
}

export async function recordSuccess(db, key) {
  await db.prepare("DELETE FROM login_attempts WHERE key = ?").bind(key).run();
}

export async function audit(db, request, event, detail = "") {
  try {
    await db
      .prepare("INSERT INTO audit_log (event, detail, ip_hash, created_at) VALUES (?, ?, ?, ?)")
      .bind(event, String(detail).slice(0, 300), await hashIp(request), nowISO())
      .run();
  } catch {
    // le journal ne doit jamais faire échouer une action légitime
  }
}

export { b64urlEncode };
