// Thèmes saisonniers des championnats automobiles (WRC, WEC, F1, MotoGP,
// GT3, DTM). Chaque saison a une période dans l'année, un événement phare,
// une couleur d'accent et une ambiance décrite.
//
// Choix automatique : parmi les championnats dont la période couvre la date
// du jour, on garde celui dont l'événement phare est le plus proche dans
// l'année ; à égalité, l'ordre de cette liste tranche.
// L'admin peut forcer une saison (ou tout couper) : `resoudreSaison`.

export const SAISONS = [
  {
    id: "wrc",
    nom: "WRC",
    discipline: "Rallye",
    debut: [1, 1],
    fin: [11, 30],
    evenement: "Rallye Monte-Carlo",
    evenementJour: [1, 25],
    accent: "#10B981",
    ambiance: "Neige et gravier, phares additionnels, accents rouge et blanc",
  },
  {
    id: "wec",
    nom: "WEC",
    discipline: "Endurance",
    debut: [2, 15],
    fin: [11, 30],
    evenement: "24 Heures du Mans",
    evenementJour: [6, 14],
    accent: "#00D4FF",
    ambiance: "Ambiance nuit et néon, phares LED endurance, piste du Mans",
  },
  {
    id: "f1",
    nom: "F1",
    discipline: "Formule 1",
    debut: [3, 1],
    fin: [12, 31],
    evenement: "GP de Monaco",
    evenementJour: [5, 25],
    accent: "#e10600",
    ambiance: "Vibreurs rouge et blanc, feux de départ, wireframe F1",
  },
  {
    id: "motogp",
    nom: "MotoGP",
    discipline: "MotoGP",
    debut: [3, 1],
    fin: [11, 30],
    evenement: "GP de France · Le Mans",
    evenementJour: [5, 15],
    accent: "#D6FF00",
    ambiance: "Accents du numéro 46, vibreurs, inclinaison, carbone",
  },
  {
    id: "gt3",
    nom: "GT3",
    discipline: "GT World Challenge",
    debut: [4, 1],
    fin: [10, 31],
    evenement: "24 Heures de Spa",
    evenementJour: [6, 30],
    accent: "#FFAA00",
    ambiance: "Nuit endurance GT, phares jaunes, wireframe Audi R8",
  },
  {
    id: "dtm",
    nom: "DTM",
    discipline: "DTM",
    debut: [4, 1],
    fin: [10, 31],
    evenement: "Finale de Hockenheim",
    evenementJour: [10, 15],
    accent: "#A855F7",
    ambiance: "Silhouette tourisme allemande, drapeau à damier",
  },
];

const JOURS_AVANT_MOIS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

// Rang du jour dans l'année (1er janvier = 1). Année de référence non
// bissextile : le 29 février tombe sur le même rang que le 1er mars.
function rangJour([mois, jour]) {
  return JOURS_AVANT_MOIS[mois - 1] + jour;
}

// Jour dans l'année à l'heure de Paris (le serveur peut être en UTC).
export function jourDeLAnnee(date = new Date()) {
  let mois = date.getMonth() + 1;
  let jour = date.getDate();
  try {
    const parties = new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris", month: "numeric", day: "numeric",
    }).formatToParts(date);
    const valeur = (type) => Number(parties.find((partie) => partie.type === type)?.value);
    if (valeur("month")) {
      mois = valeur("month");
      jour = valeur("day");
    }
  } catch {
    // Environnement sans Intl complet : date locale du serveur.
  }
  return rangJour([mois, jour]);
}

function distanceDansLAnnee(a, b) {
  // Écart simple dans l'année : un événement de janvier est loin en novembre,
  // même si l'année suivante recommence (pas de distance circulaire).
  return Math.abs(a - b);
}

function dansPeriode(rang, debut, fin) {
  return rang >= rangJour(debut) && rang <= rangJour(fin);
}

const jourMois = (valeur) => {
  const match = /^(\d{2})-(\d{2})$/.exec(String(valeur || "").trim());
  if (!match) return null;
  const mois = Number(match[1]);
  const jour = Number(match[2]);
  if (mois < 1 || mois > 12 || jour < 1 || jour > 31) return null;
  return [mois, jour];
};

/* Périodes personnalisées des saisons, stockées en JSON :
   {"wrc":{"debut":"01-01","fin":"11-30"}}. Format MM-JJ, valeurs invalides
   ignorées. Absentes = périodes d'origine. */
export function lirePeriodesSaisons(valeur) {
  let objet = valeur;
  if (typeof valeur === "string") {
    try { objet = JSON.parse(valeur); } catch { return {}; }
  }
  if (!objet || typeof objet !== "object" || Array.isArray(objet)) return {};
  const periodes = {};
  for (const saison of SAISONS) {
    const entree = objet[saison.id];
    if (!entree || typeof entree !== "object") continue;
    const debut = jourMois(entree.debut);
    const fin = jourMois(entree.fin);
    if (debut && fin) periodes[saison.id] = { debut, fin };
  }
  return periodes;
}

/* Période effective d'une saison : personnalisée si réglée, sinon d'origine. */
export function periodeSaison(saison, periodes = {}) {
  const perso = periodes[saison.id];
  return perso ? [perso.debut, perso.fin] : [saison.debut, saison.fin];
}

/* Saison dont la période couvre la date, la plus proche de son événement
   phare en cas de chevauchement ; null hors de toutes les périodes. */
export function saisonPourDate(date = new Date(), periodes = {}) {
  const rang = jourDeLAnnee(date);
  let meilleure = null;
  let meilleureDistance = Infinity;
  for (const saison of SAISONS) {
    const [debut, fin] = periodeSaison(saison, periodes);
    if (!dansPeriode(rang, debut, fin)) continue;
    const distance = distanceDansLAnnee(rang, rangJour(saison.evenementJour));
    if (distance < meilleureDistance) {
      meilleure = saison;
      meilleureDistance = distance;
    }
  }
  return meilleure;
}

/* Saison effective : "" ou "auto" = selon la date, "aucune" = aucune,
   un identifiant connu = forcée, une valeur inconnue retombe sur l'auto. */
export function resoudreSaison(forcee = "", date = new Date(), periodes = {}) {
  const cle = String(forcee || "").trim().toLowerCase();
  if (cle === "aucune" || cle === "none") return null;
  const choisie = SAISONS.find((saison) => saison.id === cle);
  return choisie || saisonPourDate(date, periodes);
}

export function estSaisonConnue(valeur) {
  const cle = String(valeur || "").trim().toLowerCase();
  return cle === "auto" || cle === "aucune" || SAISONS.some((saison) => saison.id === cle);
}

// Couleurs personnalisées : une seule clé de réglage (JSON) du type
// {"f1":"#ff0000"}. Une saison absente garde sa couleur d'origine.
export const CLE_COULEURS_SAISONS = "saison_couleurs";

/* Lit et filtre les couleurs personnalisées : identifiants connus et
   couleurs #rrggbb uniquement ; le reste est ignoré. */
export function lireCouleursSaisons(valeur) {
  let objet = valeur;
  if (typeof valeur === "string") {
    try { objet = JSON.parse(valeur); } catch { return {}; }
  }
  if (!objet || typeof objet !== "object" || Array.isArray(objet)) return {};
  const couleurs = {};
  for (const saison of SAISONS) {
    const couleur = String(objet[saison.id] || "").trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(couleur)) couleurs[saison.id] = couleur;
  }
  return couleurs;
}

/* Couleur d'une saison : personnalisée si réglée, sinon celle d'origine. */
export function accentSaison(saison, couleurs = {}) {
  return couleurs[saison.id] || saison.accent;
}
