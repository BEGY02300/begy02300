// Pièces 3D / expérimentations : validation, détection de format des modèles
// (.glb binaire ou .gltf JSON), vues admin et publique.
import { parseTags } from "./showcase.js";

export const MAX_MODEL_BYTES = 3 * 1024 * 1024; // 3 Mio
export const MAX_EXPERIMENTS = 24;
export const MODEL_FORMATS = ["glb", "gltf"];

// Fichier local livré avec le site (phase 3) ou fichier uploadé en KV.
export const STATIC_MODEL_RE = /^\/assets\/models\/[A-Za-z0-9._-]{1,120}\.(?:glb|gltf)$/;
export const MODEL_KEY_RE = /^exp\/[a-f0-9]{64}$/;
export const GALLERY_POSTER_RE = /^\/api\/gallery\/([A-Za-z0-9_-]{8,64})$/;
export const STATIC_POSTER_RE = /^\/assets\/[A-Za-z0-9._/-]{1,160}\.(?:png|jpe?g|webp|svg|avif)$/;

function parseStoredJson(text, fallback) {
  try {
    const parsed = JSON.parse(text || "");
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch {
    return fallback;
  }
}

// Détecte un vrai modèle glTF : en-tête GLB (magie "glTF", version 2, longueur
// déclarée = taille réelle, premier chunk JSON) ou JSON glTF avec asset.version.
export function sniffModel(bytes, filename = "") {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (buf.length < 12) return null;
  if (buf[0] === 0x67 && buf[1] === 0x6c && buf[2] === 0x54 && buf[3] === 0x46) {
    if (buf.length < 20) return null;
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const version = view.getUint32(4, true);
    const declared = view.getUint32(8, true);
    const chunkLength = view.getUint32(12, true);
    const chunkType = view.getUint32(16, true);
    if (version !== 2 || declared !== buf.length) return null;
    if (chunkType !== 0x4e4f534a || 20 + chunkLength > buf.length) return null;
    return { format: "glb", mime: "model/gltf-binary" };
  }
  if (/\.gltf$/i.test(filename) || buf[0] === 0x7b) {
    try {
      const parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buf));
      if (
        parsed && typeof parsed === "object" && !Array.isArray(parsed) &&
        parsed.asset && typeof parsed.asset === "object" &&
        typeof parsed.asset.version === "string" && /^[12]\./.test(parsed.asset.version)
      ) {
        return { format: "gltf", mime: "model/gltf+json" };
      }
    } catch {
      /* pas un JSON glTF */
    }
  }
  return null;
}

export function isValidPosterUrl(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return GALLERY_POSTER_RE.test(trimmed) || (/^\/assets\//.test(trimmed) && STATIC_POSTER_RE.test(trimmed) && !trimmed.includes(".."));
}

export function validateExperiment(body, { partial = false } = {}) {
  const errors = [];
  const clean = {};
  const src = body && typeof body === "object" ? body : {};

  const text = (key, max, required) => {
    const value = src[key];
    if (value === undefined) {
      if (required && !partial) errors.push(`${key} est requis`);
      return;
    }
    if (value === null && !required) {
      clean[key] = "";
      return;
    }
    const cleaned = typeof value === "string" ? value.trim() : "";
    if (!cleaned || cleaned.length > max) {
      if (required || (value !== null && cleaned)) errors.push(`${key} invalide (1 à ${max} caractères)`);
      else clean[key] = "";
      return;
    }
    clean[key] = cleaned;
  };

  text("title", 120, true);
  text("summary", 400, false);
  text("author", 80, false);
  text("license", 80, false);
  if (!partial) {
    if (clean.summary === undefined) clean.summary = "";
    if (clean.author === undefined) clean.author = "";
    if (clean.license === undefined) clean.license = "";
  }

  if (src.tags !== undefined) clean.tags = parseTags(src.tags);
  else if (!partial) clean.tags = [];

  if (src.visible !== undefined) clean.visible = src.visible ? 1 : 0;
  else if (!partial) clean.visible = 1;

  if (src.fileUrl !== undefined) {
    if (src.fileUrl === null || src.fileUrl === "") clean.fileUrl = null;
    else if (typeof src.fileUrl !== "string" || !STATIC_MODEL_RE.test(src.fileUrl.trim()) || src.fileUrl.includes("..")) {
      errors.push("fileUrl doit pointer vers /assets/models/….glb ou .gltf");
    } else clean.fileUrl = src.fileUrl.trim();
  } else if (!partial) {
    clean.fileUrl = null;
  }

  if (src.modelKey !== undefined) {
    if (src.modelKey === null || src.modelKey === "") {
      clean.modelKey = null;
      clean.modelFormat = null;
    } else if (typeof src.modelKey !== "string" || !MODEL_KEY_RE.test(src.modelKey.trim())) {
      errors.push("modelKey invalide");
    } else {
      clean.modelKey = src.modelKey.trim();
      clean.modelFormat = MODEL_FORMATS.includes(src.modelFormat) ? src.modelFormat : "glb";
    }
  } else if (!partial) {
    clean.modelKey = null;
    clean.modelFormat = null;
  }

  if (!partial) {
    const hasStatic = Boolean(clean.fileUrl);
    const hasUpload = Boolean(clean.modelKey);
    if (!hasStatic && !hasUpload) {
      errors.push("Un fichier de modèle est requis (upload .glb/.gltf ou fichier local /assets/models/…)");
    } else if (hasStatic && hasUpload) {
      errors.push("Choisis soit un fichier uploadé, soit un fichier local, pas les deux");
    }
  }

  if (src.posterUrl !== undefined) {
    const value = typeof src.posterUrl === "string" ? src.posterUrl.trim() : "";
    if (!value) clean.posterUrl = null;
    else if (!isValidPosterUrl(value)) errors.push("posterUrl invalide (image de la galerie ou /assets/…)");
    else clean.posterUrl = value;
  } else if (!partial) {
    clean.posterUrl = null;
  }

  return { clean, errors };
}

export function experimentAdminView(row) {
  return {
    id: row.id,
    title: String(row.title || ""),
    summary: String(row.summary || ""),
    tags: parseTags(parseStoredJson(row.tags, [])),
    fileUrl: row.file_url || null,
    modelKey: row.model_key || null,
    modelFormat: row.model_format || null,
    posterUrl: row.poster_url || null,
    author: String(row.author || ""),
    license: String(row.license || ""),
    visible: Boolean(row.visible),
    order: Number(row.sort_order) || 0,
    createdAt: row.created_at || "",
  };
}

export function experimentPublicView(row) {
  const uploaded = Boolean(row.model_key);
  const format = MODEL_FORMATS.includes(row.model_format) ? row.model_format : "glb";
  return {
    id: row.id,
    title: String(row.title || ""),
    summary: String(row.summary || ""),
    tags: parseTags(parseStoredJson(row.tags, [])),
    fileUrl: uploaded ? `/api/models/${row.id}` : (row.file_url || ""),
    format,
    posterUrl: row.poster_url || "",
    author: String(row.author || ""),
    license: String(row.license || ""),
    hidden: !row.visible,
    order: Number(row.sort_order) || 0,
  };
}
