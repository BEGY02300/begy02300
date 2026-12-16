import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const LOGIN = "BEGY02300";
const README = "README.md";
const OUT_DIR = "assets/profile";
const SANS = `-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif`;
const MONO = `ui-monospace, Consolas, monospace`;

// ---------- Utilitaires ----------

async function gql(query) {
  // GH_TOKEN (secret STATS_TOKEN, lecture seule tous dépôts) prime sur le jeton
  // d'installation du workflow : il permet de compter les contributions privées.
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (!token) throw new Error("GITHUB_TOKEN manquant");
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const nf = new Intl.NumberFormat("fr-FR");

export function replaceBlock(content, name, body) {
  const start = `<!-- ${name}-START -->`;
  const end = `<!-- ${name}-END -->`;
  if (!content.includes(start) || !content.includes(end)) {
    throw new Error(`Marqueurs ${name} introuvables dans le README`);
  }
  const re = new RegExp(`${start}[\\s\\S]*?${end}`);
  return content.replace(re, () => `${start}\n${body}\n${end}`);
}

function relTime(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (m < 60) return m < 2 ? "à l'instant" : `il y a ${m} min`;
  if (h < 24) return `il y a ${h} h`;
  if (d < 30) return `il y a ${d} j`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `il y a ${mo} mois`;
  const y = Math.floor(mo / 12);
  return `il y a ${y} an${y > 1 ? "s" : ""}`;
}

function streaks(days) {
  let longest = 0;
  let run = 0;
  for (const d of days) {
    if (d.count > 0) {
      run++;
      longest = Math.max(longest, run);
    } else run = 0;
  }
  let current = 0;
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--; // aujourd'hui pas encore compté
  for (; i >= 0 && days[i].count > 0; i--) current++;
  return { current, longest };
}

function wrap(text, max, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length <= max) cur = next;
    else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = lines[maxLines - 1].slice(0, max - 1).trimEnd() + "…";
  }
  return lines;
}

const sanitizeColor = (color, fallback) =>
  /^#[0-9a-f]{6}$/i.test(color || "") ? color : fallback;

const THEMES = {
  light: {
    bg: "#ffffff",
    border: "#d1d9e0",
    ink: "#1f2328",
    muted: "#59636e",
    accent: "#0969da",
    track: "#d8dee4",
    dim: "#57606a",
  },
  dark: {
    bg: "#0d1117",
    border: "#30363d",
    ink: "#e6edf3",
    muted: "#8b949e",
    accent: "#58a6ff",
    track: "#2b333f",
    dim: "#6e7681",
  },
};
const themeOf = (theme) => THEMES[theme] || THEMES.dark;

// ---------- Données GitHub ----------

const WEEKDAY_NAMES = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTH_NAMES = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

// Source de vérité unique des chiffres du calendrier : contributionsCollection
// GraphQL sur les 12 derniers mois glissants (la même fenêtre que le profil GitHub).
async function loadCalendar(now = new Date()) {
  const from = new Date(now.getTime() - 365 * 24 * 3600 * 1000).toISOString();
  const d = await gql(`query {
    user(login: "${LOGIN}") {
      contributionsCollection(from: "${from}") {
        totalCommitContributions
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount } }
        }
      }
    }
  }`);
  const cc = d.user.contributionsCollection;
  const todayKey = parisParts(now.toISOString())?.dateKey || now.toISOString().slice(0, 10);
  const days = cc.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .map((x) => ({ date: x.date, count: x.contributionCount }))
    .filter((day) => day.date >= from.slice(0, 10) && day.date <= todayKey)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  return {
    totalContributions: cc.contributionCalendar.totalContributions,
    totalCommitContributions: cc.totalCommitContributions,
    restrictedContributionsCount: cc.restrictedContributionsCount,
    days,
  };
}

