// Télécharge un fichier variable (sous-ensemble latin) par famille du design system.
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

const blocks = css.split("@font-face").slice(1);
const byFamily = new Map();
for (const raw of blocks) {
  const block = "@font-face" + raw;
  const comment = (raw.match(/\/\*\s*([^*]+?)\s*\*\//) || [])[1] || "";
  if (comment && !/latin/i.test(comment)) continue;
  if (/unicode-range:.*U\+0100/i.test(block)) continue;
  const family = (block.match(/font-family:\s*'([^']+)'/) || [])[1];
  const src = (block.match(/url\((https:[^)]+\.woff2)\)/) || [])[1];
  if (!family || !src || byFamily.has(family)) continue;
  byFamily.set(family, src);
}

const manifest = [];
for (const [family, src] of byFamily) {
  const slug = family.toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".woff2";
  const buf = Buffer.from(await (await fetch(src)).arrayBuffer());
  fs.writeFileSync(path.join(outDir, slug), buf);
  manifest.push({ family, file: slug, bytes: buf.length, src });
}
fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
console.log(manifest.map((m) => `${m.family} -> ${m.file} (${m.bytes} o)`).join("\n"));
