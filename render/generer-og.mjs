// Génère assets/og.png à partir des données réelles du site : année courante,
// nom affiché, slogan, localisation/fuseau, statut du moment et URL publique.
// Usage : node render/generer-og.mjs [baseUrl] [fichierSortie]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = (process.argv[2] || "https://begy02300-8dv.pages.dev").replace(/\/$/, "");
const SORTIE = process.argv[3]
  ? path.resolve(process.argv[3])
  : path.join(ROOT, "assets", "og.png");

// --- Données réelles -------------------------------------------------------
let status = {};
try {
  // Paramètre unique : évite de relire une réponse en cache au bord (l'API
  // autorise 60 s de cache, le runner pourrait recevoir une ancienne version).
  status = await (await fetch(BASE + "/api/public/status?_=" + Date.now())).json();
} catch {
  console.warn("Statut indisponible, valeurs de repli utilisées.");
}
const profil = status.profile || {};
const nom = (profil.name || "Auguste").trim();
const slogan = (profil.slogan || "Je crée, je teste, je recommence.").trim();
const lieu = (profil.location || "France").trim();
const statut = (status.text || "").trim();
const annee = String(new Date().getFullYear());
const domaine = new URL(BASE).host;
const fuseau = (() => {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // Les runners GitHub sont en UTC : on garde le fuseau du site (Paris).
    return zone && zone !== "UTC" ? zone : "Europe/Paris";
  } catch { return "Europe/Paris"; }
})();
// Couleur d'accent réglée dans le dashboard (Apparence), saison forcée ou
// saison en cours comprise, sinon le cyan du site.
const accent = [status.appearance?.accentEffectif, status.appearance?.accent]
  .find((valeur) => /^#[0-9a-f]{6}$/i.test(valeur || "")) || "#22d3ee";
const [aR, aV, aB] = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16));
const accentA = (alpha) => `rgba(${aR}, ${aV}, ${aB}, ${alpha})`;
// Élément saisonnier (damier + championnat) réglé dans l'admin : auto, forcé
// sur une saison ou absent. Il suit l'accent principal, comme le reste de
// l'image (pas de couleur propre : tout change avec l'accent).
const motif = status.appearance?.ogMotif || null;

// Guirlande décorative selon la fête active (mêmes couleurs que le site).
const AMPOULES = {
  noel: ["#ffd166", "#ef476f", "#06d6a0", "#4cc9f0"],
  halloween: ["#ff8a00", "#8b5cf6", "#ffd166"],
  anniversaire: ["#f472b6", "#fbbf24", "#34d399", "#60a5fa", "#a78bfa"],
};
function guirlandeSvg(couleurs) {
  if (!couleurs) return "";
  let ampoules = "";
  let index = 0;
  for (const debut of [0, 600]) {
    for (let x = 24; x < 600; x += 46) {
      const y = 14 + Math.sin((x / 600) * Math.PI) * 32 + 7;
      const couleur = couleurs[index % couleurs.length];
      index += 1;
      ampoules += `<circle cx="${debut + x}" cy="${y}" r="8" fill="${couleur}" opacity="0.16"/><circle cx="${debut + x}" cy="${y}" r="3.4" fill="${couleur}"/>`;
    }
  }
  return `<svg class="guirlande" viewBox="0 0 1200 90" preserveAspectRatio="none" aria-hidden="true"><path d="M0,14 Q300,78 600,14 Q900,78 1200,14" fill="none" stroke="rgba(232,246,251,.3)" stroke-width="1.4"/>${ampoules}</svg>`;
}
const guirlande = guirlandeSvg(AMPOULES[status.appearance?.fete?.id]);

