// Dépôts publics GitHub de BEGY02300 (utilisé par /api/public/projects et la vitrine).
// Le jeton serveur optionnel n'est jamais exposé au client.

const LANGUAGE_COLORS = {
  Python: "#3572a5",
  JavaScript: "#f1e05a",
  TypeScript: "#3178c6",
  HTML: "#e34c26",
  CSS: "#563d7c",
};

export async function fetchPublicRepos(env, overrides = new Map(), { includeHidden = false } = {}) {
  try {
    const headers = {
      Accept: "application/vnd.github+json",
      "User-Agent": "begy02300-dashboard",
    };
    const serverToken = env?.STATS_TOKEN || env?.GH_DISPATCH_TOKEN;
    if (serverToken) headers.Authorization = `Bearer ${serverToken}`;
    const upstream = await fetch(
      "https://api.github.com/users/BEGY02300/repos?per_page=100&sort=pushed",
      { headers, signal: AbortSignal.timeout(8000) }
    );
    if (!upstream.ok) return { ok: false, repos: [] };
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
        pinned: Boolean(overrides.get(r.name)?.pinned),
        hidden: Boolean(overrides.get(r.name)?.hidden),
        sortOrder: overrides.get(r.name)?.sort_order ?? null,
      }))
      .filter((r) => includeHidden || !r.hidden);
    return { ok: true, repos };
  } catch {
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
