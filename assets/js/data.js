/* ==========================================================================
   Données du portfolio — FICHIER UNIQUE À MODIFIER
   --------------------------------------------------------------------------
   Tout ce qui est éditable vit ici : projets, extraits de code, scènes 3D,
   compétences, comptes. Le reste du site (HTML, CSS, JS) n'a pas à être
   touché pour ajouter un projet ou changer un texte.
   ========================================================================== */

/* --------------------------------------------------------------------------
   1. PROJETS — Chaque entrée pilote une carte, une scène 3D dédiée,
   une modale de détail et un onglet "Code" avec extrait copiable.
   -------------------------------------------------------------------------- */
export const PROJECTS = [
  {
    // Identifiant technique (slug URL, ancre, nom de scène)
    id: "github-desk",

    // Affichage
    title: "GitHub-Desk",
    tagline: "Client GitHub desktop natif, multi-plateforme, sans navigateur",
    summary: "Application Python/Tkinter qui regroupe branches, PR, issues et état du dépôt dans une fenêtre unique. Actions destructrices confirmées, cache local SQLite, thème sombre/clair.",

    // Description complète (modale)
    description: `GitHub-Desk est né du besoin de gérer mes dépôts sans ouvrir 15 onglets.
L'interface affiche : branches locales/distantes avec statut ahead/behind, pull requests (les miennes + assignées), issues filtrées par label, et un panneau "État du dépôt" (commits non poussés, fichiers modifiés, CI).

Architecture :
- Python 3.11 + Tkinter (stdlib only, zéro dépendance GUI lourde)
- API GitHub REST + GraphQL (pagination, rate-limit handling)
- Cache local SQLite (schéma versionné, migration auto)
- Thèmes : sombre/clair/système, persistance JSON
- Build : PyInstaller one-file (~18 MB), signé pour Windows/macOS

Points techniques dont je suis fier :
- Thread pool pour les appels API (UI jamais bloquée)
- Diff visuel inline des fichiers modifiés (difflib + coloration)
- Raccourcis clavier complets (Vim-like + standards)
- Tests : 87% couverture, CI GitHub Actions (Linux/macOS/Windows)`,

    // Type pour badge + filtre
    type: "code",              // "code" | "impression3d" | "simulation" | "autre"
    status: "en-cours",        // "en-cours" | "termine" | "pause"
    tags: ["Python", "Tkinter", "GitHub API", "SQLite", "Desktop", "Threading"],

    // Liens externes
    links: {
      github: "https://github.com/BEGY02300/GitHub-Desk",
      site: "https://github-desk.pages.dev/",
    },

    // --- SCÈNE 3D DÉDIÉE À CE PROJET ---
    // Cette config est lue par scene3d.js pour instancier une scène
    // spécifique dans la carte (aperçu) et la modale (plein écran).
    scene3d: {
      preset: "code-terminal",        // Prédéfini dans scene3d.js : "code-terminal" | "particle-flow" | "geometry-lab" | "print-bed"
      // Surcharges optionnelles (tout est optionnel)
      accent: "#22d3ee",              // Couleur d'accent (défaut = CSS --accent)
      speed: 1.0,                     // Vitesse animation globale
      density: 1.0,                   // Densité particules/objets
      interactive: true,              // Réagit souris/scroll
      // Paramètres spécifiques au preset "code-terminal"
      terminal: {
        lines: [
          "> git status",
          "  M src/app_api.py",
          "  M src/github_api.py",
          "?? dist/",
          "> python -m pytest --cov=src",
          "  87% coverage ✓",
          "> pyinstaller --onefile main.py",
          "  Building... done (18 MB)",
        ],
        typeSpeed: 30,               // ms par caractère
        cursorBlink: 530,
      },
    },

    // --- EXTRAIT DE CODE POUR L'ONGLET "CODE" ---
    // Affiché dans la modale avec coloration syntaxique + bouton Copier
    codeSnippets: [
      {
        label: "Core API — appel GitHub paginé",
        language: "python",
        code: `async def fetch_all_pages(self, endpoint: str, params: dict = None) -> list[dict]:
    \"\"\"Récupère toutes les pages d'un endpoint GitHub (pagination Link header).\"\"\"
    all_items = []
    url = f"{self.base_url}{endpoint}"
    headers = {"Authorization": f"token {self.token}"}

    async with aiohttp.ClientSession() as session:
        while url:
            async with session.get(url, params=params, headers=headers) as resp:
                resp.raise_for_status()
                data = await resp.json()
                all_items.extend(data if isinstance(data, list) else [data])

                # Pagination via header Link
                link = resp.headers.get("Link", "")
                url = None
                for part in link.split(","):
                    if 'rel="next"' in part:
                        url = part.split(";")[0].strip("<> ")
                        break
                params = None  # URL suivante contient déjà ses params
    return all_items`,
      },
      {
        label: "Cache SQLite — schéma versionné",
        language: "python",
        code: `SCHEMA_VERSION = 3

SCHEMA = {
    1: \"\"\"
        CREATE TABLE profile (
            owner TEXT PRIMARY KEY,
            data TEXT NOT NULL,
            avatar_mime TEXT,
            avatar_data BLOB,
            cached_at TEXT NOT NULL
        );
        CREATE TABLE repositories (
            owner TEXT, name TEXT, data TEXT, updated_at TEXT,
            PRIMARY KEY (owner, name)
        );
    \"\"\",
    2: "ALTER TABLE repositories ADD COLUMN language TEXT;",
    3: "CREATE INDEX idx_repos_updated ON repositories(updated_at);",
}

def migrate(conn):
    current = conn.execute("PRAGMA user_version").fetchone()[0]
    for v in range(current + 1, SCHEMA_VERSION + 1):
        conn.executescript(SCHEMA[v])
        conn.execute(f"PRAGMA user_version = {v}")`,
      },
    ],

    // Ordre d'affichage (optionnel)
    order: 0,
    pinned: true,
  },

  {
    id: "adb-toolkit",
    title: "adb-toolkit",
    tagline: "Menu interactif ADB — Wi-Fi, fichiers, APK, backup en une commande",
    summary: "Outil CLI Python qui rend ADB lisible : connexion sans fil, transfert fichiers, install APK multiples, backup complet. Chaque action affiche la vraie commande exécutée.",
    description: `adb-toolkit transforme l'expérience ADB (Android Debug Bridge) en menu interactif.
Fonctionnalités :
- Connexion Wi-Fi auto (scan réseau, pairing QR/manuel)
- Explorateur de fichiers (ls, cp, mv, rm, mkdir) avec complétion
- Installation APK : simple, dossier entier, ou depuis URL
- Backup complet (apps + données + shared) avec progression
- Infos appareil : batterie, stockage, CPU, propriétés système
- Shell interactif avec historique

Code : ~2 800 lignes, une seule classe \`AdbToolkit\`, zéro dépendance externe.
Testé sur Pixel 7, Samsung Galaxy, émulateurs.`,
    type: "code",
    status: "en-cours",
    tags: ["Python", "ADB", "Android", "CLI", "AsyncIO", "Rich"],
    links: {
      github: "https://github.com/BEGY02300/adb-toolkit",
      site: "https://adb-toolkit.pages.dev/",
    },
    scene3d: {
      preset: "particle-flow",
      accent: "#3ddc97",
      speed: 1.2,
      density: 1.3,
      interactive: true,
      particles: {
        count: 120,
        style: "data-packets",     // "data-packets" | "mesh-nodes" | "wire-cubes"
        flowDirection: "vertical",
      },
    },
    codeSnippets: [
      {
        label: "Connexion Wi-Fi auto (scan + pair)",
        language: "python",
        code: `async def connect_wifi(self, serial: str = None) -> bool:
    \"\"\"Trouve l'appareil sur le LAN, active le pairing Wi-Fi, connecte.\"\"\"
    # 1. Récupère l'IP locale de la machine
    local_ip = get_local_ip()
    if not local_ip:
        return False

    # 2. Scan ARP pour trouver des appareils Android
    candidates = await self._scan_arp(local_ip)
    if not candidates:
        say("Aucun appareil Android détecté sur le LAN", "warn")
        return False

    # 3. Tente le pairing sur chaque candidat (port 5555)
    for ip in candidates:
        say(f"Tentative pairing sur {ip}:5555...", "info")
        result = await self.adb(["pair", f"{ip}:5555"], timeout=15)
        if result.ok and "Successfully paired" in result.output:
            say(f"Pairing réussi avec {ip}", "ok")
            # 4. Connecte en TCP/IP
            return (await self.adb(["connect", f"{ip}:5555"])).ok

    say("Échec du pairing sur tous les candidats", "error")
    return False`,
      },
      {
        label: "Backup complet avec progression",
        language: "python",
        code: `def backup_device(self, serial: str, out_dir: Path, include_apks: bool = True) -> Path:
    \"\"\"Crée un backup ADB (apps + data + shared) avec barre de progression.\"\"\"
    timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    backup_file = out_dir / f"backup_{serial}_{timestamp}.ab"

    cmd = ["adb", "-s", serial, "backup", "-f", str(backup_file)]
    if include_apks:
        cmd.append("-apk")
    cmd.extend(["-obb", "-shared", "-all", "-nosystem"])

    # adb backup écrit sur stdout quand -f n'est pas donné,
    # mais avec -f on n'a pas de progression native.
    # Astuce : on lance en background et on surveille la taille du fichier.
    proc = await asyncio.create_subprocess_exec(*cmd)
    last_size = 0
    with console.status("[cyan]Backup en cours...") as status:
        while proc.returncode is None:
            await asyncio.sleep(0.5)
            if backup_file.exists():
                size = backup_file.stat().st_size
                delta = size - last_size
                last_size = size
                status.update(f"[cyan]Backup... {format_bytes(size)} ({format_bytes(delta)}/s)")
        await proc.wait()

    if proc.returncode != 0:
        backup_file.unlink(missing_ok=True)
        raise RuntimeError("Backup échoué")
    return backup_file`,
      },
    ],
    order: 1,
    pinned: true,
  },

  {
    id: "pixel-lab-snt",
    title: "pixel-lab-snt",
    tagline: "Labo photo numérique interactif (SNT 2de) — pixels, RVB, compression",
    summary: "Site statique 100% client : éditeur de pixels, inspecteur RVB, comparateur JPEG/PNG. Canvas API, zero-dépendance, accessibilité AA.",
    description: `Pixel Lab est un site pédagogique pour le programme SNT (Sciences Numériques et Technologie).
Trois ateliers :
1. **Éditeur de pixels** : grille 32×32, palette 16 couleurs, zoom, export PNG
2. **Inspecteur RVB** : survole une image → valeurs R/G/B/Hex, histogramme temps réel
3. **Compression** : même image JPEG (qualité 10-90) vs PNG, diff visuel + taille

Stack : HTML/CSS/JS vanilla (ES modules), Canvas 2D, Web Workers pour l'histogramme.
Hébergé sur Cloudflare Pages, CSP stricte, 0 cookie, 0 tracker.`,
    type: "code",
    status: "termine",
    tags: ["HTML", "CSS", "JavaScript", "Canvas", "Web Workers", "Pédagogie", "Accessibilité"],
    links: {
      github: "https://github.com/BEGY02300/pixel-lab-snt",
      site: "https://pixel-lab-snt.pages.dev/",
    },
    scene3d: {
      preset: "geometry-lab",
      accent: "#f0c25c",
      speed: 0.8,
      density: 1.0,
      interactive: true,
      geometry: {
        shape: "voxel-grid",      // "voxel-grid" | "rgb-cube" | "pixel-matrix"
        gridSize: 16,
        animateColors: true,
      },
    },
    codeSnippets: [
      {
        label: "Inspecteur RVB — Web Worker pour histogramme",
        language: "javascript",
        code: `// main.js — Envoi image au worker, réception histogramme
const worker = new Worker("/js/histogram.js", { type: "module" });

export function computeHistogram(imageData, sampleStep = 4) {
  return new Promise((resolve) => {
    worker.onmessage = (e) => resolve(e.data);
    worker.postMessage({
      width: imageData.width,
      height: imageData.height,
      data: imageData.data,
      step: sampleStep,
    }, [imageData.data.buffer]); // Transferable → zero-copy
  });
}

// js/histogram.js — Worker (calcul hors thread principal)
self.onmessage = (e) => {
  const { width, height, data, step } = e.data;
  const r = new Uint32Array(256);
  const g = new Uint32Array(256);
  const b = new Uint32Array(256);

  for (let y = 0; y < height; y += step) {
    const offset = y * width * 4;
    for (let x = 0; x < width; x += step) {
      const i = offset + x * 4;
      r[data[i]]++;
      g[data[i + 1]]++;
      b[data[i + 2]]++;
    }
  }
  self.postMessage({ r: [...r], g: [...g], b: [...b] });
};`,
      },
      {
        label: "Comparateur JPEG/PNG — diff visuel Canvas",
        language: "javascript",
        code: `function renderDiff(ctx, imgA, imgB, width, height) {
  // Dessine les deux images dans des canvas temporaires
  const ca = document.createElement("canvas");
  ca.width = width; ca.height = height;
  const cta = ca.getContext("2d", { willReadFrequently: true });
  cta.drawImage(imgA, 0, 0);

  const cb = document.createElement("canvas");
  cb.width = width; cb.height = height;
  const ctb = cb.getContext("2d", { willReadFrequently: true });
  ctb.drawImage(imgB, 0, 0);

  // Lit les pixels et calcule la différence absolue
  const da = cta.getImageData(0, 0, width, height);
  const db = ctb.getImageData(0, 0, width, height);
  const diff = ctx.createImageData(width, height);

  for (let i = 0; i < da.data.length; i += 4) {
    const dr = Math.abs(da.data[i] - db.data[i]);
    const dg = Math.abs(da.data[i + 1] - db.data[i + 1]);
    const db_ = Math.abs(da.data[i + 2] - db.data[i + 2]);
    const diffVal = Math.max(dr, dg, db_);

    // Heatmap : noir = identique, rouge = différence forte
    diff.data[i] = diffVal * 2.5;
    diff.data[i + 1] = 0;
    diff.data[i + 2] = 0;
    diff.data[i + 3] = diffVal > 5 ? 255 : 0;
  }
  ctx.putImageData(diff, 0, 0);
}`,
      },
    ],
    order: 2,
    pinned: false,
  },

  {
    id: "begy02300",
    title: "begy02300 (ce site)",
    tagline: "Portfolio statique + dashboard admin + API — Cloudflare Pages, D1, KV, Three.js",
    summary: "Le site que vous lisez : HTML/CSS/JS sans build, Pages Functions pour D1/KV, dashboard protégé passkey, scènes Three.js locales, CSP stricte, déploiement git-push.",
    description: `Architecture complète :
- **Public** : index.html + modules ES (site.js, scene3d.js, data.js), Three.js r187 vendor local
- **API** : /api/public/* (showcase, accounts, gallery, status, presence) → D1 + KV
- **Admin** : chemin secret (ADMIN_PATH), passkey WebAuthn, CSRF, audit log
- **Worker** : webhook GitHub → régénère profile.js (repos, stars, langages)
- **Infra** : wrangler.toml, migrations D1 (0001→0003), _headers (CSP, cache, HSTS)

Choix techniques :
- Pas de build, pas de bundler, pas de framework → 18 KB HTML + 42 KB JS gzippés
- Three.js servi localement (CSP script-src 'self')
- Mode léger auto (deviceMemory, hardwareConcurrency, saveData) + prefers-reduced-motion
- Tests : 87 unitaires (Node) + 60 navigateur (Playwright) + 26 E2E admin`,
    type: "code",
    status: "en-cours",
    tags: ["JavaScript", "HTML", "CSS", "Cloudflare Pages", "Three.js", "D1", "KV", "WebAuthn", "CSP"],
    links: {
      github: "https://github.com/BEGY02300/begy02300",
      site: "https://begy02300-8dv.pages.dev/",
    },
    scene3d: {
      preset: "code-terminal",
      accent: "#22d3ee",
      speed: 1.0,
      density: 1.0,
      interactive: true,
      terminal: {
        lines: [
          "> wrangler pages deploy .",
          "  ✓ Compiled Worker",
          "  ✓ Parsed 4 header rules",
          "  ✓ D1 migrations applied",
          "  ✓ Uploading 23 assets...",
          "  ✓ Deployed to begy02300.pages.dev",
          "> npm test",
          "  87 passed, 0 failed",
        ],
        typeSpeed: 25,
        cursorBlink: 500,
      },
    },
    codeSnippets: [
      {
        label: "Chargement différé Three.js + mode léger",
        language: "javascript",
        code: `// site.js — scène 3D chargée après premier rendu
let sceneHero = null;
let sceneRequested = false;

async function loadHeroScene() {
  if (sceneRequested || prefersReducedMotion() || isMotionLite()) return;
  sceneRequested = true;
  const canvas = document.getElementById("hero-canvas");
  if (!canvas) return;

  try {
    const { initHeroScene } = await import("./scene3d.js");
    sceneHero = initHeroScene(canvas);
    if (!sceneHero) canvas.hidden = true;
  } catch (e) {
    console.warn("3D unavailable:", e.message);
    canvas.hidden = true;
  }
}

// Bascule mode léger (bouton header + auto-détection)
function setMotionLite(lite, remember = true) {
  document.documentElement.dataset.motion = lite ? "lite" : "full";
  if (remember) localStorage.setItem("begy-motion", lite ? "lite" : "full");
  sceneHero?.setEnabled(!lite);
  document.dispatchEvent(new CustomEvent("begy:motion", { detail: { lite } }));
}

// Auto-détection appareil modeste
if ("connection" in navigator && navigator.connection.saveData) {
  setMotionLite(true, false);
} else if (navigator.deviceMemory <= 4 || navigator.hardwareConcurrency <= 4) {
  setMotionLite(true, false);
}`,
      },
      {
        label: "Tilt 3D délégué (cartes, badges, modales)",
        language: "javascript",
        code: `// site.js — initTilt() : une seule écoute pour tous les [data-tilt]
function initTilt() {
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  let activeEl = null;
  let raf = 0;
  let lastEvent = null;

  const enabled = () => finePointer.matches && !prefersReducedMotion() && !isMotionLite();

  function apply() {
    raf = 0;
    if (!activeEl || !lastEvent) return;
    const rect = activeEl.getBoundingClientRect();
    const px = clamp((lastEvent.clientX - rect.left) / rect.width, 0, 1);
    const py = clamp((lastEvent.clientY - rect.top) / rect.height, 0, 1);
    const max = clamp(Number(activeEl.dataset.tiltMax) || 8, 2, 14);
    activeEl.style.setProperty("--rx", ((0.5 - py) * max * 2).toFixed(2) + "deg");
    activeEl.style.setProperty("--ry", ((px - 0.5) * max * 2).toFixed(2) + "deg");
    activeEl.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
    activeEl.style.setProperty("--my", (py * 100).toFixed(1) + "%");
  }

  document.addEventListener("pointermove", (e) => {
    if (!enabled()) return;
    const target = e.target.closest("[data-tilt]");
    if (target !== activeEl) {
      activeEl?.classList.remove("is-tilting");
      activeEl = target;
      activeEl?.classList.add("is-tilting");
    }
    if (!activeEl) return;
    lastEvent = e;
    if (!raf) raf = requestAnimationFrame(apply);
  }, { passive: true });

  document.addEventListener("pointerleave", () => {
    activeEl?.classList.remove("is-tilting");
    activeEl = null;
    lastEvent = null;
  });
  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse") activeEl = null;
  });
}`,
      },
    ],
    order: 3,
    pinned: false,
  },

  {
    id: "deporte-motor",
    title: "deporte-motor",
    tagline: "Site éditorial sports mécaniques — F1, WRC, DTM, 24H Le Mans, Audi quattro",
    summary: "Site statique multi-pages : disciplines, voitures marquantes, repères historiques. Mise en page fluide, images optimisées, zero-JS requis pour la lecture.",
    description: `Un site de passion pour les sports mécaniques, structuré en sections :
- Formule 1 : saisons, écuries, pilotes, circuits
- WRC : rallyes, voitures (Group B, Rally1), légendes
- DTM / Touring : époques, constructeurs, réglementations
- Endurance : 24H Le Mans, catégories, victoires marquantes
- Focus Audi quattro : S1, Sport Quattro, domination Pikes Peak

Design : grille fluide, typographie lisible, mode sombre/clair, images WebP/AVIF avec fallback.
Performance : 100/100 Lighthouse, pas de JS bloquant, CSS ~12 KB gzippé.`,
    type: "code",
    status: "termine",
    tags: ["HTML", "CSS", "JavaScript", "Design", "Performance", "WebP"],
    links: {
      github: "https://github.com/BEGY02300/deporte-motor",
      site: "https://deporte-motor.pages.dev/",
    },
    scene3d: {
      preset: "geometry-lab",
      accent: "#ef6b6b",
      speed: 0.6,
      density: 0.8,
      interactive: true,
      geometry: {
        shape: "voxel-grid",
        gridSize: 12,
        animateColors: false,
      },
    },
    codeSnippets: [
      {
        label: "Grille fluide responsive sans media queries",
        language: "css",
        code: `/* style.css — grille auto-fit pour les cartes voitures */
.car-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
  gap: clamp(16px, 3vw, 32px);
}

/* Ratio d'image constant (4:3) sans hauteur fixe */
.car-card__image {
  aspect-ratio: 4 / 3;
  width: 100%;
  object-fit: cover;
  border-radius: var(--radius) var(--radius) 0 0;
}

/* Typographie fluide clamp() */
.car-card__name {
  font-size: clamp(1.125rem, 2.5vw, 1.5rem);
  font-weight: 700;
  line-height: 1.2;
}

.car-card__specs {
  font-size: clamp(0.875rem, 1.8vw, 1rem);
  color: var(--muted);
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 4px 12px;
}`,
      },
    ],
    order: 4,
    pinned: false,
  },
];


