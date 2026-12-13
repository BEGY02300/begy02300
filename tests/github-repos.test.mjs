import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { fetchPublicRepos } from "../functions/_lib/githubRepos.js";

const KEY = "https://begy02300.internal/cache/github-public-repos";
const originalFetch = globalThis.fetch;
const originalCaches = globalThis.caches;

afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.caches = originalCaches;
});

class MemoryCache {
  constructor() { this.map = new Map(); }
  async match(request) {
    const hit = this.map.get(request.url);
    return hit ? hit.clone() : undefined;
  }
  async put(request, response) {
    this.map.set(request.url, response.clone());
  }
}

const githubRepo = (name) => ({
  name,
  description: "Description " + name,
  html_url: "https://github.com/BEGY02300/" + name,
  homepage: "",
  language: "Python",
  topics: [],
  stargazers_count: 1,
  pushed_at: "2026-12-01T00:00:00Z",
  fork: false,
  private: false,
});

test("réutilise la liste GitHub en cache pendant la période fraîche", async () => {
  globalThis.caches = { default: new MemoryCache() };
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return Response.json([githubRepo("GitHub-Desk")]); };

  const first = await fetchPublicRepos({});
  assert.equal(first.ok, true);
  assert.equal(first.repos.length, 1);

  globalThis.fetch = async () => { calls += 1; return new Response("rate limited", { status: 403 }); };
  const second = await fetchPublicRepos({});
  assert.equal(second.ok, true);
  assert.equal(second.repos.length, 1);
  assert.equal(calls, 1, "GitHub ne doit pas être rappelé tant que le cache est frais");
});

test("ressert le cache périmé plutôt qu'une vitrine vide si GitHub refuse", async () => {
  const cache = new MemoryCache();
  globalThis.caches = { default: cache };
  globalThis.fetch = async () => Response.json([githubRepo("adb-toolkit")]);
  await fetchPublicRepos({});

  const stored = await cache.match(new Request(KEY));
  const payload = await stored.json();
  payload.at = Date.now() - 60 * 60 * 1000;
  await cache.put(new Request(KEY), Response.json(payload));

  globalThis.fetch = async () => new Response("rate limited", { status: 403 });
  const result = await fetchPublicRepos({});
  assert.equal(result.ok, true);
  assert.deepEqual(result.repos.map((r) => r.name), ["adb-toolkit"]);
});

test("sans cache ni GitHub : ok=false (le client garde son repli explicite)", async () => {
  globalThis.caches = { default: new MemoryCache() };
  globalThis.fetch = async () => new Response("rate limited", { status: 403 });
  const result = await fetchPublicRepos({});
  assert.equal(result.ok, false);
  assert.deepEqual(result.repos, []);
});

test("les surcouches du dashboard s'appliquent après le cache", async () => {
  globalThis.caches = { default: new MemoryCache() };
  globalThis.fetch = async () => Response.json([githubRepo("begy02300"), githubRepo("caché")]);
  const overrides = new Map([
    ["begy02300", { pinned: 1, hidden: 0, sort_order: 3 }],
    ["caché", { pinned: 0, hidden: 1, sort_order: null }],
  ]);
  const result = await fetchPublicRepos({}, overrides);
  assert.deepEqual(result.repos.map((r) => r.name), ["begy02300"]);
  assert.equal(result.repos[0].pinned, true);
  assert.equal(result.repos[0].sortOrder, 3);
});
