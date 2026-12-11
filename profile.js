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
    { name: "GitHub-Desk", description: "Application de bureau en français pour gérer les dépôts, branches, pull requests et issues GitHub sur Windows, macOS et Linux.", url: "https://github.com/BEGY02300/GitHub-Desk", homepageUrl: "https://begy02300.github.io/GitHub-Desk/", language: "Python", stars: 1, pushedAt: "2026-10-31T21:59:37Z" },
    { name: "adb-toolkit", description: "Menu interactif Python pour gérer un appareil Android via ADB : connexion Wi-Fi, fichiers, APK et sauvegardes.", url: "https://github.com/BEGY02300/adb-toolkit", homepageUrl: "", language: "Python", stars: 1, pushedAt: "2026-10-23T17:46:59Z" },
    { name: "pixel-lab-snt", description: "Site interactif SNT (2de GT) sur la photographie numérique : éditeur de pixels, inspecteur RVB, compression JPEG/PNG.", url: "https://github.com/BEGY02300/pixel-lab-snt", homepageUrl: "https://begy02300.github.io/pixel-lab-snt/", language: "HTML", stars: 0, pushedAt: "2026-12-10T22:48:44Z" },
    { name: "begy02300", description: "Mon profil GitHub et mon site personnel, hébergés en direct sur Cloudflare Pages.", url: "https://github.com/BEGY02300/begy02300", homepageUrl: "https://begy02300-8dv.pages.dev/", language: "HTML", stars: 0, pushedAt: "2026-12-10T22:02:39Z" },
    { name: "deporte-motor", description: "Présentation des sports mécaniques : Formule 1, WRC, DTM, Audi quattro et 24 Heures du Mans.", url: "https://github.com/BEGY02300/deporte-motor", homepageUrl: "https://begy02300.github.io/deporte-motor/", language: "HTML", stars: 0, pushedAt: "2026-11-23T22:09:18Z" }
  ],

  // Les comptes s'affichent dans le carrousel. Les détails restent modifiables ici.
  gamingPlatforms: [
    {
      id: "steam",
      name: "Steam",
      accountName: "BEGY02300",
      accountId: "76561198612871711",
      url: "https://steamcommunity.com/profiles/76561198612871711/",
      provider: "steam",
      gamesFile: "./games/steam/games.json",
      games: []
    },
    {
      id: "playstation",
      name: "PlayStation",
      accountName: "BEGY02300",
      url: "https://www.playstation.com/en-us/profile/BEGY02300/",
      provider: "playstation",
      games: []
    },
    {
      id: "xbox",
      name: "Xbox",
      accountName: "",
      provider: "manual",
      // API non disponible pour un compte personnel ; conserve les données manuelles.
      notice: "Ajoute ton gamertag Xbox pour configurer cette plateforme.",
      games: []
    },
    {
      id: "epic",
      name: "Epic Games",
      accountName: "Begy02300",
      url: "https://www.epicgames.com/id/",
      provider: "manual",
      gamesFile: "./games/epic/games.json",
      // Endpoint non officiel à authentification fragile : bibliothèque conservée en manuel.
      notice: "Ajoute tes jeux dans games/epic/games.json pour afficher ta bibliothèque.",
      games: []
    },
    {
      id: "ubisoft",
      name: "Ubisoft Connect",
      accountName: "BEGY02300",
      url: "https://www.ubisoft.com/en-us/profile/BEGY02300",
      provider: "manual",
      // API non disponible pour une bibliothèque personnelle.
      notice: "Ubisoft ne propose pas d’API publique pour afficher ta bibliothèque personnelle.",
      games: []
    },
    {
      id: "ea",
      name: "EA",
      accountName: "BEGY02300",
      url: "https://profile.ea.com/BEGY02300",
      provider: "manual",
      // API non disponible en libre-service pour les profils personnels.
      notice: "EA ne propose pas d’API publique pour afficher ta bibliothèque personnelle.",
      games: []
    },
    {
      id: "roblox",
      name: "Roblox",
      accountName: "BEGY504",
      url: "https://www.roblox.com/fr/users/6136427497/profile",
      provider: "roblox",
      games: []
    }
  ],

  socials: [
    {
      name: "Discord",
      username: "begy02300",
      url: "https://discord.com/users/1125783712316002424",
      description: "Me retrouver et discuter.",
      details: [
        { label: "Identifiant", value: "begy02300" },
        { label: "ID du compte", value: "1125783712316002424" }
      ]
    },
    {
      name: "Roblox",
      username: "BEGY504",
      url: "https://www.roblox.com/fr/users/6136427497/profile",
      description: "Mon profil Roblox.",
      details: [
        { label: "Identifiant", value: "BEGY504" },
        { label: "ID du compte", value: "6136427497" }
      ]
    },
    {
      name: "PlayStation",
      username: "BEGY02300",
      url: "https://www.playstation.com/en-us/profile/BEGY02300/",
      description: "Mon compte PlayStation.",
      details: [{ label: "ID en ligne", value: "BEGY02300" }]
    },
    {
      name: "Steam",
      username: "BEGY02300",
      url: "https://steamcommunity.com/profiles/76561198612871711/",
      description: "Mon profil Steam.",
      details: [
        { label: "Identifiant", value: "BEGY02300" },
        { label: "ID du compte", value: "76561198612871711" }
      ]
    },
    {
      name: "Instagram",
      username: "BEGY02300",
      url: "https://www.instagram.com/auguste_begy02300/",
      // API non disponible pour un compte personnel public.
      description: "Mon compte Instagram.",
      details: [{ label: "Identifiant", value: "BEGY02300" }]
    },
    {
      name: "Rockstar",
      username: "BEGY_v",
      url: "https://socialclub.rockstargames.com/member/Begy_v/games",
      // Endpoint non documenté et session privée : laisse le profil manuel.
      description: "Mon compte Rockstar.",
      details: [{ label: "Identifiant", value: "BEGY_v" }]
    },
    {
      name: "Ubisoft",
      username: "BEGY02300",
      url: "https://www.ubisoft.com/en-us/profile/BEGY02300",
      // API non disponible pour une bibliothèque personnelle.
      description: "Mon compte Ubisoft.",
      details: [
        { label: "Identifiant", value: "BEGY02300" }
      ]
    },
    {
      name: "Electronic Arts",
      username: "BEGY02300",
      url: "https://profile.ea.com/BEGY02300",
      // API non disponible en libre-service pour les profils personnels.
      description: "Mon compte Electronic Arts.",
      details: [{ label: "Identifiant", value: "BEGY02300" }]
    },
    {
      name: "Patreon",
      username: "Begy02300",
      url: "https://www.patreon.com/c/Begy02300",
      description: "Mon compte Patreon.",
      details: [
        { label: "Identifiant", value: "Begy02300" }
      ]
    },
    {
      name: "Replit",
      username: "BEGY02",
      url: "https://replit.com/@BEGY02",
      // Aucune API officielle de profil public n’est documentée.
      description: "Mon compte Replit.",
      details: [
        { label: "Identifiant", value: "BEGY02" }
      ]
    },
    {
      name: "GitLab",
      username: "BEGY02",
      url: "https://gitlab.com/begy02",
      description: "Mon compte GitLab.",
      details: [{ label: "Identifiant", value: "BEGY02" }]
    },
    {
      name: "BF6 Tracker",
      username: "BEGY02300",
      url: "https://tracker.gg/bf6/profile/1014659847596/overview",
      description: "Mon compte BF6 Tracker.",
      details: [
        { label: "Identifiant", value: "BEGY02300" },
        { label: "ID du compte", value: "1014659847596" }
      ]
    },
    {
      name: "Fortnite Tracker",
      username: "Begy02300",
      url: "https://fortnitetracker.com/fortnite/profile/epic/Begy02300/matchmaking/overview",
      description: "Mon compte Fortnite Tracker.",
      details: [{ label: "Identifiant", value: "Begy02300" }]
    },
    {
      name: "R6 Mobile Tracker",
      username: "Begy02300",
      url: "https://tracker.gg/r6mobile/profile/ign/76fd10e3-bd00-464e-a5fd-05f07f16cbfa/overview",
      description: "Mon compte R6 Mobile Tracker.",
      details: [
        { label: "Identifiant", value: "Begy02300" },
        { label: "ID du compte", value: "76fd10e3-bd00-464e-a5fd-05f07f16cbfa" }
      ]
    }
  ],

  // Cartes du paquet « Mes comptes » du site. `hue` = couleur de la carte (0-360) ;
  // `stats` = chiffres du panneau déroulant (remplacés en direct par les API Tracker
  // quand elles répondent ; mets example: false quand ce sont les vrais chiffres).
  // Les entrées `socials` ci-dessus écrasent username/url/description/details homonymes.
  accounts: [
    { name: "GitHub", hue: 265, username: "BEGY02300", url: "https://github.com/BEGY02300", description: "Mes dépôts publics.", image: "https://github.com/BEGY02300.png", details: [["Identifiant", "BEGY02300"]] },
    { name: "Discord", hue: 235, live: "discord", username: "begy02300", url: "https://discord.com/users/1125783712316002424", description: "Me retrouver et discuter.", details: [["Identifiant", "begy02300"], ["ID du compte", "1125783712316002424"]] },
    { name: "Instagram", hue: 330, username: "BEGY02300", url: "https://www.instagram.com/auguste_begy02300/", description: "Mon compte Instagram.", details: [["Identifiant", "BEGY02300"]] },
    { name: "Patreon", hue: 8, username: "Begy02300", url: "https://www.patreon.com/c/Begy02300", description: "Mon compte Patreon.", details: [["Identifiant", "Begy02300"]] },
    { name: "GitLab", hue: 18, username: "BEGY02", url: "https://gitlab.com/begy02", description: "Mes projets sur GitLab.", details: [["Identifiant", "BEGY02"]] },
    { name: "Replit", hue: 175, username: "BEGY02", url: "https://replit.com/@BEGY02", description: "Mes essais et prototypes en ligne.", details: [["Identifiant", "BEGY02"]] },
    { name: "Roblox", hue: 350, live: "roblox", username: "BEGY504", url: "https://www.roblox.com/fr/users/6136427497/profile", description: "Mon profil Roblox.", details: [["Identifiant", "BEGY504"], ["ID du compte", "6136427497"]] },
    { name: "PlayStation", hue: 215, username: "BEGY02300", url: "https://www.playstation.com/en-us/profile/BEGY02300/", description: "Mon compte PlayStation.", details: [["ID en ligne", "BEGY02300"]] },
    { name: "Steam", hue: 195, username: "BEGY02300", url: "https://steamcommunity.com/profiles/76561198612871711/", description: "Mon profil Steam.", details: [["Identifiant", "BEGY02300"], ["ID du compte", "76561198612871711"]] },
    { name: "Rockstar", hue: 45, username: "BEGY_v", url: "https://socialclub.rockstargames.com/member/Begy_v/games", description: "Mon compte Rockstar.", details: [["Identifiant", "BEGY_v"]] },
    { name: "Ubisoft", hue: 250, username: "BEGY02300", url: "https://www.ubisoft.com/en-us/profile/BEGY02300", description: "Mon compte Ubisoft.", details: [["Identifiant", "BEGY02300"]] },
    { name: "Electronic Arts", hue: 120, username: "BEGY02300", url: "https://profile.ea.com/BEGY02300", description: "Mon compte Electronic Arts.", details: [["Identifiant", "BEGY02300"]] },
    { name: "BF6 Tracker", hue: 30, username: "BEGY02300", url: "https://tracker.gg/bf6/profile/1014659847596/overview", description: "Mes statistiques sur Battlefield 6.", details: [["Identifiant", "BEGY02300"], ["ID du compte", "1014659847596"]],
      stats: { example: true, updated: "", cta: "Voir toutes mes stats", items: [{ label: "K/D", value: 1.15, decimals: 2 }, { label: "Victoires", value: 64 }, { label: "Temps de jeu", value: 85, suffix: " h" }] } },
    { name: "Fortnite Tracker", hue: 285, username: "Begy02300", url: "https://fortnitetracker.com/fortnite/profile/epic/Begy02300/matchmaking/overview", description: "Mes statistiques sur Fortnite.", details: [["Identifiant", "Begy02300"]],
      stats: { example: true, updated: "", cta: "Voir toutes mes stats", items: [{ label: "K/D", value: 0.92, decimals: 2 }, { label: "Victoires", value: 12 }, { label: "Parties", value: 240 }] } },
    { name: "R6 Mobile Tracker", hue: 160, username: "Begy02300", url: "https://tracker.gg/r6mobile/profile/ign/76fd10e3-bd00-464e-a5fd-05f07f16cbfa/overview", description: "Mes statistiques sur Rainbow Six Mobile.", details: [["Identifiant", "Begy02300"], ["ID du compte", "76fd10e3-bd00-464e-a5fd-05f07f16cbfa"]],
      stats: { example: true, updated: "", cta: "Voir toutes mes stats", items: [{ label: "K/D", value: 1.42, decimals: 2 }, { label: "Victoires", value: 128 }, { label: "Parties", value: 312 }, { label: "Taux de victoire", value: 41, suffix: " %" }] } }
  ]
};