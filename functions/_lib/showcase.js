// Vitrine de projets : validation et vues (admin complète, publique filtrée).
// Aucun titre/texte n'est jamais injecté en HTML côté client (textContent),
// et toutes les URLs de liens sont https uniquement, validées ici.
import { normalizeHttpsUrl } from "./accounts.js";

export const PROJECT_TYPES = ["code", "impression3d", "simulation", "autre"];
export const PROJECT_STATUSES = ["en-cours", "termine", "pause"];
export const PROJECT_TYPE_LABELS = {
  code: "Code",
  impression3d: "Impression 3D",
  simulation: "Simulation",
  autre: "Autre",
};
export const PROJECT_STATUS_LABELS = {
  "en-cours": "En cours",
  termine: "Terminé",
  pause: "En pause",
};
export const PROJECT_LINK_KEYS = ["github", "site", "makerworld", "cults", "printables", "video"];
export const PROJECT_LINK_LABELS = {
  github: "GitHub",
  site: "Site en ligne",
  makerworld: "MakerWorld",
  cults: "Cults",
  printables: "Printables",
  video: "Vidéo",
};

const IMAGE_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

export function parseTags(value) {
  let raw = [];
  if (Array.isArray(value)) {
    // Nettoie aussi les éléments déjà stockés sous forme de JSON texte (anciens enregistrements).
    raw = value.flatMap((item) => {
      if (typeof item === "string" && item.trim().startsWith("[")) {
        try {
          const parsed = JSON.parse(item.trim());
          if (Array.isArray(parsed)) return parsed;
        } catch { /* traité comme un tag ordinaire ci-dessous */ }
      }
      return [item];
    });
  }
  else if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.startsWith("[")) {
      // Tags stockés en JSON en base : on les relit proprement au lieu de les afficher tels quels.
      try {
        const parsed = JSON.parse(trimmed);
        raw = Array.isArray(parsed) ? parsed : [trimmed];
      } catch {
        raw = trimmed.split(/[,;]/);
      }
    } else {
      raw = trimmed.split(/[,;]/);
    }
  }
  const seen = new Set();
  const tags = [];
  for (const item of raw) {
    const tag = String(item || "").trim().slice(0, 40);
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    tags.push(tag);
    if (tags.length >= 20) break;
  }
  return tags;
}

export function parseLinks(value) {
  const links = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return links;
  for (const key of PROJECT_LINK_KEYS) {
    const raw = value[key];
    if (raw === undefined || raw === null || raw === "") continue;
    const normalized = normalizeHttpsUrl(String(raw));
    if (normalized) links[key] = normalized;
  }
  return links;
}

function parseStoredJson(text, fallback) {
  try {
    const parsed = JSON.parse(text || "");
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch {
    return fallback;
  }
}

export function validateProject(body, { partial = false } = {}) {
  const errors = [];
  const clean = {};
  const src = body && typeof body === "object" ? body : {};

  const textField = (key, max, required) => {
    const value = src[key];
    if (value === undefined) {
      if (required && !partial) errors.push(`${key} est requis`);
      return;
    }
    if (value === null && !required) { clean[key] = null; return; }
    if (typeof value !== "string" || value.trim().length > max || (required && !value.trim())) {
      errors.push(`${key} invalide (texte de 1 à ${max} caractères)`);
      return;
    }
    clean[key] = value.trim();
  };

  textField("title", 120, true);
  textField("summary", 240, false);
  textField("description", 4000, false);
  if (clean.summary === undefined && !partial) clean.summary = "";
  if (clean.description === undefined && !partial) clean.description = null;

  if (src.type !== undefined) {
    if (!PROJECT_TYPES.includes(src.type)) errors.push("type doit être : " + PROJECT_TYPES.join(", "));
    else clean.type = src.type;
  } else if (!partial) clean.type = "autre";

  if (src.status !== undefined) {
    if (!PROJECT_STATUSES.includes(src.status)) errors.push("status doit être : " + PROJECT_STATUSES.join(", "));
    else clean.status = src.status;
  } else if (!partial) clean.status = "en-cours";

  for (const key of ["pinned", "visible"]) {
    if (src[key] !== undefined) clean[key] = src[key] ? 1 : 0;
  }
  if (!partial) {
    if (clean.pinned === undefined) clean.pinned = 0;
    if (clean.visible === undefined) clean.visible = 1;
  }

  if (src.tags !== undefined) clean.tags = parseTags(src.tags);
  else if (!partial) clean.tags = [];

  if (src.links !== undefined) {
    if (src.links !== null && (typeof src.links !== "object" || Array.isArray(src.links))) errors.push("links invalide");
    else {
      clean.links = parseLinks(src.links || {});
      // Un lien fourni mais non https est refusé plutôt qu'ignoré en silence.
      if (src.links && typeof src.links === "object") {
        for (const key of PROJECT_LINK_KEYS) {
          const raw = src.links[key];
          if (raw && !clean.links[key]) errors.push(`lien ${key} invalide (https uniquement)`);
        }
      }
    }
  } else if (!partial) clean.links = {};

  if (src.coverImageId !== undefined) {
    if (src.coverImageId === null || src.coverImageId === "") clean.coverImageId = null;
    else if (src.coverImageId === "auto:github") clean.coverImageId = "auto:github";
    else if (typeof src.coverImageId !== "string" || !IMAGE_ID_RE.test(src.coverImageId)) errors.push("coverImageId invalide");
    else clean.coverImageId = src.coverImageId;
  } else if (!partial) clean.coverImageId = null;

  if (src.imageIds !== undefined) {
    if (!Array.isArray(src.imageIds) || src.imageIds.length > 30 || src.imageIds.some((id) => typeof id !== "string" || !IMAGE_ID_RE.test(id))) {
      errors.push("imageIds invalide (30 images max)");
    } else clean.imageIds = [...new Set(src.imageIds)];
  }

  if (src.sourceRepo !== undefined) {
    if (src.sourceRepo === null || src.sourceRepo === "") clean.sourceRepo = null;
    else if (typeof src.sourceRepo !== "string" || !/^[A-Za-z0-9_.-]{1,100}$/.test(src.sourceRepo.trim())) errors.push("sourceRepo invalide");
    else clean.sourceRepo = src.sourceRepo.trim();
  } else if (!partial) clean.sourceRepo = null;

  return { clean, errors };
}

export function projectPublicView(row, imageIds = []) {
  if (!row) return null;
  let coverUrl = null;
  if (row.cover_image_id === "auto:github" && row.source_repo) {
    coverUrl = `https://opengraph.githubassets.com/1/BEGY02300/${encodeURIComponent(row.source_repo)}`;
  } else if (row.cover_image_id) {
    coverUrl = `/api/gallery/${row.cover_image_id}`;
  }
  return {
    id: row.id,
    title: String(row.title || ""),
    summary: String(row.summary || ""),
    description: row.description ? String(row.description) : "",
    type: PROJECT_TYPES.includes(row.type) ? row.type : "autre",
    tags: parseTags(parseStoredJson(row.tags, [])),
    status: PROJECT_STATUSES.includes(row.status) ? row.status : "en-cours",
    coverUrl,
    images: (imageIds || []).map((id) => `/api/gallery/${id}`),
    links: parseLinks(parseStoredJson(row.links, {})),
    pinned: Boolean(row.pinned),
    order: Number(row.sort_order) || 0,
    hidden: !row.visible,
  };
}
