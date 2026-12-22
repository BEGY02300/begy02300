// Génère data/motorsport-calendar.json : courses F1, MotoGP, WEC, WRC, GT3 et
// DTM au format unifié (championship, event, circuit, country, start, end,
// color). Lancé par .github/workflows/update-motorsport.yml, ou à la main :
//   node scripts/update-motorsport.mjs
//
// - F1 : API publique Jolpica (remplaçante d'Ergast), sans clé.
// - Autres : flux ICS publics listés dans scripts/motorsport-sources.json
//   ({"WEC": "https://…ics", "MotoGP": "https://…ics"}) quand ils existent.
// - Toujours : scripts/manual-events.json, fusionné en dernier recours pour
//   les catégories sans source fiable (WRC, GT3, DTM…). Une source qui échoue
//   n'empêche jamais le build : elle est signalée et ignorée.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { analyserIcs, fusionner } from "../assets/js/motorsport.js";

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SORTIE = path.join(RACINE, "data", "motorsport-calendar.json");
const MANUEL = path.join(RACINE, "scripts", "manual-events.json");
const SOURCES = path.join(RACINE, "scripts", "motorsport-sources.json");
const AGENT = "begy02300-motorsport-calendar (+https://begy02300-8dv.pages.dev)";

function lireJson(chemin, defaut) {
  try { return JSON.parse(fs.readFileSync(chemin, "utf8")); } catch { return defaut; }
}

async function recuperer(url) {
  const reponse = await fetch(url, {
    headers: { "User-Agent": AGENT, Accept: "application/json, text/calendar, */*" },
    signal: AbortSignal.timeout(20000),
  });
  if (!reponse.ok) throw new Error("HTTP " + reponse.status);
  return reponse.text();
}

async function depuisJolpica(annees) {
  const evenements = [];
  for (const annee of annees) {
    const data = JSON.parse(await recuperer(`https://api.jolpi.ca/ergast/f1/${annee}/races.json?limit=100`));
    for (const course of data?.MRData?.RaceTable?.Races || []) {
      const seances = ["FirstPractice", "SecondPractice", "ThirdPractice", "Sprint", "SprintQualifying", "Qualifying"]
        .map((cle) => course[cle]?.date)
        .filter(Boolean);
      evenements.push({
        championship: "F1",
        event: course.raceName,
        circuit: course.Circuit?.circuitName || "",
        country: course.Circuit?.Location?.country || "",
        start: [course.date, ...seances].filter(Boolean).sort()[0],
        end: course.date,
      });
    }
  }
  return evenements;
}

async function main() {
  const annee = new Date().getFullYear();
  const sources = lireJson(SOURCES, {});
  const manuel = lireJson(MANUEL, []);
  const listes = [];

  try {
    listes.push(await depuisJolpica([annee, annee + 1]));
  } catch (erreur) {
    console.warn("F1 : source indisponible, ignorée -", erreur.message);
  }

  for (const [championnat, url] of Object.entries(sources || {})) {
    if (!url) continue;
    try {
      listes.push(analyserIcs(await recuperer(url), championnat));
    } catch (erreur) {
      console.warn(championnat + " : flux ICS indisponible, ignoré -", erreur.message);
    }
  }

  listes.push(Array.isArray(manuel) ? manuel : []);

  const evenements = fusionner(listes);
  fs.mkdirSync(path.dirname(SORTIE), { recursive: true });
  fs.writeFileSync(SORTIE, JSON.stringify(evenements, null, 2) + "\n", "utf8");
  console.log(evenements.length + " événements écrits dans " + path.relative(RACINE, SORTIE));
}

main();
