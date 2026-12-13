// Audit du site public en production : mesures objectives avant refonte.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE = (process.argv[2] || "https://begy02300-8dv.pages.dev").replace(/\/$/, "");
const OUT = path.join(process.env.TEMP || ".", "opencode", "audit-v1");
fs.mkdirSync(OUT, { recursive: true });
const executablePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const viewports = [
  { name: "1920x1080", width: 1920, height: 1080 },
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1024x768", width: 1024, height: 768 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "390x844", width: 390, height: 844 },
];

const browser = await chromium.launch({ executablePath, args: ["--no-sandbox"] });
const report = {};
try {
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 160)); });
    await page.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 }).catch(() => null);
    await page.waitForTimeout(1500);
    const metrics = await page.evaluate(() => {
      const de = document.documentElement;
      const overflow = de.scrollWidth - de.clientWidth;
      const wide = [...document.querySelectorAll("body *")].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > de.clientWidth + 1 || r.left < -1);
      }).slice(0, 8).map((el) => el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + "." + String(el.className || "").split(" ").slice(0, 2).join("."));
      const hero = document.querySelector(".hero");
      const hr = hero ? hero.getBoundingClientRect() : null;
      const fonts = [...document.querySelectorAll("h1,h2,p,.lead,.showcase-card p")].slice(0, 30).map((el) => {
        const s = getComputedStyle(el);
        return { tag: el.tagName, size: s.fontSize, family: s.fontFamily.split(",")[0], text: (el.textContent || "").trim().slice(0, 40) };
      });
      const sections = [...document.querySelectorAll("main section[id]")].map((s) => ({
        id: s.id, hidden: s.hidden, height: Math.round(s.getBoundingClientRect().height),
      }));
      return {
        title: document.title,
        overflow,
        wide,
        heroHeight: hr ? Math.round(hr.height) : 0,
        viewportHeight: de.clientHeight,
        documentHeight: de.scrollHeight,
        fonts,
        sections,
        navLinks: document.querySelectorAll(".top nav a").length,
        hasHorizontalScroll: de.scrollWidth > de.clientWidth,
      };
    });
    report[vp.name] = { ...metrics, errors: errors.slice(0, 10) };
    await page.screenshot({ path: path.join(OUT, "home-" + vp.name + ".png"), fullPage: false });
    await page.screenshot({ path: path.join(OUT, "home-full-" + vp.name + ".png"), fullPage: true });
    await context.close();
  }
} finally {
  await browser.close();
}
fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log("Screenshots: " + OUT);
