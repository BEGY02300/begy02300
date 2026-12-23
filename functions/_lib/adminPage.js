// Page du dashboard privé, servie uniquement sur le chemin secret (ADMIN_PATH).
// Aucun secret n'est contenu ici : ni le chemin, ni les jetons (ils arrivent
// par l'API après authentification passkey).
import { SAISONS } from "./saisons.js";
import { FETES } from "./fetes.js";

export function renderAdminPage(nonce, turnstileSiteKey = "") {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="dark">
<title>Dashboard privé — BEGY02300</title>
${turnstileSiteKey ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"></script>' : ""}
<style nonce="${nonce}">
@font-face { font-family:"Big Shoulders Display"; src:url("/assets/fonts/big-shoulders-display.woff2") format("woff2"); font-weight:100 900; font-style:normal; font-display:swap; }
@font-face { font-family:"Hanken Grotesk"; src:url("/assets/fonts/hanken-grotesk.woff2") format("woff2"); font-weight:100 900; font-style:normal; font-display:swap; }
@font-face { font-family:"JetBrains Mono"; src:url("/assets/fonts/jetbrains-mono.woff2") format("woff2"); font-weight:100 800; font-style:normal; font-display:swap; }

:root {
  color-scheme: dark;
  --bg:#05070a; --bg-soft:#080c11; --surface:#0b1117; --surface-2:#0e161e; --surface-3:#121c26;
  --ink:#e9f1f7; --muted:#93a6b8; --faint:#677a8d;
  --accent:#22d3ee; --accent-ink:#04141a;
  --accent-soft:rgb(34 211 238 / .09); --accent-line:rgb(34 211 238 / .32);
  --ok:#34d399; --warn:#fbbf24; --bad:#f26b6b;
  --line:rgb(148 178 200 / .13); --line-strong:rgb(148 178 200 / .26);
  --font-display:"Big Shoulders Display","Arial Narrow",system-ui,sans-serif;
  --font-body:"Hanken Grotesk","Segoe UI",system-ui,sans-serif;
  --font-mono:"JetBrains Mono","Cascadia Code",Consolas,monospace;
  --radius-sm:8px; --radius:12px; --radius-lg:16px;
  --shadow:0 22px 54px rgb(0 0 0 / .42);
  --side-w:268px; --topbar-h:62px;
}

*, *::before, *::after { box-sizing:border-box; }
[hidden], .hidden { display:none !important; }
html { scroll-behavior:smooth; }
body {
  margin:0; min-height:100svh;
  background:var(--bg); color:var(--ink);
  font-family:var(--font-body); font-size:15px; line-height:1.55;
  -webkit-font-smoothing:antialiased; text-rendering:optimizeLegibility;
  overflow-x:hidden;
}
body::before {
  content:""; position:fixed; inset:0; z-index:-1; pointer-events:none;
  background:
    radial-gradient(46% 32% at 8% -6%, var(--accent-soft), transparent 72%),
    radial-gradient(40% 30% at 100% 0%, rgb(124 92 255 / .07), transparent 74%),
    linear-gradient(180deg, var(--bg) 0%, var(--bg-soft) 100%);
}
::selection { background:var(--accent); color:var(--accent-ink); }
a { color:var(--accent); text-decoration:none; }
a:hover { text-decoration:underline; text-underline-offset:3px; }
:focus-visible { outline:3px solid var(--accent); outline-offset:2px; }

.visually-hidden {
  position:absolute !important; width:1px; height:1px; padding:0; margin:-1px;
  overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; border:0;
}
.skip-link {
  position:fixed; left:12px; top:-60px; z-index:200;
  padding:10px 14px; border-radius:8px; background:var(--accent); color:var(--accent-ink);
  font-weight:700; transition:top .2s ease;
}
.skip-link:focus { top:12px; }

.kicker {
  margin:0 0 6px;
  font-family:var(--font-mono); font-size:10px; font-weight:500;
  letter-spacing:.18em; text-transform:uppercase; color:var(--accent);
}
.accent-dot { color:var(--accent); }
.small { font-size:12px; color:var(--muted); }
.small b { color:var(--ink); font-weight:600; }
code, pre { font-family:var(--font-mono); }

/* --------------------------------------------------------------------------
   Connexion
   -------------------------------------------------------------------------- */

.auth-view {
  position:relative; z-index:1;
  min-height:100svh; display:grid; place-items:center;
  padding:clamp(18px,4vw,56px);
}
.auth-shell {
  display:grid; grid-template-columns:minmax(0,1fr) minmax(0,420px);
  width:min(1080px,100%);
  border:1px solid var(--line-strong); border-radius:24px; overflow:hidden;
  background:linear-gradient(180deg,var(--surface-2),var(--surface));
  box-shadow:var(--shadow);
}
.auth-brand {
  position:relative; overflow:hidden;
  display:flex; flex-direction:column; gap:clamp(26px,4vw,44px);
  padding:clamp(24px,4vw,52px);
  border-right:1px solid var(--line);
  background:
    linear-gradient(90deg, var(--line) 1px, transparent 1px) 0 0 / 44px 44px,
    linear-gradient(0deg, var(--line) 1px, transparent 1px) 0 0 / 44px 44px,
    radial-gradient(90% 80% at 0% 0%, var(--accent-soft), transparent 60%);
}
.auth-brand::after {
  content:""; position:absolute; right:-80px; bottom:-90px; width:280px; height:280px;
  border-radius:50%; border:1px solid var(--accent-line); opacity:.5;
  box-shadow:0 0 0 42px rgb(34 211 238 / .04), 0 0 0 84px rgb(34 211 238 / .03);
  pointer-events:none;
}
.auth-top { display:flex; align-items:center; gap:10px; }
.brand-mark {
  display:grid; place-items:center; width:36px; height:36px; flex:none;
  border:1px solid var(--accent-line); border-radius:10px;
  background:var(--accent-soft); color:var(--accent);
  font-family:var(--font-display); font-size:1.35rem; font-weight:800;
}
.brand-text {
  font-family:var(--font-mono); font-size:11px; letter-spacing:.2em; text-transform:uppercase;
}
.brand-text span { color:var(--faint); }
.auth-copy { max-width:22ch; }
.auth-copy h1 {
  margin:0; font-family:var(--font-display); font-weight:800;
  font-size:clamp(3.1rem,6.4vw,5.6rem); line-height:.84; text-transform:uppercase;
  letter-spacing:-.01em;
}
.auth-lede { margin:18px 0 0; max-width:40ch; color:var(--muted); font-size:14px; }
.auth-facts { list-style:none; margin:auto 0 0; padding:0; display:grid; gap:12px; max-width:34ch; }
.auth-facts li { display:grid; grid-template-columns:22px minmax(0,1fr); gap:0 10px; padding-top:10px; border-top:1px solid var(--line-strong); }
.auth-facts span { font-family:var(--font-mono); font-size:9px; color:var(--accent); padding-top:3px; }
.auth-facts b { font-size:13.5px; font-weight:600; }
.auth-facts p { grid-column:2; margin:2px 0 0; font-size:12px; color:var(--faint); }

.auth-card {
  display:flex; flex-direction:column; gap:14px;
  padding:clamp(24px,3.4vw,40px);
  background:rgb(7 10 14 / .6);
}
.auth-card-head h2 {
  margin:0; font-family:var(--font-display); font-size:clamp(2rem,3vw,2.6rem);
  line-height:.9; text-transform:uppercase; font-weight:800;
}
.auth-card-head p { margin:8px 0 0; font-size:13px; color:var(--muted); }
.auth-divider { display:flex; align-items:center; gap:12px; color:var(--faint); font-family:var(--font-mono); font-size:9px; letter-spacing:.18em; text-transform:uppercase; }
.auth-divider::before, .auth-divider::after { content:""; flex:1; height:1px; background:var(--line); }
.auth-setup { padding-top:14px; border-top:1px solid var(--line); }
.auth-setup h3 { margin:0 0 4px; font-size:14px; }
.auth-foot { margin:auto 0 0; padding-top:16px; border-top:1px solid var(--line); font-size:11.5px; color:var(--faint); }

/* --------------------------------------------------------------------------
   Structure du dashboard
   -------------------------------------------------------------------------- */

#dashboard-view { position:relative; z-index:1; }
.admin-shell { display:grid; grid-template-columns:var(--side-w) minmax(0,1fr); min-height:100svh; }

.admin-side {
  position:sticky; top:0; z-index:45;
  display:flex; flex-direction:column; gap:18px;
  height:100svh; padding:18px 14px 16px;
  border-right:1px solid var(--line);
  background:rgb(5 8 12 / .84);
  backdrop-filter:blur(16px) saturate(1.2);
  -webkit-backdrop-filter:blur(16px) saturate(1.2);
  overflow:hidden;
}
.side-head { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:0 6px; }
.admin-brand { display:flex; align-items:center; gap:10px; color:var(--ink); }
.admin-brand:hover { text-decoration:none; }
.admin-brand-text {
  display:block; font-family:var(--font-display); font-size:1.05rem; font-weight:700;
  line-height:1; text-transform:uppercase; letter-spacing:.02em;
}
.admin-brand-text small {
  display:block; margin-top:3px; font-family:var(--font-mono); font-size:8.5px;
  font-weight:400; letter-spacing:.08em; text-transform:lowercase; color:var(--faint);
}

.admin-side nav {
  flex:1 1 auto; min-height:0; overflow-y:auto;
  display:flex; flex-direction:column; gap:2px;
  padding-right:4px; scrollbar-width:thin;
}
.nav-group {
  margin:12px 10px 4px; font-family:var(--font-mono); font-size:8.5px;
  letter-spacing:.18em; text-transform:uppercase; color:var(--faint);
}
.nav-group:first-child { margin-top:2px; }
.admin-side nav a {
  display:flex; align-items:center; gap:9px;
  padding:7px 10px; border:1px solid transparent; border-radius:8px;
  color:var(--muted); font-size:13px; font-weight:600; line-height:1.3;
  transition:color .15s ease, background .15s ease, border-color .15s ease;
}
.admin-side nav a:hover { color:var(--ink); background:var(--surface-2); text-decoration:none; }
.admin-side nav a.is-active {
  color:var(--ink); background:var(--accent-soft); border-color:var(--accent-line);
  box-shadow:inset 2px 0 0 var(--accent);
}
.nav-index { font-family:var(--font-mono); font-size:8.5px; font-weight:500; color:var(--faint); width:14px; flex:none; }
.admin-side nav a.is-active .nav-index { color:var(--accent); }

.side-foot { margin-top:auto; display:grid; gap:8px; padding-top:14px; border-top:1px solid var(--line); }
.side-site { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:0 6px; font-family:var(--font-mono); font-size:10px; letter-spacing:.06em; color:var(--muted); }
.side-site:hover { color:var(--accent); text-decoration:none; }
#logout-btn { width:100%; margin:0; }

.admin-main { min-width:0; display:flex; flex-direction:column; }
.admin-topbar {
  position:sticky; top:0; z-index:35;
  display:flex; align-items:center; gap:12px;
  height:var(--topbar-h); padding:0 clamp(16px,3vw,36px);
  border-bottom:1px solid var(--line);
  background:rgb(5 7 10 / .8);
  backdrop-filter:blur(16px);
  -webkit-backdrop-filter:blur(16px);
}
.crumb {
  display:flex; align-items:center; gap:8px; margin:0;
  font-family:var(--font-mono); font-size:9.5px; letter-spacing:.14em;
  text-transform:uppercase; color:var(--faint); min-width:0;
}
.crumb span:first-child { white-space:nowrap; }
.crumb strong { color:var(--ink); font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
#admin-loading { margin-left:auto; font-family:var(--font-mono); font-size:9.5px; letter-spacing:.06em; color:var(--accent); white-space:nowrap; }

.admin-content {
  width:100%; max-width:1200px;
  padding:clamp(20px,3vw,42px) clamp(16px,3vw,36px) 96px;
}
.admin-module { display:none; scroll-margin-top:calc(var(--topbar-h) + 16px); }
.admin-module.is-current { display:block; animation:module-in .26s cubic-bezier(.2,.7,.2,1) both; }
@keyframes module-in { from { opacity:0; transform:translateY(8px); } }

.module-head {
  display:flex; align-items:flex-end; justify-content:space-between;
  gap:18px 28px; flex-wrap:wrap; margin-bottom:clamp(18px,2.6vw,28px);
}
.module-title {
  margin:0; font-family:var(--font-display); font-weight:800;
  font-size:clamp(2.3rem,4.2vw,3.5rem); line-height:.88;
  text-transform:uppercase; letter-spacing:-.005em;
}
.module-lede { max-width:72ch; margin:8px 0 0; font-size:13px; color:var(--muted); }
.module-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.module-actions .btn { margin:0; }

/* --------------------------------------------------------------------------
   Cartes, panneaux, formulaires
   -------------------------------------------------------------------------- */

.card {
  margin:0 0 16px; padding:clamp(16px,2vw,22px);
  border:1px solid var(--line); border-radius:var(--radius-lg);
  background:linear-gradient(180deg, var(--surface-2), var(--surface));
  box-shadow:0 1px 0 rgb(255 255 255 / .02) inset;
}
.card > h3:first-child { margin-top:0; }
.card h2, .card h3 { color:var(--ink); }
.card h3 { margin:0 0 10px; font-size:15px; font-weight:700; }
.panel-head {
  display:flex; align-items:center; justify-content:space-between; gap:10px 16px;
  flex-wrap:wrap; margin-bottom:12px; padding-bottom:12px; border-bottom:1px solid var(--line);
}
.panel-head h3 { margin:0; }
.panel-head .small { margin:0; }
.panel-sub { margin-top:18px; padding-top:14px; border-top:1px solid var(--line); }
.panel-sub h3 { margin:0 0 6px; font-family:var(--font-mono); font-size:10px; font-weight:500; letter-spacing:.16em; text-transform:uppercase; color:var(--accent); }

label {
  display:block; margin:12px 0 5px;
  font-size:12.5px; font-weight:600; letter-spacing:.01em; color:var(--muted);
}
input, select, textarea {
  width:100%; padding:9px 11px;
  border:1px solid var(--line-strong); border-radius:9px;
  background:var(--bg-soft); color:var(--ink);
  font:inherit; font-size:14px; line-height:1.4;
  transition:border-color .15s ease, box-shadow .15s ease, background .15s ease;
}
textarea { min-height:72px; resize:vertical; }
input[type="checkbox"], input[type="radio"] { width:auto; accent-color:var(--accent); }
input[type="range"] { padding:0; border:0; background:transparent; accent-color:var(--accent); }
input[type="color"] { width:96px; height:46px; padding:4px; cursor:pointer; }
input[type="file"] { padding:8px; font-size:12.5px; color:var(--muted); }
input[type="file"]::file-selector-button {
  margin-right:10px; padding:4px 10px;
  border:1px solid var(--line-strong); border-radius:7px;
  background:var(--surface-3); color:var(--ink);
  font:inherit; font-size:12px; font-weight:600; cursor:pointer;
}
input[type="file"]::file-selector-button:hover { border-color:var(--accent-line); color:var(--accent); }
input[type="search"]::-webkit-search-cancel-button { filter:invert(.7); }
input:focus, select:focus, textarea:focus { border-color:var(--accent-line); }
input:focus-visible, select:focus-visible, textarea:focus-visible {
  outline:none; border-color:var(--accent); box-shadow:0 0 0 3px var(--accent-soft);
}
input::placeholder, textarea::placeholder { color:var(--faint); }
input:disabled, select:disabled, textarea:disabled { opacity:.55; }
.field-help { margin:5px 0 0; font-size:11.5px; line-height:1.5; color:var(--faint); }
.turnstile-box { position:fixed; right:0; bottom:0; width:1px; height:1px; overflow:hidden; opacity:0; pointer-events:none; }.req { color:var(--bad); }

.form-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:0 14px; }
.form-grid > * { min-width:0; }
.field-action { display:flex; align-items:flex-end; }
.field-action button { width:100%; margin:0; }
.class-grid { grid-template-columns:minmax(0,1fr) auto; align-items:end; }
.class-grid .field-action button { width:auto; min-width:168px; padding-inline:20px; }
@media (max-width:680px) {
  .class-grid { grid-template-columns:1fr; }
  .class-grid .field-action button { width:100%; }
}
.form-actions { display:flex; align-items:center; gap:10px 14px; flex-wrap:wrap; margin-top:16px; padding-top:14px; border-top:1px solid var(--line); }
.form-actions button { margin:0; }
.form-note { font-family:var(--font-mono); font-size:9.5px; letter-spacing:.04em; color:var(--faint); }

button {
  margin:12px 8px 0 0; padding:9px 14px;
  border:1px solid var(--line-strong); border-radius:9px;
  background:var(--surface-3); color:var(--ink);
  font:inherit; font-size:13px; font-weight:700; cursor:pointer;
  transition:border-color .15s ease, color .15s ease, background .15s ease, filter .15s ease;
}
button:hover { border-color:var(--accent-line); color:var(--accent); }
button.primary { background:var(--accent); border-color:var(--accent); color:var(--accent-ink); }
button.primary:hover { color:var(--accent-ink); filter:brightness(1.08); }
button.danger:hover { border-color:var(--bad); color:var(--bad); }
button:disabled { opacity:.55; cursor:default; filter:none; }
.btn {
  display:inline-flex; align-items:center; justify-content:center; gap:8px;
  min-height:36px; padding:0 13px;
  border:1px solid var(--line-strong); border-radius:9px;
  background:var(--surface-3); color:var(--ink);
  font-family:var(--font-mono); font-size:10.5px; font-weight:500; letter-spacing:.05em;
}
.btn:hover { border-color:var(--accent-line); color:var(--accent); text-decoration:none; }
.btn-block { width:100%; margin:0; min-height:44px; }
.icon-btn {
  display:inline-grid; place-items:center; width:36px; height:36px; margin:0; padding:0;
  border-radius:8px; border:1px solid var(--line); background:transparent; color:var(--muted);
}
.icon-btn:hover { border-color:var(--accent-line); color:var(--accent); }
.icon-btn svg { width:17px; height:17px; }

.row { display:grid; grid-template-columns:repeat(auto-fit, minmax(160px, 1fr)); gap:0 12px; }
.check-row { display:flex; align-items:center; flex-wrap:wrap; gap:8px 20px; margin:10px 0; }
.check-row label { margin:0; display:flex; align-items:center; gap:8px; font-weight:500; color:var(--ink); }
.inline-check { width:auto !important; margin:0 8px 0 0; vertical-align:-2px; }

/* --------------------------------------------------------------------------
   Listes et éléments générés par le dashboard
   -------------------------------------------------------------------------- */

.item {
  margin:10px 0; padding:12px 14px;
  border:1px solid var(--line); border-radius:var(--radius);
  background:var(--surface);
  transition:border-color .15s ease, background .15s ease;
}
.item:hover { border-color:var(--line-strong); }
.item p { margin:0 0 6px; }
.item label { margin:6px 0; }
.device-row { display:flex; align-items:center; justify-content:space-between; gap:8px 16px; flex-wrap:wrap; font-size:13.5px; }
.device-row button { margin:0; flex:none; }
.item.drag-over { outline:2px solid var(--accent); outline-offset:3px; }
.item.dragging { opacity:.45; }

.overview-stats { display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:10px; margin-bottom:16px; }
.stat-card {
  padding:14px 16px; border:1px solid var(--line); border-radius:var(--radius);
  background:linear-gradient(180deg, var(--surface-2), var(--surface));
}
.stat-num { font-family:var(--font-display); font-size:1.85rem; font-weight:800; line-height:1; color:var(--ink); }
.stat-label { margin-top:5px; font-family:var(--font-mono); font-size:9px; letter-spacing:.12em; text-transform:uppercase; color:var(--faint); }
.overview-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:0 12px; }
.admin-shortcuts { display:flex; flex-wrap:wrap; gap:8px; margin-top:14px; padding-top:12px; border-top:1px solid var(--line); }
.admin-shortcuts a {
  padding:6px 11px; border:1px solid var(--line); border-radius:999px;
  font-family:var(--font-mono); font-size:10px; letter-spacing:.05em; color:var(--muted);
  transition:border-color .15s ease, color .15s ease;
}
.admin-shortcuts a:hover { border-color:var(--accent-line); color:var(--accent); text-decoration:none; }

.competences-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:10px; }
.competence-col { padding:14px; border:1px solid var(--line); border-radius:var(--radius); background:var(--surface); }
.competence-col h3 { margin:0 0 10px; font-family:var(--font-mono); font-size:9px; font-weight:500; letter-spacing:.14em; text-transform:uppercase; color:var(--accent); }
.competence-list { list-style:none; margin:0; padding:0; display:grid; gap:2px; }
.competence-list li { display:flex; justify-content:space-between; gap:12px; padding:6px 0; border-bottom:1px solid var(--line); font-size:13px; }
.competence-list li:last-child { border-bottom:0; }
.competence-count { font-family:var(--font-mono); font-size:11px; color:var(--accent); }

.appearance-preview {  display:flex; align-items:center; gap:14px; flex-wrap:wrap;
  margin-top:14px; padding:14px; border:1px solid var(--line); border-radius:var(--radius); background:var(--surface);
}
.appearance-swatch { width:44px; height:44px; border-radius:12px; border:2px solid var(--line-strong); flex:none; }

/* Couleurs par saison : pastille + « Auto » pour revenir à la couleur d'origine. */
.saison-colors-field { margin-top:16px; }
.saison-colors { display:grid; grid-template-columns:repeat(auto-fill,minmax(190px,1fr)); gap:10px; }
.saison-color { display:flex; align-items:center; gap:8px; padding:8px 10px; border:1px solid var(--line); border-radius:8px; background:var(--surface); }
.saison-color > label:first-child { flex:1; font-family:var(--font-mono); font-size:10px; letter-spacing:.1em; text-transform:uppercase; }
.saison-color input[type="color"] { width:34px; height:26px; padding:0; border:1px solid var(--line); border-radius:6px; background:transparent; }
.saison-color input[type="color"]:disabled { opacity:.38; }
.saison-auto { display:inline-flex; align-items:center; gap:5px; font-size:11px; color:var(--muted); white-space:nowrap; }

/* Dates des thèmes : une ligne par thème, champs alignés. */
.periodes { display:grid; gap:8px; margin-top:10px; }
.periode-ligne { display:grid; grid-template-columns:118px 78px 18px 78px; align-items:center; gap:8px; padding:7px 10px; border:1px solid var(--line); border-radius:8px; background:var(--surface); }
.periode-ligne-large { grid-template-columns:118px minmax(0, 1fr); }
.periode-nom { font-family:var(--font-mono); font-size:10px; letter-spacing:.1em; text-transform:uppercase; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; color:var(--muted); }
.periode-input { width:100%; min-width:0; font-family:var(--font-mono); font-size:11px; text-align:center; padding:6px 4px; }
.periode-ligne input[type="date"] { width:100%; min-width:0; }
.periode-fleche { text-align:center; color:var(--faint); font-size:11px; }
@media (max-width:560px) {
  .periode-ligne { grid-template-columns:minmax(0, 1fr) 64px 14px 64px; }
  .periode-ligne-large { grid-template-columns:1fr; }
}

