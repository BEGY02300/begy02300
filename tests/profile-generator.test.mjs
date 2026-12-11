import assert from "node:assert/strict";
import test from "node:test";

const {
  buildBannerSvg,
  buildHorsEcranSvg,
  buildLowPolyPanel,
  buildProjectCardSvg,
  buildWrappedStoryHtml,
  buildWrappedSvg,
  computeCommitStats,
  dailyCountsLastYear,
  filterUserCommits,
  parisParts,
  sortProjects,
  truncateDescription,
  updatedLine,
} = await import("../.github/scripts/update-readme.mjs");

const repo = (name, extra = {}) => ({
  name,
  description: `Description de ${name}`,
  url: `https://github.com/BEGY02300/${name}`,
  homepageUrl: "",
  pushedAt: "2026-01-01T00:00:00Z",
  primaryLanguage: { name: "HTML" },
  ...extra,
});

test("sortProjects : activité la plus récente d'abord, plafond de 6", () => {
  const all = [
    repo("ancien", { pushedAt: "2026-01-01T00:00:00Z" }),
    repo("recent", { pushedAt: "2026-12-01T00:00:00Z" }),
    repo("milieu", { pushedAt: "2026-06-01T00:00:00Z" }),
  ];
  assert.deepEqual(sortProjects(all).map((r) => r.name), ["recent", "milieu", "ancien"]);
  const neuf = Array.from({ length: 9 }, (_, i) =>
    repo(`r${i}`, { pushedAt: `2026-01-${String(i + 1).padStart(2, "0")}T00:00:00Z` })
  );
  assert.equal(sortProjects(neuf).length, 6);
  assert.equal(sortProjects(neuf)[0].name, "r8");
});

test("truncateDescription : coupe sur un mot entier, jamais au milieu d'un mot", () => {
  assert.equal(truncateDescription("Court."), "Court.");
  const long = "word ".repeat(40).trim();
  const cut = truncateDescription(long, 50);
  assert.ok(cut.endsWith("…"));
  assert.ok(!cut.slice(0, -1).endsWith(" wor"));
  assert.equal(cut.slice(0, -1).trim().split(" ").pop(), "word");
});

test("parisParts : conversion Europe/Paris avec décalage hiver et été", () => {
  const winter = parisParts("2026-01-01T23:30:00Z"); // 00:30 le 2 janvier à Paris
  assert.equal(winter.dateKey, "2026-01-02");
  assert.equal(winter.hour, 0);
  const summer = parisParts("2026-07-01T22:30:00Z"); // 00:30 le 2 juillet (CEST)
  assert.equal(summer.dateKey, "2026-07-02");
  assert.equal(summer.hour, 0);
  const morning = parisParts("2026-12-08T07:00:00Z"); // 08:00 à Paris, un mardi
  assert.equal(morning.hour, 8);
  assert.equal(morning.weekday, 2);
});

test("filterUserCommits : bots exclus, e-mails du compte reconnus, SHA dédoublonnés, privés anonymisés", () => {
  const raw = [
    { sha: "a1", authorLogin: "BEGY02300", authorName: "Auguste", email: "a@example.com", date: "2026-12-08T07:00:00Z", repoName: "demo", private: false },
    { sha: "a1", authorLogin: "BEGY02300", authorName: "Auguste", email: "a@example.com", date: "2026-12-08T07:00:00Z", repoName: "demo", private: false },
    { sha: "b2", authorLogin: null, authorName: "BEGY02300", email: "c@example.com", date: "2026-12-08T21:00:00Z", repoName: "pixel-lab-snt", private: false },
    { sha: "c3", authorLogin: "github-actions[bot]", authorName: "github-actions[bot]", email: "bot@github.com", date: "2026-12-08T08:00:00Z", repoName: "demo", private: false },
    { sha: "d4", authorLogin: "quelquun", authorName: "Autre Personne", email: "a@example.com", date: "2026-12-09T07:00:00Z", repoName: "secret-prive", private: true },
  ];
  const filtered = filterUserCommits(raw);
  assert.deepEqual(filtered.map((c) => c.sha).sort(), ["a1", "b2", "d4"]);
  const prive = filtered.find((c) => c.sha === "d4");
  assert.equal(prive.repoName, null); // le nom d'un dépôt privé ne ressort jamais
  assert.equal(prive.private, true);
});

