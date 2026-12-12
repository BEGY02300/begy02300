// Comptes du dashboard : validation d'URL et détection de plateforme.
// Règle de sécurité : on analyse le TEXTE de l'URL uniquement. Aucune requête
// réseau n'est jamais faite vers les sites collés (pas de SSRF, pas de suivi).

export const CATEGORY_VALUES = ["jeux", "dev", "reseaux", "autre"];
export const CATEGORY_LABELS = {
  jeux: "Jeux",
  dev: "Dev",
  reseaux: "Réseaux",
  autre: "Autre",
};

// Classes créées par l'utilisateur : le slug est stocké dans accounts.category,
// le nom affichable vit dans la table account_classes.
export const CLASS_SLUG_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;

export function slugifyClassName(name) {
  const base = String(name || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  if (!base) return "classe";
  return /^[a-z]/.test(base) ? base : `c-${base}`;
}

export function isClassSlug(value) {
  return typeof value === "string" && CLASS_SLUG_RE.test(value);
}

export function normalizeHttpsUrl(value, maxLength = 300) {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw || raw.length > maxLength) return null;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  parsed.hash = "";
  return parsed.href;
}

function decodeSegment(segment) {
  if (!segment) return "";
  try {
    return decodeURIComponent(segment).trim();
  } catch {
    return segment.trim();
  }
}

function cleanUsername(value) {
  return decodeSegment(value || "").replace(/^@+/, "").slice(0, 80);
}

const RESERVED = new Set([
  "login", "signup", "settings", "explore", "search", "topics", "marketplace",
  "pricing", "features", "security", "trending", "orgs", "password_reset",
  "accounts", "directory", "videos", "clips", "channel", "channels", "watch",
  "reel", "reels", "p", "user", "users", "profile", "profiles", "id", "groups",
  "discover", "home", "about", "help", "legal", "store", "games", "jam", "devlogs",
]);

function result(platform, username, category, url, extra = {}) {
  const slug = isClassSlug(category) ? category : "autre";
  return {
    platform,
    username: cleanUsername(username),
    category: slug,
    className: extra.className || CATEGORY_LABELS[slug] || "Autre",
    url,
    ...extra,
  };
}

