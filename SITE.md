# Portfolio BEGY02300

Portfolio statique HTML/CSS/JavaScript, sans framework ni étape de build. La page
publique lit cinq endpoints Cloudflare Pages Functions (`/api/public/status`,
`accounts`, `showcase`, `gallery`, `presence`) et garde un repli local en cas
d'indisponibilité. Le dashboard d'administration est servi sur un chemin secret
(`ADMIN_PATH`) protégé par passkey, et stocke ses contenus dans D1 et KV.
Les secrets ne sont utilisés que par les Pages Functions.

## API intégrées et limites

> Les endpoints historiques ci-dessous restent disponibles (et testés), mais la page
> d'accueil actuelle ne les appelle plus : elle utilise uniquement `/api/public/*`.
> Ces intégrations peuvent encore servir depuis un autre client du même domaine.

| Service | Statut | Intégration et repli |
| --- | --- | --- |
| Steam | Officielle, Valve Web API | `IPlayerService/GetOwnedGames` via `/api/steam`. Nécessite une clé API et une bibliothèque publique. Cache Cloudflare de 15 minutes ; jeux manuels ou `games/steam/games.json` en repli. |
| Roblox | Officielle, API publique | Profil et avatar publics par ID via `/api/roblox`. Cache Cloudflare de 30 minutes ; profil statique conservé en cas d’erreur. |
| Discord | Officielle, Discord API v10 | `/users/{id}` via `/api/discord` avec un token de bot côté Function. La réponse dépend des droits et de l’accès du bot ; le profil manuel reste disponible si l’API refuse l’accès. |
| GitHub | Officielle, API publique | Dépôts publics de `BEGY02300` via `/api/github` (Function Cloudflare, cache 1 h). Aucune clé requise. Repli : instantané `PROJECTS_FALLBACK` de `assets/js/data.js`. |
| GitLab | Officielle, API publique | Recherche du profil public `BEGY02` via `gitlab.com/api/v4/users`. Cache du résultat dans `sessionStorage` ; profil manuel conservé en cas d’erreur ou de CORS. |
| Fortnite Tracker | API Tracker.gg | Statistiques via `/api/tracker/fortnite`, avec `/api/fortnite` (`fortnite-api.com`) en second choix. Nécessite `TRACKER_API_KEY` et l’accès Fortnite pour cette clé. Les données d’exemple restent le repli final. |
| BF6 Tracker | API Tracker.gg | Statistiques via `/api/tracker/bf6`. L’API doit autoriser Battlefield 6 et reconnaître le profil configuré ; sinon les statistiques manuelles restent affichées. |
| R6 Mobile Tracker | API Tracker.gg | Statistiques via `/api/tracker/r6`. L’API doit inclure R6 Mobile et reconnaître le profil configuré ; sinon les statistiques manuelles restent affichées. |
| Replit | Pas d’API publique de profil documentée | Le profil et son lien restent manuels. Les API documentées de Replit concernent les intégrations et ressources de la plateforme, pas la lecture publique de ce profil. |
| PlayStation | Pas d’API Sony publique ; wrappers non officiels | Pas d’intégration active. `psn-api` repose sur une authentification de session susceptible d’expirer et n’est pas incluse ; profil et jeux restent manuels. |
| Epic Games | Endpoints de bibliothèque non documentés | Pas d’intégration active : le token `eg1~` donne accès à une session personnelle et les endpoints peuvent changer. Le lien et le fichier de jeux manuel restent disponibles. |
| Rockstar | Endpoints internes non documentés | Pas de scraping ni de cookie de session ; profil manuel uniquement. |
| Xbox, Ubisoft Connect, EA, Instagram | Pas d’API publique exploitable pour cet usage | Liens et données manuels conservés ; aucun scraping n’est tenté. |

La réponse d’une API en erreur n’interrompt pas les autres intégrations : l’agrégateur
utilise `Promise.allSettled()`. Les données réussies sont mises en cache dans
`sessionStorage` (5 à 30 minutes selon le service) ; une réponse déjà en cache est
utilisée en cas d’indisponibilité réseau.
Les statistiques Tracker.gg sont aussi mises en cache 10 minutes côté Cloudflare.
Chaque jeu est chargé indépendamment ; une erreur d’accès ou un profil non reconnu
ne bloque pas les autres données.