test("computeCommitStats : totaux année, heure/jour/mois les plus actifs, titre calculé", () => {
  const commits = [
    { sha: "1", date: "2026-12-08T07:00:00Z", repoName: "demo", private: false }, // mardi 8 h Paris
    { sha: "2", date: "2026-12-08T07:30:00Z", repoName: "demo", private: false },
    { sha: "3", date: "2026-12-09T23:00:00Z", repoName: "secret", private: true }, // jeudi 00 h Paris
    { sha: "4", date: "2025-06-01T07:00:00Z", repoName: "demo", private: false }, // hors année
  ];
  const stats = computeCommitStats(commits, {
    now: new Date("2026-12-11T12:00:00Z"),
    languages: [
      { name: "Python", pct: 67.6 },
      { name: "HTML", pct: 27.2 },
    ],
    scope: "public",
  });
  assert.equal(stats.year, 2026);
  assert.equal(stats.totalCommits, 3);
  assert.equal(stats.activeDays, 2);
  assert.equal(stats.busiestHour, 8);
  assert.equal(stats.busiestHourCount, 2);
  assert.equal(stats.busiestWeekday, "mardi");
  assert.equal(stats.bestDayDate, "2026-12-08");
  assert.equal(stats.busiestMonth, "décembre");
  assert.deepEqual(stats.topRepos, [{ name: "demo", count: 2 }]); // le dépôt privé n'est pas nommé
  assert.equal(stats.title, "Fidèle du mardi");
  assert.equal(stats.scope, "public");
});

test("computeCommitStats : titre « Oiseau de nuit » si la nuit domine", () => {
  const commits = Array.from({ length: 24 }, (_, i) => ({
    sha: `n${i}`,
    // 00 h à Paris le lendemain — échantillon au-dessus du seuil de 20 commits du titre.
    date: `2026-11-${String((i % 28) + 1).padStart(2, "0")}T23:${String(i % 60).padStart(2, "0")}:00Z`,
    repoName: "demo",
    private: false,
  }));
  const stats = computeCommitStats(commits, { now: new Date("2026-12-11T12:00:00Z") });
  assert.equal(stats.title, "Oiseau de nuit");
});

test("dailyCountsLastYear : 364 jours alignés sur la date de Paris", () => {
  const daily = dailyCountsLastYear(
    [{ sha: "x", date: "2026-12-11T07:00:00Z", repoName: "demo", private: false }],
    new Date("2026-12-11T12:00:00Z")
  );
  assert.equal(daily.length, 364);
  assert.equal(daily[daily.length - 1].date, "2026-12-11");
  assert.equal(daily[daily.length - 1].count, 1);
});

test("buildBannerSvg : grille 52×7, plus de slogan ni de tags, thèmes distincts", () => {
  const daily = Array.from({ length: 364 }, (_, i) => ({ date: "2026-01-01", count: i % 4 }));
  const dark = buildBannerSvg(daily, "dark");
  const light = buildBannerSvg(daily, "light");
  assert.match(dark, /BEGY02300/);
  assert.doesNotMatch(dark, /JE CRÉE|IA LOCALE/);
  assert.equal((dark.match(/<circle/g) || []).length, 364);
  assert.doesNotMatch(dark, /linearGradient/);
  assert.notEqual(dark, light);
});

test("buildProjectCardSvg : champs demandés uniquement, hauteur fixe, aucun dégradé", () => {
  const card = buildProjectCardSvg(
    repo("demo", {
      description: "Un outil pratique pour tester les cartes générées automatiquement par le script du profil.",
      homepageUrl: "https://demo.example.dev/",
      pushedAt: new Date().toISOString(),
      primaryLanguage: { name: "Python" },
    }),
    "dark"
  );
  assert.match(card, /demo/);
  assert.match(card, /Python/);
  assert.match(card, /demo\.example\.dev/);
  assert.match(card, /width="490" height="170"/);
  assert.doesNotMatch(card, /linearGradient|★/);
  const other = buildProjectCardSvg(repo("autre"), "dark");
  assert.match(other, /width="490" height="170"/);
});