/* --------------------------------------------------------------------------
   2. COMPÉTENCES — Libellés propres + regroupement par domaine.
   Une compétence n'apparaît QUE si un projet réel porte son tag.
   -------------------------------------------------------------------------- */
export const SKILL_CATEGORIES = [
  {
    id: "web",
    name: "Web & interfaces",
    tags: ["html", "css", "javascript", "typescript", "astro", "react", "canvas", "cloudflare-pages", "accessibilité", "design", "site-statique", "github-profile", "portfolio", "web-workers"],
  },
  {
    id: "python",
    name: "Python & outils",
    tags: ["python", "tkinter", "pyside", "pyqt", "adb", "cli", "desktop", "bash", "powershell", "automatisation", "application-de-bureau", "android", "windows", "asyncio", "sqlite", "aiohttp"],
  },
  {
    id: "data",
    name: "Données & IA locale",
    tags: ["sql", "sqlite", "d1", "github api", "api", "json", "ollama", "numpy", "ia locale", "données", "embeddings", "vector-db"],
  },
  {
    id: "3d",
    name: "Fabrication 3D",
    tags: ["3d", "three.js", "sculta", "blender", "impression 3d", "cad", "makerworld", "cults", "printables", "modélisation", "stl", "gcode", "slicer"],
  },
];