/* Choix d'image : champ libre + aperçu (galerie proposée en liste). */
.image-field { display:flex; align-items:center; gap:10px; }
.image-field input { flex:1; min-width:0; }
.image-field img { flex:none; object-fit:contain; border:1px solid var(--line); border-radius:8px; background:var(--surface-2); }

.integration-list { display:grid; gap:0; margin:0; }
.integration-list div { display:flex; justify-content:space-between; gap:12px; padding:9px 0; border-bottom:1px solid var(--line); flex-wrap:wrap; }
.integration-list div:last-child { border-bottom:0; }
.integration-list dt { color:var(--muted); font-size:13px; }
.integration-list dd { margin:0; text-align:right; font-size:13px; font-weight:600; overflow-wrap:anywhere; }

.thumb { width:130px; height:96px; object-fit:cover; border-radius:10px; border:1px solid var(--line); background:var(--bg-soft); }
.showcase-images { max-height:190px; overflow:auto; border:1px solid var(--line); border-radius:8px; padding:8px 10px; margin-top:6px; background:var(--bg-soft); }
.showcase-images label { display:flex; align-items:center; gap:8px; margin:6px 0; font-weight:500; color:var(--ink); }
.showcase-images input[type="checkbox"] { width:auto; }
.showcase-thumb { width:52px; height:38px; object-fit:cover; border-radius:6px; border:1px solid var(--line); background:var(--bg-soft); }
.account-image-preview { width:100%; height:120px; object-fit:cover; border:1px solid var(--line); border-radius:10px; margin-top:8px; background:var(--bg-soft); }
.crop-box { position:relative; height:130px; border:1px solid var(--line-strong); border-radius:10px; overflow:hidden; margin-top:8px; background:var(--bg-soft); touch-action:none; cursor:crosshair; }
.crop-box[hidden] { display:none; }
.crop-box img { width:100%; height:100%; object-fit:cover; display:block; }
.crop-marker { position:absolute; width:22px; height:22px; border:2px solid #fff; border-radius:50%; background:rgb(88 166 255 / .9); transform:translate(-50%,-50%); pointer-events:none; box-shadow:0 0 0 2px rgb(0 0 0 / .35); }
.preview-card { margin:8px 0; padding:10px 12px; border:1px solid var(--line); border-radius:10px; background:var(--surface); overflow-wrap:anywhere; font-size:13px; }
.preview-card strong { color:var(--ink); }
.preview-invalid { border-color:var(--bad); }
.undo-bar { display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin:10px 0; padding:10px 12px; border:1px solid var(--accent-line); border-radius:10px; background:var(--accent-soft); font-size:13px; }
pre.codes { margin:12px 0 0; padding:14px; border:1px dashed var(--accent-line); border-radius:10px; background:var(--bg-soft); overflow-x:auto; font-size:12.5px; line-height:1.7; }

/* Formulaires 3D : sections claires, curseurs lisibles, éditeur de points. */
.admin-fieldset { margin:16px 0 0; padding:12px 14px 6px; border:1px solid var(--line); border-radius:var(--radius); }
.admin-fieldset legend { padding:0 8px; font-family:var(--font-mono); font-size:10px; letter-spacing:.16em; text-transform:uppercase; color:var(--accent); }
.admin-fieldset > .field-help:first-of-type { margin-top:0; }
.range-field { display:flex; align-items:center; gap:10px; }
.range-field input[type="range"] { flex:1; min-width:0; }
.range-value { min-width:2.4em; text-align:right; font-family:var(--font-mono); font-size:12px; color:var(--muted); }
.points-editor { display:grid; gap:8px; margin-top:6px; }
.point-row { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.3fr) minmax(0,1fr) auto; gap:8px; align-items:end; padding:8px; border:1px solid var(--line); border-radius:8px; background:var(--bg-soft); }
.point-row label { margin:0; font-size:11px; }
.points-empty { margin:0; font-size:12px; color:var(--faint); }
.image-upload { margin-top:6px; }
.image-upload label { margin:0; font-size:11.5px; color:var(--muted); }
@media (max-width:760px) { .point-row { grid-template-columns:1fr; } }

/* --------------------------------------------------------------------------
   Notifications et modale
   -------------------------------------------------------------------------- */

.msg {
  position:fixed; right:18px; bottom:18px; z-index:120;
  max-width:min(440px, calc(100vw - 36px));
  padding:12px 15px; border:1px solid var(--accent-line); border-radius:12px;
  background:var(--surface-2); color:var(--ink);
  font-size:13px; line-height:1.5; white-space:pre-wrap; overflow-wrap:anywhere;
  box-shadow:var(--shadow); animation:toast-in .24s ease both;
}
.msg.err { border-color:var(--bad); color:#ffd9d9; }
@keyframes toast-in { from { opacity:0; transform:translateY(10px); } }

.confirm-dialog {
  width:min(460px, calc(100vw - 32px));
  padding:22px; border:1px solid var(--line-strong); border-radius:16px;
  background:var(--surface-2); color:var(--ink); box-shadow:var(--shadow);
}
.confirm-dialog::backdrop { background:rgb(2 4 7 / .68); backdrop-filter:blur(4px); }
.confirm-dialog h3 { margin:0 0 8px; font-family:var(--font-display); font-size:1.7rem; line-height:1; text-transform:uppercase; }
.confirm-dialog p { margin:0 0 18px; color:var(--muted); font-size:13.5px; }
.confirm-actions { display:flex; gap:10px; justify-content:flex-end; flex-wrap:wrap; }
.confirm-actions button { margin:0; }

.menu-btn { display:none; }
.side-close { display:none; }
.side-scrim { position:fixed; inset:0; z-index:44; background:rgb(2 4 7 / .62); backdrop-filter:blur(3px); }

/* --------------------------------------------------------------------------
   Responsive
   -------------------------------------------------------------------------- */

@media (max-width: 1060px) {
  .auth-shell { grid-template-columns:1fr; max-width:520px; }
  .auth-brand { border-right:0; border-bottom:1px solid var(--line); }
  .auth-facts { display:none; }
  .auth-copy h1 { font-size:clamp(2.9rem,9vw,4.4rem); }
}

@media (max-width: 980px) {
  .admin-shell { grid-template-columns:1fr; }
  .admin-side {
    position:fixed; inset:0 auto 0 0; width:min(320px, 86vw); height:100svh;
    transform:translateX(-102%); transition:transform .26s cubic-bezier(.2,.7,.2,1);
    box-shadow:0 0 60px rgb(0 0 0 / .5); background:rgb(6 9 13 / .98);
  }
  body.side-open .admin-side { transform:none; }
  body.side-open { overflow:hidden; }
  .menu-btn { display:inline-grid; }
  .side-close { display:inline-grid; }
  .admin-topbar { padding:0 16px; }
  .admin-content { max-width:none; padding-bottom:72px; }
}

@media (max-width: 680px) {
  .module-head { align-items:flex-start; }
  .module-title { font-size:clamp(2.1rem,9vw,2.9rem); }
  .module-actions { width:100%; }
  .form-grid { grid-template-columns:1fr; }
  .form-actions { align-items:stretch; }
  .form-actions button { width:100%; }
  .form-note { width:100%; }
  .admin-content { padding-left:14px; padding-right:14px; }
  .msg { right:12px; bottom:12px; max-width:calc(100vw - 24px); }
  .detail-actions button { width:auto; }
  .auth-view { padding:12px; }
  .auth-shell { border-radius:18px; }
}

@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior:auto; }
  *, *::before, *::after {
    animation-duration:.01ms !important;
    animation-iteration-count:1 !important;
    transition-duration:.01ms !important;
  }
}
</style>
</head>
<body>
<a class="skip-link" href="#admin-content">Aller au contenu</a>
<div id="global-msg" class="msg hidden" role="status" aria-live="polite"></div>

<section id="login-view" class="auth-view">
<div id="turnstile-box" class="turnstile-box" aria-hidden="true"></div>
  <div class="auth-shell">
    <aside class="auth-brand">
      <div class="auth-top">
        <span class="brand-mark" aria-hidden="true">B</span>
        <span class="brand-text">Begy<span>02300</span></span>
      </div>
      <div class="auth-copy">
        <p class="kicker">Dashboard privé</p>
        <h1>Le centre<br>de contrôle<span class="accent-dot">.</span></h1>
        <p class="auth-lede">Pas de mot de passe : une passkey, des codes de secours à usage unique et les données réelles du site.</p>
      </div>
      <ul class="auth-facts">
        <li><span>01</span><b>Passkey serveur</b><p>Sessions 12 h, CSRF, journal d'audit.</p></li>
        <li><span>02</span><b>Données réelles</b><p>D1 pour le contenu, KV pour les images.</p></li>
        <li><span>03</span><b>Aucun secret front</b><p>Tous les jetons restent côté serveur.</p></li>
      </ul>
    </aside>
    <div class="auth-card">
      <div class="auth-card-head">
        <p class="kicker">Accès privé</p>
        <h2>Connexion</h2>
        <p>Utilise l'appareil enregistré ou un code de secours.</p>
      </div>
      <button type="button" id="passkey-btn" class="primary btn-block">Se connecter avec une passkey</button>
      <div class="auth-divider"><span>ou</span></div>
      <form id="recovery-form" class="auth-form">
        <label for="recovery-code">Code de secours (usage unique)</label>
        <input id="recovery-code" autocomplete="off" placeholder="XXXX-XXXX-XXXX">
        <button type="submit">Utiliser ce code</button>
      </form>
      <div id="setup-section" class="hidden auth-setup">
        <h3>Première installation</h3>
        <p class="small">Uniquement si aucune passkey n'est encore enregistrée. Le jeton d'installation est à usage unique.</p>
        <label for="setup-token">Jeton d'installation</label>
        <input id="setup-token" type="password" autocomplete="off">
        <label for="setup-label">Nom de cet appareil</label>
        <input id="setup-label" value="Mon appareil">
        <button type="button" id="setup-btn" class="primary">Enregistrer ma passkey</button>
      </div>
      <p class="auth-foot">Aucun mot de passe n'est stocké. Les codes de secours ne sont affichés qu'une seule fois.</p>
    </div>
  </div>
</section>

<div id="dashboard-view" class="hidden">
<div class="admin-shell">
<aside class="admin-side" id="admin-side">
<div class="side-head">
<a class="admin-brand" href="#admin-overview" aria-label="Dashboard BEGY02300 — vue d'ensemble">
<span class="brand-mark" aria-hidden="true">B</span>
<span class="admin-brand-text">BEGY Admin<small>begy02300-8dv.pages.dev</small></span>
</a>
<button type="button" class="icon-btn side-close" id="side-close" aria-label="Fermer le menu">
<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
</button>
</div>
<nav aria-label="Modules du dashboard">
<p class="nav-group">Pilotage</p>
<a href="#admin-overview" data-title="Vue d'ensemble"><span class="nav-index" aria-hidden="true">01</span><span>Vue d'ensemble</span></a>
<p class="nav-group">Identité</p>
<a href="#admin-profil" data-title="Profil"><span class="nav-index" aria-hidden="true">02</span><span>Profil</span></a>
<a href="#admin-statut" data-title="Statut du moment"><span class="nav-index" aria-hidden="true">03</span><span>Statut du moment</span></a>
<a href="#admin-apparence" data-title="Apparence"><span class="nav-index" aria-hidden="true">04</span><span>Apparence</span></a>
<p class="nav-group">Communauté</p>
<a href="#admin-presence" data-title="Présence Discord"><span class="nav-index" aria-hidden="true">05</span><span>Présence Discord</span></a>
<a href="#admin-classes" data-title="Classes"><span class="nav-index" aria-hidden="true">06</span><span>Classes</span></a>
<a href="#admin-comptes" data-title="Comptes"><span class="nav-index" aria-hidden="true">07</span><span>Comptes</span></a>
<p class="nav-group">Contenus</p>
<a href="#admin-projets" data-title="Projets GitHub"><span class="nav-index" aria-hidden="true">08</span><span>Projets GitHub</span></a>
<a href="#admin-vitrine" data-title="Vitrine"><span class="nav-index" aria-hidden="true">09</span><span>Vitrine</span></a>
<a href="#admin-galerie" data-title="Galerie"><span class="nav-index" aria-hidden="true">10</span><span>Galerie</span></a>
<a href="#admin-competences" data-title="Compétences"><span class="nav-index" aria-hidden="true">11</span><span>Compétences</span></a>
<a href="#admin-experimentations" data-title="Expérimentations"><span class="nav-index" aria-hidden="true">12</span><span>Expérimentations</span></a>
<p class="nav-group">Système</p>
<a href="#admin-wrapped" data-title="Wrapped"><span class="nav-index" aria-hidden="true">13</span><span>Wrapped</span></a>
<a href="#admin-parametres" data-title="Paramètres"><span class="nav-index" aria-hidden="true">14</span><span>Paramètres</span></a>
<a href="#admin-securite" data-title="Sécurité"><span class="nav-index" aria-hidden="true">15</span><span>Sécurité</span></a>
</nav>
<div class="side-foot">
<a class="side-site" href="/" target="_blank" rel="noopener">Voir le site public <span aria-hidden="true">↗</span></a>
<button type="button" id="preview-btn">Prévisualiser les brouillons</button>
<p id="preview-link" class="small" hidden></p>
<button type="button" id="logout-btn">Se déconnecter</button>
</div>
</aside>

<main class="admin-main">
<header class="admin-topbar">
<button type="button" class="icon-btn menu-btn" id="side-open" aria-label="Ouvrir le menu" aria-expanded="false" aria-controls="admin-side">
<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
</button>
<p class="crumb"><span>Dashboard</span><span aria-hidden="true">/</span><strong id="crumb-current">Vue d'ensemble</strong></p>
<span id="admin-loading" class="small" role="status" aria-live="polite"></span>
</header>

<div class="admin-content" id="admin-content">

<section id="admin-overview" class="admin-module" data-title="Vue d'ensemble">
<header class="module-head">
<div>
<p class="kicker">Pilotage</p>
<h2 class="module-title">Vue d'ensemble<span class="accent-dot">.</span></h2>
<p class="module-lede">L'état réel du site, les dernières actions et les raccourcis vers les modules utiles.</p>
</div>
<div class="module-actions"><button type="button" class="btn" id="overview-preview-btn">Prévisualiser les brouillons ↗</button><a class="btn" href="/" target="_blank" rel="noopener">Voir le site public ↗</a></div>
</header>
<div class="overview-stats" id="overview-stats"></div>
<div class="card">
<div class="panel-head"><h3>Dernières actions</h3><span class="small">Journal d'audit</span></div>
<div id="overview-audit" class="small">Chargement…</div>
<div class="admin-shortcuts">
<a href="#admin-comptes">Ajouter un compte</a>
<a href="#admin-vitrine">Créer un projet</a>
<a href="#admin-competences">Gérer les compétences</a>
<a href="#admin-experimentations">Ajouter une pièce 3D</a>
<a href="#admin-classes">Gérer les classes</a>
<a href="#admin-presence">Régler la présence</a>
</div>
</div>
</section>

<section id="admin-profil" class="admin-module" data-title="Profil">
<header class="module-head">
<div>
<p class="kicker">Identité</p>
<h2 class="module-title">Profil<span class="accent-dot">.</span></h2>
<p class="module-lede">Nom et slogan remplacent les textes par défaut du site public (hero et section À propos) ; la localisation complète la fiche technique.</p>
</div>
</header>
<div class="card">
<form id="profile-form">
<div class="form-grid">
<div>
<label for="profile-name">Nom affiché *</label>
<input id="profile-name" name="name" required maxlength="60" placeholder="Auguste">
<p class="field-help">Le nom du hero et du pied de page.</p>
</div>
<div>
<label for="profile-slogan">Slogan</label>
<input id="profile-slogan" name="slogan" maxlength="160" placeholder="Je crée, je teste, je recommence.">
<p class="field-help">Affiché dans le hero et la citation de la section À propos.</p>
</div>
<div>
<label for="profile-location">Localisation</label>
<input id="profile-location" name="location" maxlength="80" placeholder="France">
<p class="field-help">Affichée dans la fiche technique du site.</p>
</div>
</div>
<div class="form-actions">
<button type="submit" class="primary" id="profile-save">Enregistrer le profil</button>
<span class="form-note">Sauvegarde en D1 · relecture publique immédiate</span>
</div>
</form>
</div>
</section>

<section id="admin-statut" class="admin-module" data-title="Statut du moment">
<header class="module-head">
<div>
<p class="kicker">Identité</p>
<h2 class="module-title">Statut du moment<span class="accent-dot">.</span></h2>
<p class="module-lede">Une ligne courte affichée sur le site public. Laisse le champ vide pour ne rien afficher.</p>
</div>
</header>
<div class="card">
<label for="status-text">Texte court affiché sur le site public (140 caractères max)</label>
<input id="status-text" maxlength="140" placeholder="Ex. : en sessions print 3D cette semaine">
<p class="field-help">Enregistré dans la base et lu via l'API publique, sans redéploiement.</p>
<div class="form-actions">
<button type="button" id="status-save" class="primary">Enregistrer le statut</button>
</div>
</div>
</section>

