// Liste publique des projets : dépôts publics GitHub + surcouches du dashboard
// (épinglés en tête, masqués retirés, ordre manuel), dans cet ordre.
import { fetchPublicRepos, sortRepos } from "../../_lib/githubRepos.js";
import { jsonResponse } from "../../_lib/util.js";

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

  const { ok, repos } = await fetchPublicRepos(env, overrides);
  if (!ok) return jsonResponse({ repositories: [] }, 502);
  return jsonResponse({ repositories: sortRepos(repos) }, 200, { "Cache-Control": "public, max-age=300" });
}
