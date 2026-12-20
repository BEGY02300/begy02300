// Régénère wrapped/index.html depuis le gabarit du générateur, en
// reconstruisant les stats depuis la page actuelle (pas de jeton GitHub).
// Usage : node render/regen-wrapped.mjs
import fs from "node:fs";
import { buildWrappedStoryHtml } from "../.github/scripts/update-readme.mjs";

const html = fs.readFileSync("wrapped/index.html", "utf8");
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const norm = (s) => s
  .replace(/<style[\s\S]*?<\/style>/gi, " ")
  .replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/&[a-z#0-9]+;/gi, " ")
  .replace(/\s+/g, " ")
  .trim();
const nombre = (s) => Number(String(s).replace(/[^\d]/g, ""));

const annee = Number(html.match(/GitHub Wrapped (\d{4})/)[1]);
const totalContributions = nombre(html.match(/<p class="big"[^>]*>([\d\s ]+)<\/p>/)[1]);
const commitsYear = nombre(html.match(/·\s*([\d\s ]+) commits publics/)[1]);
const activeDays = nombre(html.match(/<span class="v">([\d\s ]+)<\/span><span class="l">jours actifs/)[1]);
const streakLongest = nombre(html.match(/<span class="v">(\d+) j<\/span><span class="l">record de série/)[1]);
const jourMois = html.match(/<span class="v">(\d+) (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)<\/span><span class="l">plus gros jour · ([\d\s ]+) contributions/);
const bestDayDate = `${annee}-${String(MOIS.indexOf(jourMois[2]) + 1).padStart(2, "0")}-${String(jourMois[1]).padStart(2, "0")}`;
const bestDayCount = nombre(jourMois[3]);

const weekdayCounts = new Array(7).fill(0);
for (const m of html.matchAll(/<div class="col"><div class="bar" style="height:\d+px"><\/div><span>(lun|mar|mer|jeu|ven|sam|dim)<\/span><b>(\d+)<\/b><\/div>/g)) {
  weekdayCounts[["dim", "lun", "mar", "mer", "jeu", "ven", "sam"].indexOf(m[1])] = Number(m[2]);
}
const hourCounts = new Array(24).fill(0);
for (const m of html.matchAll(/title="(\d+) h : (\d+)"/g)) hourCounts[Number(m[1])] = Number(m[2]);

const busiestHour = Number(html.match(/le plus souvent vers <b>(\d+) h<\/b>/)[1]);
const busiestHourCount = nombre(html.match(/<b>\d+ h<\/b> \(([\d\s ]+) commits/)[1]);
const nightShare = Number(html.match(/(\d+) % des commits sont entre 22 h/)[1]) / 100;
const weekendShare = Number(html.match(/(\d+) % des contributions tombent le week-end/)[1]) / 100;

const listes = [...html.matchAll(/<ol class="top">([\s\S]*?)<\/ol>/g)].map((m) => m[1]);
const lireListe = (bloc) => [...bloc.matchAll(/<span class="repo-name">([^<]+)<\/span>[\s\S]*?<b>([^<]+)<\/b>/g)]
  .map((m) => ({ nom: m[1], valeur: m[2] }));
const topRepos = lireListe(listes[0]).map((r) => ({ name: r.nom, count: nombre(r.valeur) }));
const topLanguages = lireListe(listes[1]).map((l) => ({ name: l.nom, pct: Number(l.valeur.replace(/[^\d.]/g, "")) }));

const stats = {
  year: annee,
  totalContributions,
  commitsYear,
  scope: "public+private",
  activeDays,
  streakLongest,
  bestDayDate,
  bestDayCount,
  weekdayCounts,
  hourCounts,
  busiestHour,
  busiestHourCount,
  nightShare,
  weekendShare,
  topRepos,
  topLanguages,
  busiestMonth: html.match(/Le mois le plus actif : ([^<]+)<\/h2>/)[1].trim(),
  busiestMonthCount: nombre(html.match(/([\d\s ]+) contributions ce mois-là/)[1]),
  busiestWeekday: html.match(/Jour le plus actif : ([^.]+)\./)[1].trim(),
};

const genere = buildWrappedStoryHtml(stats);
const a = norm(html);
const b = norm(genere);
const manquants = [...new Set(a.split(" ").filter((j) => j.length > 1 && !b.includes(j)))];
if (manquants.length) {
  console.log("JETONS PERDUS :", manquants.join(" | "));
  process.exitCode = 1;
} else {
  console.log("Aucun contenu perdu : tous les textes de l'ancienne page sont dans la nouvelle.");
  fs.writeFileSync("wrapped/index.html", genere);
  console.log("wrapped/index.html régénéré (", genere.length, "octets )");
}