<section id="admin-presence" class="admin-module" data-title="Présence Discord">
<header class="module-head">
<div>
<p class="kicker">Communauté</p>
<h2 class="module-title">Présence Discord<span class="accent-dot">.</span></h2>
<p class="module-lede">Le site interroge Lanyard côté serveur (cache 20 s, mise à jour toutes les 30 s quand l'onglet est visible).</p>
</div>
</header>
<div class="card">
<div class="panel-head"><h3>Diffusion</h3><span class="small">Lanyard via Pages Function</span></div>
<p class="small">Ta présence est lisible publiquement par quiconque connaît ton ID Discord, et elle n'apparaît que si Discord est ouvert avec un statut public.</p>
<div class="check-row">
<label><input type="checkbox" class="inline-check" id="presence-enabled"> Afficher la présence en direct</label>
<label><input type="checkbox" class="inline-check" id="presence-show-game"> Afficher le jeu en cours</label>
<label><input type="checkbox" class="inline-check" id="presence-show-spotify"> Afficher la musique Spotify</label>
</div>
<div class="form-grid">
<div>
<label for="presence-discord-id">Mon ID Discord</label>
<input id="presence-discord-id" inputmode="numeric" maxlength="20" placeholder="1125783712316002424">
</div>
<div>
<label for="presence-hidden-games">Jeux ou applications à ne jamais afficher (un par ligne)</label>
<textarea id="presence-hidden-games" rows="3" placeholder="Ex. visual studio code"></textarea>
</div>
<div>
<label for="presence-manual-text">Statut manuel (prioritaire sur la présence)</label>
<input id="presence-manual-text" maxlength="80" placeholder="Ex. concentré">
</div>
<div>
<label for="presence-manual-until">Statut manuel jusqu'au</label>
<input id="presence-manual-until" type="datetime-local">
</div>
</div>
<div class="form-actions">
<button type="button" id="presence-save" class="primary">Enregistrer la présence</button>
<button type="button" id="presence-clear-manual">Effacer le statut manuel</button>
</div>
</div>
</section>

<section id="admin-classes" class="admin-module" data-title="Classes">
<header class="module-head">
<div>
<p class="kicker">Communauté</p>
<h2 class="module-title">Classes<span class="accent-dot">.</span></h2>
<p class="module-lede">Les familles de comptes affichées sur le site. Crée, renomme, réordonne ou supprime ; les comptes restent toujours réaffectés.</p>
</div>
</header>
<div class="card">
<form id="class-add">
<div class="form-grid class-grid">
<div>
<label for="class-name">Nom de la nouvelle classe</label>
<input id="class-name" name="name" required maxlength="60" placeholder="Ex. Vidéo, Communauté, Impression 3D">
</div>
<div class="field-action">
<button type="submit" class="primary">Créer la classe</button>
</div>
</div>
</form>
<div id="class-list"></div>
<p class="field-help">Supprimer une classe ne supprime jamais ses comptes : il faut choisir la classe qui les remplacera.</p>
</div>
</section>

<section id="admin-comptes" class="admin-module" data-title="Comptes">
<header class="module-head">
<div>
<p class="kicker">Communauté</p>
<h2 class="module-title">Comptes<span class="accent-dot">.</span></h2>
<p class="module-lede">Les comptes marqués « public » alimentent la section Comptes du site. Aucun mot de passe ni code de récupération n'est accepté ici.</p>
</div>
</header>

<form id="account-add" class="card">
<div class="panel-head"><h3>Ajouter un compte</h3><span class="small">Analyse locale de l'URL</span></div>
<label for="account-paste">Coller une URL (ou plusieurs, une par ligne)</label>
<textarea id="account-paste" rows="3" placeholder="https://github.com/ton-pseudo"></textarea>
<p class="field-help">L'analyse se fait sur le texte seul : le dashboard ne contacte jamais ces sites. La première URL remplit le formulaire ; « Ajouter toutes les lignes » crée un compte par ligne. Tout est corrigeable à la main.</p>
<div class="form-grid">
<div><label for="account-platform">Plateforme</label><input id="account-platform" name="platform" required maxlength="40" placeholder="Steam"></div>
<div><label for="account-username">Pseudo</label><input id="account-username" name="username" required maxlength="80"></div>
<div><label for="account-url">URL</label><input id="account-url" name="url" required maxlength="300" placeholder="https://…"></div>
</div>
<div class="form-grid">
<div><label for="account-category">Catégorie</label><select id="account-category" name="category"><option value="jeux">Jeux</option><option value="dev">Dev</option><option value="reseaux">Réseaux</option><option value="autre">Autre</option></select></div>
<div><label for="account-visibility">Visibilité</label><select id="account-visibility" name="visibility"><option value="public">Public</option><option value="private">Privé</option></select></div>
<div><label for="account-hue">Teinte (0–359, optionnel)</label><input id="account-hue" name="hue" type="number" min="0" max="359" placeholder="265"></div>
</div>
<div class="panel-sub">
<h3>Image du lien</h3>
<div class="form-grid">
<div>
<label for="add-image-source">Image du lien</label>
<select name="imageSource" id="add-image-source"><option value="mono">Monogramme (par défaut)</option><option value="github">Avatar GitHub automatique</option><option value="gallery">Image uploadée ci-dessous</option></select>
</div>
<div>
<label for="add-image-id">Image de la galerie</label>
<select name="imageId" id="add-image-id"><option value="">Choisir une image uploadée…</option></select>
</div>
<div><label for="add-focus-x">Recadrage horizontal (auto = 50)</label><input type="range" name="imageFocusX" id="add-focus-x" min="0" max="100" value="50"></div>
<div><label for="add-focus-y">Recadrage vertical (auto = 50)</label><input type="range" name="imageFocusY" id="add-focus-y" min="0" max="100" value="50"></div>
</div>
<div class="crop-box" id="add-crop-box" hidden><img id="add-image-preview" alt="Aperçu visuel du recadrage de l'image du lien"><div class="crop-marker" id="add-crop-marker" aria-hidden="true"></div></div>
<p class="field-help">Auto = centre (50/50) ; manuel = glisse le repère bleu sur l'image (les curseurs suivent). Une image privée de la galerie n'est pas affichée sur le site public (monogramme à la place).</p>
</div>
<label for="account-notes">Notes privées (jamais affichées)</label>
<textarea id="account-notes" name="notes" maxlength="500"></textarea>
<div class="form-actions">
<button type="submit" class="primary">Ajouter le compte</button>
</div>
</form>

<div id="account-preview" class="card" aria-live="polite"></div>

<div class="card">
<div class="panel-head"><h3>Ajout en masse et sauvegarde</h3><span class="small">JSON validé côté serveur</span></div>
<div class="form-grid">
<div>
<label for="bulk-visibility">Visibilité pour l'ajout en masse</label>
<select id="bulk-visibility"><option value="public">Public</option><option value="private">Privé</option></select>
</div>
<div>
<label for="import-accounts">Importer une sauvegarde JSON</label>
<input type="file" id="import-accounts" accept="application/json,.json">
</div>
</div>
<div class="form-actions">
<button type="button" id="bulk-add">Ajouter toutes les lignes collées</button>
<button type="button" id="export-accounts">Exporter en JSON</button>
</div>
<p class="field-help">L'import ajoute les comptes du fichier à la suite des comptes existants. Les mots de passe et codes restent refusés, comme à la saisie.</p>
</div>

<div class="card">
<div class="panel-head"><h3>Vue d'ensemble</h3><span class="small">Filtres locaux</span></div>
<div class="overview-grid">
<div><label for="acc-search">Rechercher</label><input id="acc-search" type="search" placeholder="Plateforme, pseudo, URL…"></div>
<div><label for="acc-class-filter">Classe</label><select id="acc-class-filter"></select></div>
<div><label for="acc-visibility-filter">Visibilité</label><select id="acc-visibility-filter"><option value="">Tous</option><option value="public">Public</option><option value="private">Privé</option></select></div>
</div>
<p id="acc-counts" class="small"></p>
</div>

<div id="account-list" class="card"></div>
</section>

<section id="admin-projets" class="admin-module" data-title="Projets GitHub">
<header class="module-head">
<div>
<p class="kicker">Contenus</p>
<h2 class="module-title">Projets GitHub<span class="accent-dot">.</span></h2>
<p class="module-lede">Les dépôts publics arrivent automatiquement. Épingle ou masque un dépôt ; les fiches détaillées se règlent dans la Vitrine.</p>
</div>
</header>
<div id="project-list" class="card"></div>
<div id="project-hidden" class="card"></div>
</section>

<section id="admin-vitrine" class="admin-module" data-title="Vitrine">
<header class="module-head">
<div>
<p class="kicker">Contenus</p>
<h2 class="module-title">Vitrine<span class="accent-dot">.</span></h2>
<p class="module-lede">Enrichis les dépôts GitHub (résumé, description, liens, épinglé) ou crée des projets entièrement manuels. Les images se téléversent d'abord dans la Galerie.</p>
</div>
</header>
<form id="showcase-add" class="card">
<div class="panel-head"><h3>Créer un projet manuel</h3><span class="small">Publié immédiatement</span></div>
<div class="form-grid">
<div><label for="showcase-title">Titre</label><input id="showcase-title" name="title" required maxlength="120"></div>
<div><label for="showcase-type">Type</label><select id="showcase-type" name="type"><option value="code">Code</option><option value="impression3d">Impression 3D</option><option value="simulation">Simulation</option><option value="autre">Autre</option></select></div>
<div><label for="showcase-status">Statut</label><select id="showcase-status" name="status"><option value="en-cours">En cours</option><option value="termine">Terminé</option><option value="pause">En pause</option></select></div>
</div>
<label for="showcase-summary">Résumé court</label>
<input id="showcase-summary" name="summary" maxlength="240">
<label for="showcase-tags">Tags (séparés par des virgules)</label>
<input id="showcase-tags" name="tags" maxlength="500" placeholder="python, three.js">
<div class="form-grid">
<div><label for="showcase-github">GitHub</label><input id="showcase-github" name="link_github" type="url" maxlength="300" placeholder="https://…"></div>
<div><label for="showcase-site">Site en ligne</label><input id="showcase-site" name="link_site" type="url" maxlength="300" placeholder="https://…"></div>
<div><label for="showcase-makerworld">MakerWorld</label><input id="showcase-makerworld" name="link_makerworld" type="url" maxlength="300" placeholder="https://…"></div>
<div><label for="showcase-cults">Cults</label><input id="showcase-cults" name="link_cults" type="url" maxlength="300" placeholder="https://…"></div>
<div><label for="showcase-printables">Printables</label><input id="showcase-printables" name="link_printables" type="url" maxlength="300" placeholder="https://…"></div>
<div><label for="showcase-video">Vidéo</label><input id="showcase-video" name="link_video" type="url" maxlength="300" placeholder="https://…"></div>
</div>
<label><input type="checkbox" class="inline-check" name="pinned"> Épinglé (en avant sur le site)</label>
<div class="form-actions"><button type="submit" class="primary">Créer le projet</button></div>
</form>
<p id="showcase-storage" class="small"></p>
<div id="showcase-list" class="card"></div>
</section>

<section id="admin-galerie" class="admin-module" data-title="Galerie">
<header class="module-head">
<div>
<p class="kicker">Contenus</p>
<h2 class="module-title">Galerie<span class="accent-dot">.</span></h2>
<p class="module-lede">Images des expérimentations et des fiches projet. Redimensionnées en WebP 1600 px dans le navigateur, stockées dans KV.</p>
</div>
</header>
<form id="gallery-add" class="card">
<div class="panel-head"><h3>Téléverser une image</h3><span class="small">JPEG, PNG ou WebP · 2 Mo max</span></div>
<label for="gallery-file">Image (EXIF retirés)</label>
<input id="gallery-file" type="file" name="file" accept="image/jpeg,image/png,image/webp" required>
<label for="gallery-caption">Légende</label>
<input id="gallery-caption" name="caption" maxlength="200">
<label for="gallery-visibility">Visibilité</label>
<select id="gallery-visibility" name="visibility"><option value="public">Public</option><option value="private">Privé</option></select>
<div class="form-actions"><button type="submit" class="primary">Téléverser</button></div>
</form>
<p id="gallery-storage" class="small"></p>
<div id="gallery-list" class="card"></div>
</section>

<section id="admin-competences" class="admin-module" data-title="Compétences">
<header class="module-head">
<div>
<p class="kicker">Contenus</p>
<h2 class="module-title">Compétences<span class="accent-dot">.</span></h2>
<p class="module-lede">Catégories et compétences saisies à la main, affichées dans l'ordre choisi. Décoche « Visible » pour préparer un brouillon, puis vérifie-le avec « Prévisualiser les brouillons ».</p>
</div>
</header>
<div class="card">
<form id="skill-category-add">
<div class="form-grid class-grid">
<div>
<label for="skill-category-name">Nouvelle catégorie</label>
<input id="skill-category-name" name="name" required maxlength="60" placeholder="Ex. Web, Python & outils, Android & ADB, IA locale">
</div>
<div class="field-action">
<button type="submit" class="primary">Créer la catégorie</button>
</div>
</div>
</form>
<div id="skill-category-list"></div>
<p class="field-help">Une catégorie ne peut être supprimée que lorsqu'elle est vide : déplace ou supprime d'abord ses compétences.</p>
</div>
<div class="card">
<form id="skill-add">
<div class="panel-head"><h3>Ajouter une compétence</h3><span class="small">Saisie manuelle</span></div>
<div class="form-grid">
<div><label for="skill-category-id">Catégorie</label><select id="skill-category-id" name="categoryId" required></select></div>
<div><label for="skill-label">Compétence</label><input id="skill-label" name="label" required maxlength="60" placeholder="Ex. Python, Cloudflare D1, ADB"></div>
<div><label for="skill-detail">Précision (optionnel)</label><input id="skill-detail" name="detail" maxlength="120" placeholder="Ex. scripts et outils en ligne de commande"></div>
</div>
<div class="check-row"><label><input type="checkbox" class="inline-check" name="visible" checked> Visible sur le site</label></div>
<div class="form-actions"><button type="submit" class="primary" id="skill-add-btn">Ajouter la compétence</button></div>
</form>
<div id="skill-list"></div>
</div>
</section>

<section id="admin-experimentations" class="admin-module" data-title="Expérimentations">
<header class="module-head">
<div>
<p class="kicker">Contenus</p>
<h2 class="module-title">Expérimentations<span class="accent-dot">.</span></h2>
<p class="module-lede">Pièces 3D et essais visuels : envoie un modèle .glb ou .gltf (3 Mio max) ou référence un fichier local /assets/models/…, choisis une image d'aperçu de la Galerie et note les crédits. Décoche « Visible » pour un brouillon vérifiable avec « Prévisualiser ».</p>
</div>
</header>
<form id="experiment-add" class="card">
<div class="panel-head"><h3>Ajouter une pièce</h3><span class="small">.glb ou .gltf · 3 Mio max · vérifié côté serveur</span></div>
<fieldset class="admin-fieldset">
<legend>Présentation</legend>
<div class="form-grid">
<div><label for="exp-title">Titre</label><input id="exp-title" name="title" required maxlength="120" placeholder="Ex. Supercar — étude de volumes"></div>
<div><label for="exp-tags">Tags (séparés par des virgules)</label><input id="exp-tags" name="tags" maxlength="500" placeholder="voiture, low-poly"></div>
<div><label for="exp-author">Auteur / source</label><input id="exp-author" name="author" maxlength="80" placeholder="Ex. Kenney"></div>
<div><label for="exp-license">Licence</label><input id="exp-license" name="license" maxlength="80" placeholder="Ex. CC0 1.0, CC-BY 4.0"></div>
</div>
<label for="exp-summary">Résumé court</label>
<input id="exp-summary" name="summary" maxlength="400" placeholder="Ce que montre la pièce, ce que j'ai appris en la fabriquant.">
</fieldset>
<fieldset class="admin-fieldset">
<legend>Modèle 3D et images</legend>
<div class="form-grid">
<div><label for="exp-upload">Envoyer un fichier modèle (.glb ou .gltf)</label><input id="exp-upload" type="file" accept=".glb,.gltf,model/gltf-binary,model/gltf+json"></div>
<div><label for="exp-file-url">…ou utiliser un fichier déjà dans le dépôt</label><input id="exp-file-url" name="fileUrl" maxlength="180" placeholder="/assets/models/mon-modele.glb"></div>
</div>
<p class="field-help">Choisis l'un ou l'autre, pas les deux : un envoi stocke le modèle dans l'espace du site, un fichier local doit déjà exister dans /assets/models/.</p>
<div class="form-grid">
<div>
<label for="exp-poster">Image d'aperçu (carte du site)</label>
<select id="exp-poster" name="posterUrl"></select>
<p class="field-help image-upload"><label for="exp-poster-upload">…ou envoyer une nouvelle image d'aperçu (ajoutée à la Galerie)</label><input id="exp-poster-upload" type="file" accept="image/jpeg,image/png,image/webp"></p>
</div>
<div>
<label for="exp-texture">Texture du modèle (facultatif)</label>
<select id="exp-texture" name="textureUrl"></select>
<p class="field-help image-upload"><label for="exp-texture-upload">…ou envoyer une nouvelle texture (ajoutée à la Galerie)</label><input id="exp-texture-upload" type="file" accept="image/jpeg,image/png,image/webp"></p>
</div>
</div>
</fieldset>
<fieldset class="admin-fieldset">
<legend>Animations</legend>
<div class="check-row"><label><input type="checkbox" class="inline-check" id="exp-animation-enabled" name="animationEnabled" checked> Animer le modèle (rotation automatique + animations internes du fichier glTF)</label></div>
<div class="form-grid">
<div><label for="exp-animation-speed">Vitesse (0 = arrêtée, 1 = normale, 5 = rapide)</label><div class="range-field"><input id="exp-animation-speed" type="range" name="animationSpeed" min="0" max="5" step="0.1" value="1"><output class="range-value" id="exp-animation-speed-value" for="exp-animation-speed">1.0</output></div></div>
<div><label for="exp-animation-intensity">Intensité de l'inclinaison (0 = à plat, 1 = normale, 5 = marquée)</label><div class="range-field"><input id="exp-animation-intensity" type="range" name="animationIntensity" min="0" max="5" step="0.1" value="1"><output class="range-value" id="exp-animation-intensity-value" for="exp-animation-intensity">1.0</output></div></div>
</div>
</fieldset>
<fieldset class="admin-fieldset">
<legend>Apparence de la scène 3D</legend>
<div class="form-grid">
<div><label for="exp-ambience">Ambiance</label><select id="exp-ambience" name="ambience"><option value="studio">Studio (neutre)</option><option value="nuit">Nuit (bleu sombre)</option><option value="neon">Néon (violet)</option><option value="chaud">Chaud (orangé)</option><option value="clair">Clair (fond lumineux)</option></select></div>
<div><label for="exp-accent-color">Couleur d'accent (reflets et lumière)</label><input id="exp-accent-color" name="accentColor" type="color" value="#22d3ee"></div>
<div>
<div class="check-row"><label><input type="checkbox" class="inline-check" id="exp-bg-custom"> Fond personnalisé (sinon celui de l'ambiance)</label></div>
<input id="exp-bg-color" name="backgroundColor" type="color" value="#0b1220" disabled aria-label="Couleur de fond personnalisée">
</div>
<div>
<div class="check-row"><label><input type="checkbox" class="inline-check" id="exp-model-tint"> Teinter le modèle (sinon ses couleurs d'origine)</label></div>
<input id="exp-model-color" name="modelColor" type="color" value="#ffffff" disabled aria-label="Teinte du modèle">
</div>
</div>
</fieldset>
<fieldset class="admin-fieldset">
<legend>Interactions et texte</legend>
<label>Points interactifs</label>
<p class="field-help">Pastilles affichées sous le modèle 3D, jamais dessus. Un point peut être un simple libellé ou un lien (https://… ou /page).</p>
<div id="exp-points-mount"></div>
<label for="exp-scene-text">Texte de scène (affiché sous le modèle 3D)</label>
<textarea id="exp-scene-text" name="sceneText" rows="3" maxlength="200" placeholder="Ex. Vue éclatée : les pièces principales du moteur."></textarea>
<div class="check-row"><label><input type="checkbox" class="inline-check" id="exp-mobile-visible" name="mobileVisible" checked> Afficher le bouton « Voir en 3D » sur mobile</label></div>
</fieldset>
<fieldset class="admin-fieldset">
<legend>Publication</legend>
<div class="check-row"><label><input type="checkbox" class="inline-check" name="visible" checked> Visible sur le site (décoché = brouillon vérifiable avec « Prévisualiser »)</label></div>
</fieldset>
<div class="form-actions"><button type="submit" class="primary" id="exp-add-btn">Ajouter la pièce</button></div>
</form>
<p id="experiments-storage" class="small"></p>
<div id="experiment-list" class="card"></div>
</section>

<section id="admin-wrapped" class="admin-module" data-title="Wrapped">
<header class="module-head">
<div>
<p class="kicker">Système</p>
<h2 class="module-title">Wrapped<span class="accent-dot">.</span></h2>
<p class="module-lede">Régénère les visuels du profil GitHub via le workflow Actions du dépôt.</p>
</div>
</header>
<div class="card">
<div class="panel-head"><h3>Régénération</h3><span class="small">GitHub Actions</span></div>
<p class="small">Lance le workflow de régénération du profil. Vérifie ensuite l'onglet Actions du dépôt pour confirmer que le run est passé.</p>
<div class="form-actions"><button type="button" id="regen-btn" class="primary">Régénérer le Wrapped maintenant</button></div>
</div>
</section>

<section id="admin-apparence" class="admin-module" data-title="Apparence">
<header class="module-head">
<div>
<p class="kicker">Identité</p>
<h2 class="module-title">Apparence<span class="accent-dot">.</span></h2>
<p class="module-lede">La couleur d'accent et le thème par défaut du site public, enregistrés dans la base et exposés par l'API.</p>
</div>
</header>
<div class="card">
<form id="appearance-form">
<div class="form-grid">
<div>
<label for="appearance-accent">Couleur d'accent du site *</label>
<input id="appearance-accent" type="color" name="accent" value="#22d3ee" required>
<p class="field-help" id="accent-aide">Liens actifs, titres accentués et éléments interactifs.</p>
</div>
<div>
<label for="appearance-theme">Thème par défaut</label>
<select id="appearance-theme" name="theme"><option value="dark">Sombre (recommandé)</option><option value="light">Clair</option></select>
<p class="field-help">S'applique aux visiteurs sans choix explicite ; leur choix reste prioritaire.</p>
</div>
<div>
<label for="appearance-saison">Thème saisonnier</label>
<select id="appearance-saison" name="saison">
<option value="auto" data-accent="">Automatique (selon les dates du jour)</option>
${SAISONS.map((saison) => {
  const jm = ([mois, jour]) => String(jour).padStart(2, "0") + "/" + String(mois).padStart(2, "0");
  return `<option value="${saison.id}" data-accent="${saison.accent}" data-nom="${saison.nom} · ${saison.evenement}">${saison.nom} · ${saison.discipline} (${jm(saison.debut)} – ${jm(saison.fin)})</option>`;
}).join("\n")}
<option value="aucune" data-accent="">Aucun thème saisonnier</option>
</select>
<p class="field-help">« Auto » = le championnat en cours le plus proche de son événement phare ; forcer applique le thème (et sa couleur d'accent) toute l'année.</p>
</div>
<div>
<label for="appearance-og-saison">Élément saisonnier de l'image de partage</label>
<select id="appearance-og-saison" name="ogSaison">
<option value="auto">Automatique (saison en cours)</option>
${SAISONS.map((saison) => `<option value="${saison.id}">${saison.nom} · ${saison.evenement}</option>`).join("\n")}
<option value="aucune">Aucun élément</option>
</select>
<p class="field-help">Damier et nom du championnat dessinés sur l'image OpenGraph (auto, forcé ou absent).</p>
</div>
</div>
<div class="appearance-preview">
<span class="appearance-swatch" id="appearance-swatch" aria-hidden="true"></span>
<span class="small">Aperçu : <span id="appearance-preview-text">accent et thème du site</span></span>
</div>
<fieldset class="admin-fieldset saison-colors-field">
<legend>Couleurs des thèmes saisonniers</legend>
<p class="field-help">Coché « Auto », chaque championnat garde sa couleur d'origine. Sinon la couleur choisie s'applique quand ce thème est forcé (site, icône, partage).</p>
<div class="saison-colors">
${SAISONS.map((saison) => `<div class="saison-color">
<label for="saison-couleur-${saison.id}">${saison.nom}</label>
<input id="saison-couleur-${saison.id}" type="color" value="${saison.accent}" data-couleur-saison="${saison.id}" data-defaut="${saison.accent}">
<label class="saison-auto"><input type="checkbox" data-auto-saison="${saison.id}" checked> Auto</label>
</div>`).join("\n")}
</div>
</fieldset>
<fieldset class="admin-fieldset saison-colors-field">
<legend>Fêtes & événements</legend>
<p class="field-help">Noël, Halloween et anniversaire passent avant les saisons. Sans plage, chaque fête suit sa période automatique ; avec une plage, elle ne s'affiche qu'entre ces dates (heure de Paris).</p>
<div class="form-grid">
<div>
<label for="fete-mode">Fête</label>
<select id="fete-mode" name="feteMode">
<option value="auto">Automatique (dates du jour)</option>
${FETES.map((fete) => `<option value="${fete.id}">${fete.emoji} ${fete.nom}</option>`).join("\n")}
<option value="aucune">Aucune</option>
</select>
</div>
<div>
<label for="fete-debut">Début (facultatif)</label>
<input id="fete-debut" name="feteDebut" type="datetime-local">
</div>
<div>
<label for="fete-fin">Fin (facultatif)</label>
<input id="fete-fin" name="feteFin" type="datetime-local">
</div>
</div>
</fieldset>
<fieldset class="admin-fieldset saison-colors-field">
<legend>Dates des thèmes</legend>
<p class="field-help">Format mois-jour (MM-JJ) : ces périodes décident quand un thème s'active automatiquement.</p>
<div class="periodes">
${SAISONS.map((saison) => `<div class="periode-ligne">
<span class="periode-nom">${saison.nom}</span>
<input id="periode-${saison.id}-debut" class="periode-input" type="text" inputmode="numeric" maxlength="5" placeholder="MM-JJ" data-periode-saison="${saison.id}" data-borne="debut" aria-label="Début de la période ${saison.nom}">
<span class="periode-fleche" aria-hidden="true">→</span>
<input id="periode-${saison.id}-fin" class="periode-input" type="text" inputmode="numeric" maxlength="5" placeholder="MM-JJ" data-periode-saison="${saison.id}" data-borne="fin" aria-label="Fin de la période ${saison.nom}">
</div>`).join("\n")}
${FETES.filter((fete) => fete.periode).map((fete) => `<div class="periode-ligne">
<span class="periode-nom">${fete.emoji} ${fete.nom}</span>
<input id="periode-${fete.id}-debut" class="periode-input" type="text" inputmode="numeric" maxlength="5" placeholder="MM-JJ" data-periode-fete="${fete.id}" data-borne="debut" aria-label="Début de la période ${fete.nom}">
<span class="periode-fleche" aria-hidden="true">→</span>
<input id="periode-${fete.id}-fin" class="periode-input" type="text" inputmode="numeric" maxlength="5" placeholder="MM-JJ" data-periode-fete="${fete.id}" data-borne="fin" aria-label="Fin de la période ${fete.nom}">
</div>`).join("\n")}
<div class="periode-ligne periode-ligne-large">
<label class="periode-nom" for="fete-anniversaire">🎂 Anniversaire</label>
<input id="fete-anniversaire" name="feteAnniversaire" type="date">
</div>
</div>
</fieldset>
<div class="form-actions"><button type="submit" class="primary" id="appearance-save">Enregistrer l'apparence</button><button type="button" id="og-regen-btn">Régénérer l'image de partage</button></div>
</form>
</div>
<div class="card">
<form id="identite-form">
<div class="panel-head"><h3>Identité & partage</h3><span class="small">Titre, description, images</span></div>
<div class="form-grid">
<div>
<label for="seo-title">Titre de la page</label>
<input id="seo-title" name="title" type="text" maxlength="70" placeholder="Auguste (BEGY02300) · Développeur web, outils et 3D">
<p class="field-help">Onglet du navigateur et titre de partage (70 caractères max).</p>
</div>
<div>
<label for="seo-description">Description</label>
<input id="seo-description" name="description" type="text" maxlength="160" placeholder="Sites, outils Python et expériences 3D.">
<p class="field-help">Résultats de recherche et partages (160 max).</p>
</div>
<div>
<label for="seo-alt">Texte alternatif de l'image</label>
<input id="seo-alt" name="alt" type="text" maxlength="120" placeholder="Auguste · BEGY02300, développeur web, outils et 3D">
</div>
<div>
<label for="seo-canonical">URL canonique</label>
<input id="seo-canonical" name="canonical" type="url" placeholder="https://begy02300-8dv.pages.dev/">
<p class="field-help">Adresse officielle de la page (https). Vide = celle du site.</p>
</div>
<div>
<label for="seo-favicon">Icône du site (favicon)</label>
<div class="image-field">
<input id="seo-favicon" name="favicon" type="text" list="images-disponibles" placeholder="auto">
<img id="seo-favicon-apercu" alt="" width="34" height="34">
</div>
<p class="field-help">« auto » = icône du site. Sinon : image de la galerie ou fichier /assets/… (liste proposée, saisie libre possible).</p>
</div>
<div>
<label for="seo-og">Image de partage (OpenGraph)</label>
<div class="image-field">
<input id="seo-og" name="og" type="text" list="images-disponibles" placeholder="auto">
<img id="seo-og-apercu" alt="" width="80" height="42">
</div>
<p class="field-help">« auto » = image actuelle du site. Galerie ou /assets/… au choix (1200 × 630 conseillé).</p>
</div>
</div>
<datalist id="images-disponibles"></datalist>
<p class="small">Indexation : <a href="/sitemap.xml" target="_blank" rel="noopener">sitemap.xml</a> · <a href="/robots.txt" target="_blank" rel="noopener">robots.txt</a> (générés automatiquement).</p>
<div class="form-actions"><button type="submit" class="primary" id="identite-save">Enregistrer l'identité</button></div>
</form>
</div>
</section>

<section id="admin-parametres" class="admin-module" data-title="Paramètres">
<header class="module-head">
<div>
<p class="kicker">Système</p>
<h2 class="module-title">Paramètres<span class="accent-dot">.</span></h2>
<p class="module-lede">État réel des données et des intégrations. Rien n'est affiché ici qui ne soit effectivement configuré ou mesuré.</p>
</div>
</header>
<div class="card">
<div class="panel-head"><h3>Données et intégrations</h3><span class="small">Lecture seule</span></div>
<dl class="integration-list" id="settings-list"></dl>
<p class="field-help">Les secrets ne sont jamais montrés.</p>
</div>
<div class="card" id="backup-card">
<div class="panel-head"><h3>Sauvegarde et restauration</h3><span class="small">Contenu D1 · JSON versionné</span></div>
<p class="small">L'export contient tout le contenu éditable : comptes, classes, vitrine, surcouches GitHub, compétences, galerie (métadonnées), expérimentations 3D et réglages publics. Les images et modèles uploadés restent dans le stockage KV : seules leurs métadonnées et références figurent dans le fichier. Aucun secret, jeton ou appareil d'authentification n'est exporté.</p>
<div class="form-grid">
<div>
<label for="backup-import">Restaurer une sauvegarde complète</label>
<input type="file" id="backup-import" accept="application/json,.json">
<p class="field-help">La restauration remplace le contenu actuel par celui du fichier, après validation complète côté serveur et confirmation. Les binaires KV ne sont ni exportés ni supprimés ; ceux qui manquent sont signalés.</p>
</div>
</div>
<div class="form-actions">
<button type="button" id="backup-export">Exporter la sauvegarde complète</button>
</div>
</div>
</section>

<section id="admin-securite" class="admin-module" data-title="Sécurité">
<header class="module-head">
<div>
<p class="kicker">Système</p>
<h2 class="module-title">Sécurité<span class="accent-dot">.</span></h2>
<p class="module-lede">Appareils enregistrés, codes de secours restants et journal des connexions.</p>
</div>
</header>
<div class="card">
<div class="panel-head"><h3>Appareils enregistrés</h3><span class="small">Passkeys</span></div>
<div id="device-list"></div>
<p class="small">Codes de secours restants : <b id="recovery-remaining">…</b></p>
<div class="form-actions">
<button type="button" id="regen-codes-btn">Générer de nouveaux codes de secours</button>
</div>
<pre class="codes hidden" id="new-codes"></pre>
</div>
<div class="card">
<div class="panel-head"><h3>Journal des connexions</h3><span class="small">Audit</span></div>
<div id="audit-list" class="small"></div>
<div class="form-actions">
<button type="button" id="revoke-btn" class="danger">Déconnecter toutes les sessions</button>
</div>
</div>
</section>

</div>
</main>
</div>
<div class="side-scrim" id="side-scrim" hidden></div>
</div>

<dialog id="confirm-dialog" class="confirm-dialog" aria-labelledby="confirm-title">
<h3 id="confirm-title">Confirmer</h3>
<p id="confirm-message"></p>
<div class="confirm-actions">
<button type="button" id="confirm-cancel">Annuler</button>
<button type="button" id="confirm-ok" class="danger">Confirmer</button>
</div>
</dialog>
<script type="module" nonce="${nonce}">
const $ = (id) => document.getElementById(id);
const TURNSTILE_SITE_KEY = ${JSON.stringify(turnstileSiteKey)};
function csrf() {
  const match = document.cookie.split(";").map((s) => s.trim()).find((s) => s.startsWith("begy_csrf="));
  return match ? match.slice("begy_csrf=".length) : "";
}
let msgTimer = null;
function showMsg(text, isError) {
  const el = $("global-msg");
  el.textContent = text;
  el.classList.toggle("hidden", !text);
  el.classList.toggle("err", Boolean(isError));
  if (msgTimer) { clearTimeout(msgTimer); msgTimer = null; }
  // Succès : notification discrète qui s'efface ; erreur : elle reste affichée.
  if (text && !isError) {
    msgTimer = setTimeout(() => { el.classList.add("hidden"); }, 4000);
  }
}
// Modale de confirmation pour les actions sensibles (remplace window.confirm).
function confirmDialog(message, confirmLabel = "Confirmer") {
  const dialog = $("confirm-dialog");
  if (!dialog || typeof dialog.showModal !== "function") {
    return Promise.resolve(window.confirm(message));
  }
  $("confirm-message").textContent = message;
  $("confirm-ok").textContent = confirmLabel;
  return new Promise((resolve) => {
    const finish = (value) => {
      $("confirm-ok").removeEventListener("click", onOk);
      $("confirm-cancel").removeEventListener("click", onCancel);
      dialog.removeEventListener("close", onClose);
      if (dialog.open) dialog.close();
      resolve(value);
    };
    const onOk = () => finish(true);
    const onCancel = () => finish(false);
    const onClose = () => finish(false);
    $("confirm-ok").addEventListener("click", onOk);
    $("confirm-cancel").addEventListener("click", onCancel);
    dialog.addEventListener("close", onClose);
    dialog.showModal();
    $("confirm-cancel").focus();
  });
}
/* ---------- Anti-bot invisible (Cloudflare Turnstile) ----------
   Le jeton n'est demandé qu'au moment de l'appel concerné ; sans clé
   publique configurée, tout reste comme avant. */
let turnstileWidget = null;
let turnstileChargement = null;
let turnstileResolve = null;
function chargerTurnstile() {
  if (!TURNSTILE_SITE_KEY) return Promise.resolve();
  if (turnstileWidget !== null) return Promise.resolve();
  if (turnstileChargement) return turnstileChargement;
  turnstileChargement = new Promise((resolve) => {
    const attendre = () => {
      if (!window.turnstile || !document.getElementById("turnstile-box")) { setTimeout(attendre, 120); return; }
      window.turnstile.ready(() => {
        turnstileWidget = window.turnstile.render("#turnstile-box", {
          sitekey: TURNSTILE_SITE_KEY,
          size: "invisible",
          action: "admin",
          callback: (jeton) => { if (turnstileResolve) { turnstileResolve(jeton); turnstileResolve = null; } },
          "error-callback": () => { if (turnstileResolve) { turnstileResolve(""); turnstileResolve = null; } },
        });
        resolve();
      });
    };
    attendre();
  });
  return turnstileChargement;
}
async function jetonTurnstile() {
  if (!TURNSTILE_SITE_KEY) return "";
  await chargerTurnstile();
  if (turnstileWidget === null) return "";
  return new Promise((resolve) => {
    turnstileResolve = resolve;
    try { window.turnstile.execute(turnstileWidget); } catch { resolve(""); }
    setTimeout(() => { if (turnstileResolve) { turnstileResolve(""); turnstileResolve = null; } }, 20000);
  });
}
async function apiTurnstile(path, options = {}) {
  const jeton = await jetonTurnstile();
  if (TURNSTILE_SITE_KEY && !jeton) {
    throw new Error("Vérification anti-bot incomplète : réessaie ou recharge la page");
  }
  const headers = { ...(options.headers || {}) };
  if (jeton) headers["x-turnstile-token"] = jeton;
  try {
    return await api(path, { ...options, headers });
  } finally {
    if (turnstileWidget !== null) { try { window.turnstile.reset(turnstileWidget); } catch { /* rien */ } }
  }
}
async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body) headers["Content-Type"] = "application/json";
  const token = csrf();
  if (token) headers["x-csrf-token"] = token;
  const res = await fetch(path, { credentials: "same-origin", ...options, headers });
  let data = null;
  try { data = await res.json(); } catch (e) { /* réponse vide */ }
  if (!res.ok) throw new Error((data && data.error) || ("HTTP " + res.status));
  return data;
}
function b64ToBytes(b64) {
  const padded = b64.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(b64.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
}
function bytesToB64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/g, "");
}
function serializeCreate(cred) {
  return {
    id: bytesToB64(cred.rawId),
    rawId: bytesToB64(cred.rawId),
    type: cred.type,
    response: {
      attestationObject: bytesToB64(cred.response.attestationObject),
      clientDataJSON: bytesToB64(cred.response.clientDataJSON),
      transports: cred.getTransports ? cred.getTransports() : undefined,
    },
  };
}
function serializeGet(cred) {
  return {
    id: bytesToB64(cred.rawId),
    rawId: bytesToB64(cred.rawId),
    type: cred.type,
    response: {
      authenticatorData: bytesToB64(cred.response.authenticatorData),
      clientDataJSON: bytesToB64(cred.response.clientDataJSON),
      signature: bytesToB64(cred.response.signature),
      userHandle: cred.response.userHandle ? bytesToB64(cred.response.userHandle) : null,
    },
  };
}
function el(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}
function field(labelText, input) {
  const wrap = el("div");
  const label = el("label", labelText);
  if (input && input.required) {
    const req = el("span", " *");
    req.className = "req";
    label.appendChild(req);
  }
  label.appendChild(input);
  wrap.appendChild(label);
  return wrap;
}
function textInput(value, maxLength) {
  const input = document.createElement("input");
  input.value = value || "";
  if (maxLength) input.maxLength = maxLength;
  return input;
}
function numberInput(value, min, max, step) {
  const input = document.createElement("input");
  input.type = "number";
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = Number.isFinite(Number(value)) ? String(value) : String(min);
  return input;
}
function checkboxInput(checked) {
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = checked !== false;
  input.className = "inline-check";
  return input;
}
function colorInput(value) {
  const input = document.createElement("input");
  input.type = "color";
  input.value = /^#[0-9a-f]{6}$/i.test(String(value || "")) ? String(value).toLowerCase() : "#22d3ee";
  return input;
}
function parseInteractivePointsInput(value) {
  const raw = String(value || "").trim();
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("Points interactifs : tableau JSON attendu");
  return parsed;
}
function selectInput(options, value) {
  const select = document.createElement("select");
  for (const [v, label] of options) {
    const opt = document.createElement("option");
    opt.value = v; opt.textContent = label;
    if (v === value) opt.selected = true;
    select.appendChild(opt);
  }
  return select;
}

async function enterDashboard() {
  $("login-view").classList.add("hidden");
  $("dashboard-view").classList.remove("hidden");
  showModule(moduleFromHash());
  await loadAll();
}

$("passkey-btn").addEventListener("click", async () => {
  try {
    showMsg("");
    const { options, challengeId } = await apiTurnstile("/api/admin/auth/login/options", { method: "POST", body: "{}" });
    const cred = await navigator.credentials.get({
      publicKey: {
        challenge: b64ToBytes(options.challenge),
        rpId: options.rpId,
        allowCredentials: (options.allowCredentials || []).map((c) => ({ ...c, id: b64ToBytes(c.id) })),
        userVerification: options.userVerification || "preferred",
      },
    });
    if (!cred) throw new Error("Connexion annulée");
    await api("/api/admin/auth/login/verify", { method: "POST", body: JSON.stringify({ challengeId, credential: serializeGet(cred) }) });
    showMsg("Connecté.");
    await enterDashboard();
  } catch (err) {
    showMsg("Connexion refusée : " + err.message, true);
  }
});

$("recovery-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    showMsg("");
    await apiTurnstile("/api/admin/auth/recovery", { method: "POST", body: JSON.stringify({ code: $("recovery-code").value }) });
    await enterDashboard();
  } catch (err) {
    showMsg("Code refusé : " + err.message, true);
  }
});