## Structure

```text
.
├── index.html / 404.html / wrapped/       # pages statiques
├── assets/
│   ├── css/                               # tokens.css + site.css
│   ├── js/
│   │   ├── data.js                        # données éditables + replis hors API
│   │   ├── scene3d.js                     # scène Three.js du hero
│   │   ├── site.js                        # rendu et interactions publiques
│   │   └── vendor/                        # Three.js r187 servi localement
│   ├── lab/                               # planches d'atelier (SVG)
│   ├── fonts/ · profile/                  # polices et images du site
├── profile.js                             # config publique
├── functions/
│   ├── [[path]].js                        # dashboard sur ADMIN_PATH, sinon assets
│   ├── _lib/                              # comptes, vitrine, présence, auth, admin…
│   └── api/
│       ├── public/                        # status, accounts, showcase, gallery, presence
│       ├── admin/[[path]].js               # API du dashboard (session + CSRF)
│       ├── gallery/[id].js                 # images KV
│       └── (héritage) discord, fortnite, github, roblox, steam, tracker
├── migrations/                            # schéma D1 (0001 → 0005)
├── worker/                                # webhooks GitHub → régénération profil
├── render/                                # captures, E2E et contrôles navigateur
├── tests/                                 # tests unitaires Node
└── wrangler.toml                          # bindings D1 + KV
```

Il n’y a pas de build : Cloudflare Pages publie la racine `.` et détecte les
Pages Functions dans `functions/`.

## Profil GitHub : régénération à chaque changement

Le README du profil (`README.md`) est régénéré par `.github/scripts/update-readme.mjs`
(les sections entre marqueurs `PINNED-REPOS`, `ACTIVITY` et `UPDATED` uniquement).
Tous les visuels sont générés depuis l'API GitHub : bannière clair/sombre avec grille de
contributions réelle, cartes projets avec activité de commits par dépôt (16 semaines),
bandeau « GitHub Wrapped » de l'année (commits, jours actifs, jour le plus actif, langage n°1)
et scène « Hors écran » animée (voiture, avion, drapeau, jauge), en variantes clair/sombre.
Le workflow `update-profile.yml` se déclenche sur chaque push dans `main`, chaque jour à 06:00 UTC
(filet de sécurité) et sur `workflow_dispatch`. Un push humain lance le calcul du Wrapped ; les
changements générés par ce workflow utilisent `GITHUB_TOKEN` et n'engendrent pas une boucle.

Pour réagir **dès qu'un changement est détecté sur les dépôts reliés** (push sur la branche par
défaut, étoile, description, release), GitHub envoie un webhook au Worker Cloudflare
`begy-profile-sync` (`worker/`, déployé sur `begy-profile-sync.pixel-lab-snt.workers.dev/github`).
Le Worker vérifie les signatures HMAC-SHA256, ignore le bot d'automatisation et lance le workflow
via l'API GitHub. Les cinq webhooks historiques sont actifs ; `termux-data-widget` a maintenant aussi
un hook actif (`726027308`) avec un secret dédié `GITHUB_WEBHOOK_SECRET_TERMUX`, posé sans l'afficher.
Le ping a reçu HTTP 200. Les secrets ne sont jamais dans le dépôt.

**À terminer pour que ces hooks dispatchent Actions** : le Worker a répondu `503 dispatch-token-missing`
à un push signé de test. Crée un fine-grained PAT limité au dépôt `begy02300` avec la permission Actions
`Read and write`, puis pose-le directement avec `npx wrangler secret put GH_DISPATCH_TOKEN -c
worker/wrangler.toml`. Ne m'envoie pas le jeton. Tant qu'il manque, les webhooks ne peuvent pas lancer
le workflow ; le cron quotidien reste le filet de sécurité. Les pushes sur `main` du dépôt portfolio
lancent déjà le workflow directement.

Redéployer le Worker après modification de `worker/` :

```sh
npx wrangler deploy -c worker/wrangler.toml
```

## Développement local

1. Copie `.env.example` vers `.dev.vars` s’il est disponible, puis renseigne les
   valeurs des API que tu veux activer. Sinon, crée `.dev.vars` avec les noms listés
   ci-dessous, notamment `TRACKER_API_KEY=...` pour les statistiques Tracker.gg.
   `.dev.vars` est ignoré par Git et exclu des assets publiés.
