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
  const token = process.env.GITHUB_TOKEN;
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

async function loadProfile() {
  const base = await gql(`query { user(login: "${LOGIN}") { createdAt } }`);
  const createdAt = new Date(base.user.createdAt);
  const firstYear = createdAt.getUTCFullYear();
  const now = new Date();
  const thisYear = now.getUTCFullYear();

  const yearParts = [];
  for (let y = firstYear; y <= thisYear; y++) {
    const from = `${y}-01-01T00:00:00Z`;
    const to = y === thisYear ? now.toISOString() : `${y}-12-31T23:59:59Z`;
    yearParts.push(
      `y${y}: contributionsCollection(from: "${from}", to: "${to}") { totalCommitContributions }`
    );
  }

  const d = await gql(`query {
    user(login: "${LOGIN}") {
      repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
        totalCount
        nodes {
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges { size node { name color } }
          }
        }
      }
      contributionsCollection {
        contributionCalendar { weeks { contributionDays { date contributionCount } } }
      }
      ${yearParts.join("\n")}
    }
  }`);
  const u = d.user;

  const years = [];
  for (let y = firstYear; y <= thisYear; y++) {
    years.push({ year: y, commits: u[`y${y}`].totalCommitContributions });
  }

  const langTotals = {};
  for (const repo of u.repositories.nodes) {
    for (const e of repo.languages.edges) {
      const l = (langTotals[e.node.name] ||= { size: 0, color: e.node.color });
      l.size += e.size;
    }
  }
  const langSum = Object.values(langTotals).reduce((a, l) => a + l.size, 0);
  const languages = Object.entries(langTotals)
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 7)
    .map(([name, l]) => ({
      name,
      color: l.color || "#8b949e",
      pct: langSum ? (l.size / langSum) * 100 : 0,
    }));

  const days = u.contributionsCollection.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .map((x) => ({ date: x.date, count: x.count ?? x.contributionCount }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));

  return {
    createdAt,
    years,
    languages,
    repoCount: u.repositories.totalCount,
    streak: streaks(days),
    days,
  };
}

const REPO_FIELDS = `
  name description url homepageUrl stargazerCount pushedAt
  primaryLanguage { name color }
  languages(first: 5, orderBy: { field: SIZE, direction: DESC }) {
    edges { size node { name color } }
  }
  defaultBranchRef {
    target { ... on Commit { history(first: 100) { nodes { committedDate } } } }
  }`;

// Règle d'affichage des projets : épinglés d'abord (dans l'ordre choisi sur GitHub),
// puis les autres dépôts publics par étoiles décroissantes, puis push le plus récent.
export function sortProjects(pinned, all) {
  const pinnedNames = new Set(pinned.map((r) => r.name));
  const rest = all
    .filter((r) => !pinnedNames.has(r.name))
    .sort((a, b) => {
      if (b.stargazerCount !== a.stargazerCount) return b.stargazerCount - a.stargazerCount;
      return a.pushedAt < b.pushedAt ? 1 : a.pushedAt > b.pushedAt ? -1 : 0;
    });
  return [...pinned, ...rest].slice(0, 6);
}

async function projectRepos() {
  const d = await gql(`query {
    user(login: "${LOGIN}") {
      pinnedItems(first: 6, types: REPOSITORY) { nodes { ... on Repository { ${REPO_FIELDS} } } }
      repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
        nodes { ${REPO_FIELDS} }
      }
    }
  }`);
  return sortProjects(d.user.pinnedItems.nodes, d.user.repositories.nodes);
}

export function repoLanguages(repo) {
  const edges = repo?.languages?.edges || [];
  if (edges.length) {
    return edges.map((e) => ({
      name: e.node.name,
      color: e.node.color || "#8b949e",
      size: e.size || 0,
    }));
  }
  if (repo?.primaryLanguage) {
    return [
      {
        name: repo.primaryLanguage.name,
        color: repo.primaryLanguage.color || "#8b949e",
        size: 1,
      },
    ];
  }
  return [];
}