export function computeCalendarStats(days, now = new Date()) {
  const year = parisParts(now.toISOString())?.year ?? now.getUTCFullYear();
  const weekdayCounts = new Array(7).fill(0);
  const monthCounts = new Array(12).fill(0);
  let bestDay = { date: "", count: 0 };
  for (const day of days) {
    const parsed = new Date(`${day.date}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime())) {
      weekdayCounts[parsed.getUTCDay()] += day.count;
      monthCounts[parsed.getUTCMonth()] += day.count;
    }
    if (day.count > bestDay.count) bestDay = { date: day.date, count: day.count };
  }
  let busiestWeekdayIndex = 0;
  weekdayCounts.forEach((count, i) => {
    if (count > weekdayCounts[busiestWeekdayIndex]) busiestWeekdayIndex = i;
  });
  let busiestMonthIndex = 0;
  monthCounts.forEach((count, i) => {
    if (count > monthCounts[busiestMonthIndex]) busiestMonthIndex = i;
  });
  const total = days.reduce((sum, d) => sum + d.count, 0);
  const weekendShare = total ? (weekdayCounts[0] + weekdayCounts[6]) / total : 0;
  const streakResult = streaks(days.map((d) => ({ count: d.count })));
  return {
    year,
    totalContributions: total,
    activeDays: days.filter((d) => d.count > 0).length,
    streak: streakResult,
    streakLongest: streakResult.longest,
    streakCurrent: streakResult.current,
    bestDayDate: bestDay.date,
    bestDayCount: bestDay.count,
    weekdayCounts,
    busiestWeekday: WEEKDAY_NAMES[busiestWeekdayIndex],
    busiestWeekdayCount: weekdayCounts[busiestWeekdayIndex] || 0,
    weekendShare,
    busiestMonth: MONTH_NAMES[busiestMonthIndex],
    busiestMonthCount: monthCounts[busiestMonthIndex] || 0,
    monthCounts,
  };
}

const REPO_FIELDS = `
  name description url homepageUrl pushedAt
  primaryLanguage { name }
  defaultBranchRef { name }`;

// Tri des projets du profil : activité la plus récente d'abord (pushedAt descendant), plafond 6.
export function sortProjects(all) {
  return [...all]
    .sort((a, b) => (a.pushedAt < b.pushedAt ? 1 : a.pushedAt > b.pushedAt ? -1 : 0))
    .slice(0, 6);
}

async function projectRepos() {
  const d = await gql(`query {
    user(login: "${LOGIN}") {
      repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
        nodes { ${REPO_FIELDS} }
      }
    }
  }`);
  return sortProjects(d.user.repositories.nodes);
}

// ---------- Dataset de commits (UNIQUEMENT pour l'heure de la journée et le top dépôts) ----------

function statsToken() {
  return process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "";
}

async function fetchRestJson(path) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${statsToken()}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "begy02300-profile-generator",
    },
  });
  if (res.status === 409) return []; // dépôt vide : aucun commit, pas une erreur
  if (!res.ok) {
    const err = new Error(`GitHub REST ${res.status} sur ${path}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

const USER_NAMES = new Set(["begy02300", "auguste"]);

export function isUserCommit(raw) {
  const login = (raw.authorLogin || "").toLowerCase();
  const name = (raw.authorName || "").trim().toLowerCase();
  const email = (raw.email || "").toLowerCase();
  if (login.endsWith("[bot]") || name.includes("[bot]") || email.includes("[bot]@")) return false;
  return login === LOGIN.toLowerCase() || USER_NAMES.has(name);
}

// Filtre les commits de l'utilisateur (pseudo, noms connus, puis e-mails
// découverts sur ces commits-là), exclut les bots et dédoublonne par SHA.
// Les dépôts privés entrent dans les totaux mais leur nom ne ressort jamais :
// repoName vaut null pour eux.
export function filterUserCommits(rawEntries) {
  const emails = new Set();
  for (const raw of rawEntries) {
    if (isUserCommit(raw) && raw.email) emails.add(raw.email.toLowerCase());
  }
  const bySha = new Map();
  for (const raw of rawEntries) {
    const email = (raw.email || "").toLowerCase();
    const keep = isUserCommit(raw) || emails.has(email);
    if (!keep || !raw.sha || bySha.has(raw.sha)) continue;
    bySha.set(raw.sha, {
      sha: raw.sha,
      date: raw.date,
      repoName: raw.private ? null : raw.repoName,
      private: Boolean(raw.private),
    });
  }
  return [...bySha.values()];
}

async function fetchCommitDataset(publicRepos, now = new Date()) {
  const wantPrivate =
    process.env.STATS_TOKEN_CONFIGURED === "true" && Boolean(process.env.GH_TOKEN);
  let repoEntries = publicRepos.map((r) => ({
    name: r.name,
    branch: r.defaultBranchRef?.name || "main",
    private: false,
  }));
  let scope = "public";

  if (wantPrivate) {
    try {
      const all = await fetchRestJson("/user/repos?affiliation=owner&per_page=100");
      if (Array.isArray(all) && all.length) {
        repoEntries = all
          .filter((r) => !r.fork)
          .map((r) => ({
            name: r.name,
            branch: r.default_branch || "main",
            private: Boolean(r.private),
          }));
        scope = "public+private";
      }
    } catch (err) {
      console.warn(`Stats privées indisponibles (${err.message}) ; repli sur les dépôts publics.`);
    }
  }

  const since = new Date(now.getTime() - 365 * 24 * 3600 * 1000).toISOString();
  const raw = [];
  for (const entry of repoEntries) {
    for (let page = 1; page <= 3; page++) {
      let commits;
      try {
        commits = await fetchRestJson(
          `/repos/${LOGIN}/${encodeURIComponent(entry.name)}/commits?since=${encodeURIComponent(since)}&per_page=100&page=${page}`
        );
      } catch (err) {
        console.warn(`Commits illisibles pour un dépôt (${err.message}) ; ignoré.`);
        break;
      }
      if (!Array.isArray(commits) || !commits.length) break;
      for (const commit of commits) {
        raw.push({
          sha: commit.sha,
          authorLogin: commit.author?.login || "",
          authorName: commit.commit?.author?.name || "",
          email: commit.commit?.author?.email || "",
          date: commit.commit?.author?.date || "",
          repoName: entry.name,
          private: entry.private,
        });
      }
      if (commits.length < 100) break;
    }
  }
  return { commits: filterUserCommits(raw), scope, repoEntries };
}

export function parisParts(isoDate) {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return null;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Paris",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .filter((p) => p.type !== "literal")
      .map((p) => [p.type, p.value])
  );
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const hour = Number(parts.hour) % 24;
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    year,
    month,
    day,
    hour,
    weekday,
  };
}

// Heures (dataset REST) : uniquement pour l'heure la plus active, la nuit et le top dépôts publics.
export function computeHourStats(commits, { now = new Date(), scope = "public" } = {}) {
  const year = parisParts(now.toISOString())?.year ?? now.getUTCFullYear();
  const hourCounts = new Array(24).fill(0);
  const repoCounts = new Map();
  let totalYear = 0;
  let nightCount = 0;
  let morningCount = 0;

  for (const commit of commits) {
    const parts = parisParts(commit.date);
    if (!parts || parts.year !== year) continue;
    totalYear++;
    hourCounts[parts.hour]++;
    if (parts.hour >= 22 || parts.hour < 5) nightCount++;
    if (parts.hour >= 5 && parts.hour < 10) morningCount++;
    if (commit.repoName && !commit.private) {
      repoCounts.set(commit.repoName, (repoCounts.get(commit.repoName) || 0) + 1);
    }
  }

  let busiestHour = 0;
  hourCounts.forEach((count, i) => {
    if (count > hourCounts[busiestHour]) busiestHour = i;
  });

  return {
    year,
    scope,
    totalCommitsYear: totalYear,
    hourCounts,
    busiestHour,
    busiestHourCount: hourCounts[busiestHour] || 0,
    nightShare: totalYear ? nightCount / totalYear : 0,
    morningShare: totalYear ? morningCount / totalYear : 0,
    topRepos: [...repoCounts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1))
      .slice(0, 5),
  };
}

// Titre amusant : calculé uniquement depuis les chiffres affichés à côté de lui.
export function computeTitle({ busiestWeekday, nightShare = 0, morningShare = 0, weekendShare = 0, sampleTotal = 0 }) {
  if (sampleTotal >= 20 && nightShare >= 0.5) return "Oiseau de nuit";
  if (sampleTotal >= 20 && morningShare >= 0.4) return "Lève-tôt";
  if (sampleTotal >= 20 && weekendShare >= 0.6) return "Esprit du week-end";
  return `Fidèle du ${busiestWeekday}`;
}

// ---------- Langages (pourcentages, fichiers générés exclus) ----------

export const LANGUAGE_BY_EXTENSION = {
  py: "Python",
  js: "JavaScript",
  mjs: "JavaScript",
  cjs: "JavaScript",
  ts: "TypeScript",
  tsx: "TypeScript",
  html: "HTML",
  htm: "HTML",
  css: "CSS",
  sh: "Shell",
  ps1: "PowerShell",
  java: "Java",
  go: "Go",
  rs: "Rust",
  rb: "Ruby",
  php: "PHP",
};

export function computeLanguagePercentages(entries, limit = 5) {
  const totals = new Map();
  let total = 0;
  for (const entry of entries) {
    const path = entry.path || "";
    const segments = path.split("/");
    if (segments.includes("wrapped") || segments.includes("dist")) continue;
    if (path.startsWith("assets/profile/")) continue;
    const ext = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
    if (ext === "svg" || ext === "json") continue; // fichiers générés exclus
    const language = LANGUAGE_BY_EXTENSION[ext];
    if (!language) continue;
    const size = entry.size || 0;
    totals.set(language, (totals.get(language) || 0) + size);
    total += size;
  }
  if (!total) return [];
  return [...totals.entries()]
    .map(([name, size]) => ({ name, size, pct: Math.round((size / total) * 1000) / 10 }))
    .sort((a, b) => b.size - a.size)
    .slice(0, limit);
}

