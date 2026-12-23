import assert from "node:assert/strict";
import test from "node:test";
import { onRequest as publicStatus } from "../functions/api/public/status.js";
import { SAISONS, saisonPourDate } from "../functions/_lib/saisons.js";
import { estJourFort, resoudreFete } from "../functions/_lib/fetes.js";

function fakeDb(rows) {
  return {
    prepare() {
      return { all: async () => ({ results: rows }) };
    },
  };
}

test("endpoint statut : profil dashboard fusionné, champs vides en null", async () => {
  const res = await publicStatus({
    request: new Request("https://site.example/api/public/status"),
    env: {
      DB: fakeDb([
        { key: "status_text", value: "en sessions print" },
        { key: "profile_name", value: "Auguste Nouveau" },
        { key: "profile_slogan", value: "Je crée, je teste, je recommence." },
        { key: "profile_location", value: "  " },
      ]),
    },
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.text, "en sessions print");
  assert.deepEqual(data.profile, {
    name: "Auguste Nouveau",
    slogan: "Je crée, je teste, je recommence.",
    location: null,
  });
});

test("endpoint statut : base vide = défauts null, jamais de texte inventé", async () => {
  const res = await publicStatus({
    request: new Request("https://site.example/api/public/status"),
    env: { DB: fakeDb([]) },
  });
  const data = await res.json();
  assert.equal(data.text, null);
  assert.deepEqual(data.profile, { name: null, slogan: null, location: null });
  assert.equal(data.appearance.accent, null);
  assert.equal(data.appearance.theme, null);
  assert.equal(data.appearance.saisonForcee, "auto");
  // Saison et fête automatiques selon la date du jour : cohérentes.
  if (data.appearance.saison) assert.equal(data.appearance.saison.forcee, false);
  const fete = data.appearance.fete;
  if (fete) {
    assert.match(fete.accent, /^#[0-9a-f]{6}$/i);
    assert.equal(data.appearance.accentEffectif, fete.accent, "une fête auto prime sur l'accent de base");
  } else {
    assert.equal(data.appearance.accentEffectif, null, "ni fête ni saison forcée : accent de base");
  }
  assert.deepEqual(data.seo, { title: null, description: null, alt: null, canonical: null, favicon: null, og: null });
});

test("endpoint statut : apparence validée (accent hex, thème connu)", async () => {
  const res = await publicStatus({
    request: new Request("https://site.example/api/public/status"),
    env: {
      DB: fakeDb([
        { key: "appearance_accent", value: "#00ffaa" },
        { key: "appearance_theme", value: "light" },
        { key: "appearance_saison", value: "aucune" },
        { key: "fete_mode", value: "aucune" },
      ]),
    },
  });
  const data = await res.json();
  assert.equal(data.appearance.accent, "#00ffaa");
  assert.equal(data.appearance.theme, "light");
  assert.equal(data.appearance.accentEffectif, "#00ffaa");
  assert.equal(data.appearance.saison, null);
  assert.equal(data.appearance.saisonForcee, "aucune");
  assert.equal(data.appearance.ogSaison, "auto");
  assert.equal(data.appearance.ogMotif?.id, saisonPourDate()?.id, "motif de partage auto = saison du jour");

  const invalid = await publicStatus({
    request: new Request("https://site.example/api/public/status"),
    env: {
      DB: fakeDb([
        { key: "appearance_accent", value: "javascript:alert(1)" },
        { key: "appearance_theme", value: "inconnu" },
        { key: "appearance_saison", value: "inconnue" },
      ]),
    },
  });
  const invalide = (await invalid.json()).appearance;
  assert.equal(invalide.accent, null);
  assert.equal(invalide.theme, null);
  assert.equal(invalide.saisonForcee, "inconnue", "valeur brute conservée pour l'admin");
  assert.equal(invalide.saison?.id, saisonPourDate()?.id, "valeur inconnue = saison auto");
});

test("endpoint statut : saison forcée depuis l'admin", async () => {
  const res = await publicStatus({
    request: new Request("https://site.example/api/public/status"),
    env: {
      DB: fakeDb([
        { key: "appearance_accent", value: "#00ffaa" },
        { key: "appearance_saison", value: "dtm" },
        { key: "fete_mode", value: "aucune" },
      ]),
    },
  });
  const data = await res.json();
  assert.equal(data.appearance.saison.id, "dtm");
  assert.equal(data.appearance.saison.forcee, true);
  assert.equal(data.appearance.accentEffectif, data.appearance.saison.accent);
  assert.equal(data.appearance.accent, "#00ffaa", "l'accent de base reste exposé");
});

test("endpoint statut : couleur de saison personnalisée dans l'admin", async () => {
  const res = await publicStatus({
    request: new Request("https://site.example/api/public/status"),
    env: {
      DB: fakeDb([
        { key: "appearance_saison", value: "f1" },
        { key: "fete_mode", value: "aucune" },
        { key: "saison_couleurs", value: JSON.stringify({ f1: "#123456", inconnue: "#ffffff" }) },
      ]),
    },
  });
  const data = await res.json();
  assert.equal(data.appearance.saison.id, "f1");
  assert.equal(data.appearance.saison.accent, "#123456", "couleur choisie");
  assert.equal(data.appearance.saison.accentDefaut, "#e10600", "couleur d'origine conservée");
  assert.equal(data.appearance.saison.personnalisee, true);
  assert.equal(data.appearance.accentEffectif, "#123456");
});

test("endpoint statut : la saison auto ne remplace pas l'accent, forcée si", async () => {
  const auto = await publicStatus({
    request: new Request("https://site.example/api/public/status"),
    env: { DB: fakeDb([{ key: "appearance_accent", value: "#123456" }, { key: "fete_mode", value: "aucune" }]) },
  });
  const autoData = await auto.json();
  assert.equal(autoData.appearance.accentEffectif, "#123456", "accent de base conservé");
  assert.ok(autoData.appearance.saison, "la saison reste indiquée");

  const forcee = await publicStatus({
    request: new Request("https://site.example/api/public/status"),
    env: { DB: fakeDb([{ key: "appearance_accent", value: "#123456" }, { key: "appearance_saison", value: "wrc" }, { key: "fete_mode", value: "aucune" }]) },
  });
  const forceeData = await forcee.json();
  assert.equal(forceeData.appearance.saison.id, "wrc");
  assert.equal(forceeData.appearance.accentEffectif, SAISONS.find((s) => s.id === "wrc").accent, "saison forcée = sa couleur");
});

test("endpoint statut : la fête donne la couleur quand aucune saison n'est forcée", async () => {
  const res = await publicStatus({
    request: new Request("https://site.example/api/public/status"),
    env: {
      DB: fakeDb([
        { key: "appearance_accent", value: "#00ffaa" },
        { key: "fete_mode", value: "noel" },
      ]),
    },
  });
  const data = await res.json();
  assert.equal(data.appearance.fete.id, "noel");
  assert.equal(data.appearance.fete.emoji, "🎄");
  assert.equal(data.appearance.accentEffectif, "#e63946", "l'accent de la fête prime");
});

test("endpoint statut : une saison forcée garde sa couleur, la fête reste affichée", async () => {
  const res = await publicStatus({
    request: new Request("https://site.example/api/public/status"),
    env: { DB: fakeDb([{ key: "appearance_saison", value: "wrc" }]) },
  });
  const data = await res.json();
  assert.equal(data.appearance.saison.id, "wrc");
  if (resoudreFete({})) assert.ok(data.appearance.fete, "les décorations de la fête restent affichées");
  // Le jour fort de la fête en cours, sa couleur reprend la main.
  const auto = resoudreFete({});
  const fort = auto ? estJourFort(auto.fete, new Date()) : false;
  assert.equal(data.appearance.accentEffectif, fort ? auto.fete.accent : SAISONS.find((s) => s.id === "wrc").accent);
});

test("endpoint statut : fête forcée + saison forcée = couleur de la saison (hors jour fort)", async () => {
  const res = await publicStatus({
    request: new Request("https://site.example/api/public/status"),
    env: { DB: fakeDb([{ key: "appearance_saison", value: "wrc" }, { key: "fete_mode", value: "halloween" }]) },
  });
  const data = await res.json();
  assert.equal(data.appearance.fete.id, "halloween");
  // Le 31 octobre, Halloween reprend la main.
  const halloweenFort = estJourFort({ id: "halloween" }, new Date());
  assert.equal(data.appearance.accentEffectif, halloweenFort ? "#ff8a00" : SAISONS.find((s) => s.id === "wrc").accent);
});

test("endpoint statut : élément saisonnier de partage forcé ou coupé", async () => {
  const force = await publicStatus({
    request: new Request("https://site.example/api/public/status"),
    env: {
      DB: fakeDb([
        { key: "og_saison", value: "dtm" },
        { key: "saison_couleurs", value: JSON.stringify({ dtm: "#112233" }) },
      ]),
    },
  });
  const data = await force.json();
  assert.equal(data.appearance.ogSaison, "dtm");
  assert.equal(data.appearance.ogMotif.id, "dtm");
  assert.equal(data.appearance.ogMotif.nom, "DTM");
  assert.equal(data.appearance.ogMotif.evenement, "Finale de Hockenheim");

  const coupe = await publicStatus({
    request: new Request("https://site.example/api/public/status"),
    env: { DB: fakeDb([{ key: "og_saison", value: "aucune" }]) },
  });
  assert.equal((await coupe.json()).appearance.ogMotif, null);
});
