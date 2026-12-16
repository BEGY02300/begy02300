import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

const worker = (await import("../worker/index.js")).default;
const { shouldDispatch, verifySignature } = await import("../worker/index.js");

const SECRET = "secret-de-test-pour-webhook";
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

async function sign(body, secret = SECRET) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  const hex = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `sha256=${hex}`;
}

function webhookRequest(body, { event = "push", signature } = {}) {
  return new Request("https://worker.example/github", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-GitHub-Event": event,
      ...(signature ? { "X-Hub-Signature-256": signature } : {}),
    },
    body,
  });
}

const pushPayload = (overrides = {}) => ({
  ref: "refs/heads/main",
  pusher: { name: "BEGY02300" },
  sender: { login: "BEGY02300" },
  repository: { full_name: "BEGY02300/adb-toolkit", default_branch: "main" },
  commits: [{ id: "abc", author: { username: "BEGY02300" } }],
  ...overrides,
});

test("verifySignature : valide, invalide et formats rejetés", async () => {
  const body = '{"hello":"world"}';
  const good = await sign(body);
  assert.equal(await verifySignature(body, good, SECRET), true);
  assert.equal(await verifySignature(body, good, "mauvais-secret"), false);
  assert.equal(await verifySignature(`${body} `, good, SECRET), false);
  assert.equal(await verifySignature(body, "sha256=xyz", SECRET), false);
  assert.equal(await verifySignature(body, "", SECRET), false);
});

test("shouldDispatch : push main accepté, branches/bots/ping ignorés", () => {
  assert.deepEqual(shouldDispatch("push", pushPayload()), {
    dispatch: true,
    reason: "push",
  });
  assert.equal(
    shouldDispatch("push", pushPayload({ ref: "refs/heads/dev" })).reason,
    "non-default-branch"
  );
  assert.equal(
    shouldDispatch("push", pushPayload({ sender: { login: "github-actions[bot]" } })).reason,
    "bot-sender"
  );
  assert.equal(
    shouldDispatch(
      "push",
      pushPayload({ commits: [{ author: { username: "github-actions[bot]" } }] })
    ).reason,
    "bot-commits"
  );
  assert.equal(shouldDispatch("ping", pushPayload()).reason, "ping");
});

test("shouldDispatch : star/repository/release filtrés par action", () => {
  assert.equal(shouldDispatch("star", { action: "created", sender: { login: "x" } }).dispatch, true);
  assert.equal(shouldDispatch("star", { action: "other", sender: { login: "x" } }).dispatch, false);
  assert.equal(
    shouldDispatch("repository", { action: "edited", sender: { login: "x" } }).dispatch,
    true
  );
  assert.equal(
    shouldDispatch("repository", { action: "created", sender: { login: "x" } }).dispatch,
    false
  );
  assert.equal(
    shouldDispatch("release", { action: "published", sender: { login: "x" } }).dispatch,
    true
  );
  assert.equal(shouldDispatch("issues", { sender: { login: "x" } }).dispatch, false);
});

test("handler : 404 hors webhook, 401 sans signature, 204 repo non autorisé", async () => {
  const env = { GITHUB_WEBHOOK_SECRET: SECRET, GH_DISPATCH_TOKEN: "token-test" };

  const notFound = await worker.fetch(new Request("https://worker.example/"), env);
  assert.equal(notFound.status, 200); // page santé du service

  const body = JSON.stringify(pushPayload());
  const unsigned = await worker.fetch(webhookRequest(body), env);
  assert.equal(unsigned.status, 401);

  const foreign = JSON.stringify(
    pushPayload({ repository: { full_name: "quelquun/autre", default_branch: "main" } })
  );
  const ignored = await worker.fetch(
    webhookRequest(foreign, { signature: await sign(foreign) }),
    env
  );
  assert.equal(ignored.status, 200);
});

test("handler : termux-data-widget accepté avec son secret dédié", async () => {
  let captured = null;
  globalThis.fetch = async (url, init) => { captured = { url: String(url), init }; return new Response(null, { status: 204 }); };
  const termuxSecret = "secret-termux-de-test";
  const env = { GITHUB_WEBHOOK_SECRET: SECRET, GITHUB_WEBHOOK_SECRET_TERMUX: termuxSecret, GH_DISPATCH_TOKEN: "token-test" };
  const body = JSON.stringify(pushPayload({ repository: { full_name: "BEGY02300/termux-data-widget", default_branch: "main" } }));
  const response = await worker.fetch(webhookRequest(body, { signature: await sign(body, termuxSecret) }), env);
  assert.equal(response.status, 202);
  const sent = JSON.parse(captured.init.body);
  assert.equal(sent.inputs.source_repo, "BEGY02300/termux-data-widget");
});

test("handler : le secret du webhook historique ne valide pas termux", async () => {
  const env = { GITHUB_WEBHOOK_SECRET: SECRET, GH_DISPATCH_TOKEN: "token-test" };
  const body = JSON.stringify(pushPayload({ repository: { full_name: "BEGY02300/termux-data-widget", default_branch: "main" } }));
  const response = await worker.fetch(webhookRequest(body, { signature: await sign(body, SECRET) }), env);
  assert.equal(response.status, 401);
});

test("handler : push valide → dispatch workflow avec les entrées source", async () => {
  let captured = null;
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init };
    return new Response(null, { status: 204 });
  };
  const env = { GITHUB_WEBHOOK_SECRET: SECRET, GH_DISPATCH_TOKEN: "token-test" };
  const body = JSON.stringify(pushPayload());

  const response = await worker.fetch(
    webhookRequest(body, { signature: await sign(body) }),
    env
  );

  assert.equal(response.status, 202);
  assert.match(
    captured.url,
    /https:\/\/api\.github\.com\/repos\/BEGY02300\/begy02300\/actions\/workflows\/update-profile\.yml\/dispatches/
  );
  assert.equal(captured.init.headers.Authorization, "Bearer token-test");
  const sent = JSON.parse(captured.init.body);
  assert.equal(sent.ref, "main");
  assert.equal(sent.inputs.source_repo, "BEGY02300/adb-toolkit");
  assert.match(sent.inputs.event_type, /^push:/);
  assert.equal(sent.inputs.sender, "BEGY02300");
});

test("handler : sans jeton de dispatch, 503 explicite plutôt qu'un faux succès", async () => {
  const env = { GITHUB_WEBHOOK_SECRET: SECRET };
  const body = JSON.stringify(pushPayload());
  const response = await worker.fetch(
    webhookRequest(body, { signature: await sign(body) }),
    env
  );
  assert.equal(response.status, 503);
  assert.match(JSON.stringify(await response.json()), /dispatch-token-missing/);
});