async function fetchLanguageStats(repoEntries) {
  const allEntries = [];
  for (const entry of repoEntries) {
    try {
      const tree = await fetchRestJson(
        `/repos/${LOGIN}/${encodeURIComponent(entry.name)}/git/trees/${encodeURIComponent(entry.branch)}?recursive=1`
      );
      if (Array.isArray(tree?.tree)) allEntries.push(...tree.tree);
    } catch (err) {
      console.warn(`Arbre illisible pour un dépôt (${err.message}) ; ignoré pour les langages.`);
    }
  }
  return computeLanguagePercentages(allEntries, 5);
}

// ---------- Textes personnels : profil.json (modifié par l'utilisateur) ----------

export const PERSONAL_DEFAULTS = {
  prenom: "Auguste",
  localisation: "Paris, France",
  intro:
    "Je m'appelle Auguste, je vis en France et j'apprends le développement en construisant des choses : des sites statiques, des scripts, des outils, et de l'IA qui tourne sur ma propre machine. Le reste du temps, j'imprime en 3D, je regarde la F1 ou je vole sur Flight Simulator.",
  siteLibelle: "mon site",
  siteDescription: "projets, plateformes de jeu et comptes, hébergé en direct sur Cloudflare",
  siteUrl: "https://begy02300-8dv.pages.dev/",
  horsEcran: {
    sport: { titre: "Sport automobile", sousTitre: "F1 · WRC · Le Mans" },
    vol: { titre: "Simulation de vol", sousTitre: "Microsoft Flight Simulator · aviation" },
    gestion: { titre: "Simulation & gestion", sousTitre: "Construire · gérer · optimiser" },
  },
};

export function loadPersonalProfile(filePath = "profil.json") {
  let parsed = {};
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    parsed = {};
  }
  return {
    ...PERSONAL_DEFAULTS,
    ...parsed,
    horsEcran: {
      sport: { ...PERSONAL_DEFAULTS.horsEcran.sport, ...(parsed.horsEcran?.sport || {}) },
      vol: { ...PERSONAL_DEFAULTS.horsEcran.vol, ...(parsed.horsEcran?.vol || {}) },
      gestion: { ...PERSONAL_DEFAULTS.horsEcran.gestion, ...(parsed.horsEcran?.gestion || {}) },
    },
  };
}

// ---------- Bannière générée (grille de contributions réelle) ----------

export function buildBannerSvg(calendarDays, theme = "dark", personal = {}) {
  const c = themeOf(theme);
  const days = calendarDays || [];
  const cols = Math.ceil(days.length / 7) || 52;
  const pitch = Math.min(8.4, 444 / cols);
  const cell = Math.max(4.5, pitch - 2.4);
  const gridX = 1144 - cols * pitch;
  const gridY = 96;
  let cells = "";
  days.forEach((day, index) => {
    const col = Math.floor(index / 7);
    const row = index % 7;
    const cx = gridX + col * pitch + pitch / 2;
    const cy = gridY + row * pitch + pitch / 2;
    const count = day.count || 0;
    const r = count === 0 ? cell * 0.34 : count === 1 ? cell * 0.5 : count === 2 ? cell * 0.62 : cell * 0.75;
    const opacity = count === 0 ? 1 : count === 1 ? 0.45 : count === 2 ? 0.7 : 1;
    const anim =
      count > 0
        ? `<animate attributeName="opacity" values="${opacity};${Math.min(1, opacity + 0.25)};${opacity}" dur="3.2s" begin="${(((col + row) % 12) * 0.22).toFixed(2)}s" repeatCount="indefinite"/>`
        : "";
    cells += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${count === 0 ? c.track : c.accent}" opacity="${opacity}">${anim}</circle>`;
  });
  const prenom = (personal.prenom || "Auguste").toUpperCase();
  const localisation = (personal.localisation || "Paris, France").toUpperCase();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="240" viewBox="0 0 1200 240" role="img" aria-label="${esc(prenom)} BEGY02300, ${esc(localisation)}">
<rect width="1200" height="240" fill="${c.bg}"/>
<rect x="0" y="0" width="10" height="240" fill="${c.accent}"/>
<text x="56" y="62" font-family="${MONO}" font-size="15" letter-spacing="3" fill="${c.muted}">${esc(prenom)} — ${esc(localisation)}</text>
<text x="52" y="158" font-family="'Arial Narrow', 'Helvetica Neue', Arial, sans-serif" font-size="116" font-weight="800" letter-spacing="-1" fill="${c.ink}">BEGY02300</text>
${cells}
</svg>
`;
}

// ---------- Cartes projets (même grille, mêmes champs partout) ----------

// Coupe propre : jamais d'ellipse au milieu d'un mot.
export function truncateDescription(text, maxChars = 112) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const cut = clean.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export function buildProjectCardSvg(repo, theme = "dark") {
  const c = themeOf(theme);
  const W = 490;
  const H = 170;
  const description = truncateDescription(repo.description || "Pas de description pour le moment.");
  const lines = wrap(description, 56, 2);
  const rel = repo.pushedAt ? relTime(repo.pushedAt) : "";
  const domain = (repo.homepageUrl || "").replace(/^https?:\/\//i, "").replace(/\/$/, "");

  let s = "";
  s += `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="10" fill="${c.bg}" stroke="${c.border}"/>`;
  s += `<text x="22" y="40" font-family="${SANS}" font-size="19" font-weight="700" fill="${c.ink}">${esc(repo.name)}</text>`;
  lines.forEach((line, i) => {
    s += `<text x="22" y="${72 + i * 21}" font-family="${SANS}" font-size="13.5" fill="${c.dim}">${esc(line)}</text>`;
  });
  s += `<line x1="22" y1="122" x2="468" y2="122" stroke="${c.border}" stroke-width="1"/>`;
  const meta = [];
  if (repo.primaryLanguage?.name) meta.push(esc(repo.primaryLanguage.name));
  if (rel) meta.push(esc(rel));
  s += `<text x="22" y="148" font-family="${MONO}" font-size="12.5" fill="${c.muted}">${meta.join(" · ")}</text>`;
  if (domain && /^https:\/\//i.test(repo.homepageUrl || "")) {
    const label = domain.length > 26 ? `${domain.slice(0, 25)}…` : domain;
    s += `<a href="${esc(repo.homepageUrl)}" target="_blank" rel="noopener noreferrer"><text x="468" y="148" text-anchor="end" font-family="${MONO}" font-size="12.5" fill="${c.accent}">${esc(label)}</text></a>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Projet ${esc(repo.name)} : ${esc(description)}">
${s}
</svg>
`;
}

function projectsPictureBlock(repos) {
  if (!repos.length) return "_Aucun projet à afficher pour le moment._";
  const items = repos.map((r, i) => {
    const alt = `Projet ${r.name} — ${truncateDescription(r.description || "", 110)}`;
    return `<a href="${esc(r.url)}"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/profile/project-${i}-dark.svg"><img alt="${esc(alt)}" src="assets/profile/project-${i}-light.svg" width="49%"></picture></a>`;
  });
  return `<div align="left">\n${items.join("\n")}\n</div>`;
}

// ---------- Bandeau « GitHub Wrapped » ----------

