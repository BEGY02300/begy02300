import assert from "node:assert/strict";
import test from "node:test";
import { onRequest as publicStatus } from "../functions/api/public/status.js";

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
  assert.deepEqual(data, {
    text: null,
    profile: { name: null, slogan: null, location: null },
    appearance: { accent: null, theme: null },
    seo: { title: null, description: null, alt: null, canonical: null, favicon: null, og: null },
  });
});

test("endpoint statut : apparence validée (accent hex, thème connu)", async () => {
  const res = await publicStatus({
    request: new Request("https://site.example/api/public/status"),
    env: {
      DB: fakeDb([
        { key: "appearance_accent", value: "#00ffaa" },
        { key: "appearance_theme", value: "light" },
      ]),
    },
  });
  const data = await res.json();
  assert.deepEqual(data.appearance, { accent: "#00ffaa", theme: "light" });

  const invalid = await publicStatus({
    request: new Request("https://site.example/api/public/status"),
    env: {
      DB: fakeDb([
        { key: "appearance_accent", value: "javascript:alert(1)" },
        { key: "appearance_theme", value: "inconnu" },
      ]),
    },
  });
  assert.deepEqual((await invalid.json()).appearance, { accent: null, theme: null });
});
