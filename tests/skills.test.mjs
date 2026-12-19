import assert from "node:assert/strict";
import test from "node:test";
import {
  isSkillCategoryId,
  publicSkillsTree,
  slugifySkillCategory,
  validateSkill,
  validateSkillCategory,
} from "../functions/_lib/skills.js";
import { onRequest as publicSkills } from "../functions/api/public/skills.js";
import { createPreviewToken } from "../functions/_lib/preview.js";
import { sha256Hex } from "../functions/_lib/util.js";

const CATEGORIES = [
  { id: "web", name: "Web", sort_order: 0 },
  { id: "python", name: "Python & outils", sort_order: 1 },
  { id: "vide", name: "Vide", sort_order: 2 },
];
const SKILLS = [
  { id: "s1", category_id: "web", label: "HTML sémantique", detail: "Pages accessibles", visible: 1, sort_order: 1 },
  { id: "s2", category_id: "web", label: "CSS moderne", detail: "", visible: 1, sort_order: 0 },
  { id: "s3", category_id: "web", label: "Brouillon Web", detail: "", visible: 0, sort_order: 2 },
  { id: "s4", category_id: "python", label: "Scripts", detail: "Automatisation", visible: 1, sort_order: 0 },
  { id: "s5", category_id: "orpheline", label: "Orpheline", detail: "", visible: 1, sort_order: 0 },
];

test("catégories : nom nettoyé, identifiant stable et sûr", () => {
  assert.deepEqual(validateSkillCategory({ name: "  Python   & outils  " }), { name: "Python & outils" });
  assert.ok(validateSkillCategory({ name: "" }).error);
  assert.ok(validateSkillCategory({ name: "x".repeat(61) }).error);
  assert.equal(slugifySkillCategory("IA locale (Ollama)"), "ia-locale-ollama");
  assert.equal(slugifySkillCategory("Éàç"), "eac");
  assert.equal(slugifySkillCategory("!!!"), "categorie");
  assert.equal(isSkillCategoryId("python-outils"), true);
  assert.equal(isSkillCategoryId("../secret"), false);
  assert.equal(isSkillCategoryId("Majuscule"), false);
});

test("compétences : champs requis, nettoyage et visibilité par défaut", () => {
  const created = validateSkill({ categoryId: "web", label: "  HTML   sémantique ", detail: " Pages accessibles " });
  assert.deepEqual(created.errors, []);
  assert.deepEqual(created.clean, {
    categoryId: "web",
    label: "HTML sémantique",
    detail: "Pages accessibles",
    visible: 1,
  });
  const defaults = validateSkill({ categoryId: "web", label: "CSS" });
  assert.equal(defaults.clean.detail, "");
  assert.equal(defaults.clean.visible, 1);
  const invalid = validateSkill({ categoryId: "web" });
  assert.ok(invalid.errors.some((e) => e.includes("label")));
  const bad = validateSkill({ categoryId: "PIRE", label: "x" });
  assert.ok(bad.errors.some((e) => e.includes("categoryId")));
  const partial = validateSkill({ visible: false }, { partial: true });
  assert.deepEqual(partial.clean, { visible: 0 });
  assert.deepEqual(partial.errors, []);
});

test("arbre public : catégories non vides ordonnées, brouillons seulement en aperçu", () => {
  const pub = publicSkillsTree(CATEGORIES, SKILLS);
  assert.deepEqual(pub.map((c) => c.id), ["web", "python"]);
  assert.deepEqual(pub[0].skills.map((s) => s.label), ["CSS moderne", "HTML sémantique"]);
  assert.equal("hidden" in pub[0].skills[0], false);
  assert.equal(pub[1].skills[0].detail, "Automatisation");

  const preview = publicSkillsTree(CATEGORIES, SKILLS, { includeHidden: true });
  assert.deepEqual(preview[0].skills.map((s) => s.label), ["CSS moderne", "HTML sémantique", "Brouillon Web"]);
  assert.equal(preview[0].skills[2].hidden, true);
  assert.equal(preview[0].skills[0].hidden, undefined);
});

function routeDb({ settings = {}, categories, skills, fail = false }) {
  return {
    prepare(sql) {
      const stmt = {
        args: [],
        bind(...args) {
          stmt.args = args;
          return stmt;
        },
        async all() {
          if (/FROM settings/.test(sql)) {
            const rows = stmt.args.filter((k) => k in settings).map((key) => ({ key, value: settings[key] }));
            return { results: rows };
          }
          if (fail) throw new Error("no such table");
          if (/FROM skill_categories/.test(sql)) return { results: categories };
          if (/FROM skills/.test(sql)) return { results: skills };
          throw new Error("table inconnue : " + sql);
        },
      };
      return stmt;
    },
  };
}

test("route publique compétences : cache + ETag, brouillons inclus seulement en aperçu", async () => {
  const env = { DB: routeDb({ categories: CATEGORIES, skills: SKILLS }) };
  const res = await publicSkills({ request: new Request("https://site.example/api/public/skills"), env });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("Cache-Control") || "", /s-maxage=60/);
  const data = await res.json();
  assert.equal(data.preview, undefined);
  assert.deepEqual(data.categories.map((c) => c.id), ["web", "python"]);
  assert.equal(JSON.stringify(data).includes("Brouillon Web"), false);

  const etag = res.headers.get("ETag");
  assert.equal(etag, `"${await sha256Hex(JSON.stringify({ categories: data.categories }))}"`);
  const cached = await publicSkills({
    request: new Request("https://site.example/api/public/skills", { headers: { "If-None-Match": etag } }),
    env,
  });
  assert.equal(cached.status, 304);

  const settings = {};
  const { token } = await createPreviewToken({
    prepare: () => ({ bind: (key, value) => ({ run: async () => { settings[key] = value; } }) }),
    batch: async (stmts) => { for (const stmt of stmts) await stmt.run(); },
  });
  const previewEnv = {
    DB: routeDb({ settings, categories: CATEGORIES, skills: SKILLS }),
  };
  const preview = await publicSkills({
    request: new Request("https://site.example/api/public/skills?preview=" + token),
    env: previewEnv,
  });
  assert.equal(preview.status, 200);
  assert.match(preview.headers.get("Cache-Control") || "", /private, no-store/);
  assert.equal(preview.headers.get("X-Robots-Tag"), "noindex, nofollow");
  assert.equal(preview.headers.get("Vary"), "Cookie");
  const previewData = await preview.json();
  assert.equal(previewData.preview, true);
  assert.equal(previewData.categories[0].skills[2].hidden, true);

  const broken = await publicSkills({
    request: new Request("https://site.example/api/public/skills"),
    env: { DB: routeDb({ fail: true }) },
  });
  assert.deepEqual(await broken.json(), { categories: [] });
});
