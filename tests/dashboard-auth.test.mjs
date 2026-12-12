import assert from "node:assert/strict";
import test from "node:test";

import {
  createSession,
  enforceCsrf,
  getSession,
  isLocked,
  recordFailure,
  recordSuccess,
} from "../functions/_lib/auth.js";
import { b64urlDecode, b64urlEncode, sha256Hex, timingSafeEqualText } from "../functions/_lib/util.js";
import {
  generateRecoveryCodes,
  hasForbiddenKey,
  validateAccount,
} from "../functions/api/admin/[[path]].js";

// --- Fausse D1 en mémoire, branchée sur les SQL réellement utilisés ---
function fakeDb() {
  const sessions = new Map();
  const attempts = new Map();
  const audit = [];
  return {
    _sessions: sessions,
    _attempts: attempts,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async first() {
              if (sql.includes("FROM sessions WHERE token_hash")) {
                return sessions.get(args[0]) || null;
              }
              if (sql.includes("FROM login_attempts")) {
                const row = attempts.get(args[0]);
                return row ? { failures: row.failures, locked_until: row.locked_until } : null;
              }
              return null;
            },
            async all() {
              return { results: [] };
            },
            async run() {
              if (sql.startsWith("INSERT INTO sessions")) {
                const [id, tokenHash, csrfHash, createdAt, expiresAt, lastSeen, ua] = args;
                sessions.set(tokenHash, {
                  id,
                  token_hash: tokenHash,
                  csrf_hash: csrfHash,
                  created_at: createdAt,
                  expires_at: expiresAt,
                  last_seen_at: lastSeen,
                  user_agent: ua,
                });
              } else if (sql.startsWith("UPDATE sessions SET last_seen_at")) {
                for (const row of sessions.values()) if (row.id === args[1]) row.last_seen_at = args[0];
              } else if (sql.startsWith("DELETE FROM sessions WHERE id")) {
                for (const [k, v] of sessions) if (v.id === args[0]) sessions.delete(k);
              } else if (sql.startsWith("DELETE FROM sessions WHERE token_hash")) {
                sessions.delete(args[0]);
              } else if (sql.includes("INSERT INTO login_attempts")) {
                const [key, failures, lockedUntil, updated] = args;
                attempts.set(key, { failures, locked_until: lockedUntil, updated_at: updated });
              } else if (sql.startsWith("DELETE FROM login_attempts")) {
                attempts.delete(args[0]);
              } else if (sql.startsWith("INSERT INTO audit_log")) {
                audit.push(args);
              }
              return { success: true };
            },
          };
        },
      };
    },
    async batch(statements) {
      for (const s of statements) await s.run();
      return [];
    },
  };
}

function requestWithCookie(cookieHeader, { method = "GET", origin = "https://site.example", csrf } = {}) {
  return new Request("https://site.example/api/admin/accounts", {
    method,
    headers: {
      Cookie: cookieHeader,
      ...(origin ? { Origin: origin } : {}),
      ...(csrf ? { "x-csrf-token": csrf } : {}),
    },
  });
}