export const SKILL_LABELS = {
  "html": "HTML",
  "css": "CSS",
  "javascript": "JavaScript",
  "typescript": "TypeScript",
  "astro": "Astro",
  "react": "React",
  "canvas": "Canvas 2D",
  "cloudflare-pages": "Cloudflare Pages",
  "accessibilité": "Accessibilité",
  "design": "Design UI",
  "site-statique": "Site statique",
  "github-profile": "Profil GitHub",
  "portfolio": "Portfolio",
  "web-workers": "Web Workers",
  "python": "Python",
  "tkinter": "Tkinter",
  "pyside": "PySide",
  "pyqt": "PyQt",
  "adb": "ADB",
  "cli": "CLI",
  "desktop": "Applications desktop",
  "bash": "Bash",
  "powershell": "PowerShell",
  "automatisation": "Automatisation",
  "application-de-bureau": "App. de bureau",
  "android": "Android",
  "windows": "Windows",
  "asyncio": "AsyncIO",
  "sqlite": "SQLite",
  "aiohttp": "aiohttp",
  "sql": "SQL",
  "d1": "Cloudflare D1",
  "github api": "API GitHub",
  "api": "API REST/GraphQL",
  "json": "JSON",
  "ollama": "Ollama",
  "numpy": "NumPy",
  "ia locale": "IA locale",
  "données": "Données",
  "embeddings": "Embeddings",
  "vector-db": "Vector DB",
  "3d": "3D",
  "three.js": "Three.js",
  "sculta": "Sculta",
  "blender": "Blender",
  "impression 3d": "Impression 3D",
  "cad": "CAO",
  "makerworld": "MakerWorld",
  "cults": "Cults",
  "printables": "Printables",
  "modélisation": "Modélisation",
  "stl": "STL",
  "gcode": "G-code",
  "slicer": "Slicer",
};


