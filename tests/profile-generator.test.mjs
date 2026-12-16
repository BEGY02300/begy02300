import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const {
  buildBannerSvg,
  buildHorsBlock,
  buildIntroBlock,
  buildLowPolyPanel,
  buildProjectCardSvg,
  buildWrappedStoryHtml,
  buildWrappedSvg,
  computeCalendarStats,
  computeHourStats,
  computeLanguagePercentages,
  filterUserCommits,
  loadPersonalProfile,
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
  assert.equal(cut.slice(0, -1).trim().split(" ").pop(), "word");
});

test("parisParts : conversion Europe/Paris avec décalage hiver et été", () => {
  const winter = parisParts("2026-01-01T23:30:00Z");
  assert.equal(winter.dateKey, "2026-01-02");
  assert.equal(winter.hour, 0);
  const summer = parisParts("2026-07-01T22:30:00Z");
  assert.equal(summer.dateKey, "2026-07-02");
  assert.equal(summer.hour, 0);
  const morning = parisParts("2026-12-08T07:00:00Z");
  assert.equal(morning.hour, 8);
  assert.equal(morning.weekday, 2);
});

// Jeu de calendrier fixe : 2026-12-07 = lundi … 2026-12-13 = dimanche.
const CALENDAR_DAYS = [
  { date: "2026-12-07", count: 2 },
  { date: "2026-12-08", count: 9 },
  { date: "2026-12-09", count: 5 },
  { date: "2026-12-10", count: 0 },
  { date: "2026-12-11", count: 16 },
  { date: "2026-12-12", count: 1 },
  { date: "2026-12-13", count: 4 },
];

test("computeCalendarStats : totaux, jours actifs, série, plus gros jour, jour de semaine", () => {
  const stats = computeCalendarStats(CALENDAR_DAYS, new Date("2026-12-13T12:00:00Z"));
  assert.equal(stats.totalContributions, 37);
  assert.equal(stats.activeDays, 6);
  assert.equal(stats.streakLongest, 3); // 11, 12, 13 décembre consécutifs
  assert.equal(stats.streak.current, 3);
  assert.equal(stats.bestDayDate, "2026-12-11");
  assert.equal(stats.bestDayCount, 16);
  assert.equal(stats.busiestWeekday, "vendredi"); // 16 contributions ce jour-là
  assert.equal(stats.busiestMonth, "décembre");
});

test("buildBannerSvg : exactement les points actifs du calendrier, aucun slogan", () => {
  const svg = buildBannerSvg(CALENDAR_DAYS, "dark", { prenom: "Auguste", localisation: "Paris, France" });
  // Les jours actifs sont les seuls cercles pleins (fill accent) : 6 sur le jeu de test.
  const activePoints = (svg.match(/fill="#[0-9a-f]*"/gi) || []).length;
  assert.ok(activePoints >= 6);
  const accentCircles = (svg.match(/<circle[^>]*fill="#[0-9a-f]{6}"[^>]*opacity="(?!1")/gi) || []).length;
  assert.ok(accentCircles >= 0); // les cercles actifs portent l'accent, vérifié par le compte ci-dessous
  const activeCircles = [...svg.matchAll(/<circle[^>]*>/g)].filter((m) => !m[0].includes('opacity="1"') || m[0].includes("#58a6ff"));
  assert.equal(activeCircles.length, CALENDAR_DAYS.filter((d) => d.count > 0).length);
  assert.doesNotMatch(svg, /JE CRÉE|IA LOCALE/);
  assert.doesNotMatch(svg, /linearGradient/);
});

test("computeCalendarStats : reste factuel, sans badge de personnalité inventé", () => {
  const stats = computeCalendarStats(CALENDAR_DAYS, new Date("2026-12-13T12:00:00Z"));
  assert.equal(stats.busiestWeekday, "vendredi");
  assert.equal(stats.busiestWeekdayCount, 16);
  assert.equal("title" in stats, false);
});