test("b64url : aller-retour et vecteur SHA-256 connu", async () => {
  assert.equal(b64urlEncode(new Uint8Array([251, 255, 190])), "-_--");
  assert.deepEqual([...b64urlDecode("-_--")], [251, 255, 190]);
  assert.equal(
    await sha256Hex("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
  );
  assert.equal(await timingSafeEqualText("jeton-a", "jeton-a"), true);
  assert.equal(await timingSafeEqualText("jeton-a", "jeton-b"), false);
});

test("session : création, lecture avec le cookie, rejet d'un cookie falsifié ou expiré", async () => {
  const db = fakeDb();
  const session = await createSession(db, { userAgent: "test-agent" });
  const cookieHeader = `${session.cookie.split(";")[0]}; ${session.csrfCookie.split(";")[0]}`;

  const found = await getSession(db, requestWithCookie(cookieHeader));
  assert.ok(found, "la session valide doit être retrouvée");
  assert.equal(found.user_agent, "test-agent");

  const forged = await getSession(db, requestWithCookie("begy_admin=jeton-fabrique; begy_csrf=x"));
  assert.equal(forged, null);

  for (const row of db._sessions.values()) row.expires_at = "2000-01-01T00:00:00.000Z";
  const expired = await getSession(db, requestWithCookie(cookieHeader));
  assert.equal(expired, null);
  assert.equal(db._sessions.size, 0, "la session expirée doit être supprimée");
});

test("CSRF : en-tête + cookie + origine valides acceptés, tout écart refusé", async () => {
  const db = fakeDb();
  const session = await createSession(db, {});
  const cookieHeader = `${session.cookie.split(";")[0]}; ${session.csrfCookie.split(";")[0]}`;
  const stored = [...db._sessions.values()][0];

  const ok = await enforceCsrf(
    requestWithCookie(cookieHeader, { method: "POST", csrf: session.csrfToken }),
    stored
  );
  assert.equal(ok, true);

  const badOrigin = await enforceCsrf(
    requestWithCookie(cookieHeader, { method: "POST", csrf: session.csrfToken, origin: "https://evil.example" }),
    stored
  );
  assert.equal(badOrigin, false);

  const noHeader = await enforceCsrf(requestWithCookie(cookieHeader, { method: "POST" }), stored);
  assert.equal(noHeader, false);

  const wrongToken = await enforceCsrf(
    requestWithCookie(cookieHeader, { method: "POST", csrf: "mauvais-jeton-csrf-123456" }),
    stored
  );
  assert.equal(wrongToken, false);

  const noCookie = await enforceCsrf(
    requestWithCookie(session.cookie.split(";")[0], { method: "POST", csrf: session.csrfToken }),
    stored
  );
  assert.equal(noCookie, false, "sans le cookie CSRF assorti, refus (double-submit)");

  const getReq = await enforceCsrf(requestWithCookie(cookieHeader, { method: "GET" }), stored);
  assert.equal(getReq, true, "les lectures ne sont pas soumises au CSRF");
});

test("verrouillage : 5 échecs bloquent, un succès débloque", async () => {
  const db = fakeDb();
  const key = "login:ip-de-test";
  for (let i = 0; i < 4; i++) {
    const res = await recordFailure(db, key, { maxFailures: 5, lockMinutes: 15 });
    assert.equal(res.locked, false);
  }
  const fifth = await recordFailure(db, key, { maxFailures: 5, lockMinutes: 15 });
  assert.equal(fifth.locked, true);
  assert.equal(await isLocked(db, key), true);
  await recordSuccess(db, key);
  assert.equal(await isLocked(db, key), false);
});

test("validation des comptes : refus des mots de passe, URL et catégories contrôlées", () => {
  assert.equal(hasForbiddenKey({ password: "x" }), true);
  assert.equal(hasForbiddenKey({ motdepasse: "x" }), true);
  assert.equal(hasForbiddenKey({ platform: "Steam" }), false);

  const ok = validateAccount({
    platform: "Steam",
    username: "BEGY02300",
    url: "https://steamcommunity.com/profiles/1/",
    category: "jeux",
    visibility: "public",
    notes: "compte principal",
    hue: 195,
  });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.clean.platform, "Steam");

  const bad = validateAccount({ platform: "X", username: "y", url: "javascript:alert(1)", category: "Slug Pas Valide", visibility: "bientot" });
  assert.ok(bad.errors.length >= 3);

  const partial = validateAccount({ visibility: "private" }, { partial: true });
  assert.deepEqual(partial.errors, []);
  assert.equal(partial.clean.visibility, "private");
});

test("codes de secours : 8 codes au format XXXX-XXXX-XXXX, caractères non ambigus", () => {
  const codes = generateRecoveryCodes();
  assert.equal(codes.length, 8);
  for (const code of codes) assert.match(code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  assert.equal(new Set(codes).size, 8);
});