$("setup-btn").addEventListener("click", async () => {
  try {
    showMsg("");
    const token = $("setup-token").value.trim();
    const headers = { "x-setup-token": token };
    const { options, challengeId } = await apiTurnstile("/api/admin/auth/setup/options", { method: "POST", headers, body: "{}" });
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge: b64ToBytes(options.challenge),
        rp: options.rp,
        user: { ...options.user, id: b64ToBytes(options.user.id) },
        pubKeyCredParams: options.pubKeyCredParams,
        timeout: options.timeout,
        attestation: options.attestation || "none",
        authenticatorSelection: options.authenticatorSelection,
        excludeCredentials: (options.excludeCredentials || []).map((c) => ({ ...c, id: b64ToBytes(c.id) })),
      },
    });
    if (!cred) throw new Error("Enregistrement annulé");
    const data = await api("/api/admin/auth/setup/verify", {
      method: "POST",
      headers,
      body: JSON.stringify({ challengeId, credential: serializeCreate(cred), label: $("setup-label").value }),
    });
    if (Array.isArray(data.recoveryCodes)) {
      showMsg("Passkey enregistrée. Voici tes codes de secours (à copier maintenant, ils ne seront plus affichés) :\\n" + data.recoveryCodes.join("\\n"));
    }
    await enterDashboard();
  } catch (err) {
    showMsg("Enregistrement refusé : " + err.message, true);
  }
});

$("logout-btn").addEventListener("click", async () => {
  try { await api("/api/admin/auth/logout", { method: "POST", body: "{}" }); } catch (e) { /* déjà déconnecté */ }
  location.reload();
});

let dashboardDirty = false;
function fillProfile(p) {
  const form = $("profile-form");
  if (!form || !p) return;
  form.elements.name.value = p.name || "";
  form.elements.slogan.value = p.slogan || "";
  form.elements.location.value = p.location || "";
}
function renderOverview(accounts, classes, presence, projects, gallery, security) {
  const stats = $("overview-stats");
  if (!stats) return;
  const publics = accounts.filter((a) => a.visibility === "public").length;
  const visibleProjects = projects.filter((p) => p.visible !== false).length;
  const cards = [
    [String(accounts.length), "Comptes (" + publics + " publics)"],
    [String(classes.length), "Classes"],
    [String(visibleProjects) + "/" + String(projects.length), "Projets visibles"],
    [String(gallery?.storage?.count ?? 0), "Images (" + (((gallery?.storage?.totalBytes || 0) / 1048576).toFixed(2)) + " Mio)"],
    [presence?.enabled === false ? "Coupée" : "Active", "Présence Discord"],
  ];
  if (!skillsAdminState.error) {
    const shown = skillsAdminState.skills.filter((s) => s.visible).length;
    cards.push([String(shown) + "/" + String(skillsAdminState.skills.length), "Compétences visibles"]);
  }
  if (!experimentsError) {
    const shown = experimentsState.filter((e) => e.visible !== false).length;
    cards.push([String(shown) + "/" + String(experimentsState.length), "Expérimentations visibles"]);
  }
  stats.textContent = "";
  for (const [num, label] of cards) {
    const card = el("div");
    card.className = "stat-card";
    card.appendChild(el("div", num));
    card.firstChild.className = "stat-num";
    const lab = el("div", label);
    lab.className = "stat-label";
    card.appendChild(lab);
    stats.appendChild(card);
  }
  const auditEl = $("overview-audit");
  if (auditEl) {
    auditEl.textContent = "";
    const entries = (security?.auditLog || []).slice(0, 5);
    if (!entries.length) auditEl.appendChild(el("p", "Aucune action récente."));
    for (const entry of entries) {
      const when = entry.created_at ? new Date(entry.created_at).toLocaleString("fr-FR") : "";
      auditEl.appendChild(el("p", when + " — " + entry.event + (entry.detail ? " (" + entry.detail + ")" : "")));
    }
  }
}
let skillsAdminState = { categories: [], skills: [], error: "" };
let experimentsState = [];
let experimentsStorage = null;
let experimentsError = "";

function renderSkillCategories() {
  const list = $("skill-category-list");
  if (!list) return;
  list.textContent = "";
  const cats = skillsAdminState.categories;
  if (skillsAdminState.error) {
    list.appendChild(el("p", "Catégories indisponibles : " + skillsAdminState.error));
    return;
  }
  if (!cats.length) {
    list.appendChild(el("p", "Aucune catégorie pour le moment. Crée la première ci-dessus (ex. Web, Python & outils, Android & ADB, IA locale)."));
    return;
  }
  cats.forEach((cat, index) => {
    const item = el("div");
    item.className = "item";
    item.dataset.skillCategoryId = cat.id;
    const count = skillsAdminState.skills.filter((s) => s.categoryId === cat.id).length;
    const nameInput = textInput(cat.name, 60);
    const row = el("div");
    row.className = "row";
    row.append(field("Nom de la catégorie", nameInput), el("p", count + " compétence(s) · " + cat.id));
    item.appendChild(row);
    const rename = el("button", "Renommer"); rename.type = "button"; rename.className = "primary";
    rename.addEventListener("click", async () => {
      try {
        await api("/api/admin/skills/categories/" + encodeURIComponent(cat.id), { method: "PUT", body: JSON.stringify({ name: nameInput.value }) });
        showMsg("Catégorie renommée.");
        await loadAll();
      } catch (err) { showMsg("Renommage refusé : " + err.message, true); }
    });
    const up = el("button", "Monter"); up.type = "button";
    up.disabled = index === 0;
    up.addEventListener("click", async () => {
      if (index === 0) return;
      const ids = skillsAdminState.categories.map((c) => c.id);
      [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
      try {
        await api("/api/admin/skills/categories/reorder", { method: "POST", body: JSON.stringify({ ids: ids }) });
        await loadAll();
      } catch (err) { showMsg("Réordonnancement refusé : " + err.message, true); }
    });
    const down = el("button", "Descendre"); down.type = "button";
    down.disabled = index >= cats.length - 1;
    down.addEventListener("click", async () => {
      if (index >= skillsAdminState.categories.length - 1) return;
      const ids = skillsAdminState.categories.map((c) => c.id);
      [ids[index + 1], ids[index]] = [ids[index], ids[index + 1]];
      try {
        await api("/api/admin/skills/categories/reorder", { method: "POST", body: JSON.stringify({ ids: ids }) });
        await loadAll();
      } catch (err) { showMsg("Réordonnancement refusé : " + err.message, true); }
    });
    const del = el("button", "Supprimer"); del.type = "button"; del.className = "danger";
    del.addEventListener("click", async () => {
      if (!(await confirmDialog("Supprimer la catégorie « " + cat.name + " » ?", "Supprimer"))) return;
      try {
        await api("/api/admin/skills/categories/" + encodeURIComponent(cat.id), { method: "DELETE" });
        showMsg("Catégorie supprimée.");
        await loadAll();
      } catch (err) { showMsg("Suppression refusée : " + err.message, true); }
    });
    item.append(rename, up, down, del);
    list.appendChild(item);
  });
}

function orderedSkills() {
  const rank = new Map(skillsAdminState.categories.map((c, i) => [c.id, i]));
  return [...skillsAdminState.skills].sort((a, b) =>
    ((rank.get(a.categoryId) ?? 999) - (rank.get(b.categoryId) ?? 999)) || (a.order - b.order)
  );
}

function renderSkillList() {
  const list = $("skill-list");
  if (!list) return;
  list.textContent = "";
  const sel = $("skill-category-id");
  if (sel) {
    const current = sel.value;
    sel.textContent = "";
    for (const cat of skillsAdminState.categories) {
      const opt = document.createElement("option");
      opt.value = cat.id; opt.textContent = cat.name;
      sel.appendChild(opt);
    }
    if (current && skillsAdminState.categories.some((c) => c.id === current)) sel.value = current;
    sel.disabled = skillsAdminState.categories.length === 0;
  }
  const addBtn = $("skill-add-btn");
  if (addBtn) addBtn.disabled = skillsAdminState.categories.length === 0;
  if (skillsAdminState.error) {
    list.appendChild(el("p", "Compétences indisponibles : " + skillsAdminState.error));
    return;
  }
  if (!skillsAdminState.categories.length) {
    list.appendChild(el("p", "Crée d'abord une catégorie pour pouvoir ajouter des compétences."));
    return;
  }
  const ordered = orderedSkills();
  if (!ordered.length) {
    list.appendChild(el("p", "Aucune compétence saisie pour le moment."));
    return;
  }
  list.appendChild(el("h3", "Compétences enregistrées (" + ordered.length + ")"));
  ordered.forEach((skill) => {
    const item = el("div");
    item.className = "item";
    item.dataset.skillId = skill.id;
    const heading = el("h3", skill.label + (skill.visible ? "" : " · brouillon"));
    const row = el("div");
    row.className = "row";
    const catSel = selectInput(skillsAdminState.categories.map((c) => [c.id, c.name]), skill.categoryId);
    const label = textInput(skill.label, 60);
    const detail = textInput(skill.detail || "", 120);
    row.append(field("Catégorie", catSel), field("Compétence", label), field("Précision", detail));
    const visibleCheck = document.createElement("input");
    visibleCheck.type = "checkbox"; visibleCheck.checked = skill.visible; visibleCheck.className = "inline-check";
    const visibleLabel = el("label");
    visibleLabel.append(visibleCheck, document.createTextNode(" Visible sur le site"));
    const checks = el("div");
    checks.className = "check-row";
    checks.appendChild(visibleLabel);
    const save = el("button", "Enregistrer"); save.type = "button"; save.className = "primary";
    save.addEventListener("click", async () => {
      try {
        await api("/api/admin/skills/" + encodeURIComponent(skill.id), {
          method: "PUT",
          body: JSON.stringify({ categoryId: catSel.value, label: label.value, detail: detail.value, visible: visibleCheck.checked }),
        });
        showMsg("Compétence enregistrée.");
        await loadAll();
      } catch (err) { showMsg("Enregistrement refusé : " + err.message, true); }
    });
    const del = el("button", "Supprimer"); del.type = "button"; del.className = "danger";
    del.addEventListener("click", async () => {
      if (!(await confirmDialog("Supprimer la compétence « " + skill.label + " » ?", "Supprimer"))) return;
      try {
        await api("/api/admin/skills/" + encodeURIComponent(skill.id), { method: "DELETE" });
        showMsg("Compétence supprimée.");
        await loadAll();
      } catch (err) { showMsg("Suppression refusée : " + err.message, true); }
    });
    const siblings = ordered.filter((s) => s.categoryId === skill.categoryId);
    const sibIndex = siblings.findIndex((s) => s.id === skill.id);
    const moveSibling = async (delta) => {
      const target = sibIndex + delta;
      if (target < 0 || target >= siblings.length) return;
      const other = siblings[target];
      const ids = ordered.map((s) => s.id);
      const a = ids.indexOf(skill.id), b = ids.indexOf(other.id);
      [ids[a], ids[b]] = [ids[b], ids[a]];
      try {
        await api("/api/admin/skills/reorder", { method: "POST", body: JSON.stringify({ ids: ids }) });
        await loadAll();
      } catch (err) { showMsg("Réordonnancement refusé : " + err.message, true); }
    };
    const up = el("button", "Monter"); up.type = "button"; up.disabled = sibIndex <= 0;
    up.addEventListener("click", () => moveSibling(-1));
    const down = el("button", "Descendre"); down.type = "button"; down.disabled = sibIndex < 0 || sibIndex >= siblings.length - 1;
    down.addEventListener("click", () => moveSibling(1));
    item.append(heading, row, checks, save, del, up, down);
    list.appendChild(item);
  });
}

function renderSkillsAdmin() {
  renderSkillCategories();
  renderSkillList();
}

$("skill-category-add").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const data = Object.fromEntries(new FormData(form).entries());
  try {
    await api("/api/admin/skills/categories", { method: "POST", body: JSON.stringify({ name: data.name }) });
    form.reset();
    showMsg("Catégorie créée.");
    await loadAll();
  } catch (err) { showMsg("Création refusée : " + err.message, true); }
});