export const LANGUAGE_COLORS = {
  Python: "#3572a5",
  JavaScript: "#f1e05a",
  TypeScript: "#3178c6",
  HTML: "#e34c26",
  CSS: "#563d7c",
  Shell: "#89e051",
  PowerShell: "#012456",
  Java: "#b07219",
  Go: "#00add8",
  Rust: "#dea584",
  Ruby: "#701516",
  PHP: "#4f5d95",
};

export function scopeLabel(scope) {
  return scope === "public+private"
    ? "publics + privés (noms masqués)"
    : "publics";
}

export function buildWrappedSvg(stats, theme = "dark") {
  const c = themeOf(theme);
  const commitsYear = stats.commitsYear ?? stats.totalCommitsYear ?? 0;
  const scopeText =
    stats.scope === "public+private"
      ? "publics + privés (noms masqués)"
      : "publics (privés non comptés)";
  const tiles = [
    { value: nf.format(stats.activeDays), labelA: "JOURS ACTIFS", labelB: "calendrier GitHub" },
    { value: `${nf.format(stats.streakLongest)} j`, labelA: "RECORD DE SÉRIE", labelB: "jours consécutifs" },
    {
      value: stats.bestDayDate
        ? `${Number(stats.bestDayDate.slice(8, 10))} ${MONTH_NAMES[Number(stats.bestDayDate.slice(5, 7)) - 1]}`
        : "—",
      labelA: "PLUS GROS JOUR",
      labelB: `${nf.format(stats.bestDayCount)} contributions`,
    },
  ];
  const tileX = [360, 540, 720];
  let tilesSvg = "";
  tiles.forEach((tile, i) => {
    const x = tileX[i];
    const begin = (0.2 + i * 0.18).toFixed(2);
    tilesSvg += `<g><animate attributeName="opacity" values="0;1" dur="0.6s" begin="${begin}s" fill="freeze"/><animateTransform attributeName="transform" type="translate" values="0 14;0 0" dur="0.6s" begin="${begin}s" fill="freeze"/>`;
    tilesSvg += `<line x1="${x - 24}" y1="66" x2="${x - 24}" y2="150" stroke="${c.border}" stroke-width="1"/>`;
    tilesSvg += `<text x="${x}" y="106" font-family="${SANS}" font-size="32" font-weight="700" fill="${c.ink}">${esc(tile.value)}</text>`;
    tilesSvg += `<text x="${x}" y="130" font-family="${MONO}" font-size="11.5" letter-spacing="1.5" fill="${c.accent}">${esc(tile.labelA)}</text>`;
    tilesSvg += `<text x="${x}" y="150" font-family="${MONO}" font-size="11.5" fill="${c.muted}">${esc(tile.labelB)}</text>`;
    tilesSvg += `</g>`;
  });

  const topRepo = stats.topRepos?.[0];
  const bottomParts = [
    topRepo ? `top dépôt : ${topRepo.name} (${nf.format(topRepo.count)} commits)` : null,
    `mois le plus actif : ${stats.busiestMonth}`,
    stats.topLanguages?.[0] ? `langage n°1 : ${stats.topLanguages[0].name}` : null,
  ].filter(Boolean);

  let langBar = "";
  let legend = "";
  let cursorX = 36;
  for (const lang of stats.topLanguages || []) {
    const w = (lang.pct / 100) * 928;
    const color = LANGUAGE_COLORS[lang.name] || c.muted;
    if (w > 1) langBar += `<rect x="${cursorX.toFixed(1)}" y="192" width="${Math.max(w - 2, 1).toFixed(1)}" height="10" rx="3" fill="${color}"/>`;
    legend += `<tspan fill="${color}">●</tspan><tspan fill="${c.muted}"> ${esc(lang.name)} ${lang.pct} %  </tspan>`;
    cursorX += w;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="248" viewBox="0 0 1000 248" role="img" aria-label="GitHub Wrapped ${stats.year} : ${nf.format(stats.totalContributions)} contributions, titre ${esc(stats.title)}, ${nf.format(stats.activeDays)} jours actifs, record de série ${nf.format(stats.streakLongest)} jours, jour le plus actif ${esc(stats.busiestWeekday)}, heure la plus active ${stats.busiestHour} h, ${nf.format(stats.commitsYear ?? stats.totalCommitsYear ?? 0)} commits ${esc(scopeLabel(stats.scope))}">
<rect x="0.5" y="0.5" width="999" height="247" rx="12" fill="${c.bg}" stroke="${c.border}"/>
<g><animate attributeName="opacity" values="0;1" dur="0.6s" fill="freeze"/>
<text x="36" y="52" font-family="${MONO}" font-size="15" letter-spacing="3" fill="${c.accent}">GITHUB WRAPPED — ${stats.year}</text>
<text x="964" y="52" text-anchor="end" font-family="${SANS}" font-size="21" font-weight="700" font-style="italic" fill="${c.accent}">« ${esc(stats.title)} »</text>
<text x="36" y="126" font-family="${SANS}" font-size="76" font-weight="800" fill="${c.ink}">${nf.format(stats.totalContributions)}</text>
<text x="36" y="152" font-family="${MONO}" font-size="12.5" letter-spacing="1.5" fill="${c.muted}">CONTRIBUTIONS — 12 DERNIERS MOIS</text>
<text x="36" y="174" font-family="${MONO}" font-size="12.5" fill="${c.muted}">dont ${nf.format(commitsYear)} commits ${esc(scopeText)}</text>
</g>
${tilesSvg}
<line x1="36" y1="186" x2="964" y2="186" stroke="${c.border}" stroke-width="1"/>
${langBar}
<text x="500" y="222" text-anchor="middle" font-family="${MONO}" font-size="13">${legend}</text>
<text x="500" y="242" text-anchor="middle" font-family="${MONO}" font-size="12" fill="${c.muted}">${esc(bottomParts.join(" · "))} — <tspan fill="${c.accent}">récit complet : begy02300-8dv.pages.dev/wrapped</tspan></text>
</svg>
`;
}

function wrappedPictureBlock(stats) {
  const alt = `GitHub Wrapped ${stats.year} : ${nf.format(stats.totalContributions)} contributions, ${nf.format(stats.commitsYear ?? stats.totalCommitsYear ?? 0)} commits ${scopeLabel(stats.scope)}, titre ${stats.title}, ${nf.format(stats.activeDays)} jours actifs, record de série ${nf.format(stats.streakLongest)} jours, jour le plus actif ${stats.busiestWeekday} et heure la plus active ${stats.busiestHour} h`;
  return `<a href="https://begy02300-8dv.pages.dev/wrapped/"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/profile/wrapped-dark.svg"><img alt="${esc(alt)}" src="assets/profile/wrapped-light.svg" width="100%"></picture></a>`;
}

// ---------- Blocs de texte : personnel (profil.json) et factuel (API) ----------

export function buildIntroBlock(personal, projects) {
  const recent = (projects || []).slice(0, 3);
  const nowLines = recent
    .map((r) => {
      const lang = r.primaryLanguage?.name ? ` (${esc(r.primaryLanguage.name)})` : "";
      return `  - [${esc(r.name)}](${esc(r.url)}) — ${esc(truncateDescription(r.description || "Pas de description pour le moment.", 90))}${lang}`;
    })
    .join("\n");
  return `${esc(personal.intro)}

- **En ce moment** :
${nowLines}
- **Me trouver** : [${esc(personal.siteLibelle)}](${esc(personal.siteUrl)}) — ${esc(personal.siteDescription)}`;
}

export function buildHorsBlock(personal) {
  const h = personal.horsEcran;
  const cell = (img, entry) =>
    `<td align="center"><img alt="${esc(entry.titre)}" src="${img}" width="100%"><br><strong>${esc(entry.titre)}</strong><br><sub>${esc(entry.sousTitre)}</sub></td>`;
  return `<table>\n<tr>\n${cell("assets/profile/hors-sport.png", h.sport)}\n${cell("assets/profile/hors-vol.png", h.vol)}\n${cell("assets/profile/hors-gestion.svg", h.gestion)}\n</tr>\n</table>`;
}

// ---------- Page « histoire » du Wrapped (site Cloudflare) ----------

export function buildWrappedStoryHtml(stats) {
  const weekdayMax = Math.max(...stats.weekdayCounts, 1);
  const hourMax = Math.max(...stats.hourCounts, 1);
  const weekdayBars = [1, 2, 3, 4, 5, 6, 0]
    .map((dayIndex) => {
      const name = WEEKDAY_NAMES[dayIndex]; // lundi en premier, dimanche en dernier
      const count = stats.weekdayCounts[dayIndex];
      const h = Math.round((count / weekdayMax) * 120);
      return `<div class="col"><div class="bar" style="height:${Math.max(h, 3)}px"></div><span>${name.slice(0, 3)}</span><b>${count}</b></div>`;
    })
    .join("");
  const hourBars = stats.hourCounts
    .map((count, i) => `<div class="col hour" title="${i} h : ${count}"><div class="bar" style="height:${Math.max(Math.round((count / hourMax) * 84), 2)}px"></div><span>${i}</span></div>`)
    .join("");
  const topRepos = stats.topRepos.length
    ? stats.topRepos
        .map(
          (r, i) =>
            `<li><span class="rank">${i + 1}</span><span class="repo-name">${esc(r.name)}</span><span class="bar-track"><span class="bar-fill" style="width:${Math.round((r.count / stats.topRepos[0].count) * 100)}%"></span></span><b>${nf.format(r.count)}</b></li>`
        )
        .join("")
    : `<li><span class="repo-name">Aucun commit compté cette année pour le moment.</span></li>`;
  const topLangs = stats.topLanguages.length
    ? stats.topLanguages
        .map(
          (l, i) =>
            `<li><span class="rank">${i + 1}</span><span class="repo-name">${esc(l.name)}</span><span class="bar-track"><span class="bar-fill" style="width:${Math.round((l.pct / stats.topLanguages[0].pct) * 100)}%"></span></span><b>${l.pct} %</b></li>`
        )
        .join("")
    : `<li><span class="repo-name">Pas encore de langage dominant cette année.</span></li>`;
  const nightPct = Math.round(stats.nightShare * 100);
  const weekendPct = Math.round(stats.weekendShare * 100);
  const scopeText = scopeLabel(stats.scope);

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>GitHub Wrapped ${stats.year} — Auguste BEGY02300</title>
<meta name="description" content="Le bilan ${stats.year} de BEGY02300 en mode histoire : ${nf.format(stats.totalContributions)} contributions, ${nf.format(stats.commitsYear ?? stats.totalCommitsYear ?? 0)} commits ${esc(scopeText)}, ${nf.format(stats.activeDays)} jours actifs, titre : ${esc(stats.title)}.">
<meta name="theme-color" content="#0d1117">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%230d1117'/%3E%3Ctext x='32' y='44' font-family='sans-serif' font-weight='800' font-size='30' fill='%2358a6ff' text-anchor='middle'%3EW%3C/text%3E%3C/svg%3E">
<style>
:root { color-scheme: dark; --bg:#0d1117; --panel:#131a24; --ink:#e6edf3; --muted:#8b949e; --accent:#58a6ff; --accent2:#f778ba; --accent3:#3fb950; --line:#30363d; }
* { box-sizing:border-box; }
body { margin:0; background:var(--bg); color:var(--ink); font-family:system-ui,-apple-system,"Segoe UI",sans-serif; overflow:hidden; }
.progress { position:fixed; top:0; left:0; right:0; display:flex; gap:6px; padding:14px 16px; z-index:10; }
.progress button { flex:1; height:5px; border:0; border-radius:99px; background:#2a3342; cursor:pointer; padding:0; }
.progress button.on { background:var(--accent); }
.slide { min-height:100svh; display:none; flex-direction:column; align-items:center; justify-content:center; text-align:center; padding:72px 24px 96px; }
.slide.on { display:flex; }
.slide .kicker { font-family:ui-monospace,Consolas,monospace; letter-spacing:3px; font-size:13px; color:var(--accent); margin:0 0 14px; text-transform:uppercase; }
.slide h1 { font-size:clamp(2rem,10vw,5.2rem); line-height:1.02; margin:0 0 10px; font-weight:800; letter-spacing:-.02em; overflow-wrap:anywhere; }
.slide h2 { font-size:clamp(1.8rem,6vw,3.2rem); line-height:1.05; margin:0 0 22px; font-weight:800; overflow-wrap:anywhere; }
.big { font-size:clamp(4.5rem,18vw,9rem); font-weight:800; line-height:1; color:var(--accent); margin:6px 0; font-variant-numeric:tabular-nums; }
.sub { color:var(--muted); font-size:clamp(1rem,2.6vw,1.3rem); margin:0; max-width:36ch; }
.stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:14px; width:min(820px,100%); margin-top:8px; }
.stat { background:var(--panel); border:1px solid var(--line); border-radius:16px; padding:20px 14px; }
.stat .v { display:block; font-size:2.15rem; font-weight:800; line-height:1.05; }
.stat .l { display:block; margin-top:8px; font-family:ui-monospace,Consolas,monospace; font-size:12px; letter-spacing:1.4px; color:var(--muted); text-transform:uppercase; }
.chart { display:flex; align-items:flex-end; gap:8px; height:190px; width:min(640px,100%); margin-top:10px; }
.chart-wrap { width:min(640px,100%); }
.chart-wrap .chart { width:100%; }
.col { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; gap:6px; min-width:0; height:100%; }
.col .bar { width:100%; max-width:44px; border-radius:8px 8px 0 0; background:var(--accent); }
.col span { font-size:12px; color:var(--muted); font-family:ui-monospace,Consolas,monospace; }
.col b { font-size:13px; }
.chart-hours { height:130px; margin-top:26px; }
.chart-hours .col .bar { background:var(--accent2); max-width:22px; border-radius:5px 5px 0 0; }
.chart-hours .col span { font-size:12px; visibility:hidden; }
.chart-hours .col:nth-child(3n+1) span { visibility:visible; }
ol.top { list-style:none; margin:0; padding:0; width:min(640px,100%); display:grid; gap:12px; text-align:left; }
ol.top li { display:flex; align-items:center; gap:12px; background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:14px 16px; }
.rank { font-family:ui-monospace,Consolas,monospace; color:var(--accent); font-weight:700; width:1.4em; }
.repo-name { font-weight:700; min-width:130px; }
.bar-track { flex:1; height:10px; border-radius:99px; background:#21262d; overflow:hidden; }
.bar-fill { display:block; height:100%; background:var(--accent3); border-radius:99px; }
ol.top b { font-variant-numeric:tabular-nums; }
.note { color:var(--muted); font-size:.92rem; max-width:58ch; margin-top:22px; line-height:1.6; }
a { color:var(--accent); }
.nav { position:fixed; left:0; right:0; bottom:0; display:flex; justify-content:space-between; padding:16px 20px calc(16px + env(safe-area-inset-bottom)); z-index:10; }
.nav button { width:52px; height:52px; border-radius:50%; border:1px solid var(--line); background:var(--panel); color:var(--ink); font-size:22px; cursor:pointer; }
.nav button:hover { border-color:var(--accent); color:var(--accent); }
.nav button:disabled { opacity:.35; cursor:default; }
:focus-visible { outline:3px solid var(--accent); outline-offset:3px; }
@media (prefers-reduced-motion: reduce) { * { transition:none !important; animation:none !important; } }
</style>
</head>
<body>
<div class="progress" id="progress" role="tablist" aria-label="Slides du Wrapped"></div>

<section class="slide on">
<p class="kicker">GitHub Wrapped — ${stats.year}</p>
<h1>« ${esc(stats.title)} »</h1>
<p class="big">${nf.format(stats.totalContributions)}</p>
<p class="sub">contributions cette année · ${nf.format(stats.commitsYear ?? stats.totalCommitsYear ?? 0)} commits ${esc(scopeText)}, comptés séparément</p>
</section>

<section class="slide">
<p class="kicker">Activité</p>
<h2>Tu as tenu le rythme</h2>
<div class="stats">
<div class="stat"><span class="v">${nf.format(stats.activeDays)}</span><span class="l">jours actifs</span></div>
<div class="stat"><span class="v">${nf.format(stats.streakLongest)} j</span><span class="l">record de série</span></div>
<div class="stat"><span class="v">${esc(stats.bestDayDate ? `${Number(stats.bestDayDate.slice(8, 10))} ${MONTH_NAMES[Number(stats.bestDayDate.slice(5, 7)) - 1]}` : "—")}</span><span class="l">plus gros jour · ${nf.format(stats.bestDayCount)} contributions</span></div>
</div>
<p class="note">Source : calendrier de contributions GitHub (12 derniers mois). « Contributions » compte aussi les issues et pull requests ; « commits » ne compte que les commits.</p>
</section>

<section class="slide">
<p class="kicker">Rythme</p>
<h2>${esc(stats.busiestWeekday)} · ${stats.busiestHour} h</h2>
<div class="chart-wrap">
<div class="chart" aria-label="Contributions par jour de semaine">${weekdayBars}</div>
<div class="chart chart-hours" aria-label="Commits par heure, heure de Paris">${hourBars}</div>
</div>
<p class="note">Jours de semaine : contributions du calendrier GitHub. Heures : commits de tes dépôts, heure de Paris — plus active à <b>${stats.busiestHour} h</b> (${nf.format(stats.busiestHourCount)} commits). Part de nuit (22 h – 5 h) : ${nightPct} % · week-ends : ${weekendPct} % des contributions.</p>
</section>

<section class="slide">
<p class="kicker">Top dépôts</p>
<h2>Tes scènes de l'année</h2>
<ol class="top">${topRepos}</ol>
<p class="note">Commits comptés par dépôt public, bots exclus, doublons retirés. Seuls les dépôts publics sont nommés ici.</p>
</section>

<section class="slide">
<p class="kicker">Genres</p>
<h2>Tes langages de l'année</h2>
<ol class="top">${topLangs}</ol>
<p class="note">Répartition en octets de code, fichiers générés exclus (SVG, JSON, dossiers wrapped/ et dist/).</p>
</section>

<section class="slide">
<p class="kicker">Bilan ${stats.year}</p>
<h2>${esc(stats.busiestMonth)} a tout emporté</h2>
<p class="sub">${nf.format(stats.busiestMonthCount)} contributions — ton mois le plus actif, porté par ${esc(stats.busiestWeekday)} vers ${stats.busiestHour} h.</p>
<p class="note">Méthode : contributions du calendrier GitHub sur 12 mois glissants ; commits comptés sur tes dépôts (${esc(scopeText)}, bots exclus, doublons retirés), heures en Europe/Paris. Les noms de dépôts privés ne sont jamais affichés.<br><a href="../">Retour au site</a> · <a href="https://github.com/BEGY02300">Profil GitHub</a></p>
</section>

<nav class="nav" aria-label="Navigation entre les slides">
<button type="button" id="prev" aria-label="Slide précédente">←</button>
<button type="button" id="next" aria-label="Slide suivante">→</button>
</nav>

<script>
(function () {
  var slides = Array.prototype.slice.call(document.querySelectorAll(".slide"));
  var bar = document.getElementById("progress");
  var current = 0;
  slides.forEach(function (_, i) {
    var b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-label", "Aller à la slide " + (i + 1));
    b.addEventListener("click", function () { go(i); });
    bar.appendChild(b);
  });
  var dots = Array.prototype.slice.call(bar.children);
  function go(i) {
    current = Math.max(0, Math.min(slides.length - 1, i));
    slides.forEach(function (s, j) { s.classList.toggle("on", j === current); });
    dots.forEach(function (d, j) { d.classList.toggle("on", j === current); });
    document.getElementById("prev").disabled = current === 0;
    document.getElementById("next").disabled = current === slides.length - 1;
  }
  document.getElementById("prev").addEventListener("click", function () { go(current - 1); });
  document.getElementById("next").addEventListener("click", function () { go(current + 1); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); go(current + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(current - 1); }
  });
  var startParam = Number(new URLSearchParams(location.search).get("slide"));
  go(Number.isFinite(startParam) ? startParam : 0);
})();
</script>
</body>
</html>
`;
}

export function updatedLine(date = new Date()) {
  const when = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Paris",
  }).format(date);
  return `<sub>Mis à jour automatiquement à chaque changement — dernière génération le ${esc(when)}.</sub>`;
}

// ---------- Hors écran : scène animée ----------

// ---------- Hors écran : illustrations low poly dessinées à la main ----------
// Lumière toujours depuis le haut-gauche : faces supérieures claires, faces avant
// moyennes, faces d'ombre foncées (3 tons par matériau). Silhouettes inspirées,
// aucun logo ni nom de marque.
function lowPolySport(c) {
  const P = (pts, fill, op = 1) => `<polygon points="${pts}" fill="${fill}"${op < 1 ? ` opacity="${op}"` : ""}/>`;
  const wheel = (cx) =>
    `<g transform="translate(${cx} 184)"><circle r="29" fill="#0b0f14" opacity="0.35"/><circle r="26" fill="#111827"/><g><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="0.8s" repeatCount="indefinite"/><circle r="16" fill="#c7cedb"/><line x1="-15" y1="0" x2="15" y2="0" stroke="#374151" stroke-width="5"/><line x1="0" y1="-15" x2="0" y2="15" stroke="#374151" stroke-width="5"/><line x1="-11" y1="-11" x2="11" y2="11" stroke="#6b7280" stroke-width="4"/><line x1="11" y1="-11" x2="-11" y2="11" stroke="#6b7280" stroke-width="4"/></g><circle r="6" fill="#e5e7eb"/></g>`;
  return `
<ellipse cx="182" cy="216" rx="158" ry="9" fill="${c.ink}" opacity="0.16"/>
<path d="M28 168 L44 148 L108 130 L156 100 L204 92 L250 104 L294 122 L330 140 L340 158 L336 174 L294 174 A28 28 0 0 1 240 174 L118 174 A28 28 0 0 1 64 174 Z" fill="#0284c7"/>
${P("44,148 108,130 152,104 96,120 52,140", "#7dd3fc")}
${P("156,100 204,92 216,118 162,126", "#38bdf8")}
${P("250,104 294,122 330,140 284,136 248,120", "#075985")}
${P("60,156 150,148 298,156 298,174 118,174 64,174", "#0369a1")}
${P("168,126 232,124 244,158 178,160", "#0ea5e9")}
${P("240,122 284,136 280,158 246,156", "#075985")}
<polygon points="162,102 200,96 232,106 218,124 168,124" fill="#12303f"/>
<polygon points="162,102 200,96 206,110 170,114" fill="#2b5468"/>
${P("48,148 68,143 64,153 46,156", "#fef3c7")}
${P("316,140 334,147 330,156 314,152", "#ef4444")}
${P("26,166 58,162 58,172 30,174", "#111827")}
${wheel(91)}
${wheel(267)}`;
}

function lowPolyVol(c) {
  const P = (pts, fill, op = 1) => `<polygon points="${pts}" fill="${fill}"${op < 1 ? ` opacity="${op}"` : ""}/>`;
  const engine = (x, y, s, tones) => {
    const [light, mid, dark] = tones;
    return `<g transform="translate(${x} ${y}) scale(${s})">
<polygon points="-22,-9 14,-12 22,-4 16,8 -16,9 -24,1" fill="${mid}"/>
<polygon points="-22,-9 14,-12 20,-6 -18,-3" fill="${light}"/>
<polygon points="-16,9 16,8 12,13 -12,13" fill="${dark}"/>
<ellipse cx="20" cy="0" rx="7" ry="10" fill="${dark}"/>
<g transform="translate(20 0)"><g><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="0.9s" repeatCount="indefinite"/><line x1="0" y1="-8" x2="0" y2="8" stroke="${light}" stroke-width="2.4"/><line x1="-5" y1="-6" x2="5" y2="6" stroke="${light}" stroke-width="2"/><line x1="5" y1="-6" x2="-5" y2="6" stroke="${light}" stroke-width="2"/></g></g>
</g>`;
  };
  let upperWindows = "";
  for (let x = 98; x <= 272; x += 17) upperWindows += `<rect x="${x}" y="114" width="10" height="6" rx="3" fill="#1e3a4c"/>`;
  let lowerWindows = "";
  for (let x = 98; x <= 282; x += 17) lowerWindows += `<rect x="${x}" y="132" width="10" height="6" rx="3" fill="#1e3a4c"/>`;
  return `
<ellipse cx="182" cy="232" rx="150" ry="8" fill="${c.ink}" opacity="0.14"/>
${P("36,108 54,38 88,36 104,92 74,112", "#1d4ed8")}
${P("54,38 88,36 96,66 62,70", "#60a5fa")}
${P("62,70 96,66 104,92 74,112 58,96", "#1e40af")}
<path d="M40 118 L78 128 L70 146 L34 138 Z" fill="#2266cc"/>
<path d="M52 104 C110 90 230 92 304 112 C326 118 336 128 334 138 C332 150 318 158 292 160 C210 166 120 164 66 154 C48 150 40 138 42 124 C43 114 46 108 52 104 Z" fill="#cbd5e1"/>
<path d="M52 104 C110 90 230 92 304 112 C314 115 322 120 326 126 C240 108 130 108 62 122 C56 114 50 110 52 104 Z" fill="#f8fafc"/>
<path d="M62 122 C130 108 240 108 326 126 C330 132 330 138 328 143 C230 128 130 130 66 140 C58 134 58 128 62 122 Z" fill="#e2e8f0"/>
<path d="M66 140 C130 130 230 128 328 143 C326 152 316 158 292 160 C210 166 120 164 66 154 C58 150 60 144 66 140 Z" fill="#94a3b8"/>
${P("286,106 310,114 316,124 292,120", "#bfdbfe")}
${P("296,118 314,124 318,132 300,134", "#1e3a4c")}
${upperWindows}
${lowerWindows}
<polygon points="170,148 238,202 268,202 202,140" fill="#64748b"/>
<polygon points="170,148 238,202 250,202 192,142" fill="#94a3b8"/>
${engine(198, 168, 0.72, ["#cbd5e1", "#94a3b8", "#475569"])}
${engine(234, 180, 0.82, ["#cbd5e1", "#94a3b8", "#475569"])}
${engine(218, 194, 1, ["#f1f5f9", "#cbd5e1", "#64748b"])}
${engine(260, 202, 1.08, ["#f1f5f9", "#cbd5e1", "#64748b"])}`;
}

function lowPolyGestion(c) {
  const P = (pts, fill, op = 1) => `<polygon points="${pts}" fill="${fill}"${op < 1 ? ` opacity="${op}"` : ""}/>`;
  const box = (cx, topY, w, hgt, tones) => {
    const [light, mid, dark] = tones;
    const hw = w / 2;
    const depth = w * 0.42;
    return `
<polygon points="${cx},${topY - depth / 2} ${cx + hw},${topY} ${cx},${topY + depth / 2} ${cx - hw},${topY}" fill="${light}"/>
<polygon points="${cx - hw},${topY} ${cx},${topY + depth / 2} ${cx},${topY + depth / 2 + hgt} ${cx - hw},${topY + hgt}" fill="${mid}"/>
<polygon points="${cx},${topY + depth / 2} ${cx + hw},${topY} ${cx + hw},${topY + hgt} ${cx},${topY + depth / 2 + hgt}" fill="${dark}"/>`;
  };
  return `
<polygon points="180,58 318,132 180,208 42,132" fill="#99c9b8"/>
<polygon points="42,132 180,208 180,228 42,152" fill="#5b8a76"/>
<polygon points="180,208 318,132 318,152 180,228" fill="#40695a"/>
<polygon points="60,140 150,182 150,192 60,150" fill="#334155" opacity="0.55"/>
<polygon points="210,172 300,138 300,148 210,182" fill="#334155" opacity="0.55"/>
${box(112, 108, 64, 62, ["#7dd3c8", "#2a9d8f", "#1d6f61"])}
${box(248, 122, 56, 44, ["#f4c95d", "#e9a13b", "#b97a1e"])}
${box(182, 92, 72, 84, ["#cbd5e1", "#94a3b8", "#64748b"])}
<polygon points="150,96 214,96 204,64 160,64" fill="#12303f"/>
<polygon points="160,64 204,64 214,96 150,96" fill="#1e4a5f" opacity="0.9"/>
<rect x="168" y="86" width="9" height="8" fill="#3ddc84"><animate attributeName="height" values="8;3;8" dur="2.6s" repeatCount="indefinite"/></rect>
<rect x="182" y="80" width="9" height="14" fill="#3ddc84"><animate attributeName="height" values="14;6;14" dur="2.6s" begin="0.3s" repeatCount="indefinite"/></rect>
<rect x="196" y="74" width="9" height="20" fill="#f59e0b"><animate attributeName="height" values="20;10;20" dur="2.6s" begin="0.6s" repeatCount="indefinite"/></rect>
<circle cx="112" cy="52" r="5" fill="#ef4444"><animate attributeName="opacity" values="1;.25;1" dur="2s" repeatCount="indefinite"/></circle>
<line x1="112" y1="57" x2="112" y2="94" stroke="#64748b" stroke-width="3"/>
<polygon points="74,196 90,164 106,196" fill="#3f9e63"/>
<polygon points="84,182 90,164 96,182" fill="#57bd7f"/>
<polygon points="258,200 272,174 286,200" fill="#3f9e63"/>
<polygon points="266,189 272,174 278,189" fill="#57bd7f"/>`;
}

export function lowPolyArt(kind, theme = "dark") {
  const c = themeOf(theme);
  if (kind === "sport") return lowPolySport(c);
  if (kind === "vol") return lowPolyVol(c);
  return lowPolyGestion(c);
}

export function buildLowPolyPanel(kind, theme = "dark") {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="260" viewBox="0 0 360 260" role="img" aria-label="${esc(kind)}">${lowPolyArt(kind, theme)}</svg>\n`;
}

function stripUpdatedBlock(content) {
  return content.replace(/<!-- UPDATED-START -->[\s\S]*?<!-- UPDATED-END -->/, "");
}

async function main() {
  const now = new Date();
  const personal = loadPersonalProfile();
  const [calendar, projects] = await Promise.all([loadCalendar(now), projectRepos()]);

  // Dataset de commits REST (heures + top dépôts uniquement) : publics, ou tous
  // les dépôts visibles si STATS_TOKEN est configuré (noms privés jamais exposés).
  let dataset = { commits: [], scope: "public", repoEntries: [] };
  try {
    dataset = await fetchCommitDataset(projects, now);
  } catch (err) {
    console.warn(`Dataset de commits indisponible (${err.message}) ; heures à zéro.`);
    dataset = {
      commits: [],
      scope: "public",
      repoEntries: projects.map((r) => ({ name: r.name, branch: r.defaultBranchRef?.name || "main", private: false })),
    };
  }

  let languages = [];
  try {
    languages = await fetchLanguageStats(dataset.repoEntries);
  } catch (err) {
    console.warn(`Langages indisponibles (${err.message}) ; section laissée vide.`);
  }

  const calendarStats = computeCalendarStats(calendar.days, now);
  const hourStats = computeHourStats(dataset.commits, { now, scope: dataset.scope });
  const stats = {
    ...calendarStats,
    scope: dataset.scope,
    commitsYear: hourStats.totalCommitsYear,
    busiestHour: hourStats.busiestHour,
    busiestHourCount: hourStats.busiestHourCount,
    hourCounts: hourStats.hourCounts,
    nightShare: hourStats.nightShare,
    morningShare: hourStats.morningShare,
    topRepos: hourStats.topRepos,
    topLanguages: languages,
  };
  stats.title = computeTitle({
    busiestWeekday: stats.busiestWeekday,
    nightShare: stats.nightShare,
    morningShare: stats.morningShare,
    weekendShare: stats.weekendShare,
    sampleTotal: stats.commitsYear,
  });

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, "banner-dark.svg"), buildBannerSvg(calendar.days, "dark", personal));
  fs.writeFileSync(path.join(OUT_DIR, "banner-light.svg"), buildBannerSvg(calendar.days, "light", personal));
  fs.writeFileSync(path.join(OUT_DIR, "wrapped-dark.svg"), buildWrappedSvg(stats, "dark"));
  fs.writeFileSync(path.join(OUT_DIR, "wrapped-light.svg"), buildWrappedSvg(stats, "light"));
  fs.writeFileSync(path.join(OUT_DIR, "hors-gestion.svg"), buildLowPolyPanel("gestion", "light"));
  projects.forEach((repo, i) => {
    fs.writeFileSync(path.join(OUT_DIR, `project-${i}-dark.svg`), buildProjectCardSvg(repo, "dark"));
    fs.writeFileSync(path.join(OUT_DIR, `project-${i}-light.svg`), buildProjectCardSvg(repo, "light"));
  });
  fs.mkdirSync("wrapped", { recursive: true });
  fs.writeFileSync(path.join("wrapped", "index.html"), buildWrappedStoryHtml(stats));

  // Anciens visuels remplacés : on retire les orphelins (surplus de projets, ancienne scène combinée).
  const keep = new Set(projects.flatMap((_, i) => [`project-${i}-dark.svg`, `project-${i}-light.svg`]));
  for (const f of fs.readdirSync(OUT_DIR)) {
    const obsolete =
      (/^(project-\d+(?:-(?:light|dark))?|activity|stack)\.svg$/.test(f) && !keep.has(f)) ||
      f === "banner.svg" ||
      f === "hors-ecran-dark.svg" ||
      f === "hors-ecran-light.svg";
    if (obsolete) fs.unlinkSync(path.join(OUT_DIR, f));
  }
  console.log(`Visuels écrits dans ${OUT_DIR} (${projects.length} projet(s), scope ${dataset.scope})`);

  const original = fs.readFileSync(README, "utf8");
  let updated = replaceBlock(original, "INTRO", buildIntroBlock(personal, projects));
  updated = replaceBlock(updated, "PINNED-REPOS", projectsPictureBlock(projects));
  updated = replaceBlock(updated, "ACTIVITY", wrappedPictureBlock(stats));
  updated = replaceBlock(updated, "HORS", buildHorsBlock(personal));
  const candidate = replaceBlock(updated, "UPDATED", updatedLine(now));

  // La date de génération ne doit pas provoquer un commit si rien d'autre n'a changé.
  if (stripUpdatedBlock(candidate) === stripUpdatedBlock(original)) {
    console.log("README inchangé");
    return;
  }
  fs.writeFileSync(README, candidate);
  console.log("README mis à jour");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
