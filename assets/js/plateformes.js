/* ==========================================================================
   Plateformes de comptes - Auguste (BEGY02300)
   Couleur officielle (adaptée au fond sombre du site) de chaque plateforme
   reconnue, et couleur dérivée stable pour les autres. Aucune requête : tout
   est calculé depuis le nom de la plateforme déjà normalisé par le serveur.
   ========================================================================== */

export const COULEURS_PLATEFORMES = {
  github: "#e8f6fb",
  gitlab: "#fc6d26",
  "itch.io": "#fa5c5c",
  roblox: "#e8f6fb",
  makerworld: "#00AE42",
  crealitycloud: "#31BA4F",
  printables: "#fa6831",
  kofi: "#FF5E5B",
  buymeacoffee: "#FFDD00",
  youtube: "#ff0033",
  discord: "#5865f2",
  playstation: "#0070d1",
  epicgames: "#e8f6fb",
  replit: "#f26207",
  twitch: "#9146ff",
  steam: "#66c0f4",
  instagram: "#e1306c",
  tiktok: "#e8f6fb",
  x: "#e8f6fb",
  reddit: "#ff4500",
  linkedin: "#0a66c2",
  spotify: "#1db954",
  telegram: "#26a5e4",
  mastodon: "#6364ff",
  bluesky: "#1185fe",
  threads: "#e8f6fb",
  pinterest: "#e60023",
  snapchat: "#fffc00",
  whatsapp: "#25d366",
};

/* Couleur d'une plateforme : officielle si connue, sinon teinte stable
   dérivée du nom (même plateforme = même couleur à chaque visite). */
export function couleurPlateforme(nom) {
  const cle = String(nom || "").trim().toLowerCase().replace(/[\s-]+/g, "");
  if (COULEURS_PLATEFORMES[cle]) return COULEURS_PLATEFORMES[cle];
  let hash = 0;
  for (const caractere of cle) hash = (hash * 31 + caractere.codePointAt(0)) >>> 0;
  return `hsl(${hash % 360} 72% 64%)`;
}
