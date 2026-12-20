// Vérification du site public : captures au scroll, console, liens, débordements,
// canvas 3D, Lottie, Lighthouse optionnel. Rapport OK/KO dans verif/rapport.md.
// Usage : node render/verifier-site.mjs [url] [--lighthouse]
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const BASE = (args.find((a) => a.startsWith("http")) || "http://127.0.0.1:8797").replace(/\/$/, "");
const LIGHTHOUSE = args.includes("--lighthouse");
const OUT = path.join(process.cwd(), "verif");
fs.mkdirSync(OUT, { recursive: true });

const lignes = [];
const check = (nom, ok, detail = "") => {
  lignes.push(`${ok ? "OK" : "KO"} - ${nom}${detail ? ` : ${detail}` : ""}`);
  console.log(`${ok ? "OK" : "KO"} ${nom}${detail ? " - " + detail : ""}`);
};

const executablePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const browser = await chromium.launch({ executablePath, args: ["--no-sandbox", "--enable-unsafe-swiftshader"] });

try {
  const largeurs = [390, 768, 1440];
  const hauteurs = { 390: 844, 768: 1024, 1440: 900 };
  const liens = new Set();

  for (const largeur of largeurs) {
    const context = await browser.newContext({ viewport: { width: largeur, height: hauteurs[largeur] } });
    // L'auto-détection « appareil modeste » coupe la 3D dans un Chrome headless :
    // on force le mode complet pour vérifier la scène.
    await context.addInitScript(() => {
      try { localStorage.setItem("begy-motion", "full"); } catch { /* stockage indisponible */ }
    });
    const page = await context.newPage();
    const erreurs = [];
    const requetesKo = [];
    page.on("pageerror", (e) => erreurs.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") erreurs.push("console: " + m.text()); });
    page.on("response", (r) => { if (r.status() >= 400) requetesKo.push(r.status() + " " + r.url()); });

    await page.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
    await page.mouse.move(600, 420);
    await page.waitForTimeout(1500);

    const hauteur = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.screenshot({ path: path.join(OUT, `home-${largeur}-pleine.png`), fullPage: true });
    for (const pct of [25, 50, 75, 100]) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), Math.floor((hauteur * pct) / 100));
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(OUT, `home-${largeur}-scroll-${pct}.png`) });
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(400);

    const mesures = await page.evaluate(() => ({
      debordement: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      sansAlt: [...document.images].filter((img) => img.getAttribute("alt") === null).map((img) => img.currentSrc || img.src),
      canvas: (() => {
        const canvas = document.querySelector("canvas");
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        return { largeur: Math.round(rect.width), hauteur: Math.round(rect.height), display: getComputedStyle(canvas).display };
      })(),
      lottie: Boolean(window.lottie || window.dotLottie || document.querySelector("lottie-player, .lottie, [data-lottie]")),
      liens: [...document.querySelectorAll("a[href]")].map((a) => a.href).filter((h) => h.startsWith("http")),
    }));
    for (const lien of mesures.liens) liens.add(lien);

    check(`[${largeur}px] aucune erreur console`, erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
    check(`[${largeur}px] aucune requête en échec`, requetesKo.length === 0, requetesKo.slice(0, 3).join(" | "));
    check(`[${largeur}px] pas de débordement horizontal`, mesures.debordement <= 0, `débordement=${mesures.debordement}px`);
    check(`[${largeur}px] images avec alt`, mesures.sansAlt.length === 0, mesures.sansAlt.slice(0, 3).join(" | "));
    check(`[${largeur}px] canvas 3D présent et dimensionné`, Boolean(mesures.canvas && mesures.canvas.largeur > 50 && mesures.canvas.hauteur > 50 && mesures.canvas.display !== "none"), JSON.stringify(mesures.canvas));

    if (mesures.canvas) {
      try {
        const canvas = page.locator("canvas").first();
        const shotA = await canvas.screenshot({ timeout: 8000 });
        await page.waitForTimeout(900);
        const shotB = await canvas.screenshot({ timeout: 8000 });
        check(`[${largeur}px] canvas 3D animé (captures différentes)`, !shotA.equals(shotB), `${shotA.length} o -> ${shotB.length} o`);
      } catch (e) {
        check(`[${largeur}px] canvas 3D animé (captures différentes)`, false, String(e.message).split("\n")[0].slice(0, 140));
      }
    }
    check(`[${largeur}px] animations Lottie chargées`, mesures.lottie, mesures.lottie ? "détectées" : "aucune Lottie sur la page");

    await context.close();
  }

  // Chaque lien répond (plafonné pour rester rapide).
  const liste = [...liens].slice(0, 40);
  const contexte = await browser.newContext();
  const ko = [];
  for (const lien of liste) {
    try {
      const reponse = await contexte.request.get(lien, { timeout: 15000, maxRedirects: 5 });
      if (reponse.status() >= 400) ko.push(`${reponse.status()} ${lien}`);
    } catch {
      ko.push(`échec ${lien}`);
    }
  }
  await contexte.close();
  check("chaque lien répond", ko.length === 0, ko.slice(0, 5).join(" | ") || `${liste.length} liens testés`);

  if (LIGHTHOUSE) {
    try {
      const { execSync } = await import("node:child_process");
      execSync(
        `npx --yes lighthouse ${BASE}/ --only-categories=performance,accessibility,seo --form-factor=mobile --screenEmulation.mobile --output=json --output-path=verif/lighthouse.json --chrome-flags="--headless --no-sandbox" --quiet`,
        { stdio: "inherit", timeout: 300000 }
      );
      const rapport = JSON.parse(fs.readFileSync(path.join(OUT, "lighthouse.json"), "utf8"));
      const scores = Object.fromEntries(Object.entries(rapport.categories).map(([k, v]) => [k, Math.round(v.score * 100)]));
      check("Lighthouse mobile", (scores.performance >= 90) && (scores.accessibility >= 90) && (scores.seo >= 90), JSON.stringify(scores));
    } catch (e) {
      check("Lighthouse mobile", false, "impossible de le lancer : " + String(e.message).slice(0, 160));
    }
  }

  fs.writeFileSync(path.join(OUT, "rapport.md"),
    `# Rapport de vérification - ${BASE} - ${new Date().toISOString()}\n\n` +
    lignes.map((l) => "- " + l).join("\n") +
    `\n\nCaptures : verif/*.png\n`);
  console.log("\n" + lignes.filter((l) => l.startsWith("KO")).length + " KO / " + lignes.length + " points - rapport : verif/rapport.md");
} finally {
  await browser.close();
}
