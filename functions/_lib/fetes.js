// Fêtes et événements spéciaux : Noël, Halloween, anniversaire (extensible).
// Ils passent avant les thèmes de saison motorsport. L'admin choisit entre
// auto, une fête forcée, aucune, avec une plage de dates/heures facultative
// et le jour de l'anniversaire. Tout est comparé à l'heure de Paris.

export const FETES = [
  {
    id: "noel",
    nom: "Noël",
    emoji: "🎄",
    accent: "#e63946",
    accent2: "#2a9d8f",
    periode: [[12, 1], [12, 31]],
    message: "Joyeux Noël !",
  },
  {
    id: "halloween",
    nom: "Halloween",
    emoji: "🎃",
    accent: "#ff8a00",
    accent2: "#8b5cf6",
    periode: [[10, 25], [10, 31]],
    message: "Joyeux Halloween !",
  },
  {
    id: "anniversaire",
    nom: "Anniversaire",
    emoji: "🎂",
    accent: "#f472b6",
    accent2: "#fbbf24",
    periode: null, // le jour est réglé dans l'admin (anniversaire)
    message: "Joyeux anniversaire !",
  },
];

export const CLES_FETES = {
  mode: "fete_mode",
  debut: "fete_debut",
  fin: "fete_fin",
  anniversaire: "fete_anniversaire",
};

// Jour d'anniversaire par défaut (mois-jour) : l'admin peut le changer.
export const ANNIVERSAIRE_DEFAUT = "06-03";

/* Jour d'anniversaire en [mois, jour] : date complète stockée
   (AAAA-MM-JJ), valeur courte (MM-JJ) ou défaut. */
export function jourAnniversaire(valeur = "") {
  const complet = String(valeur || "").match(/^\d{4}-(\d{2})-(\d{2})$/);
  if (complet) return [Number(complet[1]), Number(complet[2])];
  const court = String(valeur || ANNIVERSAIRE_DEFAUT).match(/^(\d{2})-(\d{2})$/);
  return court ? [Number(court[1]), Number(court[2])] : null;
}

function deuxChiffres(valeur) {
  return String(valeur).padStart(2, "0");
}

/* Date et heure du moment en heure de Paris, comparables en texte :
   "AAAA-MM-JJTHH:MM". */
export function maintenantParis(date = new Date()) {
  const parties = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const valeur = (type) => parties.find((partie) => partie.type === type)?.value || "00";
  return `${valeur("year")}-${valeur("month")}-${valeur("day")}T${valeur("hour")}:${valeur("minute")}`;
}

/* Normalise une borne saisie ("AAAA-MM-JJ" ou "AAAA-MM-JJTHH:MM") :
   début = 00:00, fin = 23:59 si l'heure manque. */
export function borneMinute(valeur, defaut = "") {
  const texte = String(valeur || "").trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(texte)) return texte;
  if (/^\d{4}-\d{2}-\d{2}$/.test(texte)) return texte + (defaut === "fin" ? "T23:59" : "T00:00");
  return "";
}

export function estFeteConnue(valeur) {
  const cle = String(valeur || "").trim().toLowerCase();
  return cle === "auto" || cle === "aucune" || FETES.some((fete) => fete.id === cle);
}

const jourMois = (valeur) => {
  const match = /^(\d{2})-(\d{2})$/.exec(String(valeur || "").trim());
  if (!match) return null;
  const mois = Number(match[1]);
  const jour = Number(match[2]);
  if (mois < 1 || mois > 12 || jour < 1 || jour > 31) return null;
  return [mois, jour];
};

/* Périodes personnalisées des fêtes (Noël, Halloween) en JSON :
   {"noel":{"debut":"12-01","fin":"12-31"}}. L'anniversaire a son propre
   réglage. Valeurs invalides ignorées, absentes = périodes d'origine. */
