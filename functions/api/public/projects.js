// Liste publique des projets : dépôts publics GitHub + surcouches du dashboard
// (épinglés en tête, masqués retirés, ordre manuel), dans cet ordre.
import { jsonResponse } from "../../_lib/util.js";

const LANGUAGE_COLORS = {
  Python: "#3572a5",
  JavaScript: "#f1e05a",
  TypeScript: "#3178c6",
  HTML: "#e34c26",
  CSS: "#563d7c",
};

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);

  let overrides = new Map();
  if (env.DB) {
    try {
      const { results } = await env.DB.prepare("SELECT * FROM project_overrides").all();
      overrides = new Map((results || []).map((r) => [r.repo_name, r]));
    } catch {
      overrides = new Map();
    }
  }

  try {
    const headers = {
      Accept: "application/vnd.github+json",
      "User-Agent": "begy02300-dashboard",
    };
    // Jeton serveur optionnel (jamais exposé au client) : relève la limite
    // de l'API GitHub non authentifiée quand il est configuré côté Cloudflare.
    const serverToken = env.STATS_TOKEN || env.GH_DISPATCH_TOKEN;
    if (serverToken) headers.Authorization = `Bearer ${serverToken}`;
    const upstream = await fetch(
      "https://api.github.com/users/BEGY02300/repos?per_page=100&sort=pushed",
      { headers, signal: AbortSignal.timeout(8000) }
    );
    if (!upstream.ok) return jsonResponse({ repositories: [] }, 502);
    const repos = (await upstream.json())
      .filter((r) => !r.fork && !r.private)
      .map((r) => ({
        name: r.name,
        description: r.description || "",
        url: r.html_url,
        homepageUrl: r.homepage || "",
        language: r.language || "",
        languageColor: LANGUAGE_COLORS[r.language] || "#8b949e",
        stars: r.stargazers_count || 0,
        pushedAt: r.pushed_at || "",
        pinned: Boolean(overrides.get(r.name)?.pinned),
        hidden: Boolean(overrides.get(r.name)?.hidden),
        sortOrder: overrides.get(r.name)?.sort_order ?? null,
      }))
      .filter((r) => !r.hidden);

    repos.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      const ao = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
      const bo = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
      if (ao !== bo) return ao - bo;
      return a.pushedAt < b.pushedAt ? 1 : a.pushedAt > b.pushedAt ? -1 : 0;
    });

    return jsonResponse({ repositories: repos }, 200, { "Cache-Control": "public, max-age=300" });
  } catch {
    return jsonResponse({ repositories: [] }, 502);
  }
}
