import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test, { afterEach } from "node:test";

const source = await readFile(
  new URL("../functions/api/github.js", import.meta.url),
  "utf8"
);
const { onRequest } = await import(
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`
);
const originalFetch = globalThis.fetch;
const originalCaches = globalThis.caches;

afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.caches = originalCaches;
});

function request(path = "/api/github", options = {}) {
  return new Request(`https://portfolio.example${path}`, {
    headers: { Origin: "https://portfolio.example" },
    ...options
  });
}

function context(req, env = {}) {
  return { request: req, env };
}

test("normalise les dépôts publics et écarte forks et dépôts privés", async () => {
  globalThis.caches = {
    default: {
      match: async () => null,
      put: async () => {}
    }
  };
  globalThis.fetch = async (input) => {
    const url = new URL(input);
    assert.equal(url.origin, "https://api.github.com");
    assert.equal(url.pathname, "/users/BEGY02300/repos");
    return Response.json([
      {
        name: "GitHub-Desk",
        description: "App de bureau",
        html_url: "https://github.com/BEGY02300/GitHub-Desk",
        homepage: "https://begy02300-8dv.pages.dev",
        language: "Python",
        stargazers_count: 1,
        pushed_at: "2026-10-31T21:59:37Z",
        fork: false,
        private: false
      },
      {
        name: "fork-cache",
        html_url: "https://github.com/BEGY02300/fork-cache",
        fork: true,
        private: false
      },
      {
        name: "prive",
        html_url: "https://github.com/BEGY02300/prive",
        fork: false,
        private: true
      }
    ]);
  };

  const response = await onRequest(context(request()));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "public, max-age=3600");
  assert.equal(body.data.username, "BEGY02300");
  assert.equal(body.data.repositories.length, 1);
  assert.equal(body.data.repositories[0].name, "GitHub-Desk");
  assert.equal(body.data.repositories[0].languageColor, "#3776ab");
  assert.equal(body.data.repositories[0].stars, 1);
});

test("renvoie 501 si le nom GitHub configuré est invalide, sans appeler GitHub", async () => {
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    throw new Error("Unexpected request");
  };

  const response = await onRequest(
    context(request(), { GITHUB_USERNAME: "nom invalide !" })
  );

  assert.equal(response.status, 501);
  assert.equal(fetchCalled, false);
});

test("renvoie 502 si GitHub refuse la requête, et 405 hors GET", async () => {
  globalThis.fetch = async () => new Response("rate limited", { status: 403 });

  const refused = await onRequest(context(request()));
  assert.equal(refused.status, 502);
  assert.deepEqual(await refused.json(), {
    error: "GitHub est indisponible pour le moment."
  });

  const wrongMethod = await onRequest(context(request("/api/github", { method: "POST" })));
  assert.equal(wrongMethod.status, 405);
});

test("sert la réponse en cache sans rappeler GitHub", async () => {
  let fetchCalled = false;
  globalThis.caches = {
    default: {
      match: async () =>
        Response.json({ data: { username: "BEGY02300", repositories: [] } }),
      put: async () => {}
    }
  };
  globalThis.fetch = async () => {
    fetchCalled = true;
    throw new Error("Cache was not used");
  };

  const response = await onRequest(context(request()));

  assert.equal(response.status, 200);
  assert.equal(fetchCalled, false);
  assert.equal(
    response.headers.get("Access-Control-Allow-Origin"),
    "https://portfolio.example"
  );
});
