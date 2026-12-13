// Accessibilité de base verrouillée par test : contrastes WCAG AA (4,5:1) des
// couleurs de texte sur toutes les surfaces, et plancher de taille de police
// (12 px pour les métadonnées, 14 px pour les descriptions).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const tokens = fs.readFileSync(path.join(root, "assets", "css", "tokens.css"), "utf8");
const site = fs.readFileSync(path.join(root, "assets", "css", "site.css"), "utf8");

function themeBlock(selector) {
  const start = tokens.indexOf(selector);
  assert.ok(start >= 0, `bloc ${selector} introuvable`);
  const open = tokens.indexOf("{", start);
  const close = tokens.indexOf("\n}", open);
  assert.ok(open >= 0 && close > open, `bloc ${selector} incomplet`);
  const body = tokens.slice(open + 1, close);
  const values = {};
  for (const match of body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    values[match[1]] = match[2].toLowerCase();
  }
  return values;
}

const dark = themeBlock(":root {");
const light = themeBlock(':root[data-theme="light"]');

const SURFACES = ["bg", "bg-soft", "surface", "surface-2", "surface-3"];
const FOREGROUNDS = ["ink", "muted", "faint", "ok", "warn", "bad"];

function channel(value) {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

function mixHex(a, b, weightA) {
  const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [ra, rb] = [toRgb(a), toRgb(b)];
  return "#" + ra
    .map((value, index) => Math.round(value * weightA + rb[index] * (1 - weightA)))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

// Le thème clair fond l'accent choisi dans l'encre (35 %) : la couleur effective
// est recalculée ici, comme le fait `color-mix()` dans le navigateur.
function accentFor(name, theme) {
  return name === "clair" ? mixHex(theme["accent-raw"], theme.ink, 0.35) : theme["accent-raw"];
}

for (const [name, theme] of [["sombre", dark], ["clair", light]]) {
  test(`contrastes AA (${name}) : texte lisible sur toutes les surfaces`, () => {
    const accent = accentFor(name, theme);
    const foregrounds = { ...Object.fromEntries(FOREGROUNDS.map((key) => [key, theme[key]])), accent };
    for (const surface of SURFACES) {
      assert.ok(theme[surface], `--${surface} manquant`);
      for (const [foreground, value] of Object.entries(foregrounds)) {
        assert.ok(value, `--${foreground} manquant`);
        const ratio = contrast(value, theme[surface]);
        assert.ok(
          ratio >= 4.5,
          `--${foreground} (${value}) sur --${surface} (${theme[surface]}) : ${ratio.toFixed(2)}:1 < 4,5:1`,
        );
      }
    }
    const button = contrast(theme["accent-ink"], accent);
    assert.ok(button >= 4.5, `texte du bouton accent : ${button.toFixed(2)}:1`);
  });
}

test("thème clair : tout accent choisi reste lisible (texte et bouton)", () => {
  for (const raw of ["#22d3ee", "#0e7490", "#ffffff", "#ffdd00", "#001122", "#777777", "#ff0055"]) {
    const accent = mixHex(raw, light.ink, 0.35);
    for (const background of [light.surface, light["surface-3"], light.bg]) {
      assert.ok(
        contrast(accent, background) >= 4.5,
        `accent ${raw} sur ${background} : ${contrast(accent, background).toFixed(2)}:1`,
      );
    }
    assert.ok(
      contrast(light["accent-ink"], accent) >= 4.5,
      `bouton ${raw} : ${contrast(light["accent-ink"], accent).toFixed(2)}:1`,
    );
  }
});

function remToPx(value) {
  return value.endsWith("rem") ? parseFloat(value) * 16 : parseFloat(value);
}

function fontSizeFloor(css) {
  const failures = [];
  for (const match of css.matchAll(/font-size:\s*([0-9.]+)(rem|px|em)\s*;/g)) {
    const px = remToPx(match[1] + match[2]);
    if (px < 12) failures.push(`${match[0]} (${px.toFixed(1)} px)`);
  }
  return failures;
}

test("tailles de police : aucun texte sous 12 px", () => {
  for (const [name, css] of [["tokens.css", tokens], ["site.css", site]]) {
    const failures = fontSizeFloor(css);
    assert.equal(failures.length, 0, `${name} : ${failures.join(", ")}`);
  }
});

test("descriptions : 14 px minimum", () => {
  const descriptions = [
    [".project-summary", site],
    [".about-pillars p", site],
    [".domain-desc", site],
    [".gallery-card figcaption", site],
    [".accounts-empty", site],
    [".lightbox p", site],
  ];
  for (const [selector, css] of descriptions) {
    const start = css.indexOf(selector + " {");
    assert.ok(start >= 0, `${selector} introuvable`);
    const close = css.indexOf("}", start);
    const block = css.slice(start, close);
    const size = (block.match(/font-size:\s*([^;]+);/) || [])[1] || "";
    assert.ok(
      /var\(--text-sm\)|0\.875rem|1rem/.test(size),
      `${selector} : taille ${size.trim() || "absente"} < 14 px`,
    );
  }
});

test("page Wrapped : aucun texte sous 12 px (générateur et page publiée)", async () => {
  const { buildWrappedStoryHtml } = await import("../.github/scripts/update-readme.mjs");
  const stats = {
    year: 2026,
    scope: "public",
    totalContributions: 138,
    commitsYear: 72,
    activeDays: 34,
    streakLongest: 3,
    streakCurrent: 2,
    busiestWeekday: "dimanche",
    busiestWeekdayCount: 37,
    weekdayCounts: [37, 26, 24, 5, 17, 14, 15],
    busiestHour: 8,
    busiestHourCount: 16,
    hourCounts: Array.from({ length: 24 }, (_, h) => (h === 8 ? 16 : 0)),
    nightShare: 0.39,
    weekendShare: 0.38,
    bestDayDate: "2026-10-29",
    bestDayCount: 16,
    busiestMonth: "avril",
    busiestMonthCount: 63,
    topRepos: [{ name: "demo", count: 29 }],
    topLanguages: [{ name: "HTML", pct: 40, size: 400 }],
    title: "Fidèle du dimanche",
  };
  const pages = new Map([
    ["générateur", buildWrappedStoryHtml(stats)],
    ["wrapped/index.html", fs.readFileSync(path.join(root, "wrapped", "index.html"), "utf8")],
  ]);
  for (const [name, html] of pages) {
    const start = html.indexOf("<style>");
    const end = html.indexOf("</style>", start);
    assert.ok(start >= 0 && end > start, `${name} : bloc <style> introuvable`);
    const failures = fontSizeFloor(html.slice(start, end));
    assert.equal(failures.length, 0, `${name} : ${failures.join(", ")}`);
  }
});
