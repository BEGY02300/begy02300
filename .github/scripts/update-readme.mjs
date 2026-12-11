import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const LOGIN = "BEGY02300";
const README = "README.md";
const OUT_DIR = "assets/profile";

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
    .map((x) => ({ date: x.date, count: x.contributionCount }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));

  return {
    createdAt,
    years,
    languages,
    repoCount: u.repositories.totalCount,
    streak: streaks(days),
  };
}

const REPO_FIELDS = `name description url homepageUrl stargazerCount pushedAt primaryLanguage { name color }`;

// Règle d'affichage des projets : les dépôts épinglés sur le profil d'abord (dans l'ordre
// choisi sur GitHub), puis tous les autres dépôts publics triés par étoiles décroissantes,
// puis par dernier push le plus récent. Plafond de 6, comme la limite d'épinglage GitHub.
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

// ---------- Blocs Markdown générés ----------

export function projectsMarkdown(repos) {
  if (!repos.length) return "_Aucun projet à afficher pour le moment._";
  return repos
    .map((r) => {
      const description = (r.description || "Pas de description pour le moment.")
        .replace(/\s+/g, " ")
        .replace(/\|/g, "\\|")
        .trim();
      const meta = [];
      if (r.primaryLanguage?.name) meta.push(esc(r.primaryLanguage.name));
      meta.push(`★ ${nf.format(r.stargazerCount || 0)}`);
      if (r.pushedAt) meta.push(esc(relTime(r.pushedAt)));
      if (r.homepageUrl && /^https:\/\//i.test(r.homepageUrl)) {
        meta.push(`[Site](${esc(r.homepageUrl)})`);
      }
      const head = `- **[${esc(r.name)}](${esc(r.url)})** — ${esc(description)}`;
      return meta.length ? `${head}\n  <sub>${meta.join(" · ")}</sub>` : head;
    })
    .join("\n");
}

export function activityLine(profile) {
  const currentYear = profile.years[profile.years.length - 1];
  const parts = [];
  if (currentYear) {
    parts.push(
      `**${nf.format(currentYear.commits)} commits en ${currentYear.year}**`
    );
  }
  parts.push(
    `série en cours de **${nf.format(profile.streak.current)} j** (record ${nf.format(profile.streak.longest)} j)`
  );
  const topLangs = profile.languages.slice(0, 3);
  if (topLangs.length) {
    parts.push(
      topLangs.map((l) => `${esc(l.name)} ${Math.round(l.pct)} %`).join(" · ")
    );
  }
  return parts.join(" · ");
}

export function updatedLine(date = new Date()) {
  const when = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Paris",
  }).format(date);
  return `<sub>Mis à jour automatiquement à chaque changement — dernière génération le ${esc(when)}.</sub>`;
}

// ---------- Bannière (statique, papier crème comme le site en thème clair) ----------