$("skill-add").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const data = Object.fromEntries(new FormData(form).entries());
  try {
    await api("/api/admin/skills", {
      method: "POST",
      body: JSON.stringify({ categoryId: data.categoryId, label: data.label, detail: data.detail || "", visible: Boolean(data.visible) }),
    });
    form.reset();
    showMsg("Compétence ajoutée.");
    await loadAll();
  } catch (err) { showMsg("Ajout refusé : " + err.message, true); }
});

/* ---------- Expérimentations / pièces 3D ---------- */
function buildExperimentGallerySelect(current, emptyLabel) {
  const sel = document.createElement("select");
  const none = document.createElement("option");
  none.value = ""; none.textContent = emptyLabel;
  sel.appendChild(none);
  const seen = new Set([""]);
  for (const img of galleryState || []) {
    const value = "/api/gallery/" + img.id;
    seen.add(value);
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = (img.caption || img.id) + (img.visibility === "private" ? " (privée)" : "");
    if (value === current) opt.selected = true;
    sel.appendChild(opt);
  }
  if (current && !seen.has(current)) {
    const opt = document.createElement("option");
    opt.value = current; opt.textContent = current;
    opt.selected = true;
    sel.appendChild(opt);
  }
  return sel;
}

function fillExperimentGallerySelect(sel, emptyLabel) {
  if (!sel) return;
  const current = sel.value;
  sel.textContent = "";
  const none = document.createElement("option");
  none.value = ""; none.textContent = emptyLabel;
  sel.appendChild(none);
  for (const img of galleryState || []) {
    const opt = document.createElement("option");
    opt.value = "/api/gallery/" + img.id;
    opt.textContent = (img.caption || img.id) + (img.visibility === "private" ? " (privée)" : "");
    sel.appendChild(opt);
  }
  if (current && [...sel.options].some((o) => o.value === current)) sel.value = current;
}

function populateExperimentGallerySelects() {
  fillExperimentGallerySelect($("exp-poster"), "Aucune image d'aperçu");
  fillExperimentGallerySelect($("exp-texture"), "Aucune texture (matériaux d'origine)");
}

async function uploadModelFile(file) {
  const formData = new FormData();
  formData.append("file", file);
  const headers = {};
  const token = csrf();
  if (token) headers["x-csrf-token"] = token;
  const res = await fetch("/api/admin/experiments/upload", { method: "POST", credentials: "same-origin", headers, body: formData });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.error) || ("HTTP " + res.status));
  return data;
}

async function uploadGalleryImageFile(file, caption) {
  const formData = new FormData();
  formData.append("file", await compressImageFile(file));
  formData.append("caption", String(caption || "Image").slice(0, 200));
  formData.append("visibility", "public");
  const headers = {};
  const token = csrf();
  if (token) headers["x-csrf-token"] = token;
  const res = await fetch("/api/admin/gallery", { method: "POST", credentials: "same-origin", headers, body: formData });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.id) throw new Error((data && data.error) || ("Envoi de l'image refusé (HTTP " + res.status + ")"));
  return "/api/gallery/" + data.id;
}

function adminFieldset(legendText) {
  const fs = document.createElement("fieldset");
  fs.className = "admin-fieldset";
  const lg = document.createElement("legend");
  lg.textContent = legendText;
  fs.appendChild(lg);
  return fs;
}

function rangeInput(value) {
  const input = document.createElement("input");
  input.type = "range";
  input.min = "0"; input.max = "5"; input.step = "0.1";
  const n = Number(value);
  input.value = String(Number.isFinite(n) ? Math.min(5, Math.max(0, n)) : 1);
  return input;
}

function rangeField(labelText, input) {
  const wrap = document.createElement("div");
  const label = document.createElement("label", labelText);
  const row = document.createElement("div");
  row.className = "range-field";
  const out = document.createElement("output");
  out.className = "range-value";
  out.textContent = Number(input.value).toFixed(1);
  row.append(input, out);
  label.appendChild(row);
  wrap.appendChild(label);
  return wrap;
}

function optionalColorField(labelText, currentValue, fallback) {
  const wrap = document.createElement("div");
  const checkRow = document.createElement("div");
  checkRow.className = "check-row";
  const checkLabel = document.createElement("label");
  const check = document.createElement("input");
  check.type = "checkbox";
  check.className = "inline-check";
  check.checked = Boolean(currentValue);
  checkLabel.append(check, document.createTextNode(" " + labelText));
  checkRow.appendChild(checkLabel);
  const color = colorInput(currentValue || fallback);
  color.disabled = !currentValue;
  color.setAttribute("aria-label", labelText);
  check.addEventListener("change", () => { color.disabled = !check.checked; });
  wrap.append(checkRow, color);
  return { wrap: wrap, check: check, color: color };
}

function createPointsEditor(initialPoints) {
  const root = el("div");
  root.className = "points-editor";
  const rows = el("div");
  rows.className = "points-editor-rows";
  const empty = el("p", "Aucun point interactif pour le moment.");
  empty.className = "points-empty";
  const add = el("button", "Ajouter un point");
  add.type = "button";
  add.className = "secondary points-add";
  function refresh() { empty.hidden = rows.childElementCount > 0; }
  function addRow(point) {
    const data = point && typeof point === "object" ? point : {};
    const row = el("div");
    row.className = "point-row";
    const label = textInput(data.label || "", 60);
    label.placeholder = "Ex. Roue avant";
    const url = textInput(data.url || "", 300);
    url.placeholder = "https://… (facultatif)";
    const desc = textInput(data.description || "", 160);
    desc.placeholder = "Précision au survol (facultatif)";
    const remove = el("button", "Retirer");
    remove.type = "button";
    remove.className = "danger";
    remove.addEventListener("click", () => { row.remove(); refresh(); });
    row.append(field("Libellé", label), field("Lien (facultatif)", url), field("Description (facultatif)", desc), remove);
    rows.appendChild(row);
    refresh();
  }
  function setPoints(points) {
    rows.textContent = "";
    (Array.isArray(points) ? points : []).forEach(addRow);
    refresh();
  }
  function getPoints() {
    const out = [];
    rows.querySelectorAll(".point-row").forEach((row) => {
      const inputs = row.querySelectorAll("input");
      const label = inputs[0] ? inputs[0].value.trim() : "";
      const url = inputs[1] ? inputs[1].value.trim() : "";
      const description = inputs[2] ? inputs[2].value.trim() : "";
      if (!label && !url) return;
      const point = { label: label };
      if (url) point.url = url;
      if (description) point.description = description;
      out.push(point);
    });
    return out;
  }
  add.addEventListener("click", () => addRow({}));
  root.append(empty, rows, add);
  setPoints(initialPoints);
  return { root: root, addRow: addRow, setPoints: setPoints, getPoints: getPoints };
}

const addPointsEditor = createPointsEditor([]);
const addPointsMount = $("exp-points-mount");
if (addPointsMount) addPointsMount.appendChild(addPointsEditor.root);
const expBgCheck = $("exp-bg-custom");
const expBgColor = $("exp-bg-color");
if (expBgCheck && expBgColor) expBgCheck.addEventListener("change", () => { expBgColor.disabled = !expBgCheck.checked; });
const expTintCheck = $("exp-model-tint");
const expTintColor = $("exp-model-color");
if (expTintCheck && expTintColor) expTintCheck.addEventListener("change", () => { expTintColor.disabled = !expTintCheck.checked; });
document.addEventListener("input", (event) => {
  const target = event.target;
  if (!target || target.type !== "range" || !target.parentElement) return;
  const out = target.parentElement.querySelector("output.range-value");
  if (out) out.textContent = Number(target.value).toFixed(1);
});

function renderExperimentsAdmin(items, storage, error) {
  experimentsState = items || [];
  experimentsStorage = storage || null;
  experimentsError = error || "";
  const storageEl = $("experiments-storage");
  if (storageEl) {
    if (experimentsError) storageEl.textContent = "Expérimentations indisponibles : " + experimentsError;
    else if (experimentsStorage) {
      const mb = ((experimentsStorage.maxBytes || 0) / 1048576).toFixed(0);
      storageEl.textContent = "Pièces : " + experimentsState.length + "/" + experimentsStorage.maxItems + " · " + (experimentsStorage.uploaded ?? 0) + " modèle(s) envoyé(s) en KV · " + mb + " Mio max par fichier.";
    } else storageEl.textContent = "";
  }
  populateExperimentGallerySelects();
  const list = $("experiment-list");
  if (!list) return;
  list.textContent = "";
  if (experimentsError) { list.appendChild(el("p", "Expérimentations indisponibles : " + experimentsError)); return; }
  if (!experimentsState.length) {
    list.appendChild(el("p", "Aucune pièce pour le moment. Ajoute un modèle .glb/.gltf ci-dessus ou référence un fichier local de /assets/models/."));
    return;
  }
  experimentsState.forEach((exp, index) => {
    const item = el("div");
    item.className = "item";
    item.dataset.experimentId = exp.id;
    const heading = el("h3", exp.title + (exp.visible ? "" : " · brouillon"));
    if (exp.posterUrl) {
      const thumb = document.createElement("img");
      thumb.className = "thumb";
      thumb.src = exp.posterUrl;
      thumb.alt = "";
      item.appendChild(thumb);
    }

    /* 1. Présentation */
    const pres = adminFieldset("Présentation");
    const row = el("div");
    row.className = "form-grid";
    const title = textInput(exp.title, 120);
    const tags = textInput((exp.tags || []).join(", "), 500);
    const author = textInput(exp.author || "", 80);
    const license = textInput(exp.license || "", 80);
    row.append(field("Titre", title), field("Tags", tags), field("Auteur / source", author), field("Licence", license));
    const summary = document.createElement("textarea");
    summary.value = exp.summary || ""; summary.maxLength = 400;
    pres.append(row, field("Résumé court", summary));

    /* 2. Modèle 3D et images */
    const media = adminFieldset("Modèle 3D et images");
    const poster = buildExperimentGallerySelect(exp.posterUrl || "", "Aucune image d'aperçu");
    const posterUpload = document.createElement("input");
    posterUpload.type = "file"; posterUpload.accept = "image/jpeg,image/png,image/webp";
    const texture = buildExperimentGallerySelect(exp.textureUrl || "", "Aucune texture (matériaux d'origine)");
    const textureUpload = document.createElement("input");
    textureUpload.type = "file"; textureUpload.accept = "image/jpeg,image/png,image/webp";
    const mediaRow = el("div");
    mediaRow.className = "form-grid";
    mediaRow.append(
      field("Image d'aperçu (Galerie)", poster),
      field("…ou envoyer une nouvelle image d'aperçu (ajoutée à la Galerie)", posterUpload),
      field("Texture du modèle (facultatif)", texture),
      field("…ou envoyer une nouvelle texture (ajoutée à la Galerie)", textureUpload),
    );
    const sourceText = exp.modelKey
      ? "Modèle envoyé (." + (exp.modelFormat || "glb") + ") · servi via /api/models/" + exp.id
      : "Fichier local · " + (exp.fileUrl || "—");
    const sourceLine = el("p", "Fichier actuel : " + sourceText);
    sourceLine.className = "small";
    const replaceRow = el("div");
    replaceRow.className = "form-grid";
    const upload = document.createElement("input");
    upload.type = "file"; upload.accept = ".glb,.gltf,model/gltf-binary,model/gltf+json";
    const fileUrl = textInput("", 180);
    fileUrl.placeholder = "/assets/models/mon-modele.glb";
    replaceRow.append(field("Remplacer le modèle par un fichier envoyé (facultatif)", upload), field("…ou par un fichier local (facultatif)", fileUrl));
    media.append(mediaRow, sourceLine, replaceRow);

    /* 3. Animations */
    const anim = adminFieldset("Animations");
    const animEnabled = checkboxInput(exp.animationEnabled !== false);
    const animEnabledLabel = el("label");
    animEnabledLabel.append(animEnabled, document.createTextNode(" Animer le modèle (rotation automatique + animations internes du fichier glTF)"));
    const animCheckRow = el("div");
    animCheckRow.className = "check-row";
    animCheckRow.appendChild(animEnabledLabel);
    const animSpeed = rangeInput(exp.animationSpeed ?? 1);
    const animIntensity = rangeInput(exp.animationIntensity ?? 1);
    const animGrid = el("div");
    animGrid.className = "form-grid";
    animGrid.append(
      rangeField("Vitesse (0 = arrêtée, 1 = normale, 5 = rapide)", animSpeed),
      rangeField("Intensité de l'inclinaison (0 = à plat, 1 = normale, 5 = marquée)", animIntensity),
    );
    anim.append(animCheckRow, animGrid);

    /* 4. Apparence de la scène */
    const look = adminFieldset("Apparence de la scène 3D");
    const ambience = selectInput([
      ["studio", "Studio (neutre)"], ["nuit", "Nuit (bleu sombre)"], ["neon", "Néon (violet)"],
      ["chaud", "Chaud (orangé)"], ["clair", "Clair (fond lumineux)"],
    ], exp.ambience || "studio");
    const accentColor = colorInput(exp.accentColor || "#22d3ee");
    const bgField = optionalColorField("Fond personnalisé (sinon celui de l'ambiance)", exp.backgroundColor || "", "#0b1220");
    const tintField = optionalColorField("Teinter le modèle (sinon ses couleurs d'origine)", exp.modelColor || "", "#ffffff");
    const lookGrid = el("div");
    lookGrid.className = "form-grid";
    lookGrid.append(field("Ambiance", ambience), field("Couleur d'accent (reflets et lumière)", accentColor), bgField.wrap, tintField.wrap);
    look.append(lookGrid);

    /* 5. Interactions et texte */
    const inter = adminFieldset("Interactions et texte");
    const pointsEditor = createPointsEditor(exp.interactivePoints || []);
    const pointsLabel = el("label", "Points interactifs");
    const pointsHelp = el("p", "Pastilles affichées sous le modèle 3D, jamais dessus. Un point peut être un simple libellé ou un lien (https://… ou /page).");
    pointsHelp.className = "field-help";
    const sceneText = document.createElement("textarea");
    sceneText.rows = 3;
    sceneText.maxLength = 200;
    sceneText.value = exp.sceneText || "";
    sceneText.placeholder = "Texte affiché sous le modèle 3D (facultatif).";
    const mobileVisible = checkboxInput(exp.mobileVisible !== false);
    const mobileLabel = el("label");
    mobileLabel.append(mobileVisible, document.createTextNode(" Afficher le bouton « Voir en 3D » sur mobile"));
    const mobileRow = el("div");
    mobileRow.className = "check-row";
    mobileRow.appendChild(mobileLabel);
    inter.append(pointsLabel, pointsHelp, pointsEditor.root, field("Texte de scène (affiché sous le modèle 3D)", sceneText), mobileRow);

    /* 6. Publication */
    const pub = adminFieldset("Publication");
    const visibleCheck = document.createElement("input");
    visibleCheck.type = "checkbox"; visibleCheck.checked = exp.visible !== false; visibleCheck.className = "inline-check";
    const visibleLabel = el("label");
    visibleLabel.append(visibleCheck, document.createTextNode(" Visible sur le site (décoché = brouillon)"));
    const checks = el("div");
    checks.className = "check-row";
    checks.appendChild(visibleLabel);
    pub.appendChild(checks);

    const save = el("button", "Enregistrer"); save.type = "button"; save.className = "primary";
    save.addEventListener("click", async () => {
      try {
        const interactivePoints = pointsEditor.getPoints();
        const body = {
          title: title.value, summary: summary.value || "",
          tags: tags.value.split(",").map((t) => t.trim()).filter(Boolean),
          author: author.value, license: license.value,
          visible: visibleCheck.checked,
          animationEnabled: animEnabled.checked,
          animationSpeed: Number(animSpeed.value),
          animationIntensity: Number(animIntensity.value),
          interactivePoints: interactivePoints,
          mobileVisible: mobileVisible.checked,
          sceneText: sceneText.value || "",
          ambience: ambience.value || "studio",
          backgroundColor: bgField.check.checked ? bgField.color.value : "",
          accentColor: accentColor.value || "#22d3ee",
          modelColor: tintField.check.checked ? tintField.color.value : "",
          textureUrl: texture.value || "",
        };
        const posterFile = posterUpload.files && posterUpload.files[0];
        const textureFile = textureUpload.files && textureUpload.files[0];
        if (posterFile) body.posterUrl = await uploadGalleryImageFile(posterFile, title.value || exp.title);
        else body.posterUrl = poster.value || null;
        if (textureFile) body.textureUrl = await uploadGalleryImageFile(textureFile, (title.value || exp.title) + " — texture");
        const file = upload.files && upload.files[0];
        const newUrl = fileUrl.value.trim();
        if (file && newUrl) throw new Error("Choisis soit un fichier envoyé, soit un fichier local, pas les deux");
        if (file) {
          const uploaded = await uploadModelFile(file);
          body.modelKey = uploaded.modelKey;
          body.modelFormat = uploaded.format;
        } else if (newUrl) {
          body.fileUrl = newUrl;
        }
        await api("/api/admin/experiments/" + encodeURIComponent(exp.id), { method: "PUT", body: JSON.stringify(body) });
        showMsg("Pièce enregistrée.");
        await loadAll();
      } catch (err) { showMsg("Enregistrement refusé : " + err.message, true); }
    });
    const del = el("button", "Supprimer"); del.type = "button"; del.className = "danger";
    del.addEventListener("click", async () => {
      if (!(await confirmDialog("Supprimer la pièce « " + exp.title + " » et son fichier modèle ?", "Supprimer"))) return;
      try {
        await api("/api/admin/experiments/" + encodeURIComponent(exp.id), { method: "DELETE" });
        showMsg("Pièce supprimée.");
        await loadAll();
      } catch (err) { showMsg("Suppression refusée : " + err.message, true); }
    });
    const up = el("button", "Monter"); up.type = "button"; up.disabled = index === 0;
    up.addEventListener("click", async () => {
      if (index === 0) return;
      const ids = experimentsState.map((e) => e.id);
      [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
      try {
        await api("/api/admin/experiments/reorder", { method: "POST", body: JSON.stringify({ ids: ids }) });
        await loadAll();
      } catch (err) { showMsg("Réordonnancement refusé : " + err.message, true); }
    });
    const down = el("button", "Descendre"); down.type = "button"; down.disabled = index >= experimentsState.length - 1;
    down.addEventListener("click", async () => {
      if (index >= experimentsState.length - 1) return;
      const ids = experimentsState.map((e) => e.id);
      [ids[index + 1], ids[index]] = [ids[index], ids[index + 1]];
      try {
        await api("/api/admin/experiments/reorder", { method: "POST", body: JSON.stringify({ ids: ids }) });
        await loadAll();
      } catch (err) { showMsg("Réordonnancement refusé : " + err.message, true); }
    });
    const actions = el("div");
    actions.className = "form-actions exp-item-actions";
    actions.append(save, del, up, down);
    item.append(heading, pres, media, anim, look, inter, pub, actions);
    list.appendChild(item);
  });
}

$("experiment-add").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const button = $("exp-add-btn");
  const data = Object.fromEntries(new FormData(form).entries());
  const fileInput = $("exp-upload");
  const file = fileInput && fileInput.files && fileInput.files[0];
  const staticUrl = String(data.fileUrl || "").trim();
  if (file && staticUrl) { showMsg("Choisis soit un fichier à envoyer, soit un fichier local, pas les deux.", true); return; }
  if (!file && !staticUrl) { showMsg("Choisis un fichier .glb/.gltf à envoyer ou un chemin local /assets/models/….", true); return; }
  const interactivePoints = addPointsEditor.getPoints();
  button.disabled = true;
  const oldLabel = button.textContent;
  button.textContent = "Envoi…";
  try {
    const posterInput = $("exp-poster-upload");
    const textureInput = $("exp-texture-upload");
    const posterFile = posterInput && posterInput.files && posterInput.files[0];
    const textureFile = textureInput && textureInput.files && textureInput.files[0];
    let posterUrl = data.posterUrl || null;
    let textureUrl = data.textureUrl || "";
    if (posterFile) posterUrl = await uploadGalleryImageFile(posterFile, data.title || "Aperçu");
    if (textureFile) textureUrl = await uploadGalleryImageFile(textureFile, String(data.title || "Modèle") + " — texture");
    const body = {
      title: data.title, summary: data.summary || "",
      tags: String(data.tags || "").split(",").map((t) => t.trim()).filter(Boolean),
      author: data.author || "", license: data.license || "",
      posterUrl: posterUrl, visible: Boolean(data.visible),
      animationEnabled: Boolean(data.animationEnabled),
      animationSpeed: Number(data.animationSpeed),
      animationIntensity: Number(data.animationIntensity),
      interactivePoints: interactivePoints,
      mobileVisible: Boolean(data.mobileVisible),
      sceneText: data.sceneText || "",
      ambience: data.ambience || "studio",
      backgroundColor: expBgCheck && expBgCheck.checked && expBgColor ? expBgColor.value : "",
      accentColor: data.accentColor || "#22d3ee",
      modelColor: expTintCheck && expTintCheck.checked && expTintColor ? expTintColor.value : "",
      textureUrl: textureUrl,
    };
    if (file) {
      const uploaded = await uploadModelFile(file);
      body.modelKey = uploaded.modelKey;
      body.modelFormat = uploaded.format;
    } else {
      body.fileUrl = staticUrl;
    }
    await api("/api/admin/experiments", { method: "POST", body: JSON.stringify(body) });
    form.reset();
    addPointsEditor.setPoints([]);
    if (expBgCheck && expBgColor) expBgColor.disabled = true;
    if (expTintCheck && expTintColor) expTintColor.disabled = true;
    form.querySelectorAll('input[type="range"]').forEach((input) => {
      const out = input.parentElement && input.parentElement.querySelector("output.range-value");
      if (out) out.textContent = Number(input.value).toFixed(1);
    });
    showMsg("Pièce ajoutée.");
    await loadAll();
  } catch (err) { showMsg("Ajout refusé : " + err.message, true); }
  finally { button.disabled = false; button.textContent = oldLabel; }
});

