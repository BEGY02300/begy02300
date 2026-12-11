const CACHE_TTL_SECONDS = 3600;
const DEFAULT_USERNAME = "BEGY02300";
// Couleurs d'affichage des langages les plus présents dans les dépôts (repli : gris).
const LANGUAGE_COLORS = {
  HTML: "#e34f26",
  CSS: "#1572b6",
  JavaScript: "#f7df1e",
  Python: "#3776ab",
  TypeScript: "#3178c6"
};

function corsHeaders(request) {
  const headers = {
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
  const origin = request.headers.get("Origin");
  const siteOrigin = new URL(request.url).origin;
  if (origin === siteOrigin) {
    headers["Access-Control-Allow-Origin"] = siteOrigin;
  }
  return headers;
}

function jsonResponse(request, status, body, cacheControl = "no-store") {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(request),
      "Cache-Control": cacheControl,
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}

function normalizeRepos(payload) {
  if (!Array.isArray(payload)) {
    throw new Error("GitHub did not return a repository list.");
  }
  return payload
    .filter((repo) => repo && !repo.fork && !repo.private && repo.name && repo.html_url)
    .map((repo) => ({
      name: repo.name,
      description: repo.description || "",
      url: repo.html_url,
      homepageUrl: repo.homepage || "",
      language: repo.language || "",
      languageColor: LANGUAGE_COLORS[repo.language] || "#8b949e",
      stars: Number.isInteger(repo.stargazers_count) ? repo.stargazers_count : 0,
      pushedAt: repo.pushed_at || ""
    }));
}

export async function onRequest(context) {
  const { request, env } = context;
  const headers = corsHeaders(request);

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: headers["Access-Control-Allow-Origin"] ? 204 : 403,
      headers
    });
  }
  if (
    request.headers.get("Origin") &&
    request.headers.get("Origin") !== new URL(request.url).origin
  ) {
    return jsonResponse(request, 403, { error: "Origine non autorisée." });
  }
  if (request.method !== "GET") {
    return jsonResponse(request, 405, { error: "Méthode non autorisée." });
  }

  const username = env.GITHUB_USERNAME || DEFAULT_USERNAME;
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(username)) {
    return jsonResponse(request, 501, {
      error: "Le nom d’utilisateur GitHub configuré est invalide."
    });
  }

  const cache = typeof caches === "undefined" ? null : caches.default;
  const cacheKey = new Request(new URL("/api/github", request.url), {
    method: "GET"
  });

  if (cache) {
    try {
      const cachedResponse = await cache.match(cacheKey);
      if (cachedResponse) {
        return new Response(cachedResponse.body, {
          status: cachedResponse.status,
          headers: {
            ...Object.fromEntries(cachedResponse.headers),
            ...headers
          }
        });
      }
    } catch {
      console.warn("GitHub cache read failed.");
    }
  }

  try {
    const upstream = await fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=pushed`,
      {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "begy02300-cloudflare-pages"
        },
        signal: AbortSignal.timeout(8000)
      }
    );
    if (!upstream.ok) {
      throw new Error(`GitHub API returned ${upstream.status}.`);
    }

    const data = { username, repositories: normalizeRepos(await upstream.json()) };
    const response = jsonResponse(
      request,
      200,
      { data },
      `public, max-age=${CACHE_TTL_SECONDS}`
    );
    if (cache) {
      try {
        await cache.put(cacheKey, response.clone());
      } catch {
        console.warn("GitHub cache write failed.");
      }
    }
    return response;
  } catch {
    return jsonResponse(request, 502, {
      error: "GitHub est indisponible pour le moment."
    });
  }
}