export function historyDates(repo) {
  const nodes = repo?.defaultBranchRef?.target?.history?.nodes || [];
  return nodes.map((n) => n.committedDate).filter(Boolean);
}

// Commits par semaine sur les `weeks` dernières semaines, de la plus ancienne à la plus récente.
export function bucketCommits(dates, now = new Date(), weeks = 16) {
  const buckets = new Array(weeks).fill(0);
  const weekMs = 7 * 24 * 3600 * 1000;
  for (const value of dates || []) {
    const time = Date.parse(value);
    if (!Number.isFinite(time)) continue;
    const ageWeeks = Math.floor((now.getTime() - time) / weekMs);
    if (ageWeeks < 0) buckets[weeks - 1]++;
    else if (ageWeeks < weeks) buckets[weeks - 1 - ageWeeks]++;
  }
  return buckets;
}

// ---------- Stats « Wrapped » ----------

const WEEKDAY_NAMES = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

export function computeWrappedStats(profile, repos = []) {
  const days = profile?.days || [];
  const yearEntry = profile?.years?.[profile.years.length - 1];
  const weekdayCounts = new Array(7).fill(0);
  let bestDay = { date: "", count: 0 };
  let activeDays = 0;

  for (const day of days) {
    const count = day.count || 0;
    if (count > 0) activeDays++;
    if (count > bestDay.count) bestDay = { date: day.date, count };
    const parsed = new Date(`${day.date}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime())) weekdayCounts[parsed.getUTCDay()] += count;
  }

  let busiestIndex = 0;
  weekdayCounts.forEach((count, i) => {
    if (count > weekdayCounts[busiestIndex]) busiestIndex = i;
  });

  const topLanguage = profile?.languages?.[0] || null;
  return {
    year: yearEntry?.year ?? new Date().getUTCFullYear(),
    commits: yearEntry?.commits ?? 0,
    activeDays,
    streakCurrent: profile?.streak?.current ?? 0,
    streakLongest: profile?.streak?.longest ?? 0,
    busiestWeekday: WEEKDAY_NAMES[busiestIndex],
    busiestWeekdayCount: weekdayCounts[busiestIndex] || 0,
    bestDayCount: bestDay.count,
    bestDayDate: bestDay.date,
    topLanguage: topLanguage?.name || "—",
    topLanguagePct: Math.round(topLanguage?.pct || 0),
    repoCount: profile?.repoCount ?? repos.length,
    starCount: (repos || []).reduce((sum, r) => sum + (r.stargazerCount || 0), 0),
  };
}

// ---------- Bannière générée (grille de contributions réelle) ----------

export function buildBannerSvg(profile, theme = "dark") {
  const c = themeOf(theme);
  const days = (profile?.days || []).slice(-182);
  let cells = "";
  for (let col = 0; col < 26; col++) {
    for (let row = 0; row < 7; row++) {
      const day = days[col * 7 + row];
      const count = day?.count || 0;
      const x = 728 + col * 16;
      const y = 88 + row * 16;
      const opacity = count === 0 ? 0 : count === 1 ? 0.38 : count === 2 ? 0.62 : count === 3 ? 0.85 : 1;
      const fill = count === 0 ? c.track : c.accent;
      const anim =
        count > 0
          ? `<animate attributeName="opacity" values="${opacity};${Math.min(1, opacity + 0.3)};${opacity}" dur="3.4s" begin="${(((col + row) % 12) * 0.22).toFixed(2)}s" repeatCount="indefinite"/>`
          : "";
      cells += `<rect x="${x}" y="${y}" width="12" height="12" rx="3" fill="${fill}" opacity="${opacity}">${anim}</rect>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="300" viewBox="0 0 1200 300" role="img" aria-label="Auguste BEGY02300, je crée je teste je recommence">
<rect width="1200" height="300" fill="${c.bg}"/>
<rect x="0" y="0" width="10" height="300" fill="${c.accent}"/>
<text x="56" y="84" font-family="${MONO}" font-size="15" letter-spacing="3" fill="${c.muted}">AUGUSTE — PARIS, FRANCE</text>
<text x="52" y="182" font-family="'Arial Narrow', 'Helvetica Neue', Arial, sans-serif" font-size="116" font-weight="800" letter-spacing="-1" fill="${c.ink}">BEGY02300</text>
<text x="56" y="228" font-family="${MONO}" font-size="18" letter-spacing="2" fill="${c.muted}">JE CRÉE, JE TESTE, JE RECOMMENCE.</text>
<text x="56" y="264" font-family="${MONO}" font-size="14" letter-spacing="2" fill="${c.accent}">WEB · IA LOCALE · IMPRESSION 3D</text>
${cells}
</svg>
`;
}

// ---------- Cartes projets générées ----------

export function buildProjectCardSvg(repo, theme = "dark", now = new Date()) {
  const c = themeOf(theme);
  const W = 490;
  const H = 190;
  const description = (repo.description || "Pas de description pour le moment.").replace(/\s+/g, " ");
  const lines = wrap(description, 58, 2);
  const langName = repo.primaryLanguage?.name || "";
  const langColor = sanitizeColor(repo.primaryLanguage?.color, c.muted);
  const buckets = bucketCommits(historyDates(repo), now, 16);
  const maxBucket = Math.max(...buckets, 1);
  const baseY = 124;
  const maxBarH = 34;

  let bars = `<rect x="20" y="${baseY - maxBarH}" width="304" height="${maxBarH}" rx="4" fill="${c.track}"/>`;
  buckets.forEach((count, i) => {
    const h = count > 0 ? Math.max(4, Math.round((count / maxBucket) * maxBarH)) : 3;
    const x = 20 + i * 19;
    const y = baseY - h;
    const opacity = count > 0 ? 0.45 + 0.55 * (count / maxBucket) : 0.25;
    const begin = (i * 0.05).toFixed(2);
    bars += `<rect x="${x}" y="${y}" width="14" height="${h}" rx="3" fill="${c.accent}" opacity="${opacity.toFixed(2)}"><animate attributeName="height" values="0;${h}" dur="0.7s" begin="${begin}s" fill="freeze"/><animate attributeName="y" values="${baseY};${y}" dur="0.7s" begin="${begin}s" fill="freeze"/></rect>`;
  });

  const langs = repoLanguages(repo);
  const totalSize = langs.reduce((sum, l) => sum + l.size, 0) || 0;
  let langBar = "";
  let cursorX = 20;
  if (totalSize > 0) {
    for (const lang of langs) {
      const w = Math.max(2, ((lang.size / totalSize) * 450));
      langBar += `<rect x="${cursorX.toFixed(1)}" y="164" width="${w.toFixed(1)}" height="6" fill="${sanitizeColor(lang.color, c.muted)}"/>`;
      cursorX += w;
    }
  }

  const domain = (repo.homepageUrl || "").replace(/^https?:\/\//i, "").replace(/\/$/, "");
  const rel = repo.pushedAt ? relTime(repo.pushedAt) : "";

  let s = "";
  s += `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="10" fill="${c.bg}" stroke="${c.border}"/>`;
  s += `<text x="20" y="36" font-family="${SANS}" font-size="18" font-weight="700" fill="${c.ink}">${esc(repo.name)}</text>`;
  s += `<text x="470" y="36" text-anchor="end" font-family="${MONO}" font-size="14" fill="${c.muted}">★ ${nf.format(repo.stargazerCount || 0)}</text>`;
  lines.forEach((line, i) => {
    s += `<text x="20" y="${66 + i * 20}" font-family="${SANS}" font-size="13" fill="${c.dim}">${esc(line)}</text>`;
  });
  s += bars;
  s += `<line x1="20" y1="${baseY}" x2="324" y2="${baseY}" stroke="${c.border}" stroke-width="1"/>`;
  if (langName) {
    s += `<circle cx="344" cy="100" r="5" fill="${langColor}"/><text x="356" y="105" font-family="${MONO}" font-size="12" fill="${c.ink}">${esc(langName)}</text>`;
  }
  if (rel) s += `<text x="340" y="126" font-family="${MONO}" font-size="12" fill="${c.muted}">${esc(rel)}</text>`;
  if (domain) {
    s += `<text x="340" y="148" font-family="${MONO}" font-size="11" fill="${c.accent}">${esc(domain.length > 24 ? `${domain.slice(0, 23)}…` : domain)}</text>`;
  }
  s += langBar;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Projet ${esc(repo.name)} : ${esc(description)}">
${s}
</svg>
`;
}

function projectsPictureBlock(repos) {
  if (!repos.length) return "_Aucun projet à afficher pour le moment._";
  const items = repos.map((r, i) => {
    const width = repos.length % 2 === 1 && i === repos.length - 1 ? "100%" : "49%";
    const alt = `Projet ${r.name} — ${(r.description || "").replace(/\s+/g, " ").slice(0, 120)}`;
    return `<a href="${esc(r.url)}"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/profile/project-${i}-dark.svg"><img alt="${esc(alt)}" src="assets/profile/project-${i}-light.svg" width="${width}"></picture></a>`;
  });
  return `<div align="center">\n${items.join("\n")}\n</div>`;
}

// ---------- Bandeau « GitHub Wrapped » ----------

export function buildWrappedSvg(stats, theme = "dark") {
  const c = themeOf(theme);
  const tiles = [
    { value: nf.format(stats.activeDays), labelA: "JOURS ACTIFS", labelB: "12 derniers mois" },
    { value: `${nf.format(stats.streakLongest)} j`, labelA: "RECORD DE SÉRIE", labelB: `série en cours : ${nf.format(stats.streakCurrent)} j` },
    { value: stats.busiestWeekday, labelA: "JOUR LE PLUS ACTIF", labelB: `${nf.format(stats.busiestWeekdayCount)} commits en 12 mois` },
    { value: `${stats.topLanguage} ${stats.topLanguagePct} %`, labelA: "LANGAGE N°1", labelB: "des dépôts publics" },
  ];
  const tileX = [368, 528, 688, 848];
  let tilesSvg = "";
  tiles.forEach((tile, i) => {
    const x = tileX[i];
    const begin = (0.25 + i * 0.18).toFixed(2);
    const valueSize = tile.value.length > 12 ? 22 : tile.value.length > 7 ? 26 : 34;
    tilesSvg += `<g><animate attributeName="opacity" values="0;1" dur="0.6s" begin="${begin}s" fill="freeze"/><animateTransform attributeName="transform" type="translate" values="0 14;0 0" dur="0.6s" begin="${begin}s" fill="freeze"/>`;
    if (i > 0) tilesSvg += `<line x1="${x - 24}" y1="58" x2="${x - 24}" y2="158" stroke="${c.border}" stroke-width="1"/>`;
    tilesSvg += `<text x="${x}" y="106" font-family="${SANS}" font-size="${valueSize}" font-weight="700" fill="${c.ink}">${esc(tile.value)}</text>`;
    tilesSvg += `<text x="${x}" y="134" font-family="${MONO}" font-size="12" letter-spacing="1.5" fill="${c.accent}">${esc(tile.labelA)}</text>`;
    tilesSvg += `<text x="${x}" y="156" font-family="${MONO}" font-size="12" fill="${c.muted}">${esc(tile.labelB)}</text>`;
    tilesSvg += `</g>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="190" viewBox="0 0 1000 190" role="img" aria-label="GitHub Wrapped ${stats.year} : ${nf.format(stats.commits)} commits, ${nf.format(stats.activeDays)} jours actifs, record de série ${nf.format(stats.streakLongest)} jours, langage principal ${esc(stats.topLanguage)}">
<rect x="0.5" y="0.5" width="999" height="189" rx="12" fill="${c.bg}" stroke="${c.border}"/>
<g><animate attributeName="opacity" values="0;1" dur="0.6s" fill="freeze"/>
<text x="36" y="52" font-family="${MONO}" font-size="15" letter-spacing="3" fill="${c.accent}">GITHUB WRAPPED — ${stats.year}</text>
<text x="36" y="124" font-family="${SANS}" font-size="74" font-weight="800" fill="${c.ink}">${nf.format(stats.commits)}</text>
<text x="36" y="154" font-family="${MONO}" font-size="13" letter-spacing="2" fill="${c.muted}">COMMITS CETTE ANNÉE</text>
<text x="36" y="176" font-family="${MONO}" font-size="12" fill="${c.muted}">${nf.format(stats.repoCount)} dépôts publics · ★ ${nf.format(stats.starCount)}</text>
</g>
${tilesSvg}
</svg>
`;
}

function wrappedPictureBlock(stats) {
  const alt = `GitHub Wrapped ${stats.year} : ${nf.format(stats.commits)} commits, ${nf.format(stats.activeDays)} jours actifs, record de série ${nf.format(stats.streakLongest)} jours, jour le plus actif ${stats.busiestWeekday}, langage principal ${stats.topLanguage}`;
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="assets/profile/wrapped-dark.svg"><img alt="${esc(alt)}" src="assets/profile/wrapped-light.svg" width="100%"></picture>`;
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

export function buildHorsEcranSvg(theme = "dark") {
  const c = themeOf(theme);
  let checks = "";
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      if ((row + col) % 2 === 0) {
        checks += `<rect x="${112 + col * 17}" y="${64 + row * 17}" width="17" height="17" fill="${c.ink}"/>`;
      }
    }
  }
  const wheel = (cx) =>
    `<g transform="translate(${cx} 28)"><g><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="0.7s" repeatCount="indefinite"/><circle r="10" fill="none" stroke="${c.ink}" stroke-width="4"/><line x1="-9" y1="0" x2="9" y2="0" stroke="${c.accent}" stroke-width="3"/><line x1="0" y1="-9" x2="0" y2="9" stroke="${c.accent}" stroke-width="3"/></g></g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="210" viewBox="0 0 1000 210" role="img" aria-label="Hors écran : sport automobile, simulation de vol et aviation, jeux de simulation et de gestion">
<defs><path id="vol" d="M168 88 C400 12 600 12 806 80" fill="none"/></defs>
<line x1="24" y1="150" x2="976" y2="150" stroke="${c.border}" stroke-width="2"/>
<line x1="24" y1="159" x2="976" y2="159" stroke="${c.muted}" stroke-width="3" stroke-dasharray="18 14" opacity="0.7"><animate attributeName="stroke-dashoffset" from="0" to="-64" dur="1.1s" repeatCount="indefinite"/></line>
<path d="M212 86 C420 12 600 12 806 80" fill="none" stroke="${c.muted}" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round" opacity="0.85"><animate attributeName="stroke-dashoffset" from="0" to="-18" dur="1.6s" repeatCount="indefinite"/></path>
<g transform="translate(212 86)" fill="${c.accent}">
<path d="M0 -24 L8 -2 L26 13 L26 22 L6 16 L6 30 L14 36 L14 43 L0 39 L-14 43 L-14 36 L-6 30 L-6 16 L-26 22 L-26 13 L-8 -2 Z"><animateMotion dur="13s" repeatCount="indefinite" rotate="auto" path="M0 0 C208 -74 388 -74 594 -6"/></path>
</g>
<line x1="112" y1="62" x2="112" y2="150" stroke="${c.ink}" stroke-width="4" stroke-linecap="round"/>
<g><animateTransform attributeName="transform" type="skewY" values="-2;2;-2" dur="3s" repeatCount="indefinite"/>
<rect x="112" y="64" width="68" height="34" fill="none" stroke="${c.ink}" stroke-width="2"/>
${checks}
</g>
<path d="M876 96 A34 34 0 0 1 944 96" fill="none" stroke="${c.muted}" stroke-width="3" stroke-linecap="round"/>
<line x1="910" y1="96" x2="910" y2="68" stroke="${c.accent}" stroke-width="4" stroke-linecap="round" transform="rotate(-24 910 96)"><animateTransform attributeName="transform" type="rotate" values="-30 910 96;24 910 96;-30 910 96" dur="5s" repeatCount="indefinite"/></line>
<circle cx="910" cy="96" r="5" fill="${c.ink}"/>
<g transform="translate(-170 118)"><animateTransform attributeName="transform" type="translate" values="-170 118;1030 118" dur="11s" repeatCount="indefinite"/>
<rect x="-4" y="-6" width="30" height="6" rx="2" fill="${c.ink}"/>
<line x1="8" y1="0" x2="14" y2="12" stroke="${c.ink}" stroke-width="4"/>
<path d="M-2 22 L16 10 L58 3 L96 7 L128 17 L142 25 L134 29 L6 29 Z" fill="${c.accent}"/>
<path d="M50 9 L70 -2 L92 7 Z" fill="${c.ink}" opacity="0.85"/>
${wheel(34)}
${wheel(108)}
</g>
<text x="166" y="192" text-anchor="middle" font-family="${SANS}" font-size="17" font-weight="600" fill="${c.ink}">Sport automobile</text>
<text x="500" y="192" text-anchor="middle" font-family="${SANS}" font-size="17" font-weight="600" fill="${c.ink}">Simulation de vol</text>
<text x="834" y="192" text-anchor="middle" font-family="${SANS}" font-size="17" font-weight="600" fill="${c.ink}">Simulation &amp; gestion</text>
</svg>
`;
}

// ---------- Main ----------

function stripUpdatedBlock(content) {
  return content.replace(/<!-- UPDATED-START -->[\s\S]*?<!-- UPDATED-END -->/, "");
}

async function main() {
  const [profile, projects] = await Promise.all([loadProfile(), projectRepos()]);
  const now = new Date();
  const stats = computeWrappedStats(profile, projects);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, "banner-dark.svg"), buildBannerSvg(profile, "dark"));
  fs.writeFileSync(path.join(OUT_DIR, "banner-light.svg"), buildBannerSvg(profile, "light"));
  fs.writeFileSync(path.join(OUT_DIR, "wrapped-dark.svg"), buildWrappedSvg(stats, "dark"));
  fs.writeFileSync(path.join(OUT_DIR, "wrapped-light.svg"), buildWrappedSvg(stats, "light"));
  fs.writeFileSync(path.join(OUT_DIR, "hors-ecran-dark.svg"), buildHorsEcranSvg("dark"));
  fs.writeFileSync(path.join(OUT_DIR, "hors-ecran-light.svg"), buildHorsEcranSvg("light"));
  projects.forEach((repo, i) => {
    fs.writeFileSync(path.join(OUT_DIR, `project-${i}-dark.svg`), buildProjectCardSvg(repo, "dark", now));
    fs.writeFileSync(path.join(OUT_DIR, `project-${i}-light.svg`), buildProjectCardSvg(repo, "light", now));
  });

  // Anciens visuels remplacés : on retire les orphelins (anciennes cartes mono-thème,
  // surplus si le nombre de projets a baissé, ancienne bannière unique).
  const keep = new Set(projects.flatMap((_, i) => [`project-${i}-dark.svg`, `project-${i}-light.svg`]));
  for (const f of fs.readdirSync(OUT_DIR)) {
    const obsolete =
      /^(project-\d+(?:-(?:light|dark))?|activity|stack)\.svg$/.test(f) && !keep.has(f)
        ? true
        : f === "banner.svg";
    if (obsolete) fs.unlinkSync(path.join(OUT_DIR, f));
  }
  console.log(`Visuels écrits dans ${OUT_DIR} (${projects.length} projet(s))`);

  const original = fs.readFileSync(README, "utf8");
  let updated = replaceBlock(original, "PINNED-REPOS", projectsPictureBlock(projects));
  updated = replaceBlock(updated, "ACTIVITY", wrappedPictureBlock(stats));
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
