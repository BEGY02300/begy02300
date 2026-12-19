// Vitrine publique : projets manuels/enrichis (table projects) fusionnés avec
// les dépôts GitHub publics (auto, enrichissables dans le dashboard).
// Seuls les projets visibles sont renvoyés, avec les champs publics uniquement.
// Cache edge court (60 s) + ETag ; le dashboard invalide à chaque écriture.
import { fetchPublicRepos } from "../../_lib/githubRepos.js";
import { isValidPreview, previewHeaders } from "../../_lib/preview.js";
import { parseLinks, parseTags, projectPublicView } from "../../_lib/showcase.js";
import { jsonResponse, sha256Hex } from "../../_lib/util.js";

const CACHE_CONTROL = "public, max-age=0, s-maxage=60, stale-while-revalidate=30";

async function loadRows(env) {
  const [{ results: projects }, { results: images }, { results: overrides }] = await Promise.all([
    env.DB.prepare("SELECT * FROM projects").all(),
    env.DB.prepare("SELECT project_id, image_id FROM project_images ORDER BY project_id, sort_order ASC").all(),
    env.DB.prepare("SELECT * FROM project_overrides").all().catch(() => ({ results: [] })),
  ]);
  const imagesByProject = new Map();
  for (const row of images || []) {
    if (!imagesByProject.has(row.project_id)) imagesByProject.set(row.project_id, []);
    imagesByProject.get(row.project_id).push(row.image_id);
  }
  return {
    projects: projects || [],
    imagesByProject,
    overrides: new Map((overrides || []).map((r) => [r.repo_name, r])),
  };
}

function synthesizedProject(repo, index, override) {
  const links = parseLinks({
    github: repo.url,
    site: repo.homepageUrl || "",
  });
  return {
    id: `repo:${repo.name}`,
    title: repo.name,
    summary: repo.description || "",
    description: "",
    type: "code",
    // parseTags dédoublonne sans tenir compte de la casse (langage « Python » + topic « python »).
    tags: parseTags(repo.language ? [repo.language, ...(repo.topics || [])] : [...(repo.topics || [])]),
    status: "en-cours",
    coverUrl: `https://opengraph.githubassets.com/1/BEGY02300/${encodeURIComponent(repo.name)}`,
    images: [],
    links,
    pinned: Boolean(override?.pinned),
    order: override?.sort_order ?? 1000 + index,
    hidden: Boolean(override?.hidden),
  };
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);
  if (!env.DB) return jsonResponse({ error: "Vitrine indisponible" }, 500);
  try {
    // Aperçu admin : les projets masqués (ligne visible=0 ou dépôt masqué)
    // sont inclus, sans cache ni indexation.
    const preview = await isValidPreview(env.DB, request);
    const { projects, imagesByProject, overrides } = await loadRows(env);
    const byRepo = new Map(projects.filter((p) => p.source_repo).map((p) => [p.source_repo, p]));

    const { ok, repos } = await fetchPublicRepos(env, overrides, { includeHidden: preview });
    const result = [];
    const seenIds = new Set();

    if (ok) {
      repos.forEach((repo, index) => {
        const row = byRepo.get(repo.name);
        if (row) {
          if (!row.visible && !preview) return;
          const view = projectPublicView(row, imagesByProject.get(row.id) || []);
          if (!view.coverUrl) view.coverUrl = `https://opengraph.githubassets.com/1/BEGY02300/${encodeURIComponent(repo.name)}`;
          if (!view.summary && repo.description) view.summary = repo.description;
          if (!view.description && repo.description) view.description = repo.description;
          if (!view.links.github) view.links.github = repo.url;
          if (!view.links.site && repo.homepageUrl) {
            const parsed = parseLinks({ site: repo.homepageUrl });
            if (parsed.site) view.links.site = parsed.site;
          }
          if (!view.tags.length && repo.language) view.tags = [repo.language];
          result.push(view);
          seenIds.add(row.id);
        } else {
          result.push(synthesizedProject(repo, index, overrides.get(repo.name)));
        }
      });
    }

    for (const row of projects) {
      if (row.source_repo) {
        if (!ok && (row.visible || preview)) {
          // GitHub injoignable : les lignes enrichies restent affichées telles quelles.
          result.push(projectPublicView(row, imagesByProject.get(row.id) || []));
        }
        continue;
      }
      if ((!row.visible && !preview) || seenIds.has(row.id)) continue;
      result.push(projectPublicView(row, imagesByProject.get(row.id) || []));
    }

    result.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (a.order !== b.order) return a.order - b.order;
      return String(a.title).localeCompare(String(b.title), "fr");
    });

    const body = JSON.stringify({ projects: result });
    if (preview) return jsonResponse({ projects: result, preview: true }, 200, previewHeaders());
    const etag = `"${await sha256Hex(body)}"`;
    const headers = { "Cache-Control": CACHE_CONTROL, ETag: etag };
    if (request.headers.get("If-None-Match") === etag) {
      return new Response(null, { status: 304, headers });
    }
    return jsonResponse({ projects: result }, 200, headers);
  } catch {
    return jsonResponse({ error: "Vitrine indisponible" }, 500);
  }
}
