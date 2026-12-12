window.PORTFOLIO_CONFIG = {
  githubUsername: "BEGY02300",
  displayName: "Auguste",
  bio: "Je crée, je teste, je recommence.",
  location: "France",

  // Statut Discord en direct (le service Lanyard doit suivre ce compte).
  discordId: "1125783712316002424",
  // false = seulement le nom de l'appli, sans le fichier ni le projet en cours.
  showActivityDetails: true,
  // Les cartes défilent seules tant que personne n'y touche (ms, 0 pour couper).
  autoplayMs: 6500,

  // Dépôts à mettre en tête de la section Projets du site, dans cet ordre, par leur nom exact.
  // Vide = les dépôts épinglés sur GitHub d'abord, puis les plus étoilés (même règle que le README).
  featuredRepositories: [],

  // Repli statique de la section Projets si l'API GitHub (via la Function Cloudflare) est
  // injoignable. Instantané du 11/12/2026 ; la version en direct écrase ces valeurs dès qu'elle répond.
  repositories: [
    { name: "GitHub-Desk", description: "Application de bureau en français pour gérer les dépôts, branches, pull requests et issues GitHub sur Windows, macOS et Linux.", url: "https://github.com/BEGY02300/GitHub-Desk", homepageUrl: "https://github-desk.pages.dev/", language: "Python", stars: 1, pushedAt: "2026-10-31T21:59:37Z" },
    { name: "adb-toolkit", description: "Menu interactif Python pour gérer un appareil Android via ADB : connexion Wi-Fi, fichiers, APK et sauvegardes.", url: "https://github.com/BEGY02300/adb-toolkit", homepageUrl: "https://adb-toolkit.pages.dev/", language: "Python", stars: 1, pushedAt: "2026-10-23T17:46:59Z" },
    { name: "pixel-lab-snt", description: "Site interactif SNT (2de GT) sur la photographie numérique : éditeur de pixels, inspecteur RVB, compression JPEG/PNG.", url: "https://github.com/BEGY02300/pixel-lab-snt", homepageUrl: "https://pixel-lab-snt.pages.dev/", language: "HTML", stars: 0, pushedAt: "2026-12-10T22:48:44Z" },
    { name: "begy02300", description: "Mon profil GitHub et mon site personnel, hébergés en direct sur Cloudflare Pages.", url: "https://github.com/BEGY02300/begy02300", homepageUrl: "https://begy02300-8dv.pages.dev/", language: "HTML", stars: 0, pushedAt: "2026-12-10T22:02:39Z" },
    { name: "deporte-motor", description: "Présentation des sports mécaniques : Formule 1, WRC, DTM, Audi quattro et 24 Heures du Mans.", url: "https://github.com/BEGY02300/deporte-motor", homepageUrl: "https://deporte-motor.pages.dev/", language: "HTML", stars: 0, pushedAt: "2026-11-23T22:09:18Z" }
  ],




};