/* ---------- Aperçu avant publication : jeton court, brouillons inclus ---------- */
let previewBusy = false;
async function lancerApercu() {
  if (previewBusy) return;
  previewBusy = true;
  try {
    const data = await api("/api/admin/preview-token", { method: "POST", body: "{}" });
    const url = new URL(data.url, location.origin).href;
    const box = $("preview-link");
    if (box) {
      box.hidden = false;
      box.textContent = "";
      const link = el("a", "Ouvrir l'aperçu (brouillons inclus) ↗");
      link.href = url; link.target = "_blank"; link.rel = "noopener";
      const until = data.expiresAt ? new Date(data.expiresAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "";
      box.append(link, el("span", " · valable jusqu'à " + until));
    }
    const opened = window.open(url, "_blank", "noopener");
    showMsg(opened ? "Aperçu ouvert dans un nouvel onglet (valable 1 h)." : "Lien d'aperçu prêt dans le menu : ouvre-le avant expiration (1 h).");
  } catch (err) { showMsg("Aperçu refusé : " + err.message, true); }
  finally { previewBusy = false; }
}
$("preview-btn").addEventListener("click", lancerApercu);
$("overview-preview-btn").addEventListener("click", lancerApercu);
document.addEventListener("input", (event) => {
  if (event.target && event.target.closest && event.target.closest("#dashboard-view")) dashboardDirty = true;
});
window.addEventListener("beforeunload", (event) => {
  if (dashboardDirty) { event.preventDefault(); event.returnValue = ""; }
});
/* ---------- Navigation : un module affiché à la fois, hash conservé ---------- */
const DEFAULT_MODULE = "admin-overview";
function isModuleId(id) {
  const section = id ? document.getElementById(id) : null;
  return Boolean(section && section.classList.contains("admin-module"));
}
function moduleFromHash() {
  const id = (location.hash || "").replace(/^#/, "");
  return isModuleId(id) ? id : DEFAULT_MODULE;
}
function closeSidebar() {
  document.body.classList.remove("side-open");
  const open = $("side-open");
  if (open) open.setAttribute("aria-expanded", "false");
  const scrim = $("side-scrim");
  if (scrim) scrim.hidden = true;
}
function openSidebar() {
  document.body.classList.add("side-open");
  const open = $("side-open");
  if (open) open.setAttribute("aria-expanded", "true");
  const scrim = $("side-scrim");
  if (scrim) scrim.hidden = false;
}
function showModule(id, options = {}) {
  const target = isModuleId(id) ? id : DEFAULT_MODULE;
  document.querySelectorAll(".admin-module").forEach((section) => {
    section.classList.toggle("is-current", section.id === target);
  });
  const link = document.querySelector('.admin-side nav a[href="#' + target + '"]');
  const crumb = $("crumb-current");
  if (crumb) crumb.textContent = (link && link.dataset.title) || (link ? link.textContent.trim() : "Vue d'ensemble");
  document.querySelectorAll(".admin-side nav a").forEach((entry) => {
    const active = entry === link;
    entry.classList.toggle("is-active", active);
    if (active) entry.setAttribute("aria-current", "page");
    else entry.removeAttribute("aria-current");
  });
  closeSidebar();
  if (!options.keepScroll) window.scrollTo({ top: 0, behavior: "auto" });
}
document.querySelectorAll(".admin-side nav a").forEach((link) => {
  link.addEventListener("click", () => {
    const id = (link.getAttribute("href") || "").replace(/^#/, "");
    if (isModuleId(id)) showModule(id);
  });
});
window.addEventListener("hashchange", () => {
  const view = $("dashboard-view");
  if (view && !view.classList.contains("hidden")) showModule(moduleFromHash());
});
$("side-open")?.addEventListener("click", openSidebar);
$("side-close")?.addEventListener("click", closeSidebar);
$("side-scrim")?.addEventListener("click", closeSidebar);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.body.classList.contains("side-open")) closeSidebar();
});
function fillAppearance(appearance) {
  const form = $("appearance-form");
  if (!form || !appearance) return;
  form.elements.accent.value = appearance.accent || "#22d3ee";
  form.elements.theme.value = appearance.theme === "light" ? "light" : "dark";
  if (form.elements.saison) form.elements.saison.value = appearance.saison || "auto";
  if (form.elements.ogSaison) form.elements.ogSaison.value = appearance.ogSaison || "auto";
  const fete = appearance.fete || {};
  if (form.elements.feteMode) form.elements.feteMode.value = fete.mode || "auto";
  if (form.elements.feteAnniversaire) form.elements.feteAnniversaire.value = fete.anniversaire || "2000-06-03";
  if (form.elements.feteDebut) form.elements.feteDebut.value = fete.debut || "";
  if (form.elements.feteFin) form.elements.feteFin.value = fete.fin || "";
  for (const input of form.querySelectorAll("[data-periode-saison]")) {
    input.value = appearance.saisonPeriodes?.[input.dataset.periodeSaison]?.[input.dataset.borne] || "";
  }
  for (const input of form.querySelectorAll("[data-periode-fete]")) {
    input.value = appearance.fetePeriodes?.[input.dataset.periodeFete]?.[input.dataset.borne] || "";
  }
  for (const input of form.querySelectorAll("[data-couleur-saison]")) {
    const perso = appearance.saisonCouleurs?.[input.dataset.couleurSaison] || "";
    input.value = perso || input.dataset.defaut;
    input.disabled = !perso;
    const auto = form.querySelector('[data-auto-saison="' + input.dataset.couleurSaison + '"]');
    if (auto) auto.checked = !perso;
  }
  updateAppearancePreview();
}
function updateAppearancePreview() {
  const form = $("appearance-form");
  const swatch = $("appearance-swatch");
  const label = $("appearance-preview-text");
  if (!form || !swatch) return;
  const saison = form.elements.saison?.value || "auto";
  const option = form.elements.saison?.selectedOptions?.[0];
  const couleurPerso = saison !== "auto" && saison !== "aucune"
    ? form.querySelector('[data-couleur-saison="' + saison + '"]')?.value
    : "";
  const accent = couleurPerso || option?.dataset.accent || form.elements.accent.value;
  swatch.style.background = accent;
  const aide = $("accent-aide");
  if (aide) {
    const couleur = form.elements.accent.value;
    const canaux = [1, 3, 5].map((i) => parseInt(couleur.slice(i, i + 2), 16) / 255);
    const lin = (v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    const luminance = 0.2126 * lin(canaux[0]) + 0.7152 * lin(canaux[1]) + 0.0722 * lin(canaux[2]);
    aide.textContent = luminance < 0.15
      ? "⚠ Très sombre : boutons et textes d'accent seront presque invisibles sur le fond du site."
      : "Liens actifs, titres accentués et éléments interactifs.";
  }
  if (label) {
    const saisonTexte = saison === "auto" ? "saison auto" : saison === "aucune" ? "sans saison" : option?.dataset.nom || saison;
    label.textContent = (form.elements.theme.value === "light" ? "thème clair" : "thème sombre") + " · " + saisonTexte + " · accent " + accent;
  }
}
$("appearance-form").addEventListener("input", updateAppearancePreview);
$("appearance-form").addEventListener("change", (event) => {
  const auto = event.target.closest("[data-auto-saison]");
  if (!auto) return;
  const input = document.querySelector('[data-couleur-saison="' + auto.dataset.autoSaison + '"]');
  if (!input) return;
  input.disabled = auto.checked;
  if (auto.checked) input.value = input.dataset.defaut;
  updateAppearancePreview();
});
$("appearance-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("appearance-save");
  button.disabled = true;
  const oldLabel = button.textContent;
  button.textContent = "Enregistrement…";
  try {
    await sauvegarderApparence();
    showMsg("Apparence enregistrée (visible sur le site en moins d'une minute).");
  } catch (err) {
    showMsg("Apparence refusée : " + err.message, true);
  } finally {
    button.disabled = false;
    button.textContent = oldLabel;
  }
});

// Enregistre l'apparence complète (accent, thème, saison, couleurs) et renvoie
// la réponse de l'API. Utilisé par le formulaire et par la régénération de l'OG.
async function sauvegarderApparence() {
  const form = $("appearance-form");
  const saisonCouleurs = {};
  for (const input of form.querySelectorAll("[data-couleur-saison]")) {
    const auto = form.querySelector('[data-auto-saison="' + input.dataset.couleurSaison + '"]');
    if (auto && !auto.checked) saisonCouleurs[input.dataset.couleurSaison] = input.value;
  }
  const lirePeriodes = (selecteur, cle) => {
    const periodes = {};
    for (const input of form.querySelectorAll(selecteur)) {
      const id = input.dataset[cle];
      periodes[id] = periodes[id] || {};
      periodes[id][input.dataset.borne] = input.value.trim();
    }
    return periodes;
  };
  const saisonPeriodes = lirePeriodes("[data-periode-saison]", "periodeSaison");
  const fetePeriodes = lirePeriodes("[data-periode-fete]", "periodeFete");
  const saved = await api("/api/admin/appearance", {
    method: "PUT",
    body: JSON.stringify({ accent: form.elements.accent.value, theme: form.elements.theme.value, saison: form.elements.saison?.value || "auto", ogSaison: form.elements.ogSaison?.value || "auto", saisonCouleurs, saisonPeriodes, fetePeriodes, fete: { mode: form.elements.feteMode?.value || "auto", debut: form.elements.feteDebut?.value || "", fin: form.elements.feteFin?.value || "", anniversaire: form.elements.feteAnniversaire?.value || "" } }),
  });
  fillAppearance(saved);
  dashboardDirty = false;
  return saved;
}

// Régénère l'image de partage : enregistre d'abord les réglages affichés,
// puis force le workflow de déploiement GitHub (sinon il tourne à minuit).
$("og-regen-btn").addEventListener("click", async () => {
  const button = $("og-regen-btn");
  button.disabled = true;
  const oldLabel = button.textContent;
  button.textContent = "Régénération…";
  try {
    await sauvegarderApparence();
    await api("/api/admin/og/regenerate", { method: "POST", body: "{}" });
    showMsg("Image de partage : régénération lancée sur GitHub Actions (accent et élément saisonnier enregistrés).");
  } catch (err) {
    if (/dispatch manquant/i.test(err.message)) {
      showMsg("Régénération forcée indisponible sur ce déploiement : le jeton GitHub (GH_DISPATCH_TOKEN) n'est pas configuré sur l'environnement preview. Ici l'image est refaite à chaque déploiement du preview ; en production elle se régénère aussi chaque nuit à 0 h UTC+1.", true);
    } else {
      showMsg("Régénération impossible : " + err.message, true);
    }
  } finally {
    button.disabled = false;
    button.textContent = oldLabel;
  }
});

function fillIdentite(seo) {
  const form = $("identite-form");
  if (!form || !seo) return;
  const meta = (selecteur) => document.head.querySelector(selecteur)?.getAttribute("content") || "";
  const chemin = (valeur) => {
    if (!valeur) return "";
    try {
      const url = new URL(valeur, location.origin);
      return url.origin === location.origin ? url.pathname : valeur;
    } catch { return valeur; }
  };
  const icone = document.head.querySelector('link[rel="icon"]')?.getAttribute("href") || "";
  // Base vide : on pré-remplit avec ce que le site affiche déjà (auto), et on
  // peut toujours tout réécrire à la main.
  form.elements.title.value = seo.title || document.title || "";
  form.elements.description.value = seo.description || meta('meta[name="description"]');
  form.elements.alt.value = seo.alt || meta('meta[property="og:image:alt"]');
  form.elements.canonical.value = seo.canonical || (document.head.querySelector('link[rel="canonical"]')?.href || "");
  form.elements.favicon.value = seo.favicon || (icone.startsWith("data:") ? "/assets/favicon.svg" : chemin(icone));
  form.elements.og.value = seo.og || chemin(meta('meta[property="og:image"]'));
  apercuImage("seo-favicon");
  apercuImage("seo-og");
}

/* Images du site : valeurs par défaut, propositions de la galerie et aperçu
   en direct. Le champ reste libre : on peut écrire un chemin à la main. */
const IMAGES_DEFAUT = { "seo-favicon": "/assets/favicon.svg", "seo-og": "/assets/og.png" };
function imagesDisponibles() {
  const liste = $("images-disponibles");
  if (!liste) return;
  liste.textContent = "";
  for (const valeur of ["auto", "/assets/favicon.svg", "/assets/og.png"]) {
    const option = document.createElement("option");
    option.value = valeur;
    liste.appendChild(option);
  }
  for (const img of galleryState || []) {
    const option = document.createElement("option");
    option.value = "/api/gallery/" + img.id;
    option.label = (img.caption || img.id) + (img.visibility === "private" ? " (privée)" : "");
    liste.appendChild(option);
  }
}
function apercuImage(champ) {
  const input = $(champ);
  const img = $(champ + "-apercu");
  if (!input || !img) return;
  const valeur = input.value.trim();
  img.src = !valeur || valeur === "auto" ? IMAGES_DEFAUT[champ] : valeur;
}
for (const champ of ["seo-favicon", "seo-og"]) {
  $(champ)?.addEventListener("input", () => apercuImage(champ));
}
$("identite-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const button = $("identite-save");
  button.disabled = true;
  const oldLabel = button.textContent;
  button.textContent = "Enregistrement…";
  const choix = (valeur) => {
    const texte = valeur.trim();
    return texte === "auto" ? "" : texte;
  };
  try {
    const saved = await api("/api/admin/identite", {
      method: "PUT",
      body: JSON.stringify({
        title: form.elements.title.value,
        description: form.elements.description.value,
        alt: form.elements.alt.value,
        canonical: form.elements.canonical.value,
        favicon: choix(form.elements.favicon.value),
        og: choix(form.elements.og.value),
      }),
    });
    fillIdentite(saved);
    showMsg("Identité enregistrée (visible sur le site en moins d'une minute).");
    dashboardDirty = false;
  } catch (err) {
    showMsg("Identité refusée : " + err.message, true);
  } finally {
    button.disabled = false;
    button.textContent = oldLabel;
  }
});
function renderSettingsList(accounts, classes, presence, projects, gallery) {
  const list = $("settings-list");
  if (!list) return;
  const storage = gallery?.storage || {};
  const rows = [
    ["Comptes enregistrés", accounts.length + " (" + accounts.filter((a) => a.visibility === "public").length + " publics)"],
    ["Classes", String(classes.length)],
    ["Projets (vitrine)", projects.length + " (" + projects.filter((p) => p.visible !== false).length + " visibles)"],
    ["Images (KV)", (storage.count || 0) + " · " + (((storage.totalBytes || 0) / 1048576).toFixed(2)) + " Mio / 1024 Mio gratuits"],
    ["Présence Discord", presence?.enabled === false ? "coupée" : "active"],
    ["Base de données", "D1 (begy-dashboard) · KV (begy-gallery)"],
    ["Déploiement", "Cloudflare Pages · begy02300-8dv.pages.dev"],
  ];
  list.textContent = "";
  for (const [label, value] of rows) {
    const row = el("div");
    row.appendChild(el("dt", label));
    row.appendChild(el("dd", value));
    list.appendChild(row);
  }
}

$("profile-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const data = Object.fromEntries(new FormData(form).entries());
  const button = $("profile-save");
  button.disabled = true;
  const oldLabel = button.textContent;
  button.textContent = "Enregistrement…";
  try {
    await api("/api/admin/profile", { method: "PUT", body: JSON.stringify(data) });
    showMsg("Profil enregistré.");
    dashboardDirty = false;
  } catch (err) {
    showMsg("Profil refusé : " + err.message, true);
  } finally {
    button.disabled = false;
    button.textContent = oldLabel;
  }
});

async function loadAll() {
  const loadingEl = $("admin-loading");
  if (loadingEl) loadingEl.textContent = "Chargement…";
  const soft = (promise) => promise.then((data) => ({ ok: true, data })).catch((err) => ({ ok: false, error: err.message || "indisponible" }));
  const [accounts, status, projects, overrides, gallery, security, classes, presence, showcase, profile, appearance, identite, skillsRes, experimentsRes] = await Promise.all([
    api("/api/admin/accounts"),
    api("/api/admin/status"),
    api("/api/public/projects").catch(() => ({ repositories: [] })),
    api("/api/admin/projects"),
    api("/api/admin/gallery"),
    api("/api/admin/security"),
    api("/api/admin/classes"),
    api("/api/admin/presence"),
    api("/api/admin/showcase"),
    api("/api/admin/profile").catch(() => ({})),
    api("/api/admin/appearance").catch(() => ({ accent: "#22d3ee", theme: "dark" })),
    api("/api/admin/identite").catch(() => ({})),
    soft(api("/api/admin/skills")),
    soft(api("/api/admin/experiments")),
  ]);
  $("status-text").value = status.text || "";
  classesState = classes.classes || [];
  galleryState = gallery.items || [];
  skillsAdminState = skillsRes.ok
    ? { categories: skillsRes.data.categories || [], skills: skillsRes.data.skills || [], error: "" }
    : { categories: [], skills: [], error: skillsRes.error };
  populateClassSelects();
  populateAddGallerySelect();
  imagesDisponibles();
  updateAddImagePreview();
  renderAccounts(accounts.accounts || []);
  renderAccountPreview();
  renderClasses(classesState);
  fillPresence(presence);
  renderShowcase(showcase.projects || [], gallery.items || [], gallery.storage);
  fillProfile(profile);
  fillAppearance(appearance);
  fillIdentite(identite);
  renderSkillsAdmin();
  renderExperimentsAdmin(
    experimentsRes.ok ? experimentsRes.data.items || [] : [],
    experimentsRes.ok ? experimentsRes.data.storage : null,
    experimentsRes.ok ? "" : experimentsRes.error
  );
  renderSettingsList(accounts.accounts || [], classes.classes || [], presence, showcase.projects || [], gallery);
  renderOverview(accounts.accounts || [], classes.classes || [], presence, showcase.projects || [], gallery, security);
  if (loadingEl) loadingEl.textContent = "";
  dashboardDirty = false;
  renderProjects(projects.repositories || [], overrides.overrides || []);
  renderGallery(gallery.items || [], gallery.storage);
  renderSecurity(security);
}