export function lirePeriodesFetes(valeur) {
  let objet = valeur;
  if (typeof valeur === "string") {
    try { objet = JSON.parse(valeur); } catch { return {}; }
  }
  if (!objet || typeof objet !== "object" || Array.isArray(objet)) return {};
  const periodes = {};
  for (const fete of FETES) {
    if (!fete.periode) continue;
    const entree = objet[fete.id];
    if (!entree || typeof entree !== "object") continue;
    const debut = jourMois(entree.debut);
    const fin = jourMois(entree.fin);
    if (debut && fin) periodes[fete.id] = { debut, fin };
  }
  return periodes;
}

/* Période effective d'une fête : personnalisée si réglée, sinon d'origine. */
export function periodeFete(fete, periodes = {}) {
  const perso = periodes[fete.id];
  return perso ? [perso.debut, perso.fin] : fete.periode;
}

/* Fête active : une fête forcée (limitée à la plage si elle est réglée), ou
   la fête automatique du jour (période propre, jour d'anniversaire). */
export function resoudreFete(reglages = {}, date = new Date()) {
  const maintenant = maintenantParis(date);
  const jour = [Number(maintenant.slice(5, 7)), Number(maintenant.slice(8, 10))];
  const mode = String(reglages.mode || "auto").trim().toLowerCase();
  if (mode === "aucune") return null;
  const periodes = lirePeriodesFetes(reglages.periodes);
  const debut = borneMinute(reglages.debut);
  const fin = borneMinute(reglages.fin, "fin");
  const dansPlage = (!debut || maintenant >= debut) && (!fin || maintenant <= fin);
  const forcee = FETES.find((fete) => fete.id === mode);
  if (forcee) return dansPlage ? { fete: forcee, auto: false } : null;
  // Auto : une plage explicite restreint la détection automatique.
  if ((debut || fin) && !dansPlage) return null;
  for (const fete of FETES) {
    if (fete.id === "anniversaire") {
      const anniversaire = jourAnniversaire(reglages.anniversaire);
      if (anniversaire && anniversaire[0] === jour[0] && anniversaire[1] === jour[1]) {
        return { fete, auto: true };
      }
      continue;
    }
    const periode = periodeFete(fete, periodes);
    if (dansPeriodeAuto(jour, periode)) return { fete, auto: true };
  }
  return null;
}

function dansPeriodeAuto(jour, periode) {
  if (!periode) return false;
  const [debut, fin] = periode;
  // Période à cheval sur le nouvel an (ex. 25/10 - 01/11) : comparaison en texte.
  const jourTexte = deuxChiffres(jour[0]) + "-" + deuxChiffres(jour[1]);
  const debutTexte = deuxChiffres(debut[0]) + "-" + deuxChiffres(debut[1]);
  const finTexte = deuxChiffres(fin[0]) + "-" + deuxChiffres(fin[1]);
  if (debutTexte <= finTexte) return jourTexte >= debutTexte && jourTexte <= finTexte;
  return jourTexte >= debutTexte || jourTexte <= finTexte;
}

/* Jour fort d'une fête : sa couleur passe alors devant celle du sport.
   Noël : 24-25 décembre ; Halloween : 31 octobre ; anniversaire : le jour
   réglé (3 juin par défaut). Une plage personnalisée dans l'admin compte
   entièrement comme jour fort. */
export function estJourFort(fete, date = new Date(), reglages = {}) {
  if (!fete) return false;
  const maintenant = maintenantParis(date);
  const jour = maintenant.slice(5, 10);
  const debut = borneMinute(reglages.debut);
  const fin = borneMinute(reglages.fin, "fin");
  if ((debut || fin) && (!debut || maintenant >= debut) && (!fin || maintenant <= fin)) return true;
  if (fete.id === "noel") return jour === "12-24" || jour === "12-25";
  if (fete.id === "halloween") return jour === "10-31";
  if (fete.id === "anniversaire") {
    const anniversaire = jourAnniversaire(reglages.anniversaire);
    return Boolean(anniversaire) && Number(jour.slice(0, 2)) === anniversaire[0] && Number(jour.slice(3, 5)) === anniversaire[1];
  }
  return false;
}
