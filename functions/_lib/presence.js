// Présence Discord via Lanyard : réglages + filtrage strict.
// Champs autorisés vers le site public : statut, jeu en cours (nom seul),
// musique Spotify seulement si l'utilisateur l'active. Le statut personnalisé
// Discord (activité de type 4), les avatars et les détails d'activité ne
// sont jamais exposés.

export const PRESENCE_KEYS = {
  enabled: "presence_enabled",
  showGame: "presence_show_game",
  showSpotify: "presence_show_spotify",
  discordId: "presence_discord_id",
  hiddenGames: "presence_hidden_games",
  manualText: "presence_manual_text",
  manualUntil: "presence_manual_until",
};

export const DEFAULT_DISCORD_ID = "1125783712316002424";

export function readPresenceSettings(map = {}) {
  const parseBool = (value, fallback) => (value === undefined || value === null || value === "" ? fallback : value === "1" || value === "true");
  let hiddenGames = [];
  try {
    const parsed = JSON.parse(map[PRESENCE_KEYS.hiddenGames] || "[]");
    if (Array.isArray(parsed)) hiddenGames = parsed.map((v) => String(v).trim()).filter(Boolean).slice(0, 50);
  } catch { hiddenGames = []; }
  return {
    enabled: parseBool(map[PRESENCE_KEYS.enabled], true),
    showGame: parseBool(map[PRESENCE_KEYS.showGame], true),
    showSpotify: parseBool(map[PRESENCE_KEYS.showSpotify], false),
    discordId: String(map[PRESENCE_KEYS.discordId] || DEFAULT_DISCORD_ID).trim(),
    hiddenGames,
    manualText: String(map[PRESENCE_KEYS.manualText] || ""),
    manualUntil: String(map[PRESENCE_KEYS.manualUntil] || ""),
  };
}

export function activeManual(settings, now = new Date()) {
  const text = String(settings?.manualText || "").trim();
  if (!text) return null;
  const untilRaw = String(settings?.manualUntil || "").trim();
  if (!untilRaw) return { text, until: null };
  const until = new Date(untilRaw);
  if (Number.isNaN(until.getTime()) || until.getTime() <= now.getTime()) return null;
  return { text, until: until.toISOString() };
}

function isHiddenGame(name, hiddenGames) {
  const haystack = String(name || "").toLowerCase();
  return (hiddenGames || []).some((term) => term && haystack.includes(String(term).toLowerCase()));
}

// Construit la présence publique depuis la réponse Lanyard brute, ou null
// (Lanyard en panne, utilisateur hors ligne, ou statut non affichable).
export function buildPresence(lanyardJson, settings) {
  const data = lanyardJson?.data;
  if (!data || typeof data !== "object") return null;
  const status = data.discord_status;
  if (!["online", "idle", "dnd", "offline"].includes(status)) return null;
  // Hors ligne : c'est une information réelle, pas une panne. Le site peut
  // l'afficher honnêtement au lieu de « statut indisponible ».
  if (status === "offline") return { status, game: null, spotify: null };

  const activities = Array.isArray(data.activities) ? data.activities : [];
  let game = null;
  if (settings.showGame) {
    const playing = activities.find((a) => a && a.type === 0 && a.name && !isHiddenGame(a.name, settings.hiddenGames));
    if (playing) game = { name: String(playing.name).slice(0, 120) };
  }

  let spotify = null;
  if (settings.showSpotify) {
    const fromObject = data.spotify && typeof data.spotify === "object" ? data.spotify : null;
    const fromActivity = activities.find((a) => a && a.type === 2 && String(a.name || "").toLowerCase() === "spotify");
    if (fromObject) {
      spotify = {
        title: String(fromObject.song || "").slice(0, 160),
        artist: String(fromObject.artist || "").slice(0, 160),
        album: String(fromObject.album || "").slice(0, 160),
      };
    } else if (fromActivity) {
      spotify = {
        title: String(fromActivity.details || fromActivity.name || "").slice(0, 160),
        artist: String(fromActivity.state || "").slice(0, 160),
        album: "",
      };
    }
    if (spotify && !spotify.title) spotify = null;
  }

  return { status, game, spotify };
}