// --- Rendu ---------------------------------------------------------------
const echapper = (texte) => String(texte).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<style>
@font-face { font-family: "BSD"; src: url("/assets/fonts/big-shoulders-display.woff2") format("woff2"); font-weight: 100 900; }
@font-face { font-family: "Hanken"; src: url("/assets/fonts/hanken-grotesk.woff2") format("woff2"); font-weight: 100 900; }
@font-face { font-family: "Mono"; src: url("/assets/fonts/jetbrains-mono.woff2") format("woff2"); font-weight: 100 900; }
* { box-sizing: border-box; margin: 0; }
html, body { width: 1200px; height: 630px; }
body {
  position: relative; overflow: hidden; background: #04080c; color: #e8f6fb;
  font-family: "Hanken", sans-serif;
  background-image:
    radial-gradient(70% 90% at 88% 8%, ${accentA(0.16)}, transparent 62%),
    linear-gradient(${accentA(0.055)} 1px, transparent 1px),
    linear-gradient(90deg, ${accentA(0.055)} 1px, transparent 1px);
  background-size: auto, 60px 60px, 60px 60px;
}
.cadre { position: absolute; inset: 34px; border: 1px solid ${accentA(0.22)}; border-radius: 18px; }
.guirlande { position: absolute; inset: 0 0 auto; width: 100%; height: 90px; opacity: 0.9; }
.contenu { position: absolute; inset: 34px; padding: 44px 54px; display: flex; flex-direction: column; }
.entete { display: flex; justify-content: space-between; align-items: center; font-family: "Mono", monospace; font-size: 17px; letter-spacing: 0.22em; text-transform: uppercase; color: #7f9aa8; }
.entete .lieu { display: flex; align-items: center; gap: 12px; color: #9fb8c4; }
.entete .lieu::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: ${accent}; box-shadow: 0 0 12px ${accent}; }
.marque { margin-top: 46px; font-family: "BSD", sans-serif; font-weight: 800; font-size: 150px; line-height: 0.82; letter-spacing: -0.01em; text-transform: uppercase; }
.marque .plein { color: #e8f6fb; }
.marque .creux { color: transparent; -webkit-text-stroke: 2.5px ${accent}; }
.nom { margin-top: 26px; display: flex; align-items: baseline; gap: 22px; }
.nom b { font-family: "BSD", sans-serif; font-weight: 800; font-size: 60px; line-height: 1; text-transform: uppercase; letter-spacing: 0.01em; }
.nom span { font-size: 27px; color: #9fb8c4; }
.trait { margin-top: 26px; width: 104px; height: 4px; background: ${accent}; box-shadow: 0 0 18px ${accentA(0.7)}; }
.statut { margin-top: 16px; font-family: "Mono", monospace; font-size: 15px; letter-spacing: 0.16em; text-transform: uppercase; color: ${accent}; }
.saison { margin-top: 18px; display: flex; align-items: center; gap: 14px; font-family: "Mono", monospace; font-size: 15px; letter-spacing: 0.16em; text-transform: uppercase; color: ${accent}; }
.saison .damier { width: 72px; height: 16px; flex: none; background-image: conic-gradient(currentColor 25%, transparent 0 50%, currentColor 0 75%, transparent 0); background-size: 16px 16px; }
.pied { margin-top: auto; display: flex; justify-content: space-between; align-items: end; font-family: "Mono", monospace; font-size: 16px; letter-spacing: 0.14em; text-transform: uppercase; color: #7f9aa8; }
.pied b { color: #e8f6fb; font-weight: 500; }
</style></head>
<body>
<div class="cadre"></div>
${guirlande}
<div class="contenu">
  <div class="entete"><span>Portfolio ${echapper(annee)}</span><span class="lieu">${echapper(lieu)} · ${echapper(fuseau)}</span></div>
  <div class="marque"><span class="plein">BEGY</span><span class="creux">02300</span></div>
  <div class="nom"><b>${echapper(nom)}</b><span>${echapper(slogan)}</span></div>
  <div class="trait"></div>
  ${statut ? `<div class="statut">Statut du moment · ${echapper(statut)}</div>` : ""}
  ${motif ? `<div class="saison"><span class="damier" aria-hidden="true"></span><span>${echapper(motif.nom)}</span></div>` : ""}
  <div class="pied"><span>Développement web · Python · IA locale · Fabrication 3D</span><b>${echapper(domaine)}</b></div>
</div>
</body></html>`;

const cheminChrome = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "/usr/bin/google-chrome",
  "/opt/google/chrome/chrome",
  "/usr/bin/chromium-browser",
].filter(Boolean).find((p) => fs.existsSync(p));
const browser = await chromium.launch({
  ...(cheminChrome ? { executablePath: cheminChrome } : {}),
  args: ["--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
// Origine du site pour résoudre les polices, puis contenu autonome.
await page.goto(BASE + "/robots.txt", { waitUntil: "domcontentloaded" }).catch(() => {});
await page.setContent(html, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: SORTIE });
await browser.close();
console.log("Image de partage régénérée :", SORTIE, "·", nom, "·", annee, "·", lieu, "·", statut || "(pas de statut)", "·", domaine);