test("buildWrappedSvg : titre calculé, scope affiché, pas de dégradé", () => {
  const svg = buildWrappedSvg(
    {
      year: 2026,
      scope: "public",
      totalCommits: 69,
      activeDays: 34,
      streakLongest: 3,
      busiestWeekday: "mardi",
      busiestHour: 8,
      bestDayDate: "2026-12-08",
      bestDayCount: 9,
      busiestMonth: "décembre",
      topRepos: [{ name: "demo", count: 12 }],
      topLanguages: [{ name: "Python", pct: 68 }],
      title: "Fidèle du mardi",
    },
    "dark"
  );
  assert.match(svg, /GITHUB WRAPPED — 2026/);
  assert.match(svg, /Fidèle du mardi/);
  assert.match(svg, /COMMITS PUBLICS/);
  assert.doesNotMatch(svg, /COMMITS — COMMITS/);
  assert.doesNotMatch(svg, /linearGradient/);
});

test("buildWrappedStoryHtml : slides, navigation clavier, aucun nom de dépôt privé possible", () => {
  const html = buildWrappedStoryHtml({
    year: 2026,
    scope: "public+private",
    totalCommits: 69,
    activeDays: 34,
    streakLongest: 3,
    streakCurrent: 2,
    busiestWeekday: "mardi",
    busiestWeekdayCount: 20,
    weekdayCounts: [3, 2, 20, 0, 16, 13, 15],
    busiestHour: 8,
    busiestHourCount: 16,
    hourCounts: Array.from({ length: 24 }, (_, h) => (h === 8 ? 16 : 0)),
    nightShare: 0.39,
    weekendShare: 0.26,
    bestDayDate: "2026-12-08",
    bestDayCount: 9,
    busiestMonth: "décembre",
    busiestMonthCount: 30,
    topRepos: [{ name: "demo", count: 29 }],
    topLanguages: [{ name: "Python", pct: 68 }],
    title: "Fidèle du mardi",
  });
  assert.match(html, /class="slide on"/);
  assert.match(html, /ArrowRight/);
  assert.match(html, /salut|Fidèle du mardi/);
  assert.match(html, /publics \+ privés \(noms masqués\)/);
  // Le graphique suit l'ordre lundi→dimanche avec les bons comptes :
  // mardi (index 2 du tableau dimanche-etc.) doit afficher 20 sous « mar ».
  assert.match(html, /<span>mar<\/span><b>20<\/b>/);
  assert.match(html, /<span>lun<\/span><b>2<\/b>/);
  assert.doesNotMatch(html, /commits commits publics/);
  assert.doesNotMatch(html, /<script src=/);
});

test("buildHorsEcranSvg : panneaux low poly à facettes, roues et réacteurs animés, aucune marque", () => {
  const svg = buildHorsEcranSvg("dark");
  assert.match(svg, /<polygon/);
  assert.match(svg, /type="rotate" from="0" to="360"/);
  assert.match(svg, /Simulation de vol/);
  assert.match(svg, /Sport automobile/);
  assert.doesNotMatch(svg, /linearGradient/);
  assert.doesNotMatch(svg, /Audi|Airbus/);
  assert.notEqual(svg, buildHorsEcranSvg("light"));
});

test("buildLowPolyPanel : le porteur a ses 4 réacteurs, nez à droite", () => {
  const vol = buildLowPolyPanel("vol", "dark");
  assert.equal((vol.match(/<ellipse cx="20"/g) || []).length, 4);
  const sport = buildLowPolyPanel("sport", "dark");
  assert.match(sport, /<circle r="26"/);
});

test("updatedLine : mention discrète avec date en français", () => {
  const line = updatedLine(new Date("2026-12-11T13:32:00Z"));
  assert.match(line, /Mis à jour automatiquement à chaque changement/);
  assert.match(line, /11 décembre 2026/);
});