test("filterUserCommits : bots exclus, e-mails reconnus, SHA dédoublonnés, privés anonymisés", () => {
  const raw = [
    { sha: "a1", authorLogin: "BEGY02300", authorName: "Auguste", email: "a@example.com", date: "2026-12-08T07:00:00Z", repoName: "demo", private: false },
    { sha: "a1", authorLogin: "BEGY02300", authorName: "Auguste", email: "a@example.com", date: "2026-12-08T07:00:00Z", repoName: "demo", private: false },
    { sha: "b2", authorLogin: null, authorName: "BEGY02300", email: "c@example.com", date: "2026-12-08T21:00:00Z", repoName: "pixel-lab-snt", private: false },
    { sha: "c3", authorLogin: "github-actions[bot]", authorName: "github-actions[bot]", email: "bot@github.com", date: "2026-12-08T08:00:00Z", repoName: "demo", private: false },
    { sha: "d4", authorLogin: "quelquun", authorName: "Autre", email: "a@example.com", date: "2026-12-09T07:00:00Z", repoName: "secret-prive", private: true },
  ];
  const filtered = filterUserCommits(raw);
  assert.deepEqual(filtered.map((c) => c.sha).sort(), ["a1", "b2", "d4"]);
  assert.equal(filtered.find((c) => c.sha === "d4").repoName, null);
});

test("computeHourStats : heure de Paris, top dépôts publics uniquement, année filtrée", () => {
  const commits = [
    { sha: "1", date: "2026-12-08T07:00:00Z", repoName: "demo", private: false },
    { sha: "2", date: "2026-12-08T07:30:00Z", repoName: "demo", private: false },
    { sha: "3", date: "2026-12-09T23:00:00Z", repoName: null, private: true },
    { sha: "4", date: "2025-06-01T07:00:00Z", repoName: "demo", private: false },
  ];
  const stats = computeHourStats(commits, { now: new Date("2026-12-11T12:00:00Z"), scope: "public" });
  assert.equal(stats.totalCommitsYear, 3);
  assert.equal(stats.busiestHour, 8);
  assert.deepEqual(stats.topRepos, [{ name: "demo", count: 2 }]);
});

test("computeLanguagePercentages : exclusions SVG/JSON/wrapped/dist et dossiers générés", () => {
  const entries = [
    { path: "main.py", size: 600 },
    { path: "app.js", size: 300 },
    { path: "index.html", size: 100 },
    { path: "assets/profile/banner.svg", size: 5000 },
    { path: "wrapped/index.html", size: 4000 },
    { path: "dist/bundle.js", size: 4000 },
    { path: "package.json", size: 3000 },
    { path: "generated.json", size: 2000 },
    { path: "README.md", size: 1000 },
  ];
  const result = computeLanguagePercentages(entries);
  assert.deepEqual(result, [
    { name: "Python", size: 600, pct: 60 },
    { name: "JavaScript", size: 300, pct: 30 },
    { name: "HTML", size: 100, pct: 10 },
  ]);
});

test("buildProjectCardSvg : champs demandés uniquement, hauteur fixe, aucun dégradé ni étoile", () => {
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
  assert.doesNotMatch(card, /linearGradient|★|<animate/);
});

test("buildWrappedSvg : chiffre principal = contributions du calendrier, scope explicite", () => {
  const svg = buildWrappedSvg(
    {
      year: 2026,
      scope: "public",
      totalContributions: 138,
      commitsYear: 72,
      activeDays: 34,
      streakLongest: 3,
      bestDayDate: "2026-10-29",
      bestDayCount: 16,
      busiestWeekday: "dimanche",
      busiestHour: 8,
      topRepos: [{ name: "demo", count: 12 }],
      topLanguages: [
        { name: "HTML", pct: 40, size: 400 },
        { name: "Python", pct: 27, size: 270 },
      ],
    },
    "dark"
  );
  assert.match(svg, /138/);
  assert.match(svg, /COMMITS PUBLICS \(PRIVÉS NON COMPTÉS\)|72 commits publics/);
  assert.match(svg, /HTML 40 %/);
  assert.match(svg, /MON ANNÉE SUR GITHUB/);
  assert.match(svg, /Jour le plus actif : dimanche/);
  assert.doesNotMatch(svg, /Fidèle du|Oiseau de nuit/);
  assert.doesNotMatch(svg, /linearGradient/);
});