2. Lance Wrangler depuis la racine du projet :

   ```sh
   npx wrangler pages dev .
   ```

3. Ouvre l’adresse locale fournie par Wrangler. Teste les routes `/api/steam`,
   `/api/roblox`, `/api/discord`, `/api/fortnite` et `/api/tracker/fortnite`,
   `/api/tracker/bf6`, `/api/tracker/r6`.
4. Lance les tests sans appel réseau vers les fournisseurs :

   ```sh
   npm test
   ```

### Valeurs à fournir

- `STEAM_API_KEY` (**Secret**) : génère-la sur <https://steamcommunity.com/dev/apikey>.
- `STEAM_ID` (Text) : SteamID64 public de ton profil.
- `DISCORD_BOT_TOKEN` (**Secret**) : token du bot créé sur
  <https://discord.com/developers/applications>. Ne partage jamais ce token. L’API
  peut refuser la lecture d’un profil que le bot ne peut pas consulter.
- `FORTNITE_API_KEY` (**Secret**, optionnel) : clé créée dans le tableau de bord
  <https://dash.fortnite-api.com/>.
- `FORTNITE_ACCOUNT_ID` (Text, optionnel) : Epic Account ID associé au profil Fortnite.
  L’API de stats ne peut pas résoudre le pseudo seul.
- `TRACKER_API_KEY` (**Secret**) : clé développeur Tracker.gg, à demander ou gérer
  dans le portail développeur Tracker.gg. L’accès et les jeux disponibles dépendent
  de l’autorisation associée à cette clé. Ne la place jamais dans le code client.
  Le nom local historique `TRACKER_GG` est aussi accepté ; dans Cloudflare, configure
  la clé comme secret `TRACKER_API_KEY` (ou `TRACKER_GG`).

La Function transmet les segments de statistiques fournis par Tracker.gg, notamment
les segments d’armes ou de modes lorsqu’ils existent dans la réponse autorisée. Elle
utilise également l’avatar de profil quand l’API en renvoie un. Ces champs varient
selon le jeu, le profil et les droits de la clé ; le site n’invente pas les données
absentes.

Les profils utilisés sont définis dans `functions/api/tracker/[game].js` :
Fortnite (`epic/Begy02300`), BF6 (`ea/1014659847596`) et R6 Mobile
(`ign/76fd10e3-bd00-464e-a5fd-05f07f16cbfa`). Si Tracker.gg refuse l’un de ces
titres ou identifiants, conserve les liens/données manuels et vérifie le slug du jeu
et la plateforme auprès du portail développeur Tracker.gg.

`PSN_NPSSO`, `EPIC_TOKEN` et `ROCKSTAR_SESSION` sont des variables réservées, mais
aucune Function ne les lit et elles n’activent donc aucune intégration. Ces
identifiants de session sont particulièrement sensibles ; ne les conserve que dans un
fichier local ignoré ou dans les secrets Cloudflare, jamais dans le navigateur ni
dans un fichier d’exemple versionné.

## Déploiement automatique Cloudflare Pages

Le workflow `.github/workflows/deploy.yml` exécute `npm test` puis déploie à chaque
push sur `main` avec Wrangler. Le dépôt GitHub doit d’abord recevoir les fichiers de
ce projet et être connecté à un projet Cloudflare Pages **Direct Upload**. Choisis le
nom de projet `begy02300` (ou adapte `--project-name` dans le workflow), puis ajoute
ces valeurs dans **GitHub → Settings → Secrets and variables → Actions** :

- `CLOUDFLARE_API_TOKEN` : token limité au compte concerné et à la permission
  **Cloudflare Pages: Edit** ;
- `CLOUDFLARE_ACCOUNT_ID` : identifiant du compte Cloudflare.

Pour créer le projet Cloudflare Pages, sélectionne **Workers & Pages → Create →
Pages → Direct Upload**. Il n’y a ni commande de build, ni répertoire `dist` : le
workflow publie la racine du projet et ses Functions. Ne connecte pas simultanément
ce projet en mode Git integration : le workflow ci-dessus utilise le déploiement
Direct Upload.

### Secrets des Pages Functions (séparés des secrets GitHub Actions)

