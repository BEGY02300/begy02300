// Rendu PNG d'un modèle 3D (render/models.js) via Playwright + Chrome système.
// Usage : node render/render.mjs <plane|car> <profile|front|threequarter> <fichier.png>
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

const [kind = "plane", angle = "threequarter", outArg] = process.argv.slice(2);
if (!outArg) {
  console.error("Usage : node render/render.mjs <plane|car> <profile|front|threequarter> <fichier.png>");
  process.exit(1);
}
const outPath = path.resolve(outArg);

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
  const filePath = path.join(ROOT, urlPath);
  if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404).end("Not found");
    return;
  }
  res.writeHead(200, { "Content-Type": MIME[path.extname(filePath)] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;

const executablePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!executablePath) {
  console.error("Aucun Chrome/Edge système trouvé ; définis CHROME_PATH.");
  server.close();
  process.exit(1);
}

let browser;
try {
  browser = await chromium.launch({ executablePath, args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  page.on("console", (msg) => {
    if (msg.type() === "error") console.error("[page]", msg.text());
  });
  page.on("pageerror", (err) => console.error("[pageerror]", err.message));
  await page.goto(
    `http://127.0.0.1:${port}/render/preview.html?kind=${encodeURIComponent(kind)}&angle=${encodeURIComponent(angle)}`,
    { waitUntil: "load", timeout: 30000 }
  );
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 20000 });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await page.locator("canvas").screenshot({ path: outPath, omitBackground: true });
  const size = fs.statSync(outPath).size;
  console.log(`${kind}/${angle} -> ${outPath} (${size} octets)`);
} finally {
  if (browser) await browser.close();
  server.close();
}