/* --------------------------------------------------------------------------
   3. COMPTES — Repli si API indisponible (dashboard D1 fait foi en prod)
   -------------------------------------------------------------------------- */
export const CLASSES_FALLBACK = [
  { slug: "reseaux", name: "Réseaux", order: 0 },
  { slug: "jeux", name: "Jeux", order: 1 },
  { slug: "dev", name: "Dev", order: 2 },
];

export const ACCOUNTS_FALLBACK = [
  { platform: "YouTube", username: "@begy02300", url: "https://www.youtube.com/@begy02300", category: "reseaux", order: 0 },
  { platform: "PlayStation", username: "@Begy02300", url: "https://profile.playstation.com/Begy02300", category: "jeux", order: 1 },
  { platform: "Epic Games", username: "@Begy02300", url: "https://store.epicgames.com/u/4e0c3d955cb540ed94c2ba3b84082341", category: "jeux", order: 2 },
  { platform: "GitHub", username: "@BEGY02300", url: "https://github.com/BEGY02300", category: "dev", order: 3 },
  { platform: "Replit", username: "@Begy02", url: "https://replit.com/@BEGY02", category: "dev", order: 4 },
  { platform: "Discord", username: "@Begy02300", url: "https://discord.com/users/1125783712316002424", category: "reseaux", order: 5 },
];