Les secrets qui authentifient les API tierces ne servent pas à déployer. Dans le
tableau de bord Cloudflare, ajoute-les sous **Workers & Pages → begy02300 → Settings →
Variables and Secrets → Production**. Utilise le type **Secret** pour
`STEAM_API_KEY`, `DISCORD_BOT_TOKEN`, `FORTNITE_API_KEY` et `TRACKER_API_KEY`. Ajoute `STEAM_ID` et
`FORTNITE_ACCOUNT_ID` comme variables Text. Les secrets réservés `PSN_NPSSO`,
`EPIC_TOKEN` et `ROCKSTAR_SESSION` ne sont pas utilisés par le code actuel.
Configure les mêmes valeurs en Preview uniquement si les branches de prévisualisation
doivent appeler les API.

Ces variables sont lues à l’exécution dans `context.env.*`, jamais pendant le build,
et les clés ne sont jamais renvoyées dans les réponses JSON.

## Déploiement

Le dépôt `BEGY02300/begy02300` est déployé sur Cloudflare Pages
(`https://begy02300-8dv.pages.dev/`). Un push sur `main` déclenche
`.github/workflows/deploy.yml` : `npm test` puis publication Pages (sans build).
Les migrations D1 se lancent à la main avec `wrangler d1 migrations apply
begy-dashboard --remote`. Ne jamais pousser ni déployer sans validation explicite.

## Mission corrections (13/12/2026, branche `mission-corrections`)
- Phases 1-3 traitées : polices latines, mobile, Wrapped, liens, repli projets, contrastes AA, tailles 12/14 px, cibles 40 px, onglets clavier, contenus dédoublonnés, statut réel, mouvement réduit, détail partageable, compétences reliées aux projets.
- Phase 4 : `robots.txt`, `sitemap.xml`, `404.html`, `og:image` 1200×630, `_headers` (CSP, nosniff, referrer, frame-ancestors, HSTS, cache polices).
- Réglages inutilisés de `profile.js` retirés.

