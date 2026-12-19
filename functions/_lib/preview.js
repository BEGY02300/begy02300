// Aperçu avant publication : un jeton court, stocké haché dans `settings`,
// autorise les endpoints publics à inclure les éléments masqués (brouillons).
// Le jeton n'est jamais écrit en base en clair et expire au bout d'une heure.
import { nowISO, randomToken, sha256Hex, timingSafeEqualText } from "./util.js";

const HASH_KEY = "preview_token_hash";
const EXPIRES_KEY = "preview_token_expires";
export const PREVIEW_TTL_MINUTES = 60;
const TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;

export function previewTokenFromRequest(request) {
  try {
    const token = new URL(request.url).searchParams.get("preview") || "";
    return TOKEN_RE.test(token) ? token : "";
  } catch {
    return "";
  }
}

export async function createPreviewToken(db, { now = Date.now() } = {}) {
  const token = randomToken(24);
  const expiresAt = new Date(now + PREVIEW_TTL_MINUTES * 60 * 1000).toISOString();
  const upsert = "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value";
  await db.batch([
    db.prepare(upsert).bind(HASH_KEY, await sha256Hex(token)),
    db.prepare(upsert).bind(EXPIRES_KEY, expiresAt),
  ]);
  return { token, expiresAt, url: "/?preview=" + encodeURIComponent(token) };
}

export async function isValidPreview(db, request) {
  const token = previewTokenFromRequest(request);
  if (!token || !db) return false;
  try {
    const { results } = await db
      .prepare("SELECT key, value FROM settings WHERE key IN (?, ?)")
      .bind(HASH_KEY, EXPIRES_KEY)
      .all();
    const map = {};
    for (const row of results || []) if (row && row.key) map[row.key] = row.value;
    if (!map[HASH_KEY] || !map[EXPIRES_KEY]) return false;
    if (String(map[EXPIRES_KEY]) <= nowISO()) return false;
    return timingSafeEqualText(await sha256Hex(token), String(map[HASH_KEY]));
  } catch {
    return false;
  }
}

// Réponses d'aperçu : jamais mises en cache ni indexées.
export function previewHeaders(extra = {}) {
  return {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    Vary: "Cookie",
    ...extra,
  };
}
