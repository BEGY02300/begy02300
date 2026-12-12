import assert from "node:assert/strict";
import test from "node:test";
import {
  parseTags,
  projectPublicView,
  validateProject,
} from "../functions/_lib/showcase.js";

test("tags stockés en JSON relus en texte simple (plus de [\"JavaScript\"] à l'écran)", () => {
  assert.deepEqual(parseTags('["JavaScript"]'), ["JavaScript"]);
  assert.deepEqual(parseTags(['["JavaScript"]']), ["JavaScript"], "ancien tag stocké en JSON dans le tableau");
  assert.deepEqual(parseTags('["Python","three.js"]'), ["Python", "three.js"]);
  assert.deepEqual(parseTags("JavaScript, web"), ["JavaScript", "web"]);
  assert.deepEqual(parseTags([" déja ", "list"]), ["déja", "list"]);
});

test("couverture automatique GitHub : sentinel accepté, URL OG en vue publique", () => {
  const ok = validateProject({ title: "Repo", coverImageId: "auto:github" });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.clean.coverImageId, "auto:github");

  const view = projectPublicView({
    id: "p1", title: "Repo", summary: "", description: null, type: "code",
    tags: '["JavaScript"]', status: "en-cours", cover_image_id: "auto:github",
    links: "{}", source_repo: "begy02300", pinned: 0, visible: 1, sort_order: 0,
  }, []);
  assert.equal(view.coverUrl, "https://opengraph.githubassets.com/1/BEGY02300/begy02300");
  assert.deepEqual(view.tags, ["JavaScript"]);
});
