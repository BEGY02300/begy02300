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
  assert.deepEqual(data, { text: null, profile: { name: null, slogan: null, location: null } });
});
