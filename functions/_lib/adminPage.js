// Page du dashboard privé, servie uniquement sur le chemin secret (ADMIN_PATH).
// Aucun secret n'est contenu ici : ni le chemin, ni les jetons (ils arrivent
// par l'API après authentification passkey).

export function renderAdminPage(nonce) {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>Dashboard privé — BEGY02300</title>
<style nonce="${nonce}">
:root { color-scheme: dark; --bg:#0d1117; --panel:#131a24; --ink:#e6edf3; --muted:#8b949e; --accent:#58a6ff; --bad:#f26b6b; --line:#30363d; }
* { box-sizing:border-box; }
body { margin:0; background:var(--bg); color:var(--ink); font-family:system-ui,-apple-system,"Segoe UI",sans-serif; line-height:1.55; }
main { max-width:880px; margin:0 auto; padding:28px 18px 80px; }
h1 { font-size:1.7rem; margin:0 0 6px; }
h2 { font-size:1.15rem; margin:2.2rem 0 .8rem; border-top:1px solid var(--line); padding-top:1.4rem; }
p.muted { color:var(--muted); margin-top:0; }
.card { background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:18px; margin-bottom:14px; }
label { display:block; font-size:.85rem; color:var(--muted); margin:10px 0 4px; }
input, select, textarea { width:100%; background:#0d1117; color:var(--ink); border:1px solid var(--line); border-radius:8px; padding:9px 10px; font:inherit; }
textarea { min-height:64px; }
button { background:var(--panel); color:var(--ink); border:1px solid var(--line); border-radius:9px; padding:9px 14px; font:inherit; font-weight:700; cursor:pointer; margin:12px 8px 0 0; }
button:hover { border-color:var(--accent); color:var(--accent); }
button.primary { background:var(--accent); border-color:var(--accent); color:#04111f; }
button.primary:hover { color:#04111f; filter:brightness(1.12); }
button.danger:hover { border-color:var(--bad); color:var(--bad); }
:focus-visible { outline:3px solid var(--accent); outline-offset:2px; }
.msg { border:1px solid var(--line); border-radius:10px; padding:12px 14px; margin:14px 0; white-space:pre-wrap; word-break:break-word; }
.msg.err { border-color:var(--bad); color:var(--bad); }
.row { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:10px; }
.item { border-top:1px solid var(--line); padding:14px 0; }
.item:first-of-type { border-top:0; }
.thumb { width:130px; height:96px; object-fit:cover; border-radius:10px; border:1px solid var(--line); background:#0d1117; }
code, pre { font-family:ui-monospace,Consolas,monospace; }
pre.codes { background:#0d1117; border:1px dashed var(--accent); border-radius:10px; padding:14px; overflow-x:auto; }
.small { font-size:.88rem; color:var(--muted); }
.hidden { display:none !important; }
</style>
</head>
<body>
<main>
<h1>Dashboard privé</h1>
<p class="muted">Zone d'administration de begy02300-8dv.pages.dev. Accès par passkey uniquement.</p>
<div id="global-msg" class="msg hidden" role="status"></div>

<section id="login-view" class="card">
<h2 style="border:0;margin-top:0;padding-top:0">Connexion</h2>
<button type="button" id="passkey-btn" class="primary">Se connecter avec une passkey</button>
<form id="recovery-form">
<label for="recovery-code">Code de secours (usage unique)</label>
<input id="recovery-code" autocomplete="off" placeholder="XXXX-XXXX-XXXX">
<button type="submit">Utiliser ce code</button>
</form>
<div id="setup-section" class="hidden">
<h3>Première installation</h3>
<p class="small">Uniquement si aucune passkey n'est encore enregistrée. Le jeton d'installation est à usage unique.</p>
<label for="setup-token">Jeton d'installation</label>
<input id="setup-token" type="password" autocomplete="off">
<label for="setup-label">Nom de cet appareil</label>
<input id="setup-label" value="Mon appareil">
<button type="button" id="setup-btn">Enregistrer ma passkey</button>
</div>
</section>

<div id="dashboard-view" class="hidden">
<section>
<h2>Statut du moment</h2>
<div class="card">
<label for="status-text">Texte court affiché sur le site public (140 caractères max)</label>
<input id="status-text" maxlength="140" placeholder="Ex. : en sessions print 3D cette semaine">
<button type="button" id="status-save" class="primary">Enregistrer le statut</button>
</div>
</section>

<section>
<h2>Comptes</h2>
<p class="small">Les comptes marqués « public » alimentent la section Comptes du site. Ce dashboard ne stocke **jamais** de mot de passe ni de code de récupération : garde-les dans ton gestionnaire de mots de passe.</p>
<form id="account-add" class="card">
<div class="row">
<div><label>Plateforme</label><input name="platform" required maxlength="40" placeholder="Steam"></div>
<div><label>Pseudo</label><input name="username" required maxlength="80"></div>
<div><label>URL</label><input name="url" required maxlength="300" placeholder="https://…"></div>
</div>
<div class="row">
<div><label>Catégorie</label><select name="category"><option value="jeux">Jeux</option><option value="dev">Dev</option><option value="reseaux">Réseaux</option><option value="autre">Autre</option></select></div>
<div><label>Visibilité</label><select name="visibility"><option value="public">Public</option><option value="private">Privé</option></select></div>
<div><label>Teinte (0–359, optionnel)</label><input name="hue" type="number" min="0" max="359" placeholder="265"></div>
</div>
<label>Notes privées (jamais affichées)</label>
<textarea name="notes" maxlength="500"></textarea>
<button type="submit" class="primary">Ajouter le compte</button>
</form>
<div id="account-list" class="card"></div>
</section>

<section>
<h2>Projets</h2>
<div id="project-list" class="card"></div>
<div id="project-hidden" class="card"></div>
</section>

<section>
<h2>Galerie — impressions 3D</h2>
<form id="gallery-add" class="card">
<label>Image (redimensionnée en WebP max 1600 px dans le navigateur, EXIF retirés, 2 Mo max)</label>
<input type="file" name="file" accept="image/jpeg,image/png,image/webp" required>
<label>Légende</label>
<input name="caption" maxlength="200">
<label>Visibilité</label>
<select name="visibility"><option value="public">Public</option><option value="private">Privé</option></select>
<button type="submit" class="primary">Téléverser</button>
</form>
<p id="gallery-storage" class="small"></p>
<div id="gallery-list" class="card"></div>
</section>

<section>
<h2>Wrapped</h2>
<div class="card">
<button type="button" id="regen-btn" class="primary">Régénérer le Wrapped maintenant</button>
<p class="small">Lance le workflow GitHub de régénération du profil (il doit passer : vérifie dans l'onglet Actions du dépôt).</p>
</div>
</section>

<section>
<h2>Sécurité</h2>
<div class="card">
<h3>Appareils enregistrés</h3>
<div id="device-list"></div>
<p class="small">Codes de secours restants : <b id="recovery-remaining">…</b></p>
<button type="button" id="regen-codes-btn">Générer de nouveaux codes de secours</button>
<pre class="codes hidden" id="new-codes"></pre>
</div>
<div class="card">
<h3>Journal des connexions</h3>
<div id="audit-list" class="small"></div>
<button type="button" id="revoke-btn" class="danger">Déconnecter toutes les sessions</button>
</div>
</section>

<button type="button" id="logout-btn">Se déconnecter</button>
</div>
</main>

<script type="module" nonce="${nonce}">
const $ = (id) => document.getElementById(id);
function csrf() {
  const match = document.cookie.split(";").map((s) => s.trim()).find((s) => s.startsWith("begy_csrf="));
  return match ? match.slice("begy_csrf=".length) : "";
}
function showMsg(text, isError) {
  const el = $("global-msg");
  el.textContent = text;
  el.classList.toggle("hidden", !text);
  el.classList.toggle("err", Boolean(isError));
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
  await loadAll();
}

$("passkey-btn").addEventListener("click", async () => {
  try {
    showMsg("");
    const { options, challengeId } = await api("/api/admin/auth/login/options", { method: "POST", body: "{}" });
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
    await api("/api/admin/auth/recovery", { method: "POST", body: JSON.stringify({ code: $("recovery-code").value }) });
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
    const { options, challengeId } = await api("/api/admin/auth/setup/options", { method: "POST", headers, body: "{}" });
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

async function loadAll() {
  const [accounts, status, projects, overrides, gallery, security] = await Promise.all([
    api("/api/admin/accounts"),
    api("/api/admin/status"),
    api("/api/public/projects"),
    api("/api/admin/projects"),
    api("/api/admin/gallery"),
    api("/api/admin/security"),
  ]);
  $("status-text").value = status.text || "";
  renderAccounts(accounts.accounts || []);
  renderProjects(projects.repositories || [], overrides.overrides || []);
  renderGallery(gallery.items || [], gallery.storage);
  renderSecurity(security);
}

function renderAccounts(accounts) {
  const list = $("account-list");
  list.textContent = "";
  if (!accounts.length) { list.appendChild(el("p", "Aucun compte pour le moment.")); return; }
  accounts.forEach((acc, index) => {
    const item = el("div", undefined); item.className = "item";
    const row = el("div", undefined); row.className = "row";
    const platform = textInput(acc.platform, 40);
    const username = textInput(acc.username, 80);
    const url = textInput(acc.url, 300);
    const category = selectInput([["jeux", "Jeux"], ["dev", "Dev"], ["reseaux", "Réseaux"], ["autre", "Autre"]], acc.category);
    const visibility = selectInput([["public", "Public"], ["private", "Privé"]], acc.visibility);
    const hue = textInput(acc.hue ?? "", 3); hue.type = "number"; hue.min = "0"; hue.max = "359";
    row.append(field("Plateforme", platform), field("Pseudo", username), field("URL", url), field("Catégorie", category), field("Visibilité", visibility), field("Teinte", hue));
    const notes = document.createElement("textarea");
    notes.value = acc.notes || ""; notes.maxLength = 500;
    item.append(row, field("Notes privées", notes));
    const save = el("button", "Enregistrer"); save.type = "button"; save.className = "primary";
    save.addEventListener("click", async () => {
      try {
        await api("/api/admin/accounts/" + encodeURIComponent(acc.id), {
          method: "PUT",
          body: JSON.stringify({ platform: platform.value, username: username.value, url: url.value, category: category.value, visibility: visibility.value, notes: notes.value || null, hue: hue.value === "" ? null : Number(hue.value) }),
        });
        showMsg("Compte enregistré.");
      } catch (err) { showMsg("Erreur : " + err.message, true); }
    });
    const del = el("button", "Supprimer"); del.type = "button"; del.className = "danger";
    del.addEventListener("click", async () => {
      if (!confirm("Supprimer ce compte du dashboard ?")) return;
      await api("/api/admin/accounts/" + encodeURIComponent(acc.id), { method: "DELETE" });
      await loadAll();
    });
    const up = el("button", "Monter"); up.type = "button";
    up.addEventListener("click", async () => {
      if (index === 0) return;
      const ids = accounts.map((a) => a.id);
      [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
      await api("/api/admin/accounts/reorder", { method: "POST", body: JSON.stringify({ ids }) });
      await loadAll();
    });
    const down = el("button", "Descendre"); down.type = "button";
    down.addEventListener("click", async () => {
      if (index === accounts.length - 1) return;
      const ids = accounts.map((a) => a.id);
      [ids[index + 1], ids[index]] = [ids[index], ids[index + 1]];
      await api("/api/admin/accounts/reorder", { method: "POST", body: JSON.stringify({ ids }) });
      await loadAll();
    });
    item.append(save, del, up, down);
    list.appendChild(item);
  });
}

$("account-add").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const data = Object.fromEntries(new FormData(form).entries());
  if (data.hue !== "") data.hue = Number(data.hue); else delete data.hue;
  try {
    await api("/api/admin/accounts", { method: "POST", body: JSON.stringify(data) });
    form.reset();
    showMsg("Compte ajouté.");
    await loadAll();
  } catch (err) { showMsg("Erreur : " + err.message, true); }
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
      if (!confirm("Supprimer cette image (fichier compris) ?")) return;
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
    const btn = el("button", "Supprimer cet appareil"); btn.type = "button"; btn.className = "danger";
    btn.addEventListener("click", async () => {
      if (!confirm("Supprimer cette passkey ? Cet appareil ne pourra plus se connecter.")) return;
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
  if (!confirm("Déconnecter toutes les sessions, y compris celle-ci ?")) return;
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