export function buildBannerSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="300" viewBox="0 0 1200 300" role="img" aria-label="Auguste BEGY02300, je crée je teste je recommence">
<rect width="1200" height="300" fill="#fffceb"/>
<rect x="0" y="0" width="12" height="300" fill="#1477d4"/>
<text x="72" y="150" font-family="Caveat, 'Segoe Print', cursive" font-size="104" fill="#26231f">Auguste</text>
<text x="76" y="205" font-family="ui-monospace, Consolas, monospace" font-size="21" letter-spacing="3" fill="#5f5a4d">BEGY02300 — JE CRÉE, JE TESTE, JE RECOMMENCE.</text>
<text x="1128" y="64" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="17" letter-spacing="2" fill="#5f5a4d">PARIS, FRANCE</text>
<text x="1128" y="258" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="17" letter-spacing="2" fill="#1477d4">WEB · IA LOCALE · IMPRESSION 3D</text>
</svg>
`;
}

// ---------- Hors écran (seule animation de la page, douce et en boucle) ----------

const HORS_ECRAN_THEMES = {
  light: { ink: "#26231f", muted: "#6b675c", accent: "#1477d4", line: "#d7d1c0" },
  dark: { ink: "#e6edf3", muted: "#8b949e", accent: "#58a6ff", line: "#30363d" },
};

export function buildHorsEcranSvg(theme = "light") {
  const c = HORS_ECRAN_THEMES[theme] || HORS_ECRAN_THEMES.light;
  const font = "font-family=\"-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif\"";
  // Damier dessiné à la main : 4 colonnes × 2 rangées.
  let checks = "";
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      if ((row + col) % 2 === 0) {
        checks += `<rect x="${138 + col * 17}" y="${34 + row * 17}" width="17" height="17" fill="${c.ink}"/>`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="170" viewBox="0 0 1000 170" role="img" aria-label="Hors écran : sport automobile, simulation de vol, jeux de simulation et de gestion, aviation">
<defs>
<path id="vol" d="M408 76 Q500 16 592 76" fill="none"/>
</defs>
<line x1="333" y1="34" x2="333" y2="136" stroke="${c.line}" stroke-width="2"/>
<line x1="666" y1="34" x2="666" y2="136" stroke="${c.line}" stroke-width="2"/>
<g stroke="${c.muted}" stroke-width="3" stroke-linecap="round">
<line x1="104" y1="44" x2="128" y2="44"><animate attributeName="opacity" values="1;.35;1" dur="2.4s" repeatCount="indefinite"/></line>
<line x1="98" y1="58" x2="128" y2="58"><animate attributeName="opacity" values=".35;1;.35" dur="2.4s" repeatCount="indefinite"/></line>
<line x1="108" y1="72" x2="128" y2="72"><animate attributeName="opacity" values="1;.35;1" dur="2.4s" begin="0.8s" repeatCount="indefinite"/></line>
</g>
<line x1="138" y1="30" x2="138" y2="92" stroke="${c.ink}" stroke-width="4" stroke-linecap="round"/>
${checks}
<rect x="138" y="34" width="68" height="34" fill="none" stroke="${c.ink}" stroke-width="2"/>
<text x="166" y="122" text-anchor="middle" ${font} font-size="18" font-weight="600" fill="${c.ink}">Sport automobile</text>
<text x="166" y="146" text-anchor="middle" ${font} font-size="14" fill="${c.muted}">F1 · WRC · MotoGP · Le Mans</text>
<path d="M408 76 Q500 16 592 76" fill="none" stroke="${c.muted}" stroke-width="2" stroke-dasharray="1 7" stroke-linecap="round" opacity="0.8">
<animate attributeName="stroke-dashoffset" from="0" to="-24" dur="2.5s" repeatCount="indefinite"/>
</path>
<g fill="${c.accent}">
<path d="M0 -16 L5 -1 L17 9 L17 15 L4 11 L4 20 L9 24 L9 28 L0 25 L-9 28 L-9 24 L-4 20 L-4 11 L-17 15 L-17 9 L-5 -1 Z">
<animateMotion dur="8s" repeatCount="indefinite" rotate="auto" path="M408 76 Q500 16 592 76"/>
</path>
</g>
<text x="500" y="122" text-anchor="middle" ${font} font-size="18" font-weight="600" fill="${c.ink}">Simulation de vol</text>
<text x="500" y="146" text-anchor="middle" ${font} font-size="14" fill="${c.muted}">Microsoft Flight Simulator · aviation</text>
<path d="M792 80 A42 42 0 0 1 876 80" fill="none" stroke="${c.muted}" stroke-width="3" stroke-linecap="round"/>
<line x1="834" y1="80" x2="834" y2="48" stroke="${c.accent}" stroke-width="4" stroke-linecap="round">
<animateTransform attributeName="transform" type="rotate" values="-32 834 80; 26 834 80; -32 834 80" dur="6s" repeatCount="indefinite"/>
</line>
<circle cx="834" cy="80" r="6" fill="${c.ink}"/>
<text x="834" y="122" text-anchor="middle" ${font} font-size="18" font-weight="600" fill="${c.ink}">Simulation &amp; gestion</text>
<text x="834" y="146" text-anchor="middle" ${font} font-size="14" fill="${c.muted}">Construire · gérer · optimiser</text>
</svg>
`;
}

// ---------- Main ----------

function stripUpdatedBlock(content) {
  return content.replace(/<!-- UPDATED-START -->[\s\S]*?<!-- UPDATED-END -->/, "");
}

async function main() {
  const [profile, projects] = await Promise.all([loadProfile(), projectRepos()]);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, "banner.svg"), buildBannerSvg());
  fs.writeFileSync(path.join(OUT_DIR, "hors-ecran-light.svg"), buildHorsEcranSvg("light"));
  fs.writeFileSync(path.join(OUT_DIR, "hors-ecran-dark.svg"), buildHorsEcranSvg("dark"));

  // Anciens visuels remplacés par le Markdown éditorial : on les retire pour ne pas
  // laisser d'orphelins publiés sur le site.
  for (const f of fs.readdirSync(OUT_DIR)) {
    if (/^(project-\d+(?:-dark)?|activity|stack)\.svg$/.test(f)) {
      fs.unlinkSync(path.join(OUT_DIR, f));
    }
  }
  console.log(`Visuels écrits dans ${OUT_DIR} (${projects.length} projet(s))`);

  const original = fs.readFileSync(README, "utf8");
  let updated = replaceBlock(original, "PINNED-REPOS", projectsMarkdown(projects));
  updated = replaceBlock(updated, "ACTIVITY", activityLine(profile));
  const candidate = replaceBlock(updated, "UPDATED", updatedLine(new Date()));

  // La date de génération ne doit pas provoquer un commit si rien d'autre n'a changé :
  // sans autre évolution, on garde le README (et donc son ancienne date) tel quel.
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
