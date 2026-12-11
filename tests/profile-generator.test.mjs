import assert from "node:assert/strict";
import test from "node:test";

const {
  bucketCommits,
  buildBannerSvg,
  buildHorsEcranSvg,
  buildProjectCardSvg,
  buildWrappedSvg,
  computeWrappedStats,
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
  primaryLanguage: { name: "HTML", color: "#e34f26" },
  languages: { edges: [{ size: 100, node: { name: "HTML", color: "#e34f26" } }] },
  defaultBranchRef: null,
  ...extra,
});

test("sortProjects : épinglés d'abord, puis étoiles, puis push récent, plafond 6", () => {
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
  const neuf = Array.from({ length: 9 }, (_, i) => repo(`r${i}`, { stargazerCount: i }));
  assert.equal(sortProjects([], neuf).length, 6);
  assert.equal(sortProjects([], neuf)[0].name, "r8");
});

test("bucketCommits : répartition par semaines glissantes avant la date de référence", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  const buckets = bucketCommits(
    [
      "2026-12-11T10:00:00Z", // semaine courante
      "2026-12-05T10:00:00Z", // semaine courante aussi (< 7 j)
      "2026-11-25T10:00:00Z", // il y a ~2 semaines
      "2026-01-01T00:00:00Z", // hors fenêtre
      "pas-une-date",
    ],
    now,
    16
  );
  assert.equal(buckets.length, 16);
  assert.equal(buckets[15], 2);
  assert.equal(buckets[13] + buckets[14], 1);
  assert.equal(buckets.reduce((a, b) => a + b, 0), 3);
});

test("computeWrappedStats : commits année, jours actifs, jour le plus actif, meilleur jour", () => {
  // 2026-12-07 = lundi, 2026-12-08 = mardi, 2026-12-09 = mercredi
  const stats = computeWrappedStats(
    {
      years: [
        { year: 2025, commits: 40 },
        { year: 2026, commits: 1234 },
      ],
      streak: { current: 3, longest: 21 },
      languages: [{ name: "Python", pct: 67.6 }],
      repoCount: 5,
      days: [
        { date: "2026-12-07", count: 2 },
        { date: "2026-12-08", count: 9 },
        { date: "2026-12-09", count: 5 },
        { date: "2026-12-10", count: 0 },
      ],
    },
    [repo("a", { stargazerCount: 2 }), repo("b", { stargazerCount: 1 })]
  );
  assert.equal(stats.year, 2026);
  assert.equal(stats.commits, 1234);
  assert.equal(stats.activeDays, 3);
  assert.equal(stats.streakLongest, 21);
  assert.equal(stats.busiestWeekday, "mardi");
  assert.equal(stats.busiestWeekdayCount, 9);
  assert.equal(stats.bestDayCount, 9);
  assert.equal(stats.bestDayDate, "2026-12-08");
  assert.equal(stats.topLanguage, "Python");
  assert.equal(stats.topLanguagePct, 68);
  assert.equal(stats.starCount, 3);
});

test("buildBannerSvg : grille générée, pas de dégradé, thème clair différent du sombre", () => {
  const profile = {
    days: Array.from({ length: 182 }, (_, i) => ({
      date: `2026-07-${String((i % 28) + 1).padStart(2, "0")}`,
      count: i % 5,
    })),
  };
  const dark = buildBannerSvg(profile, "dark");
  const light = buildBannerSvg(profile, "light");
  assert.match(dark, /BEGY02300/);
  assert.doesNotMatch(dark, /linearGradient/);
  assert.match(dark, /<animate attributeName="opacity"/);
  // 26 × 7 cellules rendues
  assert.equal((dark.match(/<rect x="7\d\d"/g) || []).length >= 26, true);
  assert.notEqual(dark, light);
  assert.match(light, /#ffffff/);
});

test("buildProjectCardSvg : barres d'activité animées, barre de langages, pas de dégradé", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  const card = buildProjectCardSvg(
    repo("demo", {
      description: "Un outil pratique pour tester les cartes générées automatiquement.",
      homepageUrl: "https://demo.example.dev/",
      stargazerCount: 4,
      primaryLanguage: { name: "Python", color: "#3776ab" },
      languages: {
        edges: [
          { size: 750, node: { name: "Python", color: "#3776ab" } },
          { size: 250, node: { name: "HTML", color: "#e34f26" } },
        ],
      },
      defaultBranchRef: {
        target: {
          history: {
            nodes: [
              { committedDate: "2026-12-10T10:00:00Z" },
              { committedDate: "2026-12-01T10:00:00Z" },
              { committedDate: "2026-11-20T10:00:00Z" },
            ],
          },
        },
      },
    }),
    "dark",
    now
  );
  assert.match(card, /demo/);
  assert.match(card, /★ 4/);
  assert.match(card, /<animate attributeName="height"/);
  assert.match(card, /#3776ab/);
  assert.match(card, /demo\.example\.dev/);
  assert.doesNotMatch(card, /linearGradient/);
});

test("buildWrappedSvg : gros chiffres de l'année et tuiles animées", () => {
  const svg = buildWrappedSvg(
    {
      year: 2026,
      commits: 1234,
      activeDays: 87,
      streakCurrent: 3,
      streakLongest: 21,
      busiestWeekday: "mardi",
      busiestWeekdayCount: 42,
      bestDayCount: 9,
      bestDayDate: "2026-12-08",
      topLanguage: "Python",
      topLanguagePct: 68,
      repoCount: 5,
      starCount: 3,
    },
    "dark"
  );
  assert.match(svg, /GITHUB WRAPPED — 2026/);
  assert.match(svg, /1\s234/);
  assert.match(svg, /87/);
  assert.match(svg, /mardi/);
  assert.match(svg, /<animateTransform attributeName="transform" type="translate"/);
});

test("buildHorsEcranSvg : voiture en déplacement, avion en vol, pas de dégradé", () => {
  const svg = buildHorsEcranSvg("dark");
  assert.match(svg, /animateMotion/);
  assert.match(svg, /type="translate" values="-170 118;1030 118"/);
  assert.match(svg, /type="skewY"/);
  assert.match(svg, /Simulation de vol/);
  assert.doesNotMatch(svg, /linearGradient/);
  assert.notEqual(svg, buildHorsEcranSvg("light"));
});

test("updatedLine : mention discrète avec date en français", () => {
  const line = updatedLine(new Date("2026-12-11T13:32:00Z"));
  assert.match(line, /Mis à jour automatiquement à chaque changement/);
  assert.match(line, /11 décembre 2026/);
});
