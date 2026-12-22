/* ==========================================================================
   Calendrier motorsport - Auguste (BEGY02300)
   Fonctions pures partagées : le script GitHub qui génère le JSON
   (scripts/update-motorsport.mjs) et le site qui l'affiche.
   Couleurs officielles imposées par catégorie.
   ========================================================================== */

export const COULEURS = {
  WEC: "#00D4FF",
  F1: "#E10600",
  MotoGP: "#D6FF00",
  GT3: "#FFAA00",
  DTM: "#A855F7",
  WRC: "#10B981",
};

// Noms rencontrés dans les API, flux ICS et fichiers manuels.
const ALIAS = {
  f1: "F1", formula1: "F1", formule1: "F1",
  motogp: "MotoGP", moto2: null, moto3: null,
  wec: "WEC", endurance: "WEC",
  wrc: "WRC", rallye: "WRC", rally: "WRC",
  gt3: "GT3", gt: "GT3", gtworldchallenge: "GT3", gtworldchallengeeurope: "GT3", intercontinentalgt: "GT3",
  dtm: "DTM", deutscherenntourenwagen: "DTM",
};

export function normaliserChampionnat(nom) {
  const cle = String(nom || "").trim().toLowerCase().replace(/[\s_.-]+/g, "");
  if (!cle) return null;
  if (ALIAS[cle] === null) return null;
  if (ALIAS[cle]) return ALIAS[cle];
  return Object.keys(COULEURS).find((categorie) => categorie.toLowerCase() === cle) || null;
}

const dateIso = (valeur) => (/^\d{4}-\d{2}-\d{2}$/.test(String(valeur || "")) ? String(valeur) : null);

/* Un événement au format unifié du JSON, ou null s'il est inexploitable.
   La couleur est toujours celle de la catégorie, jamais fournie par la source. */
export function normaliserEvenement(brut) {
  const championship = normaliserChampionnat(brut?.championship);
  if (!championship) return null;
  const start = dateIso(brut.start);
  if (!start) return null;
  const endBrute = dateIso(brut.end);
  const end = endBrute && endBrute >= start ? endBrute : start;
  return {
    championship,
    event: String(brut.event || "").trim(),
    circuit: String(brut.circuit || "").trim(),
    country: String(brut.country || "").trim(),
    start,
    end,
    color: COULEURS[championship],
  };
}

/* Fusionne plusieurs sources (API, ICS, manuel) : doublons écartés (première
   source gagnante, le manuel arrive en dernier), tri chronologique. */
export function fusionner(listes) {
  const parCle = new Map();
  for (const liste of listes || []) {
    for (const brut of liste || []) {
      const evenement = normaliserEvenement(brut);
      if (!evenement) continue;
      const cle = evenement.championship + "|" + evenement.start + "|" + evenement.event.toLowerCase();
      if (!parCle.has(cle)) parCle.set(cle, evenement);
    }
  }
  return [...parCle.values()].sort(
    (a, b) => a.start.localeCompare(b.start) || a.championship.localeCompare(b.championship)
  );
}

/* Événement en cours à la date donnée, sinon le prochain ; null si le
   calendrier est vide ou entièrement passé. */
export function choisirEvenement(evenements, aujourdhui = new Date().toISOString().slice(0, 10)) {
  const liste = (Array.isArray(evenements) ? evenements : []).filter(
    (e) => e && /^\d{4}-\d{2}-\d{2}$/.test(String(e.start || ""))
  );
  const enCours = liste.find((e) => e.start <= aujourdhui && aujourdhui <= (e.end || e.start));
  if (enCours) return enCours;
  return liste
    .filter((e) => e.start > aujourdhui)
    .sort((a, b) => a.start.localeCompare(b.start))[0] || null;
}

// Nombre de jours avant le début où un événement commence à s'afficher.
export const FENETRE_AVANT_JOURS = 7;

function decaler(iso, jours) {
  const date = new Date(iso + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + jours);
  return date.toISOString().slice(0, 10);
}

const evenementsValides = (evenements) => (Array.isArray(evenements) ? evenements : []).filter(
  (e) => e && /^\d{4}-\d{2}-\d{2}$/.test(String(e.start || ""))
);

/* Prochain événement de chaque sport (catégorie) : celui en cours s'il y en a
   un, sinon le plus proche à venir. Les événements terminés sont ignorés. */
export function prochainsParChampionnat(evenements, aujourdhui = new Date().toISOString().slice(0, 10)) {
  const prochains = {};
  for (const evenement of evenementsValides(evenements)) {
    if ((evenement.end || evenement.start) < aujourdhui) continue;
    const actuel = prochains[evenement.championship];
    if (!actuel || evenement.start < actuel.start) prochains[evenement.championship] = evenement;
  }
  return prochains;
}

/* Événements à afficher : en cours, ou qui commencent dans les `jours`
   prochains jours (7 par défaut), triés par date de début. Un GP lointain
   (ex. Monaco en juin 2027) reste masqué. */
export function evenementsVisibles(evenements, aujourdhui = new Date().toISOString().slice(0, 10), jours = FENETRE_AVANT_JOURS) {
  const limite = decaler(aujourdhui, jours);
  return evenementsValides(evenements)
    .filter((e) => (e.start <= aujourdhui ? aujourdhui <= (e.end || e.start) : e.start <= limite))
    .sort((a, b) => a.start.localeCompare(b.start) || a.championship.localeCompare(b.championship));
}

/* Date d'un champ ICS (DATE ou DATE-TIME) au format AAAA-MM-JJ. */
function dateIcs(valeur) {
  const match = /^(\d{4})(\d{2})(\d{2})/.exec(String(valeur || ""));
  return match ? match[1] + "-" + match[2] + "-" + match[3] : null;
}

function veille(iso) {
  const date = new Date(iso + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/* Parse un flux ICS (lignes repliées, DTSTART/DTEND/DATE, SUMMARY, LOCATION)
   en événements de la catégorie donnée. Les DTEND de type DATE sont exclusifs
   (lendemain du dernier jour) : on retire un jour. */
export function analyserIcs(texte, championship) {
  const lignes = String(texte || "").replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const nettoyer = (valeur) => String(valeur || "").replace(/\\n/gi, " ").replace(/\\([;,])/g, "$1").trim();
  const evenements = [];
  let courant = null;
  for (const ligne of lignes) {
    if (ligne === "BEGIN:VEVENT") { courant = {}; continue; }
    if (ligne === "END:VEVENT") {
      if (courant && courant.start) {
        const lieu = nettoyer(courant.location).split(",").map((partie) => partie.trim()).filter(Boolean);
        evenements.push({
          championship,
          event: nettoyer(courant.summary),
          circuit: lieu[0] || "",
          country: lieu.length > 1 ? lieu[lieu.length - 1] : "",
          start: courant.start,
          end: courant.end && courant.end > courant.start ? (courant.endDateSeule ? veille(courant.end) : courant.end) : courant.start,
        });
      }
      courant = null;
      continue;
    }
    if (!courant) continue;
    const match = /^([A-Z-]+)(?:;[^:]*)?:(.*)$/.exec(ligne);
    if (!match) continue;
    const [, cle, valeur] = match;
    if (cle === "SUMMARY") courant.summary = valeur.trim();
    else if (cle === "LOCATION") courant.location = valeur.trim();
    else if (cle === "DTSTART") courant.start = dateIcs(valeur);
    else if (cle === "DTEND") {
      courant.end = dateIcs(valeur);
      courant.endDateSeule = !/T/.test(valeur);
    }
  }
  return evenements;
}
