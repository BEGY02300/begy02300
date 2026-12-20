// Pièces 3D / expérimentations : validation, détection de format des modèles
// (.glb binaire ou .gltf JSON), vues admin et publique.
import { parseTags } from "./showcase.js";

export const MAX_MODEL_BYTES = 3 * 1024 * 1024; // 3 Mio
export const MAX_EXPERIMENTS = 24;
export const MODEL_FORMATS = ["glb", "gltf"];
export const EXPERIMENT_AMBIENCES = ["studio", "nuit", "neon", "chaud", "clair"];

const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
export function normalizeHexColor(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return "";
  const hex = trimmed.slice(1).toLowerCase();
  return "#" + (hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex);
}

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

function boolDefault(value, fallback = true) {
  return value === undefined || value === null ? fallback : Boolean(value);
}

function numberInRange(value, min, max, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}

function storedPoints(text) {
  const parsed = parseStoredJson(text, []);
  return Array.isArray(parsed) ? parsed : [];
}

// Points interactifs : tableau de repères 2D (x/y en pourcentage) avec un
// libellé et/ou un lien. Les valeurs sont normalisées côté serveur pour que
// l'aperçu public n'ait jamais à faire confiance au JSON stocké.
function sanitizeInteractivePoints(value) {
  let parsed = value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return { points: [] };
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return { error: "interactivePoints doit être un JSON valide" };
    }
  }
  if (parsed === undefined || parsed === null) return { points: [] };
  if (!Array.isArray(parsed)) return { error: "interactivePoints doit être un tableau" };
  if (parsed.length > 20) return { error: "interactivePoints : 20 points maximum" };
  const points = [];
  for (const raw of parsed) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { error: "interactivePoints : chaque point doit être un objet" };
    }
    const point = {};
    if (raw.label !== undefined) {
      const label = typeof raw.label === "string" ? raw.label.trim() : "";
      if (label.length > 60) return { error: "interactivePoints : libellé trop long (60 max)" };
      if (label) point.label = label;
    }
    for (const axis of ["x", "y"]) {
      if (raw[axis] !== undefined) {
        const n = Number(raw[axis]);
        if (!Number.isFinite(n) || n < 0 || n > 100) {
          return { error: `interactivePoints : ${axis} doit être un nombre entre 0 et 100` };
        }
        point[axis] = Math.round(n * 10) / 10;
      }
    }
    if (raw.url !== undefined) {
      const url = typeof raw.url === "string" ? raw.url.trim() : "";
      if (url) {
        if (url.length > 300) return { error: "interactivePoints : lien trop long (300 max)" };
        if (/[\s\u0000-\u001f\u007f"'<>\\]/.test(url)) return { error: "interactivePoints : lien invalide" };
        if (/^https:\/\//i.test(url)) {
          let parsed = null;
          try { parsed = new URL(url); } catch { parsed = null; }
          if (!parsed || parsed.protocol !== "https:" || parsed.username || parsed.password) {
            return { error: "interactivePoints : lien https invalide" };
          }
        } else if (/^\/(?!\/)/.test(url)) {
          if (url.includes("..")) return { error: "interactivePoints : lien relatif invalide" };
        } else {
          return { error: "interactivePoints : lien doit commencer par https:// ou /" };
        }
        point.url = url;
      }
    }
    if (raw.description !== undefined) {
      const description = typeof raw.description === "string" ? raw.description.trim() : "";
      if (description.length > 160) return { error: "interactivePoints : description trop longue (160 max)" };
      if (description) point.description = description;
    }
    if (!point.label && !point.url) {
      return { error: "interactivePoints : chaque point doit avoir un libellé ou un lien" };
    }
    points.push(point);
  }
  if (JSON.stringify(points).length > 8000) {
    return { error: "interactivePoints : contenu trop volumineux (8 000 caractères max)" };
  }
  return { points };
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

  // Animation settings
  if (src.animationEnabled !== undefined) clean.animationEnabled = src.animationEnabled ? 1 : 0;
  else if (!partial) clean.animationEnabled = 1;
  if (src.animationSpeed !== undefined) {
    const speed = Number(src.animationSpeed);
    if (Number.isNaN(speed) || speed < 0 || speed > 5) errors.push("animationSpeed doit être un nombre entre 0 et 5");
    else clean.animationSpeed = speed;
  } else if (!partial) clean.animationSpeed = 1.0;
  if (src.animationIntensity !== undefined) {
    const intensity = Number(src.animationIntensity);
    if (Number.isNaN(intensity) || intensity < 0 || intensity > 5) errors.push("animationIntensity doit être un nombre entre 0 et 5");
    else clean.animationIntensity = intensity;
  } else if (!partial) clean.animationIntensity = 1.0;
  if (src.mobileVisible !== undefined) clean.mobileVisible = src.mobileVisible ? 1 : 0;
  else if (!partial) clean.mobileVisible = 1;
  if (src.interactivePoints !== undefined) {
    const parsed = sanitizeInteractivePoints(src.interactivePoints);
    if (parsed.error) errors.push(parsed.error);
    else clean.interactivePoints = parsed.points;
  } else if (!partial) {
    clean.interactivePoints = [];
  }
  if (src.sceneText !== undefined) {
    const val = typeof src.sceneText === "string" ? src.sceneText.trim() : "";
    if (val && val.length > 200) errors.push("sceneText trop long (200 max)");
    else clean.sceneText = val;
  } else if (!partial) clean.sceneText = "";

  if (src.ambience !== undefined) {
    const value = typeof src.ambience === "string" ? src.ambience.trim().toLowerCase() : "";
    if (!EXPERIMENT_AMBIENCES.includes(value)) {
      errors.push("ambience doit être : " + EXPERIMENT_AMBIENCES.join(", "));
    } else clean.ambience = value;
  } else if (!partial) clean.ambience = "studio";

  if (src.backgroundColor !== undefined) {
    const value = src.backgroundColor === null ? "" : src.backgroundColor;
    if (typeof value !== "string" || (value.trim() && !normalizeHexColor(value))) {
      errors.push("backgroundColor doit être vide ou un code hexadécimal #rrggbb");
    } else clean.backgroundColor = normalizeHexColor(value);
  } else if (!partial) clean.backgroundColor = "";

  if (src.accentColor !== undefined) {
    const value = normalizeHexColor(src.accentColor);
    if (!value) errors.push("accentColor doit être un code hexadécimal #rrggbb");
    else clean.accentColor = value;
  } else if (!partial) clean.accentColor = "#22d3ee";

  if (src.modelColor !== undefined) {
    const value = src.modelColor === null ? "" : src.modelColor;
    if (typeof value !== "string" || (value.trim() && !normalizeHexColor(value))) {
      errors.push("modelColor doit être vide ou un code hexadécimal #rrggbb");
    } else clean.modelColor = normalizeHexColor(value);
  } else if (!partial) clean.modelColor = "";

  if (src.textureUrl !== undefined) {
    const value = typeof src.textureUrl === "string" ? src.textureUrl.trim() : "";
    if (!value) clean.textureUrl = "";
    else if (!isValidPosterUrl(value)) errors.push("textureUrl invalide (image de la galerie ou /assets/…)");
    else clean.textureUrl = value;
  } else if (!partial) clean.textureUrl = "";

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
    animationEnabled: boolDefault(row.animation_enabled, true),
    animationSpeed: numberInRange(row.animation_speed, 0, 5, 1.0),
    animationIntensity: numberInRange(row.animation_intensity, 0, 5, 1.0),
    interactivePoints: storedPoints(row.interactive_points),
    mobileVisible: boolDefault(row.mobile_visible, true),
    sceneText: String(row.scene_text || ""),
    ambience: EXPERIMENT_AMBIENCES.includes(row.ambience) ? row.ambience : "studio",
    backgroundColor: normalizeHexColor(row.background_color),
    accentColor: normalizeHexColor(row.accent_color) || "#22d3ee",
    modelColor: normalizeHexColor(row.model_color),
    textureUrl: String(row.texture_url || ""),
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
    animationEnabled: boolDefault(row.animation_enabled, true),
    animationSpeed: numberInRange(row.animation_speed, 0, 5, 1.0),
    animationIntensity: numberInRange(row.animation_intensity, 0, 5, 1.0),
    interactivePoints: storedPoints(row.interactive_points),
    mobileVisible: boolDefault(row.mobile_visible, true),
    sceneText: String(row.scene_text || ""),
    ambience: EXPERIMENT_AMBIENCES.includes(row.ambience) ? row.ambience : "studio",
    backgroundColor: normalizeHexColor(row.background_color),
    accentColor: normalizeHexColor(row.accent_color) || "#22d3ee",
    modelColor: normalizeHexColor(row.model_color),
    textureUrl: String(row.texture_url || ""),
    order: Number(row.sort_order) || 0,
  };
}
