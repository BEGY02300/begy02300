import assert from "node:assert/strict";
import test from "node:test";

const {
  activityLine,
  buildBannerSvg,
  buildHorsEcranSvg,
  projectsMarkdown,
  sortProjects,
  updatedLine,
} = await import("../.github/scripts/update-readme.mjs");

const repo = (name, extra = {}) => ({
  name,
  description: `Description de ${name}`,
  url: `https://github.com/BEGY02300/${name}`,
  homepageUrl: "",
  stargazerCount: 0,
  pushedAt: "2026-01-01T00:00:00Z",
  primaryLanguage: { name: "HTML" },
  ...extra,
});

test("sortProjects : épinglés d'abord dans leur ordre, puis étoiles, puis push récent", () => {
  const pinned = [repo("epingle-b"), repo("epingle-a")];
  const all = [
    pinned[1],
    repo("peu-pousse", { stargazerCount: 3, pushedAt: "2026-01-01T00:00:00Z" }),
    repo("tres-pousse", { stargazerCount: 3, pushedAt: "2026-06-01T00:00:00Z" }),
    pinned[0],
    repo("sans-etoile", { pushedAt: "2026-12-01T00:00:00Z" }),
  ];
  assert.deepEqual(
    sortProjects(pinned, all).map((r) => r.name),
    ["epingle-b", "epingle-a", "tres-pousse", "peu-pousse", "sans-etoile"]
  );
});

test("sortProjects : plafond de 6 cartes", () => {
  const all = Array.from({ length: 9 }, (_, i) => repo(`r${i}`, { stargazerCount: i }));
  const result = sortProjects([], all);
  assert.equal(result.length, 6);
  assert.equal(result[0].name, "r8");
});

test("projectsMarkdown : ligne éditoriale avec méta et lien site, sans homepage non-https", () => {
  const md = projectsMarkdown([
    repo("demo", {
      description: "Un outil | pratique",
      homepageUrl: "https://demo.example.dev/",
      stargazerCount: 2,
      pushedAt: new Date().toISOString(),
    }),
    repo("http-only", { homepageUrl: "http://insecure.example/" }),
  ]);
  assert.match(md, /\[demo\]\(https:\/\/github\.com\/BEGY02300\/demo\)/);
  assert.match(md, /Un outil \\\| pratique/);
  assert.match(md, /★ 2/);
  assert.match(md, /\[Site\]\(https:\/\/demo\.example\.dev\/\)/);
  assert.doesNotMatch(md, /insecure\.example/);
});

test("activityLine : commits de l'année, série et top langages", () => {
  const line = activityLine({
    years: [
      { year: 2025, commits: 40 },
      { year: 2026, commits: 1234 },
    ],
    streak: { current: 3, longest: 9 },
    languages: [
      { name: "Python", pct: 67.6 },
      { name: "HTML", pct: 27.2 },
      { name: "JavaScript", pct: 5.2 },
      { name: "CSS", pct: 0.1 },
    ],
  });
  assert.match(line, /1\s234 commits en 2026/);
  assert.match(line, /série en cours de \*\*3 j\*\* \(record 9 j\)/);
  assert.match(line, /Python 68 % · HTML 27 % · JavaScript 5 %/);
  assert.doesNotMatch(line, /CSS/);
});

test("updatedLine : mention discrète avec date en français", () => {
  const line = updatedLine(new Date("2026-12-11T13:32:00Z"));
  assert.match(line, /Mis à jour automatiquement à chaque changement/);
  assert.match(line, /11 décembre 2026/);
});

test("banner et Hors écran : pas de dégradé, animation présente dans Hors écran", () => {
  assert.doesNotMatch(buildBannerSvg(), /linearGradient/);
  assert.match(buildBannerSvg(), /Auguste/);
  const light = buildHorsEcranSvg("light");
  const dark = buildHorsEcranSvg("dark");
  assert.match(light, /animateMotion/);
  assert.match(light, /Sport automobile/);
  assert.match(light, /Simulation de vol/);
  assert.doesNotMatch(light, /linearGradient/);
  assert.notEqual(light, dark);
});
