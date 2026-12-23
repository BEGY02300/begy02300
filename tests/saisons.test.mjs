import assert from "node:assert/strict";
import test from "node:test";
import {
  SAISONS, accentSaison, estSaisonConnue, jourDeLAnnee, lireCouleursSaisons, lirePeriodesSaisons, resoudreSaison, saisonPourDate,
} from "../functions/_lib/saisons.js";
import { renderAdminPage } from "../functions/_lib/adminPage.js";
import { COULEURS as COULEURS_MOTORSPORT, normaliserChampionnat } from "../assets/js/motorsport.js";

// Midi UTC : le jour civil est le même quel que soit le fuseau du serveur.
const le = (mois, jour) => new Date(Date.UTC(2026, mois - 1, jour, 12));

test("saisons : données complètes et accents valides", () => {
  const ids = new Set();
  for (const saison of SAISONS) {
    assert.ok(!ids.has(saison.id), "identifiant unique " + saison.id);
    ids.add(saison.id);
    assert.match(saison.accent, /^#[0-9a-f]{6}$/i, "accent " + saison.id);
    assert.ok(saison.nom && saison.evenement && saison.ambiance, "textes " + saison.id);
  }
});

test("saisons : jours de l'année", () => {
  assert.equal(jourDeLAnnee(le(1, 1)), 1);
  assert.equal(jourDeLAnnee(le(6, 14)), 165);
  assert.equal(jourDeLAnnee(le(12, 31)), 365);
});

test("saisons : périodes exclusives", () => {
  assert.equal(saisonPourDate(le(1, 5))?.id, "wrc", "janvier = WRC");
  assert.equal(saisonPourDate(le(11, 25))?.id, "wec", "25 novembre = WEC (Le Mans le plus proche)");
  assert.equal(saisonPourDate(le(12, 20))?.id, "f1", "décembre = F1");
});

test("saisons : chevauchements tranchés par l'événement phare", () => {
  assert.equal(saisonPourDate(le(5, 16))?.id, "motogp", "mai : Le Mans MotoGP le plus proche");
  assert.equal(saisonPourDate(le(5, 28))?.id, "f1", "fin mai : Monaco le plus proche");
  assert.equal(saisonPourDate(le(6, 10))?.id, "wec", "10 juin : 24 Heures du Mans");
  assert.equal(saisonPourDate(le(7, 1))?.id, "gt3", "1er juillet : 24 Heures de Spa");
  assert.equal(saisonPourDate(le(10, 20))?.id, "dtm", "octobre : finale de Hockenheim");
});

test("saisons : bornes des périodes", () => {
  assert.equal(saisonPourDate(le(1, 1))?.id, "wrc");
  assert.equal(saisonPourDate(le(11, 30))?.id, "wec", "dernier jour du WEC");
  assert.equal(saisonPourDate(le(12, 1))?.id, "f1", "décembre : F1 seule");
  assert.equal(saisonPourDate(le(12, 31))?.id, "f1", "dernier jour de F1");
});

test("saisons : forçage et coupure", () => {
  assert.equal(resoudreSaison("dtm", le(1, 5))?.id, "dtm", "forcée hors période");
  assert.equal(resoudreSaison("aucune", le(6, 10)), null, "aucun thème");
  assert.equal(resoudreSaison("", le(6, 10))?.id, "wec", "auto par défaut");
  assert.equal(resoudreSaison("auto", le(6, 10))?.id, "wec");
  assert.equal(resoudreSaison("inconnue", le(6, 10))?.id, "wec", "valeur inconnue = auto");
});

test("saisons : périodes personnalisées depuis l'admin", () => {
  // Par défaut le 23 décembre = F1 (seule saison encore ouverte).
  assert.equal(saisonPourDate(le(12, 23))?.id, "f1");
  // F1 réglée jusqu'au 30/11 : plus aucune saison le 23 décembre.
  assert.equal(saisonPourDate(le(12, 23), { f1: { debut: [3, 1], fin: [11, 30] } }), null);
  // Une période plus large rend une saison de nouveau active (et WRC fermé en janvier).
  assert.equal(saisonPourDate(le(1, 10), { wrc: { debut: [2, 1], fin: [11, 30] }, dtm: { debut: [1, 1], fin: [12, 31] } })?.id, "dtm");
  assert.deepEqual(lirePeriodesSaisons({ wrc: { debut: "12-01", fin: "12-31" }, inconnue: { debut: "01-01", fin: "02-01" } }), { wrc: { debut: [12, 1], fin: [12, 31] } });
  assert.deepEqual(lirePeriodesSaisons({ wrc: { debut: "13-01", fin: "12-31" } }), {}, "mois invalide ignoré");
});

test("saisons : valeurs acceptées par l'admin", () => {
  for (const saison of SAISONS) assert.ok(estSaisonConnue(saison.id));
  assert.ok(estSaisonConnue("auto"));
  assert.ok(estSaisonConnue("aucune"));
  assert.ok(!estSaisonConnue("formule-1"));
});

test("saisons : la palette du calendrier est celle des saisons", () => {
  for (const saison of SAISONS) {
    const categorie = normaliserChampionnat(saison.id);
    assert.ok(categorie, "catégorie reconnue pour " + saison.id);
    assert.equal(COULEURS_MOTORSPORT[categorie].toLowerCase(), saison.accent.toLowerCase(), "même couleur pour " + saison.id);
  }
});

test("admin : le sélecteur de saison propose auto, chaque saison et aucune", () => {
  const html = renderAdminPage("nonce-de-test");
  assert.match(html, /id="appearance-saison"/);
  assert.match(html, /name="saison"/);
  assert.match(html, /id="appearance-og-saison"/);
  assert.match(html, /name="ogSaison"/);
  assert.match(html, /id="og-regen-btn"/);
  assert.match(html, /id="fete-mode"/);
  assert.match(html, /id="fete-debut"/);
  assert.match(html, /id="fete-fin"/);
  assert.match(html, /id="fete-anniversaire"/);
  assert.match(html, /data-periode-saison="f1"/);
  assert.match(html, /data-periode-fete="noel"/);
  for (const saison of SAISONS) {
    assert.ok(html.includes(`value="${saison.id}"`), "option " + saison.id);
    assert.ok(html.includes(`data-couleur-saison="${saison.id}"`), "couleur " + saison.id);
  }
  assert.ok(html.includes('value="auto"'));
  assert.ok(html.includes('value="aucune"'));
});

test("saisons : couleurs personnalisées lues et filtrées", () => {
  assert.deepEqual(lireCouleursSaisons(null), {});
  assert.deepEqual(lireCouleursSaisons("pas du json"), {});
  assert.deepEqual(lireCouleursSaisons({ f1: "#FF0000", inconnue: "#123456", dtm: "rouge" }), { f1: "#ff0000" });
  assert.deepEqual(lireCouleursSaisons('{"wec":"#00ff00"}'), { wec: "#00ff00" });
  const f1 = SAISONS.find((saison) => saison.id === "f1");
  assert.equal(accentSaison(f1, {}), f1.accent, "couleur d'origine par défaut");
  assert.equal(accentSaison(f1, { f1: "#ff0000" }), "#ff0000", "couleur personnalisée");
});
