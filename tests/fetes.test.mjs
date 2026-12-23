import assert from "node:assert/strict";
import test from "node:test";
import {
  FETES, borneMinute, estFeteConnue, estJourFort, lirePeriodesFetes, maintenantParis, resoudreFete,
} from "../functions/_lib/fetes.js";

const le = (iso) => new Date(iso);

test("fêtes : liste complète et valeurs connues", () => {
  const ids = FETES.map((fete) => fete.id);
  assert.deepEqual(ids, ["noel", "halloween", "anniversaire"]);
  for (const fete of FETES) {
    assert.match(fete.accent, /^#[0-9a-f]{6}$/i, "accent " + fete.id);
    assert.ok(fete.nom && fete.emoji && fete.message, "textes " + fete.id);
    assert.ok(estFeteConnue(fete.id));
  }
  assert.ok(estFeteConnue("auto"));
  assert.ok(estFeteConnue("aucune"));
  assert.ok(!estFeteConnue("paques"));
});

test("fêtes : heure de Paris hiver et été", () => {
  assert.equal(maintenantParis(le("2026-12-25T10:30:00Z")), "2026-12-25T11:30");
  assert.equal(maintenantParis(le("2026-07-01T22:30:00Z")), "2026-07-02T00:30");
});

test("fêtes : détection automatique par période", () => {
  assert.equal(resoudreFete({}, le("2026-12-01T12:00:00Z"))?.fete.id, "noel", "Noël tout décembre");
  assert.equal(resoudreFete({}, le("2026-12-25T12:00:00Z"))?.fete.id, "noel");
  assert.equal(resoudreFete({}, le("2026-10-31T12:00:00Z"))?.fete.id, "halloween");
  assert.equal(resoudreFete({}, le("2026-11-01T12:00:00Z")), null, "Halloween s'arrête le 31");
  assert.equal(resoudreFete({}, le("2026-06-10T12:00:00Z")), null, "rien en juin (hors anniversaire)");
});

test("fêtes : anniversaire automatique", () => {
  assert.equal(resoudreFete({}, le("2026-06-03T12:00:00Z"))?.fete.id, "anniversaire", "3 juin par défaut");
  assert.equal(resoudreFete({ anniversaire: "2000-06-10" }, le("2026-06-10T12:00:00Z"))?.fete.id, "anniversaire");
  assert.equal(resoudreFete({ anniversaire: "2000-06-10" }, le("2026-06-03T12:00:00Z")), null, "la date réglée remplace le défaut");
  assert.equal(resoudreFete({}, le("2026-06-04T12:00:00Z")), null, "un seul jour");
});

test("fêtes : forcée, coupée et plage horaire", () => {
  assert.equal(resoudreFete({ mode: "halloween" }, le("2026-03-01T12:00:00Z"))?.fete.id, "halloween", "forcée hors période");
  assert.equal(resoudreFete({ mode: "aucune" }, le("2026-12-25T12:00:00Z")), null);
  const plage = { mode: "noel", debut: "2026-12-24T18:00", fin: "2026-12-25T23:00" };
  assert.equal(resoudreFete(plage, le("2026-12-24T16:00:00Z")), null, "17 h Paris : trop tôt");
  assert.equal(resoudreFete(plage, le("2026-12-24T17:30:00Z"))?.fete.id, "noel", "18 h 30 Paris");
  assert.equal(resoudreFete(plage, le("2026-12-25T23:30:00Z")), null, "après la fin (00 h 30)");
});

test("fêtes : une plage explicite restreint l'automatique", () => {
  assert.equal(resoudreFete({ debut: "2026-12-26", fin: "2026-12-30" }, le("2026-12-25T12:00:00Z")), null);
  assert.equal(resoudreFete({ debut: "2026-12-26", fin: "2026-12-30" }, le("2026-12-27T12:00:00Z"))?.fete.id, "noel");
});

test("fêtes : jour fort (couleur prioritaire sur le sport)", () => {
  assert.ok(estJourFort({ id: "noel" }, le("2026-12-24T12:00:00Z")), "24 décembre");
  assert.ok(estJourFort({ id: "noel" }, le("2026-12-25T12:00:00Z")), "25 décembre");
  assert.ok(!estJourFort({ id: "noel" }, le("2026-12-23T12:00:00Z")));
  assert.ok(estJourFort({ id: "halloween" }, le("2026-10-31T12:00:00Z")));
  assert.ok(!estJourFort({ id: "halloween" }, le("2026-10-30T12:00:00Z")));
  assert.ok(estJourFort({ id: "anniversaire" }, le("2026-06-03T12:00:00Z")), "3 juin par défaut");
  assert.ok(!estJourFort({ id: "anniversaire" }, le("2026-06-04T12:00:00Z")));
  assert.ok(estJourFort({ id: "anniversaire" }, le("2026-07-10T12:00:00Z"), { anniversaire: "2000-07-10" }), "date réglée");
  // Une plage personnalisée compte entièrement comme jour fort.
  assert.ok(estJourFort({ id: "noel" }, le("2026-12-10T12:00:00Z"), { debut: "2026-12-10", fin: "2026-12-12" }));
  assert.ok(!estJourFort({ id: "noel" }, le("2026-12-13T12:00:00Z"), { debut: "2026-12-10", fin: "2026-12-12" }));
});

test("fêtes : périodes personnalisées depuis l'admin", () => {
  // Par défaut Noël commence le 1er décembre.
  assert.equal(resoudreFete({}, le("2026-12-01T12:00:00Z"))?.fete.id, "noel");
  // Noël réglé du 20 au 24 : le 1er décembre n'est plus Noël.
  const periodes = { noel: { debut: "12-20", fin: "12-24" } };
  assert.equal(resoudreFete({ periodes }, le("2026-12-01T12:00:00Z")), null);
  assert.equal(resoudreFete({ periodes }, le("2026-12-21T12:00:00Z"))?.fete.id, "noel");
  assert.equal(resoudreFete({ periodes }, le("2026-12-25T12:00:00Z")), null, "hors période");
  assert.deepEqual(lirePeriodesFetes({ noel: { debut: "12-20", fin: "12-24" }, anniversaire: { debut: "01-01", fin: "01-02" } }), { noel: { debut: [12, 20], fin: [12, 24] } });
});

test("fêtes : bornes normalisées", () => {
  assert.equal(borneMinute("2026-12-24"), "2026-12-24T00:00");
  assert.equal(borneMinute("2026-12-24", "fin"), "2026-12-24T23:59");
  assert.equal(borneMinute("2026-12-24T18:30"), "2026-12-24T18:30");
  assert.equal(borneMinute("n'importe quoi"), "");
});
