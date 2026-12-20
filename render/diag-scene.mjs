// Diagnostic ponctuel : ce que voit le navigateur et l'état de la scène 3D.
import { chromium } from "playwright";

const url = process.argv[2] || "http://127.0.0.1:8797/";
const executablePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const browser = await chromium.launch({ executablePath, args: ["--no-sandbox", "--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const erreurs = [];
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") erreurs.push(m.type() + ": " + m.text()); });
  page.on("pageerror", (e) => erreurs.push("pageerror: " + e.message));
  await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(5000);
  const infos = await page.evaluate(() => ({
    deviceMemory: navigator.deviceMemory,
    hardwareConcurrency: navigator.hardwareConcurrency,
    saveData: navigator.connection?.saveData,
    coarse: matchMedia("(pointer: coarse)").matches,
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    motion: document.documentElement.dataset.motion,
    legacyMotion: localStorage.getItem("begy-motion"),
    canvas: (() => {
      const c = document.getElementById("hero-canvas");
      if (!c) return null;
      const r = c.getBoundingClientRect();
      const s = getComputedStyle(c);
      return { w: Math.round(r.width), h: Math.round(r.height), display: s.display, opacity: s.opacity, hidden: c.hidden, attrW: c.width, attrH: c.height, dataEngine: c.dataset.engine || null };
    })(),
    webgl: (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } })(),
    wrapped: (() => { const w = document.getElementById("wrapped"); return w ? { html: w.innerHTML.slice(0, 120) } : null; })(),
  }));
  console.log(JSON.stringify(infos, null, 2));
  console.log("erreurs:", erreurs.slice(0, 6));
  await page.screenshot({ path: "verif/diag-hero.png" });
} finally {
  await browser.close();
}