let accountState = [];
let classesState = [];
let galleryState = [];
let showcaseState = [];
const pendingDeletes = new Map();
function classOptions() {
  return classesState.length
    ? classesState.map((c) => [c.slug, c.name])
    : [["jeux", "Jeux"], ["dev", "Dev"], ["reseaux", "Réseaux"], ["autre", "Autre"]];
}
function classLabel(slug) {
  const found = classesState.find((c) => c.slug === slug);
  return found ? found.name : (ACCOUNT_CATEGORY_LABELS[slug] || "Autre");
}
function populateClassSelects() {
  const addForm = $("account-add");
  if (addForm && addForm.elements.category) {
    const current = addForm.elements.category.value;
    addForm.elements.category.textContent = "";
    for (const [value, label] of classOptions()) {
      const opt = document.createElement("option");
      opt.value = value; opt.textContent = label;
      addForm.elements.category.appendChild(opt);
    }
    if (classOptions().some(([v]) => v === current)) addForm.elements.category.value = current;
  }
  const filter = $("acc-class-filter");
  if (filter) {
    const current = filter.value;
    filter.textContent = "";
    const all = document.createElement("option");
    all.value = ""; all.textContent = "Toutes les classes";
    filter.appendChild(all);
    for (const [value, label] of classOptions()) {
      const opt = document.createElement("option");
      opt.value = value; opt.textContent = label;
      filter.appendChild(opt);
    }
    if (current && classOptions().some(([v]) => v === current)) filter.value = current;
  }
}
async function refreshClasses() {
  const data = await api("/api/admin/classes");
  classesState = data.classes || [];
  populateClassSelects();
  renderClasses(classesState);
  return classesState;
}
function buildGallerySelect(currentId) {
  const sel = document.createElement("select");
  const none = document.createElement("option");
  none.value = ""; none.textContent = "Choisir une image uploadée…";
  sel.appendChild(none);
  for (const img of galleryState || []) {
    const opt = document.createElement("option");
    opt.value = img.id;
    opt.textContent = (img.caption || img.id) + (img.visibility === "private" ? " (privée)" : "");
    if (img.id === currentId) opt.selected = true;
    sel.appendChild(opt);
  }
  return sel;
}
function updateImagePreview(imgEl, sourceSel, idSel, xRange, yRange, usernameValue) {
  const source = sourceSel.value;
  let url = "";
  const pseudo = String(usernameValue || "").trim();
  if (source === "github" && /^[A-Za-z0-9-]+$/.test(pseudo)) url = "https://github.com/" + encodeURIComponent(pseudo) + ".png";
  else if (source === "gallery" && idSel.value) url = "/api/gallery/" + encodeURIComponent(idSel.value);
  if (!url) { imgEl.hidden = true; imgEl.removeAttribute("src"); return; }
  imgEl.hidden = false;
  imgEl.src = url;
  imgEl.style.objectPosition = xRange.value + "% " + yRange.value + "%";
}
function buildImageControls(acc, usernameInput) {
  const wrap = el("div");
  const source = selectInput([["mono", "Monogramme (par défaut)"], ["github", "Avatar GitHub automatique"], ["gallery", "Image uploadée"]], acc.imageSource || acc.image_source || "mono");
  const gallerySel = buildGallerySelect(acc.imageId || acc.image_id || "");
  const focusX = document.createElement("input");
  focusX.type = "range"; focusX.min = "0"; focusX.max = "100"; focusX.value = String(acc.imageFocusX ?? acc.image_focus_x ?? 50);
  const focusY = document.createElement("input");
  focusY.type = "range"; focusY.min = "0"; focusY.max = "100"; focusY.value = String(acc.imageFocusY ?? acc.image_focus_y ?? 50);
  const preview = document.createElement("img");
  preview.alt = "Aperçu visuel du recadrage de l'image du lien";
  const previewWrap = el("div");
  previewWrap.className = "crop-box";
  const marker = el("div");
  marker.className = "crop-marker";
  marker.setAttribute("aria-hidden", "true");
  previewWrap.append(preview, marker);
  const syncMarker = () => {
    preview.style.objectPosition = focusX.value + "% " + focusY.value + "%";
    marker.style.left = focusX.value + "%";
    marker.style.top = focusY.value + "%";
  };
  const refresh = () => {
    updateImagePreview(preview, source, gallerySel, focusX, focusY, usernameInput ? usernameInput.value : (acc.username || ""));
    previewWrap.hidden = preview.hidden;
    syncMarker();
  };
  let cropDragging = false;
  const moveCrop = (event) => {
    const rect = previewWrap.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    focusX.value = String(Math.min(100, Math.max(0, Math.round((event.clientX - rect.left) / rect.width * 100))));
    focusY.value = String(Math.min(100, Math.max(0, Math.round((event.clientY - rect.top) / rect.height * 100))));
    syncMarker();
  };
  previewWrap.addEventListener("pointerdown", (event) => {
    if (preview.hidden) return;
    cropDragging = true;
    try { previewWrap.setPointerCapture(event.pointerId); } catch (e) { /* pointeur souris standard */ }
    moveCrop(event);
  });
  previewWrap.addEventListener("pointermove", (event) => { if (cropDragging) moveCrop(event); });
  previewWrap.addEventListener("pointerup", () => { cropDragging = false; });
  previewWrap.addEventListener("pointercancel", () => { cropDragging = false; });
  for (const control of [source, gallerySel, focusX, focusY]) {
    control.addEventListener("input", refresh);
    control.addEventListener("change", refresh);
  }
  if (usernameInput) usernameInput.addEventListener("input", refresh);
  const row = el("div");
  row.className = "row";
  row.append(field("Image du lien", source), field("Image uploadée", gallerySel), field("Recadrage horizontal (auto = 50)", focusX), field("Recadrage vertical (auto = 50)", focusY));
  wrap.appendChild(row);
  wrap.appendChild(previewWrap);
  refresh();
  return {
    node: wrap,
    gather: () => ({ imageSource: source.value, imageId: gallerySel.value || null, imageFocusX: Number(focusX.value), imageFocusY: Number(focusY.value) }),
  };
}
function populateAddGallerySelect() {
  const sel = $("add-image-id");
  if (!sel) return;
  const current = sel.value;
  sel.textContent = "";
  const none = document.createElement("option");
  none.value = ""; none.textContent = "Choisir une image uploadée…";
  sel.appendChild(none);
  for (const img of galleryState || []) {
    const opt = document.createElement("option");
    opt.value = img.id;
    opt.textContent = (img.caption || img.id) + (img.visibility === "private" ? " (privée)" : "");
    sel.appendChild(opt);
  }
  if (current) sel.value = current;
}
function updateAddImagePreview() {
  const form = $("account-add");
  if (!form || !form.elements.imageSource) return;
  const img = $("add-image-preview");
  updateImagePreview(img, form.elements.imageSource, form.elements.imageId, $("add-focus-x"), $("add-focus-y"), form.elements.username ? form.elements.username.value : "");
  const box = $("add-crop-box");
  const marker = $("add-crop-marker");
  if (box) box.hidden = img.hidden;
  if (marker) {
    marker.style.left = $("add-focus-x").value + "%";
    marker.style.top = $("add-focus-y").value + "%";
  }
}
const ACCOUNT_CATEGORY_LABELS = { jeux: "Jeux", dev: "Dev", reseaux: "Réseaux", autre: "Autre" };
function cleanSeg(value) {
  try { return decodeURIComponent(value || "").trim(); } catch (e) { return String(value || "").trim(); }
}
// Détection depuis le texte de l’URL uniquement : aucune requête vers ces sites.
function detectAccountUrl(rawInput) {
  const raw = String(rawInput || "").trim();
  let u;
  try { u = new URL(raw); } catch (e) { return { platform: "Lien", username: "", category: "autre", url: "", valid: false }; }
  const valid = u.protocol === "https:" && !u.username && !u.password;
  u.hash = "";
  const host = u.hostname.toLowerCase().replace(/^www\\./, "");
  const segs = u.pathname.split("/").filter(Boolean).map(cleanSeg);
  const segAfter = (marker) => { const i = segs.indexOf(marker); return i >= 0 ? (segs[i + 1] || "") : ""; };
  const reserved = ["login","signup","settings","explore","search","topics","marketplace","pricing","features","security","trending","orgs","accounts","directory","videos","clips","channel","channels","watch","reel","reels","p","user","users","profile","profiles","id","groups","discover","home","about","help","legal","store","games","jam","devlogs"];
  const firstFree = () => { for (const s of segs) { if (!reserved.includes(s.toLowerCase())) return s; } return ""; };
  const cleanUser = (v) => cleanSeg(v).replace(/^@+/, "").slice(0, 80);
  const R = (platform, username, category, className) => ({ platform, username: cleanUser(username), category, className: className || ACCOUNT_CATEGORY_LABELS[category] || "Autre", url: valid ? u.href : "", valid });
  if (host === "itch.io") return R("itch.io", reserved.includes((segs[0] || "").toLowerCase()) ? "" : segs[0], "jeux");
  if (host.endsWith(".itch.io")) return R("itch.io", host.split(".")[0], "jeux");
  if (host === "tracker.gg") {
    const names = { bf6: "BF6 Tracker", fortnite: "Fortnite Tracker", r6mobile: "R6 Mobile Tracker" };
    let username = segAfter("profile");
    if (username.toLowerCase() === "ign") username = segs[segs.indexOf("profile") + 2] || "";
    return R(names[(segs[0] || "").toLowerCase()] || "Tracker.gg", username, "jeux");
  }
  if (host === "steamcommunity.com" || host === "steampowered.com") return R("Steam", segAfter("profiles") || segAfter("id") || segAfter("groups"), "jeux");
  if (host === "github.com") return R("GitHub", segAfter("orgs") || firstFree(), "dev");
  if (host === "gitlab.com") return R("GitLab", segAfter("groups") || segAfter("users") || firstFree(), "dev");
  if (host === "replit.com") return R("Replit", segs.find((s) => s.startsWith("@")) || "", "dev");
  if (host === "discord.com" || host === "discordapp.com") return R("Discord", segAfter("users"), "reseaux");
  if (host === "xbox.com") return R("Xbox", segAfter("profile"), "jeux");
  if (host === "playstation.com") return R("PlayStation", segAfter("profile"), "jeux");
  if (host === "epicgames.com") return R("Epic Games", segAfter("id"), "jeux");
  if (host === "roblox.com") return R("Roblox", segAfter("users"), "jeux");
  if (host === "ubisoft.com") return R("Ubisoft Connect", segAfter("profile"), "jeux");
  if (host === "ea.com" || host.endsWith(".ea.com")) return R("Electronic Arts", segs[0], "jeux");
  if (host === "rockstargames.com" || host.endsWith(".rockstargames.com")) return R("Rockstar", segAfter("member"), "jeux");
  if (host === "battle.net" || host.endsWith(".battle.net") || host === "battlenet.com.cn") return R("Battle.net", segAfter("profile").split("-")[0], "jeux");
  if (host === "gog.com") return R("GOG", segAfter("u") || (reserved.includes((segs[0] || "").toLowerCase()) ? "" : segs[0]), "jeux");
  if (host === "twitch.tv") return R("Twitch", reserved.includes((segs[0] || "").toLowerCase()) ? "" : segs[0], "video", "Vidéo");
  if (host === "youtube.com") {
    const at = segs.find((s) => s.startsWith("@"));
    return R("YouTube", at || segAfter("channel") || segAfter("c") || segAfter("user"), "video", "Vidéo");
  }
  if (host === "x.com" || host === "twitter.com") return R("X", reserved.includes((segs[0] || "").toLowerCase()) ? "" : segs[0], "reseaux");
  if (host === "instagram.com") return R("Instagram", reserved.includes((segs[0] || "").toLowerCase()) ? "" : segs[0], "reseaux");
  if (host === "threads.net" || host === "threads.com") return R("Threads", segs.find((s) => s.startsWith("@")) || "", "reseaux");
  if (host === "tiktok.com") return R("TikTok", segs.find((s) => s.startsWith("@")) || "", "video", "Vidéo");
  if (host === "reddit.com") return R("Reddit", segAfter("user") || segAfter("u"), "reseaux");
  if (host === "facebook.com") return R("Facebook", reserved.includes((segs[0] || "").toLowerCase()) ? "" : segs[0], "reseaux");
  if (host === "linkedin.com") return R("LinkedIn", segAfter("in") || segAfter("company"), "reseaux");
  if (host === "bsky.app") return R("Bluesky", segAfter("profile"), "reseaux");
  if (host === "spotify.com" || host.endsWith(".spotify.com")) return R("Spotify", segAfter("user"), "reseaux");
  if (host === "patreon.com") return R("Patreon", segAfter("c") || segs[0], "reseaux");
  if (host === "discord.gg" || (host === "discord.com" && segs[0] === "invite")) return R("Discord", segAfter("invite") || segs[0], "communaute", "Communauté");
  if (host === "cults3d.com") return R("Cults3D", segAfter("users"), "impression-3d", "Impression 3D");
  if (host === "printables.com") return R("Printables", segs.find((s) => s.startsWith("@")) || segAfter("user"), "impression-3d", "Impression 3D");
  if (host === "makerworld.com") return R("MakerWorld", segs.find((s) => s.startsWith("@")) || "", "impression-3d", "Impression 3D");
  if (host === "thingiverse.com") return R("Thingiverse", reserved.includes((segs[0] || "").toLowerCase()) ? "" : segs[0], "impression-3d", "Impression 3D");
  if (host === "thangs.com") return R("Thangs", segAfter("designer") || firstFree(), "3d", "3D");
  if (host === "sketchfab.com") return R("Sketchfab", firstFree(), "3d", "3D");
  const atSeg = segs.find((s) => s.startsWith("@"));
  if (atSeg && u.pathname.startsWith("/@")) return R("Mastodon", atSeg, "reseaux");
  return R("Lien", "", "autre");
}
function pastedEntries(text) {
  return String(text || "").split(/\\r?\\n/).map((line, i) => ({ line: i + 1, raw: line.trim() }))
    .filter((e) => e.raw && !e.raw.startsWith("#"))
    .map((e) => ({ line: e.line, raw: e.raw, detected: detectAccountUrl(e.raw) }));
}
function renderAccountPreview() {
  const box = $("account-preview");
  if (!box) return;
  box.textContent = "";
  box.appendChild(el("h3", "Aperçu comme sur le site"));
  let entries = pastedEntries($("account-paste") ? $("account-paste").value : "");
  if (!entries.length) {
    const form = $("account-add");
    const url = form && form.elements.url ? form.elements.url.value.trim() : "";
    if (!url) {
      const empty = el("p", "Colle une URL pour voir la carte détectée.");
      empty.className = "small";
      box.appendChild(empty);
      return;
    }
    entries = [{ line: 1, raw: url, detected: detectAccountUrl(url) }];
    const d0 = entries[0].detected;
    if (form.elements.platform.value.trim()) d0.platform = form.elements.platform.value.trim();
    if (form.elements.username.value.trim()) d0.username = form.elements.username.value.trim();
    if (form.elements.category.value) d0.category = form.elements.category.value;
  }
  entries.forEach((entry) => {
    const d = entry.detected;
    const card = el("div");
    card.className = "preview-card" + (d.valid ? "" : " preview-invalid");
    card.appendChild(el("strong", d.platform || "Lien"));
    card.appendChild(document.createTextNode(" — " + (d.username ? "@" + d.username : "Pseudo à compléter")));
    card.appendChild(document.createElement("br"));
    card.appendChild(el("span", (d.className || classLabel(d.category)) + (d.valid ? "" : " · HTTPS uniquement")));
    const classMissing = d.valid && !classesState.some((c) => c.slug === d.category);
    if (classMissing) {
      const createBtn = el("button", "Créer la classe « " + (d.className || d.category) + " »");
      createBtn.type = "button";
      createBtn.addEventListener("click", async () => {
        try {
          await api("/api/admin/classes", { method: "POST", body: JSON.stringify({ name: d.className || d.category }) });
          await refreshClasses();
          const form = $("account-add");
          if (form && form.elements.category) form.elements.category.value = d.category;
          renderAccountPreview();
          showMsg("Classe créée.");
        } catch (err) { showMsg("Création de classe refusée : " + err.message, true); }
      });
      card.appendChild(document.createElement("br"));
      card.appendChild(createBtn);
    }
    box.appendChild(card);
  });
}
function applyPasteToForm() {
  const entries = pastedEntries($("account-paste").value);
  if (entries.length) {
    const form = $("account-add");
    const d = entries[0].detected;
    if (d.platform) form.elements.platform.value = d.platform;
    if (d.username) form.elements.username.value = d.username;
    form.elements.url.value = entries[0].raw;
    if (d.category && [...form.elements.category.options].some((o) => o.value === d.category)) {
      form.elements.category.value = d.category;
    }
  }
  renderAccountPreview();
}

function renderAccounts(accounts, options = {}) {
  if (!options.filtered) accountState = accounts;
  updateAccountCounts();
  const list = $("account-list");
  list.textContent = "";
  if (!accounts.length) {
    list.appendChild(el("p", options.filtered ? "Aucun compte ne correspond aux filtres." : "Aucun compte pour le moment."));
    return;
  }
  accounts.forEach((acc, index) => {
    const item = el("div", undefined); item.className = "item";
    item.draggable = !options.filtered;
    item.dataset.accountId = acc.id;
    item.title = "Glisser pour réordonner";
    item.addEventListener("dragstart", (e) => {
      e.dataTransfer.setData("text/plain", acc.id);
      e.dataTransfer.effectAllowed = "move";
      item.classList.add("dragging");
    });
    item.addEventListener("dragend", () => item.classList.remove("dragging"));
    item.addEventListener("dragover", (e) => { e.preventDefault(); item.classList.add("drag-over"); });
    item.addEventListener("dragleave", () => item.classList.remove("drag-over"));
    item.addEventListener("drop", async (e) => {
      e.preventDefault();
      item.classList.remove("drag-over");
      const draggedId = e.dataTransfer.getData("text/plain");
      if (!draggedId || draggedId === acc.id) return;
      const from = accountState.findIndex((a) => a.id === draggedId);
      const to = accountState.findIndex((a) => a.id === acc.id);
      if (from < 0 || to < 0) return;
      const moved = accountState.splice(from, 1)[0];
      accountState.splice(to, 0, moved);
      try {
        await api("/api/admin/accounts/reorder", { method: "POST", body: JSON.stringify({ ids: accountState.map((a) => a.id) }) });
        await loadAll();
      } catch (err) {
        showMsg("Réordonnancement refusé : " + err.message, true);
        await loadAll();
      }
    });
    const row = el("div", undefined); row.className = "row";
    const platform = textInput(acc.platform, 40);
    const username = textInput(acc.username, 80);
    const url = textInput(acc.url, 300);
    const category = selectInput(classOptions(), acc.category);
    const visibility = selectInput([["public", "Public"], ["private", "Privé"]], acc.visibility);
    const hue = textInput(acc.hue ?? "", 3); hue.type = "number"; hue.min = "0"; hue.max = "359";
    row.append(field("Plateforme", platform), field("Pseudo", username), field("URL", url), field("Catégorie", category), field("Visibilité", visibility), field("Teinte", hue));
    const notes = document.createElement("textarea");
    notes.value = acc.notes || ""; notes.maxLength = 500;
    const imageControls = buildImageControls(acc, username);
    const badgeLine = el("div");
    const badge = el("strong", acc.visibility === "public" ? "● Public" : "● Privé");
    badge.style.color = acc.visibility === "public" ? "var(--accent)" : "var(--muted)";
    badgeLine.appendChild(badge);
    badgeLine.appendChild(document.createTextNode(" · " + classLabel(acc.category)));
    item.append(row, field("Notes privées", notes), imageControls.node, badgeLine);
    const save = el("button", "Enregistrer"); save.type = "button"; save.className = "primary";
    save.addEventListener("click", async () => {
      try {
        Object.assign(acc, { platform: platform.value, username: username.value, url: url.value, category: category.value, visibility: visibility.value });
        await api("/api/admin/accounts/" + encodeURIComponent(acc.id), {
          method: "PUT",
          body: JSON.stringify({ platform: platform.value, username: username.value, url: url.value, category: category.value, visibility: visibility.value, notes: notes.value || null, hue: hue.value === "" ? null : Number(hue.value), ...imageControls.gather() }),
        });
        showMsg("Compte enregistré.");
      } catch (err) { showMsg("Erreur : " + err.message, true); }
    });
    const del = el("button", "Supprimer"); del.type = "button"; del.className = "danger";
    del.addEventListener("click", () => {
      const index = accountState.findIndex((a) => a.id === acc.id);
      if (index < 0 || pendingDeletes.has(acc.id)) return;
      const removed = accountState.splice(index, 1)[0];
      renderAccounts(accountState);
      const bar = el("div");
      bar.className = "undo-bar";
      bar.setAttribute("role", "status");
      bar.appendChild(el("span", "Compte supprimé. Annulation possible pendant 10 secondes."));
      const undo = el("button", "Annuler");
      undo.type = "button";
      const timer = setTimeout(async () => {
        pendingDeletes.delete(acc.id);
        try {
          await api("/api/admin/accounts/" + encodeURIComponent(acc.id), { method: "DELETE" });
          await loadAll();
          showMsg("Compte supprimé définitivement.");
        } catch (err) {
          showMsg("Suppression refusée : " + err.message, true);
          await loadAll();
        }
      }, 10000);
      pendingDeletes.set(acc.id, { removed, index, timer });
      undo.addEventListener("click", () => {
        const pending = pendingDeletes.get(acc.id);
        if (!pending) return;
        clearTimeout(pending.timer);
        pendingDeletes.delete(acc.id);
        accountState.splice(Math.min(pending.index, accountState.length), 0, pending.removed);
        renderAccounts(accountState);
        showMsg("Suppression annulée.");
      });
      bar.appendChild(undo);
      list.prepend(bar);
      undo.focus();
    });
    const up = el("button", "Monter"); up.type = "button";
    up.addEventListener("click", async () => {
      const fullIndex = accountState.findIndex((a) => a.id === acc.id);
      if (fullIndex <= 0) return;
      const ids = accountState.map((a) => a.id);
      [ids[fullIndex - 1], ids[fullIndex]] = [ids[fullIndex], ids[fullIndex - 1]];
      await api("/api/admin/accounts/reorder", { method: "POST", body: JSON.stringify({ ids }) });
      await loadAll();
    });
    const down = el("button", "Descendre"); down.type = "button";
    down.addEventListener("click", async () => {
      const fullIndex = accountState.findIndex((a) => a.id === acc.id);
      if (fullIndex < 0 || fullIndex >= accountState.length - 1) return;
      const ids = accountState.map((a) => a.id);
      [ids[fullIndex + 1], ids[fullIndex]] = [ids[fullIndex], ids[fullIndex + 1]];
      await api("/api/admin/accounts/reorder", { method: "POST", body: JSON.stringify({ ids }) });
      await loadAll();
    });
    item.append(save, del, up, down);
    list.appendChild(item);
  });
}

function updateAccountCounts() {
  const elCounts = $("acc-counts");
  if (!elCounts) return;
  const total = accountState.length;
  const publics = accountState.filter((a) => a.visibility === "public").length;
  const parts = [total + " compte(s) · " + publics + " public(s) · " + (total - publics) + " privé(s)"];
  for (const [slug, label] of classOptions()) {
    const n = accountState.filter((a) => a.category === slug).length;
    if (n) parts.push(label + " : " + n);
  }
  elCounts.textContent = parts.join(" · ");
}
function applyAccountFilters() {
  const q = ($("acc-search")?.value || "").trim().toLowerCase();
  const cls = $("acc-class-filter")?.value || "";
  const vis = $("acc-visibility-filter")?.value || "";
  const filtered = accountState.filter((acc) => {
    if (cls && acc.category !== cls) return false;
    if (vis && acc.visibility !== vis) return false;
    if (!q) return true;
    return (acc.platform + " " + acc.username + " " + acc.url + " " + classLabel(acc.category)).toLowerCase().includes(q);
  });
  const isFiltered = Boolean(q || cls || vis);
  renderAccounts(isFiltered ? filtered : accountState, { filtered: isFiltered });
}
$("acc-search").addEventListener("input", applyAccountFilters);
$("acc-class-filter").addEventListener("change", applyAccountFilters);
$("acc-visibility-filter").addEventListener("change", applyAccountFilters);
$("account-paste").addEventListener("input", applyPasteToForm);
$("account-paste").addEventListener("change", applyPasteToForm);
$("account-add").addEventListener("input", renderAccountPreview);
$("account-add").addEventListener("input", updateAddImagePreview);
$("account-add").addEventListener("change", updateAddImagePreview);
(function attachAddCropDrag() {
  const box = $("add-crop-box");
  if (!box) return;
  let dragging = false;
  const move = (event) => {
    const rect = box.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    $("add-focus-x").value = String(Math.min(100, Math.max(0, Math.round((event.clientX - rect.left) / rect.width * 100))));
    $("add-focus-y").value = String(Math.min(100, Math.max(0, Math.round((event.clientY - rect.top) / rect.height * 100))));
    updateAddImagePreview();
  };
  box.addEventListener("pointerdown", (event) => {
    dragging = true;
    try { box.setPointerCapture(event.pointerId); } catch (e) { /* souris standard */ }
    move(event);
  });
  box.addEventListener("pointermove", (event) => { if (dragging) move(event); });
  box.addEventListener("pointerup", () => { dragging = false; });
  box.addEventListener("pointercancel", () => { dragging = false; });
})();
$("bulk-add").addEventListener("click", async () => {
  const text = $("account-paste").value;
  if (!text.trim()) { showMsg("Colle d’abord des URL dans la zone ci-dessus, une par ligne.", true); return; }
  try {
    const data = await api("/api/admin/accounts/bulk", { method: "POST", body: JSON.stringify({ text: text, visibility: $("bulk-visibility").value }) });
    let message = (data.created || []).length + " compte(s) ajouté(s).";
    if (data.errors && data.errors.length) message += " " + data.errors.length + " ligne(s) refusée(s) : " + data.errors.map((e) => "l. " + e.line + " " + e.error).join(" · ");
    showMsg(message, Boolean(data.errors && data.errors.length));
    $("account-paste").value = "";
    renderAccountPreview();
    await loadAll();
  } catch (err) { showMsg("Ajout en masse refusé : " + err.message, true); }
});
function downloadJsonFile(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
$("export-accounts").addEventListener("click", async () => {
  try {
    const data = await api("/api/admin/accounts");
    downloadJsonFile({ exportedAt: new Date().toISOString(), accounts: data.accounts || [] }, "begy-comptes.json");
    showMsg("Sauvegarde exportée.");
  } catch (err) { showMsg("Export refusé : " + err.message, true); }
});
$("backup-export").addEventListener("click", async () => {
  try {
    const data = await api("/api/admin/backup");
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJsonFile(data, "begy-sauvegarde-" + stamp + ".json");
    showMsg("Sauvegarde complète exportée.");
  } catch (err) { showMsg("Export refusé : " + err.message, true); }
});
$("backup-import").addEventListener("change", async (event) => {
  const input = event.target;
  const file = input.files && input.files[0];
  if (!file) return;
  try {
    let parsed;
    try { parsed = JSON.parse(await file.text()); }
    catch { throw new Error("Fichier JSON illisible"); }
    if (!parsed || parsed.format !== "begy-dashboard-backup") {
      throw new Error("Ce fichier n'est pas une sauvegarde complète du dashboard");
    }
    const ok = await confirmDialog(
      "Remplacer tout le contenu actuel (comptes, classes, vitrine, compétences, galerie, expérimentations, réglages) par cette sauvegarde ? Les binaires du stockage KV ne seront pas supprimés.",
      "Restaurer"
    );
    if (!ok) return;
    const data = await api("/api/admin/backup/restore", {
      method: "POST",
      body: JSON.stringify({ backup: parsed, confirm: "RESTORE" }),
    });
    const counts = data.restored || {};
    const labels = [
      ["accounts", "compte(s)"], ["classes", "classe(s)"], ["projects", "projet(s)"],
      ["projectOverrides", "surcouche(s) GitHub"], ["skillCategories", "catégorie(s)"],
      ["skills", "compétence(s)"], ["experiments", "expérimentation(s)"], ["gallery", "image(s) de galerie"],
    ];
    const summary = labels.filter(([key]) => counts[key]).map(([key, label]) => counts[key] + " " + label).join(", ");
    let message = "Sauvegarde restaurée" + (summary ? " : " + summary : "") + ".";
    if (data.warnings && data.warnings.length) message += " " + data.warnings.join(" ");
    showMsg(message, Boolean(data.warnings && data.warnings.length));
    await loadAll();
  } catch (err) { showMsg("Restauration refusée : " + err.message, true); }
  input.value = "";
});
$("import-accounts").addEventListener("change", async (event) => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const accounts = Array.isArray(parsed) ? parsed : parsed.accounts;
    if (!Array.isArray(accounts)) throw new Error("Format attendu : tableau ou { accounts: [...] }");
    const data = await api("/api/admin/accounts/import", { method: "POST", body: JSON.stringify({ accounts: accounts }) });
    let message = (data.created || []).length + " compte(s) importé(s).";
    if (data.errors && data.errors.length) message += " " + data.errors.length + " entrée(s) refusée(s).";
    showMsg(message, Boolean(data.errors && data.errors.length));
    await loadAll();
  } catch (err) { showMsg("Import refusé : " + err.message, true); }
  event.target.value = "";
});

