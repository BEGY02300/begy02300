// Captures par section + détection de chevauchement des en-têtes.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8796").replace(/\/$/, "");
const OUT = path.join(process.env.TEMP || ".", "opencode", "site-v2");
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
await page.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(OUT, "hero.png") });

const overlap = await page.evaluate(() => [...document.querySelectorAll(".section")].map((section) => {
  const title = section.querySelector(".section-title");
  const lede = section.querySelector(".section-lede");
  if (!title || !lede) return null;
  const a = title.getBoundingClientRect();
  const b = lede.getBoundingClientRect();
  const hit = a.right > b.left + 1 && b.right > a.left + 1 && a.bottom > b.top + 1 && b.bottom > a.top + 1;
  return { id: section.id, hit, titleRight: Math.round(a.right), ledeLeft: Math.round(b.left) };
}).filter(Boolean));
console.log("Overlaps:", JSON.stringify(overlap));

for (const id of ["projets", "competences", "experimentations", "apropos", "contact"]) {
  await page.evaluate((target) => document.getElementById(target)?.scrollIntoView({ block: "start" }), id);
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, `section-${id}.png`) });
}
await context.close();
await browser.close();
console.log("OK " + OUT);