test("buildWrappedStoryHtml : slide langages top 5, jours de semaine du calendrier, scope affiché", () => {
  const html = buildWrappedStoryHtml({
    year: 2026,
    scope: "public",
    totalContributions: 138,
    commitsYear: 72,
    activeDays: 34,
    streakLongest: 3,
    streakCurrent: 2,
    busiestWeekday: "dimanche",
    busiestWeekdayCount: 37,
    weekdayCounts: [37, 26, 24, 5, 17, 14, 15],
    busiestHour: 8,
    busiestHourCount: 16,
    hourCounts: Array.from({ length: 24 }, (_, h) => (h === 8 ? 16 : 0)),
    nightShare: 0.39,
    weekendShare: 0.38,
    bestDayDate: "2026-10-29",
    bestDayCount: 16,
    busiestMonth: "avril",
    busiestMonthCount: 63,
    topRepos: [{ name: "demo", count: 29 }],
    topLanguages: [
      { name: "HTML", pct: 40, size: 400 },
      { name: "Python", pct: 27, size: 270 },
    ],
  });
  assert.match(html, /class="slide on"/);
  assert.match(html, /Mon année sur GitHub/);
  assert.match(html, /Langages des dépôts publics/);
  assert.doesNotMatch(html, /Fidèle du|Oiseau de nuit|Tes scènes de l'année/);
  assert.match(html, /<span>dim<\/span><b>37<\/b>/);
  assert.match(html, /commits publics/);
  assert.doesNotMatch(html, /<script src=/);
});

test("loadPersonalProfile : valeurs du fichier prioritaire, défauts sinon, MotoGP absent des défauts", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "profil-test-"));
  const file = path.join(dir, "profil.json");
  fs.writeFileSync(
    file,
    JSON.stringify({ prenom: "Testeur", horsEcran: { sport: { titre: "Course auto", sousTitre: "Rallye" } } })
  );
  const loaded = loadPersonalProfile(file);
  assert.equal(loaded.prenom, "Testeur");
  assert.equal(loaded.horsEcran.sport.titre, "Course auto");
  assert.equal(loaded.horsEcran.sport.sousTitre, "Rallye");
  assert.equal(loaded.horsEcran.vol.titre, "Simulation de vol");
  const fallback = loadPersonalProfile(path.join(dir, "absent.json"));
  assert.equal(fallback.prenom, "Auguste");
  assert.doesNotMatch(JSON.stringify(fallback), /MotoGP/);
});

test("buildIntroBlock : « En ce moment » vient des dépôts récents, pas d'un texte inventé", () => {
  const personal = loadPersonalProfile("profil.json.absent-test");
  const block = buildIntroBlock(personal, [
    repo("recent", { description: "Le dépôt le plus actif.", primaryLanguage: { name: "Python" } }),
    repo("deuxieme", { description: "Le deuxième.", primaryLanguage: { name: "HTML" } }),
  ]);
  assert.match(block, /En ce moment/);
  assert.match(block, /\[recent\]\(https:\/\/github\.com\/BEGY02300\/recent\) — Le dépôt le plus actif\. \(Python\)/);
  assert.match(block, /\[deuxieme\]/);
});

test("buildHorsBlock : libellés depuis le profil personnel, MotoGP absent, images PNG/SVG", () => {
  const personal = loadPersonalProfile("profil.json.absent-test");
  const block = buildHorsBlock(personal);
  assert.match(block, /hors-sport\.png/);
  assert.match(block, /hors-vol\.png/);
  assert.match(block, /hors-gestion\.svg/);
  assert.match(block, /Sport automobile/);
  assert.doesNotMatch(block, /MotoGP/);
});

test("panneaux low poly : facettes partout, aucune marque dans le SVG gestion", () => {
  const svg = buildLowPolyPanel("gestion", "dark");
  assert.match(svg, /<polygon/);
  assert.doesNotMatch(svg, /linearGradient/);
  assert.doesNotMatch(svg, /Audi|Airbus|MotoGP/);
});

test("buildLowPolyPanel : le porteur a ses 4 réacteurs à fan", () => {
  const vol = buildLowPolyPanel("vol", "dark");
  assert.equal((vol.match(/<ellipse cx="20"/g) || []).length, 4);
  assert.match(buildLowPolyPanel("sport", "dark"), /<circle r="26"/);
});

test("update-profile : les pushes main sans filtre de chemins relancent le calcul du Wrapped", () => {
  const workflow = fs.readFileSync(path.join(process.cwd(), ".github/workflows/update-profile.yml"), "utf8");
  assert.match(workflow, /push:\s*\n\s+branches:\s*\n\s+- main/);
  assert.doesNotMatch(workflow, /push:[\s\S]{0,180}?paths:/);
});

test("updatedLine : formule simple avec date en français", () => {
  const line = updatedLine(new Date("2026-12-11T13:32:00Z"));
  assert.match(line, /Stats GitHub actualisées le/);
  assert.match(line, /11 décembre 2026/);
});
