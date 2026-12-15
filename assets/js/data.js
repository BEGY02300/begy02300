/* ==========================================================================
   Données éditables du portfolio public.
   --------------------------------------------------------------------------
   Tout ce qui peut être écrit à la main vit ici, jamais dans le HTML :
   - projets de repli (si l'API vitrine échoue et qu'aucun cache n'existe) ;
   - planches et pièces d'atelier visibles dans « Expérimentations » ;
   - comptes et catégories de repli (si l'API comptes échoue) ;
   - vocabulaire des compétences (libellés propres + classement par domaine).

   Les API publiques restent la source de vérité : ces tableaux ne servent
   qu'à afficher un premier écran complet, puis à éviter une section vide
   quand le réseau est indisponible. Aucune donnée n'est inventée : les
   projets viennent des dépôts GitHub publics et les images de `assets/`.
   ========================================================================== */

/* --------------------------------------------------------------------------
   1. Projets de repli — instantané des 5 dépôts publics (14/12/2026)
   -------------------------------------------------------------------------- */

export const PROJECTS_FALLBACK = [
  {
    id: "repo:GitHub-Desk",
    title: "GitHub-Desk",
    summary: "Application de bureau en français pour gérer les dépôts, branches, pull requests et issues GitHub sur Windows, macOS et Linux.",
    description:
      "GitHub-Desk rassemble les gestes quotidiens d'un dépôt dans une fenêtre unique : parcourir les branches, suivre les pull requests, lire les issues et vérifier l'état du dépôt sans ouvrir le navigateur.\n\nL'interface est écrite en Python avec Tkinter, les appels passent par l'API GitHub et les actions destructrices demandent toujours une confirmation. Le projet est testé sous Windows, macOS et Linux.",
    type: "code",
    tags: ["Python", "Tkinter", "GitHub API", "Desktop"],
    status: "en-cours",
    links: {
      github: "https://github.com/BEGY02300/GitHub-Desk",
      site: "https://github-desk.pages.dev/",
    },
    pinned: true,
    order: 0,
  },
  {
    id: "repo:adb-toolkit",
    title: "adb-toolkit",
    summary: "Menu interactif Python pour gérer un appareil Android via ADB : connexion Wi-Fi, fichiers, APK et sauvegardes.",
    description:
      "Un outil en ligne de commande qui rend ADB lisible : un menu interactif propose la connexion sans fil, le transfert de fichiers, l'installation d'APK et la sauvegarde des données.\n\nChaque action affiche la commande réellement exécutée et son résultat, pour apprendre l'outil autant que l'utiliser.",
    type: "code",
    tags: ["Python", "ADB", "Android", "CLI"],
    status: "en-cours",
    links: {
      github: "https://github.com/BEGY02300/adb-toolkit",
      site: "https://adb-toolkit.pages.dev/",
    },
    pinned: true,
    order: 1,
  },
  {
    id: "repo:pixel-lab-snt",
    title: "pixel-lab-snt",
    summary: "Site interactif SNT (2de GT) sur la photographie numérique : éditeur de pixels, inspecteur RVB, compression JPEG/PNG.",
    description:
      "Pixel Lab est un laboratoire de photographie numérique pensé pour la classe : on modifie un pixel, on lit ses composantes RVB, on compare une image compressée en JPEG et en PNG.\n\nLe site est entièrement statique, utilise Canvas pour les manipulations d'image et fonctionne sans compte ni serveur.",
    type: "code",
    tags: ["HTML", "CSS", "JavaScript", "Canvas", "Pédagogie"],
    status: "termine",
    links: {
      github: "https://github.com/BEGY02300/pixel-lab-snt",
      site: "https://pixel-lab-snt.pages.dev/",
    },
    pinned: false,
    order: 2,
  },
  {
    id: "repo:begy02300",
    title: "begy02300",
    summary: "Mon profil GitHub et mon site personnel, hébergés en direct sur Cloudflare Pages.",
    description:
      "Ce dépôt contient le site que vous lisez : une page publique statique servie par Cloudflare Pages, des Pages Functions pour les données (D1 et KV), un dashboard privé protégé par passkey et un générateur de README pour le profil GitHub.\n\nAucune étape de build : le HTML, le CSS et les modules JavaScript partent tels quels, avec une CSP stricte et Three.js servi localement.",
    type: "code",
    tags: ["JavaScript", "HTML", "CSS", "Cloudflare Pages", "Three.js", "D1"],
    status: "en-cours",
    links: {
      github: "https://github.com/BEGY02300/begy02300",
      site: "https://begy02300-8dv.pages.dev/",
    },
    pinned: false,
    order: 3,
  },
  {
    id: "repo:deporte-motor",
    title: "deporte-motor",
    summary: "Présentation des sports mécaniques : Formule 1, WRC, DTM, Audi quattro et 24 Heures du Mans.",
    description:
      "Un site éditorial consacré aux sports mécaniques : disciplines, voitures marquantes et repères historiques, avec une mise en page qui laisse la place aux images et aux chiffres.\n\nLe tout tient dans quelques pages statiques, sans dépendance externe.",
    type: "code",
    tags: ["HTML", "CSS", "JavaScript", "Design"],
    status: "termine",
    links: {
      github: "https://github.com/BEGY02300/deporte-motor",
      site: "https://deporte-motor.pages.dev/",
    },
    pinned: false,
    order: 4,
  },
];

