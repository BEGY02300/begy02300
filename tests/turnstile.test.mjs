import test from "node:test";
import assert from "node:assert/strict";
import { verifierTurnstile } from "../functions/_lib/turnstile.js";

const requete = (entetes = {}) => new Request("https://exemple.fr/api/admin/auth/login/options", {
  method: "POST",
  headers: entetes,
});

test("Turnstile : ignoré sans clé secrète (développement local)", async () => {
  const resultat = await verifierTurnstile(requete(), {});
  assert.deepEqual(resultat, { ok: true, skipped: true });
});

test("Turnstile : jeton manquant refusé quand la clé est configurée", async () => {
  const resultat = await verifierTurnstile(requete(), { TURNSTILE_SECRET_KEY: "secret" });
  assert.equal(resultat.ok, false);
  assert.match(resultat.error, /anti-bot/);
});

test("Turnstile : jeton vérifié auprès de Cloudflare (secret et réponse envoyés)", async () => {
  const original = globalThis.fetch;
  let corps = null;
  globalThis.fetch = async (url, options) => {
    assert.match(String(url), /siteverify/);
    corps = options.body;
    return new Response(JSON.stringify({ success: true, action: "admin" }), { status: 200 });
  };
  try {
    const resultat = await verifierTurnstile(requete({ "x-turnstile-token": "jeton-de-test" }), { TURNSTILE_SECRET_KEY: "secret" }, "admin");
    assert.equal(resultat.ok, true);
    assert.equal(corps.get("secret"), "secret");
    assert.equal(corps.get("response"), "jeton-de-test");
  } finally {
    globalThis.fetch = original;
  }
});

test("Turnstile : refus de Cloudflare propagé", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ success: false }), { status: 200 });
  try {
    const resultat = await verifierTurnstile(requete({ "x-turnstile-token": "jeton" }), { TURNSTILE_SECRET_KEY: "secret" });
    assert.equal(resultat.ok, false);
  } finally {
    globalThis.fetch = original;
  }
});

test("Turnstile : action inattendue refusée", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ success: true, action: "autre" }), { status: 200 });
  try {
    const resultat = await verifierTurnstile(requete({ "x-turnstile-token": "jeton" }), { TURNSTILE_SECRET_KEY: "secret" }, "admin");
    assert.equal(resultat.ok, false);
  } finally {
    globalThis.fetch = original;
  }
});

test("Turnstile : panne réseau refusée proprement", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("réseau"); };
  try {
    const resultat = await verifierTurnstile(requete({ "x-turnstile-token": "jeton" }), { TURNSTILE_SECRET_KEY: "secret" });
    assert.equal(resultat.ok, false);
  } finally {
    globalThis.fetch = original;
  }
});
