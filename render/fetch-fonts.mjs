// Télécharge un fichier variable (sous-ensemble latin) par famille du design system.
// Le CSS Google Fonts place le commentaire du sous-ensemble AVANT son bloc
// @font-face : on associe donc chaque commentaire au bloc qui le suit, et on
// ne garde que celui qui déclare la plage U+0000-00FF (latin de base, accents
// français et œ/Œ compris). Sans cela, le premier bloc venu (vietnamien,
// cyrillique…) était enregistré et les lettres tombaient en police de secours.
import fs from "node:fs";
import path from "node:path";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const url = "https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@700;800&family=Hanken+Grotesk:wght@400;500;700&family=JetBrains+Mono:wght@400;500&display=swap";
const res = await fetch(url, { headers: { "User-Agent": UA } });
if (!res.ok) throw new Error("CSS " + res.status);
const css = await res.text();

const outDir = path.resolve("assets/fonts");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const blocks = [];
const pattern = /\/\*\s*([^*]+?)\s*\*\/\s*@font-face\s*\{([^}]+)\}/g;
for (const match of css.matchAll(pattern)) {
  const subset = match[1].trim();
  const body = match[2];
  const family = (body.match(/font-family:\s*'([^']+)'/) || [])[1] || "";
  const weight = Number((body.match(/font-weight:\s*(\d+)/) || [])[1]) || 400;
  const src = (body.match(/url\((https:[^)]+\.woff2)\)/) || [])[1] || "";
  const unicodeRange = (body.match(/unicode-range:\s*([^;]+);/) || [])[1]?.trim() || "";
  if (!family || !src) continue;
  blocks.push({ subset, family, weight, src, unicodeRange });
}

if (!blocks.length) throw new Error("Aucun @font-face reconnu dans le CSS Google Fonts");

const isLatin = (block) =>
  block.subset.toLowerCase() === "latin" && /U\+0000-00FF/i.test(block.unicodeRange);

const byFamily = new Map();
for (const block of blocks) {
  if (!isLatin(block)) continue;
  const entry = byFamily.get(block.family) || { family: block.family, src: block.src, unicodeRange: block.unicodeRange, weights: [] };
  if (entry.src !== block.src) {
    throw new Error(`Polices statiques par graisse pour ${block.family} : un fichier variable était attendu`);
  }
  entry.weights.push(block.weight);
  byFamily.set(block.family, entry);
}

const manifest = [];
for (const entry of byFamily.values()) {
  const slug = entry.family.toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".woff2";
  const response = await fetch(entry.src);
  if (!response.ok) throw new Error(`${entry.family} : ${response.status}`);
  const buf = Buffer.from(await response.arrayBuffer());
  if (buf.length < 4096) throw new Error(`${entry.family} : fichier latin suspect (${buf.length} o)`);
  fs.writeFileSync(path.join(outDir, slug), buf);
  manifest.push({
    family: entry.family,
    file: slug,
    bytes: buf.length,
    weights: [...new Set(entry.weights)].sort((a, b) => a - b),
    unicodeRange: entry.unicodeRange,
    src: entry.src,
  });
}

if (manifest.length !== 3) throw new Error(`3 familles attendues, ${manifest.length} trouvées`);
fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
console.log(manifest.map((m) => `${m.family} -> ${m.file} (${m.bytes} o, graisses ${m.weights.join("/")})`).join("\n"));