/* --------------------------------------------------------------------------
   2. Expérimentations — planches d'atelier et rendus low poly
   --------------------------------------------------------------------------
   Ces pièces sont servies par le site lui-même (`assets/`). Elles restent
   visibles même quand la galerie D1/KV est vide : la section n'est jamais
   un trou. Dès qu'une image publique est ajoutée au dashboard, elle prend
   la place de cette sélection.
   -------------------------------------------------------------------------- */

export const GALLERY_FALLBACK = [
  {
    imageUrl: "/assets/profile/hors-vol.png",
    caption: "Porteur A380 — étude low poly, rendu studio",
  },
  {
    imageUrl: "/assets/profile/hors-sport.png",
    caption: "Supercar — silhouette, appuis et volumes",
  },
  {
    imageUrl: "/assets/lab/planche-volumes.svg",
    caption: "Planche 01 — volumes, arêtes et orbites",
  },
  {
    imageUrl: "/assets/lab/planche-trame.svg",
    caption: "Planche 02 — trame isométrique et nœuds",
  },
  {
    imageUrl: "/assets/lab/planche-typo.svg",
    caption: "Planche 03 — titrage en relief",
  },
];

/* --------------------------------------------------------------------------
   3. Comptes et catégories de repli — instantané public (14/12/2026)
   --------------------------------------------------------------------------
   Utilisés uniquement si `/api/public/accounts` échoue ET qu'aucun cache
   navigateur n'est disponible. En temps normal, la base D1 fait foi.
   -------------------------------------------------------------------------- */

export const CLASSES_FALLBACK = [
  { slug: "reseaux", name: "Réseaux", order: 0 },
  { slug: "jeux", name: "Jeux", order: 1 },
  { slug: "dev", name: "Dev", order: 2 },
];

export const ACCOUNTS_FALLBACK = [
  { platform: "YouTube", username: "@begy02300", url: "https://www.youtube.com/@begy02300", category: "reseaux", order: 0, image: { source: "mono", url: null, focusX: 50, focusY: 50 } },
  { platform: "PlayStation", username: "@Begy02300", url: "https://profile.playstation.com/Begy02300", category: "jeux", order: 1, image: { source: "mono", url: null, focusX: 50, focusY: 50 } },
  { platform: "Epic Games", username: "@Begy02300", url: "https://store.epicgames.com/u/4e0c3d955cb540ed94c2ba3b84082341", category: "jeux", order: 2, image: { source: "mono", url: null, focusX: 50, focusY: 50 } },
  { platform: "GitHub", username: "@Begy02300", url: "https://github.com/BEGY02300", category: "dev", order: 3, image: { source: "mono", url: null, focusX: 50, focusY: 50 } },
  { platform: "Replit", username: "@Begy02", url: "https://replit.com/@BEGY02", category: "dev", order: 4, image: { source: "mono", url: null, focusX: 50, focusY: 50 } },
  { platform: "Discord", username: "@Begy02300", url: "https://discord.com/users/1125783712316002424", category: "reseaux", order: 5, image: { source: "mono", url: null, focusX: 50, focusY: 50 } },
];

/* --------------------------------------------------------------------------
   4. Compétences — libellés propres et classement par domaine
   --------------------------------------------------------------------------
   Une compétence n'apparaît que si un projet réel porte son tag. Ce tableau
   ne crée donc aucune compétence : il range et renomme celles qui existent.
   -------------------------------------------------------------------------- */

export const SKILL_CATEGORIES = [
  {
    id: "web",
    name: "Web & interfaces",
    tags: ["html", "css", "javascript", "typescript", "astro", "react", "canvas", "cloudflare-pages", "accessibilité", "design", "site-statique", "github-profile", "portfolio"],
  },
  {
    id: "python",
    name: "Python & outils",
    tags: ["python", "tkinter", "pyside", "pyqt", "adb", "cli", "desktop", "bash", "powershell", "automatisation", "application-de-bureau", "android", "windows"],
  },
  {
    id: "data",
    name: "Données & IA locale",
    tags: ["sql", "sqlite", "d1", "github api", "api", "json", "ollama", "numpy", "ia locale", "données"],
  },
  {
    id: "3d",
    name: "Fabrication 3D",
    tags: ["3d", "three.js", "sculta", "blender", "impression 3d", "cad", "makerworld", "cults", "printables", "modélisation"],
  },
];

/* Libellés affichés : la clé est le tag en minuscules, la valeur le texte public. */
export const SKILL_LABELS = {
  "html": "HTML",
  "css": "CSS",
  "javascript": "JavaScript",
  "typescript": "TypeScript",
  "astro": "Astro",
  "react": "React",
  "canvas": "Canvas",
  "cloudflare-pages": "Cloudflare Pages",
  "accessibilité": "Accessibilité",
  "design": "Design",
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
  "sql": "SQL",
  "sqlite": "SQLite",
  "d1": "Cloudflare D1",
  "github api": "API GitHub",
  "api": "API",
  "json": "JSON",
  "ollama": "Ollama",
  "numpy": "NumPy",
  "ia locale": "IA locale",
  "données": "Données",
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
  "github": "GitHub",
  "github-profile": "Profil GitHub",
  "site-statique": "Site statique",
  "application-de-bureau": "Application de bureau",
  "android": "Android",
  "windows": "Windows",
  "pédagogie": "Pédagogie",
  "portfolio": "Portfolio",
  "présentation": "Présentation",
  "snt": "SNT",
  "wrc": "WRC",
  "24-heures-du-mans": "24 Heures du Mans",
};
