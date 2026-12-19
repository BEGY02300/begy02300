import assert from "node:assert/strict";
import test from "node:test";
import {
  PREVIEW_TTL_MINUTES,
  createPreviewToken,
  isValidPreview,
  previewHeaders,
  previewTokenFromRequest,
} from "../functions/_lib/preview.js";
import { sha256Hex } from "../functions/_lib/util.js";

function settingsDb(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    prepare(sql) {
      const stmt = {
        args: [],
        bind(...args) {
          stmt.args = args;
          return stmt;
        },
        async all() {
          const rows = stmt.args
            .filter((key) => map.has(key))
            .map((key) => ({ key, value: map.get(key) }));
          return { results: rows };
        },
        async run() {
          if (/ON CONFLICT\(key\) DO UPDATE/.test(sql) && stmt.args.length >= 2) {
            map.set(stmt.args[0], stmt.args[1]);
          }
          return { success: true };
        },
      };
      return stmt;
    },
    async batch(statements) {
      for (const stmt of statements) await stmt.run();
    },
  };
}

test("jeton d'aperçu : créé, haché en base, valide une heure", async () => {
  const db = settingsDb();
  const now = Date.parse("2026-12-19T10:00:00.000Z");
  const created = await createPreviewToken(db, { now });

  assert.match(created.token, /^[A-Za-z0-9_-]{32}$/);
  assert.equal(created.url, "/?preview=" + encodeURIComponent(created.token));
  assert.equal(created.expiresAt, new Date(now + PREVIEW_TTL_MINUTES * 60 * 1000).toISOString());
  // Le jeton n'est jamais stocké en clair.
  assert.equal([...db.map.values()].includes(created.token), false);
  assert.equal(db.map.get("preview_token_hash"), await sha256Hex(created.token));

  const validRequest = new Request("https://site.example/api/public/skills?preview=" + created.token);
  assert.equal(await isValidPreview(db, validRequest), true);
});

test("jeton d'aperçu : absent, faux, mal formé ou expiré est refusé", async () => {
  const db = settingsDb();
  const created = await createPreviewToken(db);

  assert.equal(await isValidPreview(db, new Request("https://site.example/api/public/skills")), false);
  assert.equal(await isValidPreview(db, new Request("https://site.example/api/public/skills?preview=faux")), false);
  const wrong = "A".repeat(32);
  assert.equal(
    await isValidPreview(db, new Request("https://site.example/api/public/skills?preview=" + wrong)),
    false
  );
  assert.equal(previewTokenFromRequest(new Request("https://site.example/?preview=petit")), "");
  assert.equal(previewTokenFromRequest(new Request("https://site.example/?preview=" + created.token)), created.token);
  assert.equal(await isValidPreview(null, new Request("https://site.example/?preview=" + created.token)), false);

  // Expiration dans le passé : même le bon jeton ne passe plus.
  db.map.set("preview_token_expires", "2000-01-01T00:00:00.000Z");
  assert.equal(
    await isValidPreview(db, new Request("https://site.example/api/public/skills?preview=" + created.token)),
    false
  );
});

test("en-têtes d'aperçu : jamais mis en cache ni indexés", () => {
  assert.deepEqual(previewHeaders(), {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    Vary: "Cookie",
  });
  assert.equal(previewHeaders({ "X-Test": "1" })["X-Test"], "1");
});