// Détecte plateforme / pseudo / catégorie depuis le motif d'une URL collée.
// Le pseudo n'est déduit que lorsqu'il figure réellement dans le chemin ;
// sinon il reste vide (ou l'identifiant numérique du chemin) et l'utilisateur corrige.
export function detectPlatformFromUrl(input) {
  const raw = typeof input === "string" ? input.trim() : "";
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return result("Lien", "", "autre", null, { valid: false, error: "URL invalide" });
  }
  const url = normalizeHttpsUrl(parsed.href);
  const valid = Boolean(url);
  const errorSuffix = valid ? {} : { valid: false, error: "HTTPS uniquement" };
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const segments = parsed.pathname.split("/").filter(Boolean).map(decodeSegment);
  const seg = (i) => segments[i] || "";
  const segAfter = (marker) => {
    const i = segments.indexOf(marker);
    return i >= 0 ? segments[i + 1] || "" : "";
  };
  const firstFree = () => {
    for (const s of segments) {
      if (!RESERVED.has(s.toLowerCase())) return s;
    }
    return "";
  };

  if (host === "itch.io") {
    const username = RESERVED.has(seg(0).toLowerCase()) ? "" : seg(0);
    return result("itch.io", username, "jeux", url, errorSuffix);
  }
  if (host.endsWith(".itch.io")) {
    return result("itch.io", host.split(".")[0], "jeux", url, errorSuffix);
  }
  if (host === "tracker.gg") {
    const gameKey = seg(0).toLowerCase();
    const names = { bf6: "BF6 Tracker", fortnite: "Fortnite Tracker", r6mobile: "R6 Mobile Tracker" };
    let username = segAfter("profile");
    if (username.toLowerCase() === "ign") username = segments[segments.indexOf("profile") + 2] || "";
    return result(names[gameKey] || "Tracker.gg", username, "jeux", url, errorSuffix);
  }
  if (host === "steamcommunity.com" || host === "steampowered.com") {
    const username = segAfter("profiles") || segAfter("id") || segAfter("groups");
    return result("Steam", username, "jeux", url, errorSuffix);
  }
  if (host === "github.com") {
    const username = segAfter("orgs") || firstFree();
    return result("GitHub", username, "dev", url, errorSuffix);
  }
  if (host === "gitlab.com") {
    const username = segAfter("groups") || segAfter("users") || firstFree();
    return result("GitLab", username, "dev", url, errorSuffix);
  }
  if (host === "replit.com") {
    const at = segments.find((s) => s.startsWith("@"));
    return result("Replit", at || "", "dev", url, errorSuffix);
  }
  if (host === "discord.com" || host === "discordapp.com") {
    return result("Discord", segAfter("users"), "reseaux", url, errorSuffix);
  }
  if (host === "xbox.com") {
    return result("Xbox", segAfter("profile"), "jeux", url, errorSuffix);
  }
  if (host === "playstation.com") {
    return result("PlayStation", segAfter("profile"), "jeux", url, errorSuffix);
  }
  if (host === "epicgames.com") {
    return result("Epic Games", segAfter("id"), "jeux", url, errorSuffix);
  }
  if (host === "roblox.com") {
    return result("Roblox", segAfter("users"), "jeux", url, errorSuffix);
  }
  if (host === "ubisoft.com") {
    return result("Ubisoft Connect", segAfter("profile"), "jeux", url, errorSuffix);
  }
  if (host === "ea.com" || host.endsWith(".ea.com")) {
    return result("Electronic Arts", seg(0), "jeux", url, errorSuffix);
  }
  if (host === "rockstargames.com" || host.endsWith(".rockstargames.com")) {
    return result("Rockstar", segAfter("member"), "jeux", url, errorSuffix);
  }
  if (host === "battle.net" || host.endsWith(".battle.net") || host === "battlenet.com.cn") {
    const rawName = segAfter("profile");
    return result("Battle.net", rawName.split("-")[0], "jeux", url, errorSuffix);
  }
  if (host === "gog.com") {
    const username = segAfter("u") || (RESERVED.has(seg(0).toLowerCase()) ? "" : seg(0));
    return result("GOG", username, "jeux", url, errorSuffix);
  }
  if (host === "twitch.tv") {
    const username = RESERVED.has(seg(0).toLowerCase()) ? "" : seg(0);
    return result("Twitch", username, "video", url, { ...errorSuffix, className: "Vidéo" });
  }
  if (host === "youtube.com") {
    const at = segments.find((s) => s.startsWith("@"));
    const username = at || segAfter("channel") || segAfter("c") || segAfter("user");
    return result("YouTube", username, "video", url, { ...errorSuffix, className: "Vidéo" });
  }
  if (host === "x.com" || host === "twitter.com") {
    const username = RESERVED.has(seg(0).toLowerCase()) ? "" : seg(0);
    return result("X", username, "reseaux", url, errorSuffix);
  }
  if (host === "instagram.com") {
    const username = RESERVED.has(seg(0).toLowerCase()) ? "" : seg(0);
    return result("Instagram", username, "reseaux", url, errorSuffix);
  }
  if (host === "threads.net" || host === "threads.com") {
    const at = segments.find((s) => s.startsWith("@"));
    return result("Threads", at || "", "reseaux", url, errorSuffix);
  }
  if (host === "tiktok.com") {
    const at = segments.find((s) => s.startsWith("@"));
    return result("TikTok", at || "", "video", url, { ...errorSuffix, className: "Vidéo" });
  }
  if (host === "reddit.com") {
    return result("Reddit", segAfter("user") || segAfter("u"), "reseaux", url, errorSuffix);
  }
  if (host === "facebook.com") {
    const username = RESERVED.has(seg(0).toLowerCase()) ? "" : seg(0);
    return result("Facebook", username, "reseaux", url, errorSuffix);
  }
  if (host === "linkedin.com") {
    return result("LinkedIn", segAfter("in") || segAfter("company"), "reseaux", url, errorSuffix);
  }
  if (host === "bsky.app") {
    return result("Bluesky", segAfter("profile"), "reseaux", url, errorSuffix);
  }
  if (host === "spotify.com" || host.endsWith(".spotify.com")) {
    return result("Spotify", segAfter("user"), "reseaux", url, errorSuffix);
  }
  if (host === "patreon.com") {
    return result("Patreon", segAfter("c") || seg(0), "reseaux", url, errorSuffix);
  }
  if (host === "discord.gg" || host === "discord.com" && seg(0) === "invite") {
    return result("Discord", segAfter("invite") || seg(0), "communaute", url, { ...errorSuffix, className: "Communauté" });
  }
  if (host === "cults3d.com") {
    return result("Cults3D", segAfter("users"), "impression-3d", url, { ...errorSuffix, className: "Impression 3D" });
  }
  if (host === "printables.com") {
    const at = segments.find((s) => s.startsWith("@"));
    return result("Printables", at || segAfter("user"), "impression-3d", url, { ...errorSuffix, className: "Impression 3D" });
  }
  if (host === "makerworld.com") {
    const at = segments.find((s) => s.startsWith("@"));
    return result("MakerWorld", at || "", "impression-3d", url, { ...errorSuffix, className: "Impression 3D" });
  }
  if (host === "thingiverse.com") {
    const username = RESERVED.has(seg(0).toLowerCase()) ? "" : seg(0);
    return result("Thingiverse", username, "impression-3d", url, { ...errorSuffix, className: "Impression 3D" });
  }
  if (host === "thangs.com") {
    return result("Thangs", segAfter("designer") || firstFree(), "3d", url, { ...errorSuffix, className: "3D" });
  }
  if (host === "sketchfab.com") {
    return result("Sketchfab", firstFree(), "3d", url, { ...errorSuffix, className: "3D" });
  }
  const atSegment = segments.find((s) => s.startsWith("@"));
  if (atSegment && parsed.pathname.startsWith("/@")) {
    return result("Mastodon", atSegment, "reseaux", url, errorSuffix);
  }
  return result("Lien", "", "autre", url, errorSuffix);
}

