import assert from "node:assert/strict";
import test from "node:test";
import {
  COULEURS, FENETRE_AVANT_JOURS, analyserIcs, choisirEvenement, evenementsVisibles, fusionner,
  normaliserChampionnat, normaliserEvenement, prochainsParChampionnat,
} from "../assets/js/motorsport.js";

test("motorsport : couleurs exactes par catégorie", () => {
  assert.deepEqual(COULEURS, {
    WEC: "#00D4FF", F1: "#E10600", MotoGP: "#D6FF00", GT3: "#FFAA00", DTM: "#A855F7", WRC: "#10B981",
  });
});

test("motorsport : noms de championnats normalisés", () => {
  assert.equal(normaliserChampionnat("Formula 1"), "F1");
  assert.equal(normaliserChampionnat("formule 1"), "F1");
  assert.equal(normaliserChampionnat("Moto GP"), "MotoGP");
  assert.equal(normaliserChampionnat("GT World Challenge Europe"), "GT3");
  assert.equal(normaliserChampionnat("WRC"), "WRC");
  assert.equal(normaliserChampionnat("inconnu"), null);
});

test("motorsport : événement normalisé, couleur de la catégorie imposée", () => {
  const evenement = normaliserEvenement({
    championship: "F1", event: "Monaco Grand Prix", circuit: "Circuit de Monaco",
    country: "Monaco", start: "2026-05-22", end: "2026-05-24", color: "#000000",
  });
  assert.deepEqual(evenement, {
    championship: "F1", event: "Monaco Grand Prix", circuit: "Circuit de Monaco",
    country: "Monaco", start: "2026-05-22", end: "2026-05-24", color: "#E10600",
  });
  assert.equal(normaliserEvenement({ championship: "F1", start: "22/05/2026" }), null, "date invalide");
  assert.equal(normaliserEvenement({ championship: "X", start: "2026-05-22" }), null, "catégorie inconnue");
  assert.equal(normaliserEvenement({ championship: "F1", start: "2026-05-24", end: "2026-05-22" }).end, "2026-05-24", "fin avant début = même jour");
});

test("motorsport : fusion sans doublon et triée", () => {
  const fusion = fusionner([
    [{ championship: "F1", event: "B", start: "2026-05-24" }, { championship: "F1", event: "A", start: "2026-03-08" }],
    [{ championship: "F1", event: "A", start: "2026-03-08" }, { championship: "WRC", event: "Monte-Carlo", start: "2026-01-25" }],
  ]);
  assert.deepEqual(fusion.map((e) => e.championship + " " + e.event), ["WRC Monte-Carlo", "F1 A", "F1 B"]);
});

test("motorsport : événement en cours, sinon le prochain", () => {
  const calendrier = [
    { championship: "F1", event: "Passe", start: "2026-03-01", end: "2026-03-03" },
    { championship: "WEC", event: "En cours", start: "2026-06-12", end: "2026-06-14" },
    { championship: "DTM", event: "Prochain", start: "2026-07-01", end: "2026-07-03" },
  ];
  assert.equal(choisirEvenement(calendrier, "2026-06-13").event, "En cours");
  assert.equal(choisirEvenement(calendrier, "2026-06-14").event, "En cours", "dernier jour inclus");
  assert.equal(choisirEvenement(calendrier, "2026-06-20").event, "Prochain");
  assert.equal(choisirEvenement(calendrier, "2025-01-01").event, "Passe", "premier événement à venir");
  assert.equal(choisirEvenement(calendrier, "2027-01-01"), null, "calendrier entièrement passé");
  assert.equal(choisirEvenement([], "2026-01-01"), null);
});

test("motorsport : flux ICS (date seule, lieu échappé, lignes repliées)", () => {
  const ics = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "SUMMARY:24 Heures du Mans",
    "DTSTART;VALUE=DATE:20260613",
    "DTEND;VALUE=DATE:20260615",
    "LOCATION:Circuit de la Sarthe\\, Le Mans\\, France",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "SUMMARY:GP de France Moto",
    " GP",
    "DTSTART:20260515T120000Z",
    "DTEND:20260517T180000Z",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const evenements = analyserIcs(ics, "WEC");
  assert.equal(evenements.length, 2);
  assert.deepEqual(evenements[0], {
    championship: "WEC", event: "24 Heures du Mans", circuit: "Circuit de la Sarthe",
    country: "France", start: "2026-06-13", end: "2026-06-14",
  });
  assert.equal(evenements[1].event, "GP de France MotoGP", "ligne repliée recollée");
  assert.equal(evenements[1].end, "2026-05-17");
});

test("motorsport : prochain événement par sport", () => {
  const calendrier = [
    { championship: "F1", event: "Passe", start: "2026-03-01", end: "2026-03-03" },
    { championship: "F1", event: "Monaco 2027", start: "2027-06-03", end: "2027-06-06" },
    { championship: "F1", event: "Prochain", start: "2027-03-01", end: "2027-03-03" },
    { championship: "MotoGP", event: "En cours", start: "2026-06-12", end: "2026-06-14" },
  ];
  const prochains = prochainsParChampionnat(calendrier, "2026-06-13");
  assert.equal(prochains.F1.event, "Prochain", "le plus proche à venir, pas le lointain");
  assert.equal(prochains.MotoGP.event, "En cours", "l'événement en cours prime");
  assert.equal(prochains.DTM, undefined, "aucun événement DTM");
});

test("motorsport : affichage limité à la semaine avant l'événement", () => {
  assert.equal(FENETRE_AVANT_JOURS, 7);
  const monaco = { championship: "F1", event: "Monaco", start: "2027-06-03", end: "2027-06-06" };
  const calendrier = [monaco];
  assert.deepEqual(evenementsVisibles(calendrier, "2026-12-22"), [], "trop loin : masqué");
  assert.deepEqual(evenementsVisibles(calendrier, "2027-05-26"), [], "8 jours avant : masqué");
  assert.equal(evenementsVisibles(calendrier, "2027-05-27")[0].event, "Monaco", "7 jours avant : affiché");
  assert.equal(evenementsVisibles(calendrier, "2027-06-04")[0].event, "Monaco", "pendant");
  assert.equal(evenementsVisibles(calendrier, "2027-06-06")[0].event, "Monaco", "dernier jour");
  assert.deepEqual(evenementsVisibles(calendrier, "2027-06-07"), [], "après : masqué");
});

test("motorsport : plusieurs sports visibles triés par date", () => {
  const calendrier = [
    { championship: "WEC", event: "Spa", start: "2027-06-10", end: "2027-06-11" },
    { championship: "F1", event: "Monaco", start: "2027-06-03", end: "2027-06-06" },
    { championship: "WRC", event: "Japon", start: "2027-11-20", end: "2027-11-22" },
  ];
  const visibles = evenementsVisibles(calendrier, "2027-06-05");
  assert.deepEqual(visibles.map((e) => e.event), ["Monaco", "Spa"]);
});
