/* ==========================================================================
   Données éditables du portfolio public.
   --------------------------------------------------------------------------
   Tout ce qui peut être écrit à la main vit ici, jamais dans le HTML :
   - projets de repli (si l'API vitrine échoue et qu'aucun cache n'existe) ;
   - comptes et catégories de repli (si l'API comptes échoue).

   Les API publiques restent la source de vérité : ces tableaux ne servent
   qu'à afficher un premier écran complet, puis à éviter une section vide
   quand le réseau est indisponible. Les compétences et les expérimentations
   viennent exclusivement de la base (dashboard), sans liste codée en dur.
   ========================================================================== */

/* --------------------------------------------------------------------------
   1. Projets de repli — instantané de la vitrine publique (16/12/2026)
   --------------------------------------------------------------------------
   Mêmes projets, même ordre que `/api/public/showcase` au jour de l'audit :
   begy02300 (épinglé), termux-data-widget, adb-toolkit, GitHub-Desk.
   pixel-lab-snt et deporte-motor sont masqués par des surcouches du dashboard :
   si tu les réaffiches, l'API redevient prioritaire automatiquement et ce
   repli ne sert plus qu'en cas de panne réseau.
   -------------------------------------------------------------------------- */

export const PROJECTS_FALLBACK = [
  {
    id: "repo:begy02300",
    title: "begy02300",
    summary: "Mon profil GitHub et mon site personnel, hébergés en direct sur Cloudflare Pages.",
    description:
      "Ce dépôt contient le site que vous lisez : une page publique statique servie par Cloudflare Pages, des Pages Functions pour les données (D1 et KV), un dashboard privé protégé par passkey et un générateur de README pour le profil GitHub.\n\nAucune étape de build : le HTML, le CSS et les modules JavaScript partent tels quels, avec une CSP stricte et Three.js servi localement.",
    type: "code",
    tags: ["JavaScript"],
    status: "en-cours",
    links: {
      github: "https://github.com/BEGY02300/begy02300",
      site: "https://begy02300-8dv.pages.dev/",
    },
    pinned: true,
    order: 0,
  },
  {
    id: "repo:termux-data-widget",
    title: "termux-data-widget",
    summary: "Widget Android de consommation de données mobiles via Termux, Python et Shizuku. Données réelles uniquement, aucune valeur inventée.",
    description:
      "Un widget KWGT alimenté par Termux et Python : il lit la consommation de données réelle de l'appareil via Shizuku et l'affiche telle quelle, sans inventer de valeurs.\n\nLe projet tourne côté téléphone, sans serveur.",
    type: "code",
    tags: ["Python", "android", "data-usage", "kwgt", "shizuku", "termux", "widget"],
    status: "en-cours",
    links: {
      github: "https://github.com/BEGY02300/termux-data-widget",
    },
    pinned: false,
    order: 1,
  },
  {
    id: "repo:adb-toolkit",
    title: "adb-toolkit",
    summary: "Menu interactif Python pour gérer un appareil Android via ADB : connexion Wi-Fi, fichiers, APK et sauvegardes. Aucune dépendance.",
    description:
      "Un outil en ligne de commande qui rend ADB lisible : un menu interactif propose la connexion sans fil, le transfert de fichiers, l'installation d'APK et la sauvegarde des données.\n\nChaque action affiche la commande réellement exécutée et son résultat, pour apprendre l'outil autant que l'utiliser.",
    type: "code",
    tags: ["Python", "adb", "android", "automatisation", "cloudflare-pages", "windows"],
    status: "en-cours",
    links: {
      github: "https://github.com/BEGY02300/adb-toolkit",
      site: "https://adb-toolkit.pages.dev/",
    },
    pinned: false,
    order: 2,
  },
  {
    id: "repo:GitHub-Desk",
    title: "GitHub-Desk",
    summary: "Application de bureau en français pour gérer les dépôts, branches, pull requests et issues GitHub sur Windows, macOS et Linux.",
    description:
      "GitHub-Desk rassemble les gestes quotidiens d'un dépôt dans une fenêtre unique : parcourir les branches, suivre les pull requests, lire les issues et vérifier l'état du dépôt sans ouvrir le navigateur.\n\nL'interface est écrite en Python avec Tkinter, les appels passent par l'API GitHub et les actions destructrices demandent toujours une confirmation. Le projet est testé sous Windows, macOS et Linux.",
    type: "code",
    tags: ["Python", "application-de-bureau", "cloudflare-pages", "github", "linux", "macos", "windows"],
    status: "en-cours",
    links: {
      github: "https://github.com/BEGY02300/GitHub-Desk",
      site: "https://github-desk.pages.dev/",
    },
    pinned: false,
    order: 3,
  },
];

/* --------------------------------------------------------------------------
   2. Comptes et catégories de repli — instantané public (14/12/2026)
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