## Mission audit + refonte corrective (13/12/2026)
- Cause racine du déploiement figé : `_routes.json` invalide (règles qui se chevauchent) → workflows GitHub en échec. Le fichier a été supprimé : le routage par défaut de Pages sert les assets en statique et passe le reste aux Functions, chemin admin secret compris.
- Client : timeout de 8 s, erreurs visibles avec bouton « Réessayer », plus de placeholder éternel, « n/d » au lieu d'un faux zéro.
- Présence : « Hors ligne » affiché honnêtement ; heure locale avec repli navigateur ; shader du hero en pause hors écran.
- GitHub : cache edge de 15 min + repli sur la dernière liste connue si quota/panne.
- En-têtes : HSTS. Vérifications : tests unitaires 87/87, `check-site` 52/52 de 360 à 2560 px, thèmes clair et sombre.
- Reste : `userVerification: required` du dashboard (à valider avec la passkey de l'utilisateur), limitation de `/api/admin/auth/status`, suppression du code legacy après accord.

## Mission refonte 3D (14/12/2026)
- `assets/js/vendor/` : Three.js r187 (`three.module.js`, `three.core.js`, licence) copié hors de `node_modules`, donc servi par le site et autorisé par la CSP `script-src 'self'` (aucun CDN).
- `assets/js/scene3d.js` : icosaèdre filaire, cœur facetté, anneaux, satellites, poussière instanciée et nuage de points ; parallaxe souris, rotation au défilement, pause hors vue/onglet caché, DPR plafonné et destruction propre.
- `assets/js/data.js` : projets, pièces d'atelier, comptes et libellés de compétences de repli. Le premier écran est peint immédiatement, puis les API publiques remplacent ces valeurs sans trou ni « Chargement… ».
- Relief : inclinaison `[data-tilt]` au pointeur fin (cartes projets, compétences, console, comptes, badges), reflet local, variables `--rx`/`--ry`/`--mx`/`--my` ; aucun relief sur tactile.
- Mode léger : bouton d'en-tête, choix mémorisé, détection appareil modeste (`saveData`, mémoire/CPU) ; `prefers-reduced-motion` reste prioritaire. La scène 3D se charge en différé (`requestIdleCallback`).
- Placeholders supprimés (heure Paris, compteurs, vitrine, présence), espaces collés corrigés, fermeture animée des modales, recherche de comptes toujours disponible.
- Expérimentations toujours visibles : galerie vide ou API en erreur → planches locales `assets/lab/*.svg` et images `assets/profile/`.
- Vérifications : 87/87 tests unitaires, `check-site` 60/60 (360 → 2560 px, 2 thèmes, 3D et repli), `phase6-e2e` 26/26 sur D1 locale fraîche.
- Déployé le 14/12/2026 sur `main` (commit `025dede`, run `49392223236`). Production `https://begy02300-8dv.pages.dev/` vérifiée : scène 3D active en 1440 et 390 px, comptes et recherche fonctionnels, modales ouvrables/fermables, 0 erreur console, 0 débordement.

## Audit qualité 16/12/2026 (28 problèmes, corrections locales non déployées)
- Hero : la phrase affichée est la signature fixe (`profile.js` bio) ; le slogan du dashboard alimente la citation « À propos » seule. Masque CSS du canvas sur écran large : les formes 3D ne passent plus sur les descriptions des domaines.
- Modale projet : couverture affichée, résumé jamais dupliqué (la description ne s'ajoute que si elle diffère du résumé) ; tags dédupliqués sans tenir compte de la casse (client + endpoint showcase).
- Mode léger auto : signal « pointeur grossier + écran ≤ 1024 px » ajouté pour Safari/Firefox (deviceMemory/hardwareConcurrency absents) ; le choix mémorisé reste prioritaire.
- Sécurité : CSP `script-src` par hashes SHA-256 des scripts inline (plus d'`'unsafe-inline'` pour les scripts ; recalculer si un script inline change — fichiers CRLF, le navigateur hache le contenu normalisé en LF) ; `X-Content-Type-Options: nosniff` sur toutes les réponses JSON des Functions ; la racine `api/` et `assets/js/api-loader.js` (legacy, jamais exécutés par Pages) sont exclus de la publication (`.assetsignore` + staging du workflow).
- Données : instantané de repli `data.js` resynchronisé sur la vitrine réelle du 16/12/2026 (4 projets visibles, termux-data-widget inclus) ; `profile.js` réduit aux champs lus ; libellés de compétences complétés (Termux, KWGT, Linux…) — plus de colonne « Autres outils » en slugs bruts pour ces tags.
- Dégradation : sans JavaScript, les sections dynamiques vides sont masquées (`<noscript>`) et les textes statiques sont honnêtes ; ARIA des onglets comptes corrigée (panneau = liste + aperçu).
- Wrapped : la phrase « dont N commits » (N > contributions) devient « N commits …, comptés séparément » (générateur + page).
- Three.js : les deux fichiers vendor restent nécessaires (WebGLRenderer n'est pas dans `three.core.js` en r187) — import direct du cœur essayé puis retiré après test réel (canvas mort).
- Restants assumés : suppression des endpoints legacy `functions/api/*` (accord requis), `userVerification: required` (test passkey utilisateur), preuves « IA locale » dans Compétences et description FR de termux-data-widget (contenu dashboard), localisation « France Paris » (dashboard).
- Vérifications locales : `npm test` 87/87 ; `check-site` 59/60 sur Wrangler local (le 60e contrôle — titres du repli — revérifié séparément : 4 cartes exactes) ; audit navigateur mocké 18/18 ; CSP vérifiée sous Wrangler (thème/404/Wrapped exécutés, 0 violation).

## Voix éditoriale + Wrapped auto (16/12/2026)
- Site et README : textes raccourcis et passés à la première personne, depuis le profil personnel déjà fourni ; aucune expérience nouvelle inventée. Le slogan D1 est conservé comme texte éditorial de l'utilisateur.
- Wrapped : titres de « badges » calculés retirés ; le récit emploie des intitulés directs (« Mon année sur GitHub », « Quelques repères », « Langages des dépôts publics ») et garde les chiffres/source distincts (contributions calendrier vs commits).
- `update-profile.yml` : push sans filtre de chemins sur `main` + cron quotidien + `workflow_dispatch`. Un push humain lance le recalcul ; les sorties bot utilisent `GITHUB_TOKEN`, pas de boucle.
- Cinq webhooks historiques + le webhook `termux-data-widget` actifs. Le Worker a `GITHUB_WEBHOOK_SECRET_TERMUX`, mais un push signé de test retourne `503 dispatch-token-missing`. Il reste à poser un fine-grained PAT limité à `begy02300` (Actions read/write) comme `GH_DISPATCH_TOKEN` via Wrangler pour activer le dispatch. Activation documentée plus haut.
- Vérifié localement : tests 90/90, `check-site` 62/62, Wrapped 6 slides navigables sans erreur.

## Mission wordmark BEGY + planches animées (16/12/2026)
- Héros : le grand `BEGY02300` en contour est remplacé par un wordmark SVG animé (extrusion 8 calques, contour tracé, `02300` cyan, orbites, halo). `#alias` reste dans le h1 en `visually-hidden` pour garder le nom accessible et la mise à jour depuis `profile.js`.
- Galerie : la Planche 03 (titrage) est retirée et `assets/lab/planche-typo.svg` supprimé. Les planches 01/02 sont inlinées dans la page (fetch + cache) parce qu'une `<img>` SVG fige les animations CSS sous Chrome ; leurs classes/IDs sont préfixés (`pv-`, `pt-`) et leurs animations se coupent en `prefers-reduced-motion` comme en mode léger.
- Cartes d'atelier : parallaxe au défilement (`--par`, rAF, coupée en mode léger/mouvement réduit).
- Vérifications : `npm test` 87/87, `check-site` 62/62 (serveur statique + mock API), tests navigateur ciblés 16/16 et 8/8, 0 erreur console, 0 débordement 360/390/1440.

## Dashboard : 3D administrable et sauvegarde complète (19/12/2026)

- Contenu éditable en D1/KV, lu par le site via `/api/public/*` ; dashboard protégé par passkey, sessions et CSRF (inchangés).
- Migration `0005_experiments_extended.sql` (11 colonnes sur `experiments`) : à appliquer en distant **avant** tout déploiement du code, sinon les modules 3D répondent par une erreur de schéma :
  `npx wrangler d1 migrations apply begy-dashboard --remote` (idem sur la D1 isolée de preview).
- Expérimentations 3D administrables : ambiance (studio, nuit, néon, chaud, clair), couleurs de fond/accent/modèle, texture, texte de scène, points interactifs (liens `https://` ou relatifs validés), animations activées/vitesse/intensité, visibilité mobile, ordre et brouillon. Tout est validé côté serveur ; la visionneuse publique applique ces réglages.
- Sauvegarde/restauration : `GET /api/admin/backup` (JSON `begy-dashboard-backup` v1) et `POST /api/admin/backup/restore` (`{ backup, confirm: "RESTORE" }`, CSRF requis). Couvre toutes les tables de contenu et les réglages publics ; jamais les passkeys, sessions, codes de secours, journaux d'audit, jetons d'aperçu ni le handle WebAuthn.
  - Les binaires KV (images, modèles uploadés) ne sont pas dans le JSON : une restauration sur un autre stockage KV les ignore avec un avertissement (les octets existants ne sont jamais supprimés).
  - Les identifiants sont conservés pour que les références galerie/KV restent valides ; la validation précède l'écriture et un seul batch D1 est appliqué.
  - Interface : Paramètres → export téléchargé, import avec confirmation et résumé.
- Vérifications : `npm test` 113/113, E2E admin 63/63 (base neuve `.wrangler-e2e`), `check-site` 74/74.
- Rien n'est déployé : la migration distante et la mise en production attendent l'accord de l'utilisateur.

## Environnements séparés : production et preview

- Production : D1 `begy-dashboard`, KV `begy-gallery`, admin sur `begy02300-8dv.pages.dev`.
- Preview : D1 `begy-preview`, KV `begy-preview-gallery`, admin sur l'alias de branche (`refonte-phase1-admin.begy02300-8dv.pages.dev`). Les mêmes variables d'environnement (`ADMIN_PATH`, `SETUP_TOKEN`) y sont configurées séparément.
- Les passkeys sont liées à l'origine du site : une passkey s'enregistre une fois par environnement (production et preview), et chaque environnement garde ses propres données. Rien ne se mélange.
- Chaque écriture du dashboard invalide le cache public de l'endpoint concerné : une modification apparaît immédiatement sur le site du même environnement.