$("account-add").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const data = Object.fromEntries(new FormData(form).entries());
  if (data.hue !== "") data.hue = Number(data.hue); else delete data.hue;
  try {
    await api("/api/admin/accounts", { method: "POST", body: JSON.stringify(data) });
    form.reset();
    const paste = $("account-paste");
    if (paste) paste.value = "";
    renderAccountPreview();
    updateAddImagePreview();
    showMsg("Compte ajouté.");
    await loadAll();
  } catch (err) { showMsg("Erreur : " + err.message, true); }
});

/* ---------- Présence Discord ---------- */
function toLocalInput(iso) {
  const d = new Date(iso || "");
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
}
function fillPresence(p) {
  if (!p) return;
  $("presence-enabled").checked = Boolean(p.enabled);
  $("presence-show-game").checked = Boolean(p.showGame);
  $("presence-show-spotify").checked = Boolean(p.showSpotify);
  $("presence-discord-id").value = p.discordId || "";
  $("presence-hidden-games").value = (p.hiddenGames || []).join("\\n");
  $("presence-manual-text").value = p.manualText || "";
  $("presence-manual-until").value = p.manualUntil ? toLocalInput(p.manualUntil) : "";
}
async function savePresence() {
  const hiddenGames = $("presence-hidden-games").value.split("\\n")
    .flatMap((line) => line.split(","))
    .map((v) => v.trim()).filter(Boolean).slice(0, 50);
  const untilValue = $("presence-manual-until").value;
  const body = {
    enabled: $("presence-enabled").checked,
    showGame: $("presence-show-game").checked,
    showSpotify: $("presence-show-spotify").checked,
    discordId: $("presence-discord-id").value.trim(),
    hiddenGames: hiddenGames,
    manualText: $("presence-manual-text").value.trim(),
    manualUntil: untilValue ? new Date(untilValue).toISOString() : "",
  };
  const saved = await api("/api/admin/presence", { method: "PUT", body: JSON.stringify(body) });
  fillPresence(saved);
  showMsg("Réglages de présence enregistrés.");
}
$("presence-save").addEventListener("click", async () => {
  try { await savePresence(); } catch (err) { showMsg("Présence refusée : " + err.message, true); }
});
$("presence-clear-manual").addEventListener("click", async () => {
  $("presence-manual-text").value = "";
  $("presence-manual-until").value = "";
  try { await savePresence(); } catch (err) { showMsg("Présence refusée : " + err.message, true); }
});

/* ---------- Classes ---------- */
let pendingClassDelete = null;
function renderClasses(classes) {
  const list = $("class-list");
  if (!list) return;
  list.textContent = "";
  if (!classes.length) { list.appendChild(el("p", "Aucune classe pour le moment.")); return; }
  classes.forEach((cls, index) => {
    const item = el("div");
    item.className = "item";
    item.dataset.classSlug = cls.slug;
    const count = accountState.filter((a) => a.category === cls.slug).length;
    const nameInput = textInput(cls.name, 60);
    const row = el("div");
    row.className = "row";
    row.append(field("Nom de la classe", nameInput), el("p", count + " compte(s) · slug : " + cls.slug));
    item.appendChild(row);
    const rename = el("button", "Renommer"); rename.type = "button"; rename.className = "primary";
    rename.addEventListener("click", async () => {
      try {
        await api("/api/admin/classes/" + encodeURIComponent(cls.slug), { method: "PUT", body: JSON.stringify({ name: nameInput.value }) });
        showMsg("Classe renommée.");
        await loadAll();
      } catch (err) { showMsg("Renommage refusé : " + err.message, true); }
    });
    const up = el("button", "Monter"); up.type = "button";
    up.addEventListener("click", async () => {
      if (index === 0) return;
      const slugs = classesState.map((c) => c.slug);
      [slugs[index - 1], slugs[index]] = [slugs[index], slugs[index - 1]];
      await api("/api/admin/classes/reorder", { method: "POST", body: JSON.stringify({ slugs: slugs }) });
      await loadAll();
    });
    const down = el("button", "Descendre"); down.type = "button";
    down.addEventListener("click", async () => {
      if (index >= classesState.length - 1) return;
      const slugs = classesState.map((c) => c.slug);
      [slugs[index + 1], slugs[index]] = [slugs[index], slugs[index + 1]];
      await api("/api/admin/classes/reorder", { method: "POST", body: JSON.stringify({ slugs: slugs }) });
      await loadAll();
    });
    item.append(rename, up, down);
    if (cls.slug === "autre") {
      item.appendChild(el("p", "Classe de repli : elle ne peut pas être supprimée."));
    } else if (pendingClassDelete === cls.slug) {
      const dest = selectInput(classOptions().filter(([v]) => v !== cls.slug), "autre");
      const confirmBtn = el("button", "Confirmer : réaffecter puis supprimer"); confirmBtn.type = "button"; confirmBtn.className = "danger";
      confirmBtn.addEventListener("click", async () => {
        try {
          await api("/api/admin/classes/delete", { method: "POST", body: JSON.stringify({ slug: cls.slug, reassignTo: dest.value }) });
          pendingClassDelete = null;
          showMsg("Classe supprimée, comptes réaffectés.");
          await loadAll();
        } catch (err) { showMsg("Suppression refusée : " + err.message, true); }
      });
      const cancelBtn = el("button", "Annuler"); cancelBtn.type = "button";
      cancelBtn.addEventListener("click", () => { pendingClassDelete = null; renderClasses(classesState); });
      const destWrap = el("div");
      destWrap.append(field("Réaffecter ses comptes à", dest), confirmBtn, cancelBtn);
      item.appendChild(destWrap);
    } else {
      const del = el("button", "Supprimer");
      del.type = "button"; del.className = "danger";
      del.addEventListener("click", () => { pendingClassDelete = cls.slug; renderClasses(classesState); });
      item.appendChild(del);
    }
    list.appendChild(item);
  });
}
$("class-add").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const data = Object.fromEntries(new FormData(form).entries());
  try {
    await api("/api/admin/classes", { method: "POST", body: JSON.stringify(data) });
    form.reset();
    showMsg("Classe créée.");
    await loadAll();
  } catch (err) { showMsg("Création de classe refusée : " + err.message, true); }
});

/* ---------- Vitrine de projets ---------- */
const SHOWCASE_TYPES = [["code", "Code"], ["impression3d", "Impression 3D"], ["simulation", "Simulation"], ["autre", "Autre"]];
const SHOWCASE_STATUSES = [["en-cours", "En cours"], ["termine", "Terminé"], ["pause", "En pause"]];
const SHOWCASE_LINKS = [["github", "GitHub"], ["site", "Site en ligne"], ["makerworld", "MakerWorld"], ["cults", "Cults"], ["printables", "Printables"], ["video", "Vidéo"]];
function renderShowcase(projects, galleryItems, storage) {
  showcaseState = projects || [];
  const allImages = galleryItems || galleryState || [];
  const list = $("showcase-list");
  const storageEl = $("showcase-storage");
  if (storageEl && storage) {
    storageEl.textContent = "Images stockées (KV) : " + storage.count + " · " + (storage.totalBytes / 1048576).toFixed(2) + " Mio sur 1024 Mio gratuits · 2 Mio max par image après compression navigateur.";
  }
  if (!list) return;
  list.textContent = "";
  if (!showcaseState.length) { list.appendChild(el("p", "Aucun projet pour le moment. Crée un projet manuel ci-dessus ou enrichis un dépôt GitHub.")); return; }
  showcaseState.forEach((proj, index) => {
    const item = el("div");
    item.className = "item";
    item.dataset.projectId = proj.id;
    const heading = el("h3", proj.title || proj.id);
    if (proj.synthesized) heading.appendChild(document.createTextNode(" · GitHub auto"));
    item.appendChild(heading);
    const title = textInput(proj.title, 120);
    const type = selectInput(SHOWCASE_TYPES, proj.type || "autre");
    const status = selectInput(SHOWCASE_STATUSES, proj.status || "en-cours");
    const row1 = el("div");
    row1.className = "row";
    row1.append(field("Titre", title), field("Type", type), field("Statut", status));
    item.appendChild(row1);
    const summary = textInput(proj.summary || "", 240);
    item.appendChild(field("Résumé court", summary));
    const description = document.createElement("textarea");
    description.value = proj.description || "";
    description.maxLength = 4000;
    item.appendChild(field("Description longue", description));
    const tags = textInput((proj.tags || []).join(", "), 500);
    item.appendChild(field("Tags (séparés par des virgules)", tags));
    const linkInputs = {};
    const linksRow = el("div");
    linksRow.className = "row";
    for (const [key, label] of SHOWCASE_LINKS) {
      const input = textInput((proj.links && proj.links[key]) || "", 300);
      input.type = "url";
      input.placeholder = "https://…";
      linkInputs[key] = input;
      linksRow.appendChild(field(label, input));
    }
    item.appendChild(linksRow);
    const checks = el("div");
    checks.className = "check-row";
    const pinnedCheck = document.createElement("input");
    pinnedCheck.type = "checkbox"; pinnedCheck.checked = Boolean(proj.pinned); pinnedCheck.className = "inline-check";
    const pinnedLabel = el("label"); pinnedLabel.append(pinnedCheck, document.createTextNode(" Épinglé"));
    const visibleCheck = document.createElement("input");
    visibleCheck.type = "checkbox"; visibleCheck.checked = proj.visible !== false; visibleCheck.className = "inline-check";
    const visibleLabel = el("label"); visibleLabel.append(visibleCheck, document.createTextNode(" Visible sur le site"));
    checks.append(pinnedLabel, visibleLabel);
    item.appendChild(checks);
    const cover = document.createElement("select");
    const coverNone = document.createElement("option");
    coverNone.value = ""; coverNone.textContent = "Aucune";
    cover.appendChild(coverNone);
    if (proj.sourceRepo) {
      const autoOpt = document.createElement("option");
      autoOpt.value = "auto:github";
      autoOpt.textContent = "Automatique (aperçu GitHub)";
      if (proj.coverImageId === "auto:github") autoOpt.selected = true;
      cover.appendChild(autoOpt);
    }
    for (const img of allImages) {
      const opt = document.createElement("option");
      opt.value = img.id;
      opt.textContent = img.caption || img.id;
      if (proj.coverImageId === img.id) opt.selected = true;
      cover.appendChild(opt);
    }
    item.appendChild(field("Image de couverture (depuis la Galerie)", cover));
    const imagesBox = el("div");
    imagesBox.className = "showcase-images";
    const imageChecks = [];
    if (!allImages.length) {
      imagesBox.appendChild(el("p", "Aucune image téléversée pour le moment (section Galerie ci-dessous)."));
    }
    for (const img of allImages) {
      const check = document.createElement("input");
      check.type = "checkbox";
      check.dataset.imageId = img.id;
      check.checked = (proj.imageIds || []).includes(img.id);
      imageChecks.push(check);
      const label = el("label");
      const thumb = document.createElement("img");
      thumb.className = "showcase-thumb";
      thumb.src = "/api/gallery/" + encodeURIComponent(img.id);
      thumb.alt = "";
      thumb.loading = "lazy";
      label.append(check, thumb, document.createTextNode(" " + (img.caption || img.id) + (img.visibility === "private" ? " (privée)" : "")));
      imagesBox.appendChild(label);
    }
    item.appendChild(field("Galerie du projet", imagesBox));
    const gather = () => {
      const links = {};
      for (const [key] of SHOWCASE_LINKS) {
        const value = linkInputs[key].value.trim();
        if (value) links[key] = value;
      }
      return {
        title: title.value, summary: summary.value, description: description.value || null,
        type: type.value, status: status.value,
        tags: tags.value.split(",").map((t) => t.trim()).filter(Boolean),
        links: links, pinned: pinnedCheck.checked, visible: visibleCheck.checked,
        coverImageId: cover.value || null,
        imageIds: imageChecks.filter((c) => c.checked).map((c) => c.dataset.imageId),
      };
    };
    const save = el("button", proj.synthesized ? "Enrichir / enregistrer" : "Enregistrer"); save.type = "button"; save.className = "primary";
    save.addEventListener("click", async () => {
      try {
        await api("/api/admin/showcase/" + encodeURIComponent(proj.id), { method: "PUT", body: JSON.stringify(gather()) });
        showMsg("Projet enregistré.");
        await loadAll();
      } catch (err) { showMsg("Enregistrement refusé : " + err.message, true); }
    });
    const del = el("button", proj.synthesized ? "Masquer" : "Supprimer"); del.type = "button"; del.className = "danger";
    del.addEventListener("click", async () => {
      if (!(await confirmDialog(proj.synthesized ? "Masquer ce projet GitHub de la vitrine ?" : "Supprimer ce projet ?", proj.synthesized ? "Masquer" : "Supprimer"))) return;
      try {
        if (proj.synthesized) {
          await api("/api/admin/showcase/" + encodeURIComponent(proj.id), { method: "PUT", body: JSON.stringify({ visible: false }) });
        } else {
          await api("/api/admin/showcase/" + encodeURIComponent(proj.id), { method: "DELETE" });
        }
        await loadAll();
      } catch (err) { showMsg("Suppression refusée : " + err.message, true); }
    });
    const up = el("button", "Monter"); up.type = "button";
    up.addEventListener("click", async () => {
      if (index === 0) return;
      const ids = showcaseState.map((p) => p.id);
      [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
      await api("/api/admin/showcase/reorder", { method: "POST", body: JSON.stringify({ ids: ids }) });
      await loadAll();
    });
    const down = el("button", "Descendre"); down.type = "button";
    down.addEventListener("click", async () => {
      if (index >= showcaseState.length - 1) return;
      const ids = showcaseState.map((p) => p.id);
      [ids[index + 1], ids[index]] = [ids[index], ids[index + 1]];
      await api("/api/admin/showcase/reorder", { method: "POST", body: JSON.stringify({ ids: ids }) });
      await loadAll();
    });
    item.append(save, del, up, down);
    list.appendChild(item);
  });
}
$("showcase-add").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const data = Object.fromEntries(new FormData(form).entries());
  const links = {};
  for (const [key] of SHOWCASE_LINKS) {
    const value = String(data["link_" + key] || "").trim();
    if (value) links[key] = value;
  }
  const body = {
    title: data.title, summary: data.summary || "", type: data.type, status: data.status,
    tags: String(data.tags || "").split(",").map((t) => t.trim()).filter(Boolean),
    links: links, pinned: Boolean(data.pinned), visible: true,
  };
  try {
    await api("/api/admin/showcase", { method: "POST", body: JSON.stringify(body) });
    form.reset();
    showMsg("Projet créé.");
    await loadAll();
  } catch (err) { showMsg("Création refusée : " + err.message, true); }
});

$("status-save").addEventListener("click", async () => {
  try {
    await api("/api/admin/status", { method: "PUT", body: JSON.stringify({ text: $("status-text").value }) });
    showMsg("Statut enregistré.");
  } catch (err) { showMsg("Erreur : " + err.message, true); }
});

function renderProjects(repos, overrides) {
  const byName = new Map(overrides.map((o) => [o.repo_name, o]));
  const list = $("project-list");
  list.textContent = "";
  const visible = repos.filter((r) => r.name);
  visible.forEach((repo) => {
    const ov = byName.get(repo.name) || {};
    const item = el("div", undefined); item.className = "item";
    const title = el("p", repo.name + (repo.description ? " — " + repo.description : ""));
    const pinLabel = el("label", undefined);
    const pin = document.createElement("input"); pin.type = "checkbox"; pin.checked = Boolean(ov.pinned);
    pinLabel.append(pin, document.createTextNode(" Épingler en tête"));
    const hideLabel = el("label", undefined);
    const hide = document.createElement("input"); hide.type = "checkbox"; hide.checked = Boolean(ov.hidden);
    hideLabel.append(hide, document.createTextNode(" Masquer du site public"));
    const save = el("button", "Enregistrer"); save.type = "button"; save.className = "primary";
    save.addEventListener("click", async () => {
      await api("/api/admin/projects/" + encodeURIComponent(repo.name), { method: "PUT", body: JSON.stringify({ pinned: pin.checked, hidden: hide.checked }) });
      showMsg("Projet mis à jour.");
      await loadAll();
    });
    item.append(title, pinLabel, hideLabel, save);
    list.appendChild(item);
  });
  const hiddenBox = $("project-hidden");
  hiddenBox.textContent = "";
  const hidden = overrides.filter((o) => o.hidden);
  hiddenBox.appendChild(el("h3", "Projets masqués"));
  if (!hidden.length) hiddenBox.appendChild(el("p", "Aucun projet masqué."));
  hidden.forEach((ov) => {
    const row = el("p", ov.repo_name + " ");
    const btn = el("button", "Réafficher"); btn.type = "button";
    btn.addEventListener("click", async () => {
      await api("/api/admin/projects/" + encodeURIComponent(ov.repo_name), { method: "PUT", body: JSON.stringify({ pinned: Boolean(ov.pinned), hidden: false }) });
      await loadAll();
    });
    row.appendChild(btn);
    hiddenBox.appendChild(row);
  });
}

function renderGallery(items, storage) {
  const list = $("gallery-list");
  list.textContent = "";
  if (storage) {
    const total = storage.totalBytes || 0;
    const totalTxt = total >= 1048576 ? (total / 1048576).toFixed(1) + " Mo" : Math.round(total / 1024) + " Ko";
    $("gallery-storage").textContent =
      storage.count + "/" + storage.maxImages + " images · " + totalTxt + " utilisés (max 2 Mo par image)";
  }
  if (!items.length) { list.appendChild(el("p", "Aucune image pour le moment.")); return; }
  items.forEach((item) => {
    const wrap = el("div", undefined); wrap.className = "item";
    const img = document.createElement("img");
    img.className = "thumb";
    img.src = "/api/gallery/" + encodeURIComponent(item.id);
    img.alt = item.caption || "Impression 3D";
    const caption = textInput(item.caption || "", 200);
    const visibility = selectInput([["public", "Public"], ["private", "Privé"]], item.visibility);
    const save = el("button", "Enregistrer"); save.type = "button"; save.className = "primary";
    save.addEventListener("click", async () => {
      await api("/api/admin/gallery/" + encodeURIComponent(item.id), { method: "PUT", body: JSON.stringify({ caption: caption.value, visibility: visibility.value }) });
      showMsg("Image mise à jour.");
    });
    const del = el("button", "Supprimer"); del.type = "button"; del.className = "danger";
    del.addEventListener("click", async () => {
      if (!(await confirmDialog("Supprimer cette image (fichier compris) ?", "Supprimer"))) return;
      await api("/api/admin/gallery/" + encodeURIComponent(item.id), { method: "DELETE" });
      await loadAll();
    });
    wrap.append(img, field("Légende", caption), field("Visibilité", visibility), save, del);
    list.appendChild(wrap);
  });
}

async function compressImageFile(file) {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (bitmap.close) bitmap.close();
    // Le canvas ne réencode que les pixels : aucune métadonnée (EXIF/GPS) ne survit.
    let quality = 0.82;
    let blob = null;
    do {
      blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (blob && blob.size <= 2000000) break;
      quality -= 0.12;
    } while (blob && quality > 0.4);
    if (!blob) return file;
    return new File([blob], "image.webp", { type: "image/webp" });
  } catch {
    return file;
  }
}

$("gallery-add").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const formData = new FormData(event.target);
    const fileInput = event.target.querySelector('input[type="file"]');
    const rawFile = fileInput && fileInput.files && fileInput.files[0];
    if (rawFile) {
      formData.set("file", await compressImageFile(rawFile));
    }
    const headers = {};
    const token = csrf();
    if (token) headers["x-csrf-token"] = token;
    const res = await fetch("/api/admin/gallery", { method: "POST", credentials: "same-origin", headers, body: formData });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error((data && data.error) || ("HTTP " + res.status));
    event.target.reset();
    showMsg("Image téléversée.");
    await loadAll();
  } catch (err) { showMsg("Erreur : " + err.message, true); }
});

function renderSecurity(security) {
  const list = $("device-list");
  list.textContent = "";
  (security.credentials || []).forEach((cred) => {
    const row = el("p", cred.label + " — créée le " + String(cred.created_at || "").slice(0, 10) + (cred.last_used_at ? ", dernier usage le " + String(cred.last_used_at).slice(0, 10) : ", jamais utilisée"));
    row.className = "item device-row";
    const btn = el("button", "Supprimer cet appareil"); btn.type = "button"; btn.className = "danger";
    btn.addEventListener("click", async () => {
      if (!(await confirmDialog("Supprimer cette passkey ? Cet appareil ne pourra plus se connecter.", "Supprimer"))) return;
      await api("/api/admin/credentials/" + encodeURIComponent(cred.id), { method: "DELETE" });
      await loadAll();
    });
    row.appendChild(btn);
    list.appendChild(row);
  });
  $("recovery-remaining").textContent = String(security.recoveryCodesRemaining ?? 0);
  const logBox = $("audit-list");
  logBox.textContent = "";
  (security.auditLog || []).forEach((entry) => {
    logBox.appendChild(el("p", String(entry.created_at || "").slice(0, 19).replace("T", " ") + " · " + entry.event + (entry.detail ? " · " + entry.detail : "")));
  });
}

$("regen-codes-btn").addEventListener("click", async () => {
  try {
    const data = await api("/api/admin/auth/recovery-codes/regenerate", { method: "POST", body: "{}" });
    const pre = $("new-codes");
    pre.textContent = (data.recoveryCodes || []).join("\\n");
    pre.classList.remove("hidden");
    showMsg("Nouveaux codes générés (les anciens codes inutilisés sont invalidés).");
  } catch (err) { showMsg("Erreur : " + err.message, true); }
});

$("revoke-btn").addEventListener("click", async () => {
  if (!(await confirmDialog("Déconnecter toutes les sessions, y compris celle-ci ?", "Déconnecter"))) return;
  try { await api("/api/admin/sessions/revoke-all", { method: "POST", body: "{}" }); } catch (e) { /* session déjà coupée */ }
  location.reload();
});

$("regen-btn").addEventListener("click", async () => {
  try {
    await api("/api/admin/wrapped/regenerate", { method: "POST", body: "{}" });
    showMsg("Régénération du Wrapped lancée (vérifie les runs GitHub Actions dans quelques secondes).");
  } catch (err) { showMsg("Erreur : " + err.message, true); }
});

(async function init() {
  try {
    const status = await api("/api/admin/auth/status");
    if (status.setupAvailable) $("setup-section").classList.remove("hidden");
  } catch (e) { /* statut indisponible : on reste sur la connexion */ }
  try {
    await api("/api/admin/auth/me");
    await enterDashboard();
  } catch (e) { /* pas connecté : la vue connexion reste affichée */ }
})();
</script>
</body>
</html>
`;
}
