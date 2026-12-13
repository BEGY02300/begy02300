// Dépôts publics GitHub de BEGY02300 (utilisé par /api/public/projects et la vitrine).
// Le jeton serveur optionnel n'est jamais exposé au client.
//
// Fiabilité : l'API GitHub non authentifiée est limitée à 60 requêtes/heure par
// IP, et les IP de sortie Cloudflare sont partagées. Sans cache, la vitrine
// perdait silencieusement ses dépôts auto dès que le quota était atteint.
// On garde donc la dernière liste connue : fraîche pendant 15 min, resservie
// telle quelle en cas d'échec (jamais de fausse liste vide).

const LANGUAGE_COLORS = {
  Python: "#3572a5",
  JavaScript: "#f1e05a",
  TypeScript: "#3178c6",
  HTML: "#e34c26",
  CSS: "#563d7c",
};

const REPOS_URL = "https://api.github.com/users/BEGY02300/repos?per_page=100&sort=pushed";
const REPOS_CACHE_KEY = "https://begy02300.internal/cache/github-public-repos";
const REPOS_CACHE_TTL_MS = 15 * 60 * 1000;

function edgeCache() {
  try {
    return typeof caches === "undefined" ? null : caches.default;
  } catch {
    return null;
  }
}

async function readCachedRepos(cache) {
  if (!cache) return null;
  try {
    const hit = await cache.match(new Request(REPOS_CACHE_KEY));
    if (!hit) return null;
    const parsed = await hit.json();
    return parsed && Array.isArray(parsed.repos) ? parsed : null;
  } catch {
    return null;
  }
}

async function writeCachedRepos(cache, repos) {
  if (!cache) return;
  try {
    await cache.put(
      new Request(REPOS_CACHE_KEY),
      new Response(JSON.stringify({ at: Date.now(), repos }), {
        headers: {
          "Content-Type": "application/json",
          // Le cache est une optimisation : une entrée ancienne reste
          // préférable à une vitrine amputée si GitHub est indisponible.
          "Cache-Control": "public, max-age=86400",
        },
      })
    );
  } catch {
    /* le cache est une optimisation */
  }
}

function withOverrides(repos, overrides, includeHidden) {
  return repos
    .map((repo) => ({
      ...repo,
      pinned: Boolean(overrides.get(repo.name)?.pinned),
      hidden: Boolean(overrides.get(repo.name)?.hidden),
      sortOrder: overrides.get(repo.name)?.sort_order ?? null,
    }))
    .filter((repo) => includeHidden || !repo.hidden);
}

export async function fetchPublicRepos(env, overrides = new Map(), { includeHidden = false } = {}) {
  const cache = edgeCache();
  const cached = await readCachedRepos(cache);
  if (cached && Date.now() - Number(cached.at) < REPOS_CACHE_TTL_MS) {
    return { ok: true, repos: withOverrides(cached.repos, overrides, includeHidden) };
  }

  try {
    const headers = {
      Accept: "application/vnd.github+json",
      "User-Agent": "begy02300-dashboard",
    };
    const serverToken = env?.STATS_TOKEN || env?.GH_DISPATCH_TOKEN;
    if (serverToken) headers.Authorization = `Bearer ${serverToken}`;
    const upstream = await fetch(REPOS_URL, { headers, signal: AbortSignal.timeout(8000) });
    if (!upstream.ok) {
      if (cached) return { ok: true, repos: withOverrides(cached.repos, overrides, includeHidden) };
      return { ok: false, repos: [] };
    }
    const repos = (await upstream.json())
      .filter((r) => !r.fork && !r.private)
      .map((r) => ({
        name: r.name,
        description: r.description || "",
        url: r.html_url,
        homepageUrl: r.homepage || "",
        language: r.language || "",
        topics: Array.isArray(r.topics) ? r.topics : [],
        languageColor: LANGUAGE_COLORS[r.language] || "#8b949e",
        stars: r.stargazers_count || 0,
        pushedAt: r.pushed_at || "",
      }));
    await writeCachedRepos(cache, repos);
    return { ok: true, repos: withOverrides(repos, overrides, includeHidden) };
  } catch {
    if (cached) return { ok: true, repos: withOverrides(cached.repos, overrides, includeHidden) };
    return { ok: false, repos: [] };
  }
}

export function sortRepos(repos) {
  return [...repos].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    const ao = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
    const bo = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
    if (ao !== bo) return ao - bo;
    return a.pushedAt < b.pushedAt ? 1 : a.pushedAt > b.pushedAt ? -1 : 0;
  });
}