/* --------------------------------------------------------------------------
   4. PRÉSETS SCÈNES 3D — Configuration centralisée des scènes par type.
   Chaque preset définit une "ambiance" réutilisable par plusieurs projets.
   -------------------------------------------------------------------------- */
export const SCENE_PRESETS = {
  // Terminal code animé (GitHub-Desk, begy02300)
  "code-terminal": {
    name: "Terminal de code",
    description: "Lignes de code qui s'écrivent, curseur clignotant, sortie simulée",
    defaultAccent: "#22d3ee",
    defaultSpeed: 1.0,
    defaultDensity: 1.0,
  },

  // Flux de particules/données (adb-toolkit)
  "particle-flow": {
    name: "Flux de données",
    description: "Particules qui remontent/descendent comme des paquets réseau",
    defaultAccent: "#3ddc97",
    defaultSpeed: 1.2,
    defaultDensity: 1.3,
  },

  // Laboratoire géométrique (pixel-lab-snt, deporte-motor)
  "geometry-lab": {
    name: "Géométrie vivante",
    description: "Grille de voxels, cube RVB, ou matrice de pixels qui réagissent",
    defaultAccent: "#f0c25c",
    defaultSpeed: 0.8,
    defaultDensity: 1.0,
  },

  // Plateau d'imprimante 3D (futurs projets impression3d)
  "print-bed": {
    name: "Plateau d'impression",
    description: "Tête qui se déplace, couches qui se déposent, filament qui fond",
    defaultAccent: "#ef6b6b",
    defaultSpeed: 0.7,
    defaultDensity: 1.0,
  },
};


/* --------------------------------------------------------------------------
   5. MÉTADONNÉES GLOBALES DU SITE
   -------------------------------------------------------------------------- */
export const SITE_META = {
  name: "Auguste",
  alias: "BEGY02300",
  tagline: "Je crée, je teste, je recommence.",
  location: "France",
  workshop: "3D & impression",
  domains: [
    { index: "01", name: "Web & interfaces", desc: "Applications, sites, API" },
    { index: "02", name: "Python & outils", desc: "Scripts, desktop, automatisation" },
    { index: "03", name: "Données & IA locale", desc: "Modèles embarqués, expériences" },
    { index: "04", name: "Fabrication 3D", desc: "Conception, prototypage, impression" },
  ],
  social: {
    github: "https://github.com/BEGY02300",
  },
};