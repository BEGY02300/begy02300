// Vérifie que les polices auto-hébergées couvrent bien le latin de base :
// lettres, chiffres, ponctuation et accents français. Un sous-ensemble
// vietnamien/cyrillique (ancien bug de fetch-fonts) échoue ici.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const fontDir = path.join(root, "assets", "fonts");
const manifest = JSON.parse(fs.readFileSync(path.join(fontDir, "manifest.json"), "utf8"));
const tokens = fs.readFileSync(path.join(root, "assets", "css", "tokens.css"), "utf8");

const REQUIRED = [
  [0x0020, 0x007e], // ASCII imprimable : lettres, chiffres, ponctuation
  [0x00a0, 0x00ff], // Latin-1 : é è à ç ô û ë ï œ… (œ est hors plage, testé à part)
  0x0152, 0x0153, // Œ œ
  0x20ac, // €
  0x2014, // —
  0x2019, // ’
  0x00b7, // ·
];

function parseRanges(value) {
  return String(value || "").split(",").map((part) => {
    const token = part.trim().replace(/^U\+/i, "");
    if (!token) return null;
    const [start, end] = token.split("-");
    return [parseInt(start, 16), parseInt(end || start, 16)];
  }).filter((range) => range && Number.isFinite(range[0]) && Number.isFinite(range[1]));
}

function covers(ranges, codepoint) {
  return ranges.some(([start, end]) => codepoint >= start && codepoint <= end);
}

test("manifeste : trois familles, fichiers présents et complets", () => {
  assert.equal(manifest.length, 3);
  for (const font of manifest) {
    const file = path.join(fontDir, font.file);
    assert.ok(fs.existsSync(file), `${font.file} manquant`);
    const bytes = fs.statSync(file).size;
    assert.equal(bytes, font.bytes, `${font.file} : taille incohérente`);
    assert.ok(bytes > 4096, `${font.file} : sous-ensemble suspect (${bytes} o)`);
  }
});

test("chaque police déclare le latin de base et les accents français", () => {
  for (const font of manifest) {
    const ranges = parseRanges(font.unicodeRange);
    assert.ok(ranges.length > 0, `${font.family} : plage Unicode absente`);
    for (const item of REQUIRED) {
      const points = Array.isArray(item) ? [item[0], item[1]] : [item];
      for (const codepoint of points) {
        assert.ok(covers(ranges, codepoint), `${font.family} : U+${codepoint.toString(16).toUpperCase().padStart(4, "0")} non couvert`);
      }
    }
  }
});

test("les polices téléchargées sont référencées là où elles servent", () => {
  // Depuis la refonte 2026, le site public n'utilise que Hanken Grotesk et
  // JetBrains Mono ; Big Shoulders Display ne sert plus qu'au dashboard admin.
  const adminPage = fs.readFileSync(path.join(root, "functions", "_lib", "adminPage.js"), "utf8");
  const sources = {
    "Hanken Grotesk": tokens,
    "JetBrains Mono": tokens,
    "Big Shoulders Display": adminPage,
  };
  for (const font of manifest) {
    const source = sources[font.family];
    assert.ok(source, `aucune source connue pour ${font.family}`);
    assert.ok(source.includes(`/assets/fonts/${font.file}`), `${font.family} ne charge pas ${font.file} là où elle sert`);
  }
});