// Découpe un collage multilignes (une URL par ligne) sans jamais rien fetcher.
export function parsePastedUrls(text) {
  if (typeof text !== "string") return [];
  const entries = [];
  text.split(/\r?\n/).forEach((line, index) => {
    const raw = line.trim();
    if (!raw || raw.startsWith("#")) return;
    entries.push({ line: index + 1, raw, detected: detectPlatformFromUrl(raw) });
  });
  return entries;
}

export const IMAGE_SOURCES = ["mono", "github", "gallery"];

function clampFocus(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 50;
  return Math.min(100, Math.max(0, Math.round(n)));
}

const GITHUB_USERNAME_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;

export function publicAccountView(row, fallbackOrder = 0) {
  if (!row || typeof row !== "object") return null;
  const platform = String(row.platform || "").trim();
  const username = String(row.username || "").trim();
  const url = normalizeHttpsUrl(String(row.url || ""));
  if (!platform || !username || !url) return null;
  const order = Number(row.sort_order ?? row.order);
  const focusX = clampFocus(row.image_focus_x ?? row.focusX);
  const focusY = clampFocus(row.image_focus_y ?? row.focusY);
  let image = { source: "mono", url: null, focusX, focusY };
  const source = IMAGE_SOURCES.includes(row.image_source) ? row.image_source : "mono";
  if (source === "gallery" && row.image_id && row.image_public === true) {
    image = { source: "gallery", url: `/api/gallery/${row.image_id}`, focusX, focusY };
  } else if (
    source === "github" &&
    platform.toLowerCase() === "github" &&
    GITHUB_USERNAME_RE.test(username)
  ) {
    image = { source: "github", url: `https://github.com/${encodeURIComponent(username)}.png`, focusX, focusY };
  }
  return {
    platform: platform.slice(0, 40),
    username: username.slice(0, 80),
    url,
    category: isClassSlug(row.category) ? row.category : "autre",
    order: Number.isFinite(order) ? order : fallbackOrder,
    image,
  };
}
