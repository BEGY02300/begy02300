// Sauvegarde / restauration complète du contenu éditable (D1).
// Les binaires uploadés (images de la galerie, modèles 3D) restent dans KV :
// le JSON ne contient que les métadonnées et les références. Aucune table
// d'authentification, session, audit ni aucun secret n'entre dans la sauvegarde.
import { IMAGE_SOURCES, isClassSlug } from "./accounts.js";
import { MAX_EXPERIMENTS, experimentAdminView, validateExperiment } from "./experiments.js";
import { MAX_GALLERY_IMAGES } from "./gallery.js";
import { readPresenceSettings, DEFAULT_DISCORD_ID } from "./presence.js";
import { parseLinks, parseTags, validateProject } from "./showcase.js";
import { isSkillCategoryId, slugifySkillCategory, validateSkill, validateSkillCategory } from "./skills.js";
import { SAISONS, estSaisonConnue, lireCouleursSaisons } from "./saisons.js";
import { borneMinute, estFeteConnue } from "./fetes.js";
import { randomToken } from "./util.js";

export const BACKUP_FORMAT = "begy-dashboard-backup";
export const BACKUP_VERSION = 1;
export const BACKUP_CONFIRM = "RESTORE";

// Liste blanche : seules ces clés de `settings` (contenu public) sont exportées
// et restaurées. Les jetons d'aperçu et le handle WebAuthn restent intacts.
export const BACKUP_SETTING_KEYS = [
  "profile_name",
  "profile_slogan",
  "profile_location",
  "appearance_accent",
  "appearance_theme",
  "appearance_saison",
  "og_saison",
  "saison_couleurs",
  "fete_mode",
  "fete_debut",
  "fete_fin",
  "fete_anniversaire",
  "status_text",
  "presence_enabled",
  "presence_show_game",
  "presence_show_spotify",
  "presence_discord_id",
  "presence_hidden_games",
  "presence_manual_text",
  "presence_manual_until",
];

export const BACKUP_LIMITS = {
  classes: 100,
  accounts: 500,
  projects: 200,
  projectOverrides: 200,
  skillCategories: 100,
  skills: 300,
  experiments: MAX_EXPERIMENTS,
  gallery: MAX_GALLERY_IMAGES,
};

const ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const GALLERY_STORAGE_KEY_RE = /^[a-f0-9]{64}$/;
const REPO_NAME_RE = /^[A-Za-z0-9_.-]{1,100}$/;
const GALLERY_REF_RE = /^\/api\/gallery\/([A-Za-z0-9_-]{8,64})$/;
const FORBIDDEN_KEY_RE = /pass(word)?|passwd|secret|recovery|totp|otp|code/i;
const VISIBILITIES = ["public", "private"];

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasForbiddenKey(value) {
  return isPlainObject(value) && Object.keys(value).some((key) => FORBIDDEN_KEY_RE.test(key));
}

function parseStoredJson(text, fallback) {
  if (text && typeof text === "object") return text;
  try {
    const parsed = JSON.parse(text || "");
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch {
    return fallback;
  }
}

// Construit le document de sauvegarde à partir des lignes brutes de la base.
export function assembleBackupDocument(data = {}, { exportedAt = new Date().toISOString() } = {}) {
  const settingsMap = data.settingsMap || {};
  const imagesByProject = new Map();
  for (const row of data.projectImages || []) {
    if (!row || !row.project_id || !row.image_id) continue;
    if (!imagesByProject.has(row.project_id)) imagesByProject.set(row.project_id, []);
    imagesByProject.get(row.project_id).push(row.image_id);
  }
  const galleryIds = new Set((data.gallery || []).map((row) => row.id).filter(Boolean));
  const galleryRefId = (value) => {
    const match = typeof value === "string" ? /^\/api\/gallery\/([A-Za-z0-9_-]{8,64})$/.exec(value.trim()) : null;
    return match ? match[1] : null;
  };
  const keepGalleryRef = (value) => {
    const id = galleryRefId(value);
    return id && galleryIds.has(id) ? value : null;
  };

  const accentRaw = String(settingsMap.appearance_accent || "#22d3ee").trim().toLowerCase();
  const presenceRaw = readPresenceSettings(settingsMap);
  const manualUntilDate = presenceRaw.manualUntil ? new Date(presenceRaw.manualUntil) : null;
  const presence = {
    enabled: presenceRaw.enabled,
    showGame: presenceRaw.showGame,
    showSpotify: presenceRaw.showSpotify,
    discordId: /^\d{17,20}$/.test(presenceRaw.discordId) ? presenceRaw.discordId : DEFAULT_DISCORD_ID,
    hiddenGames: presenceRaw.hiddenGames.map((entry) => entry.slice(0, 60)).filter(Boolean).slice(0, 50),
    manualText: presenceRaw.manualText.slice(0, 80),
    manualUntil: manualUntilDate && !Number.isNaN(manualUntilDate.getTime()) ? manualUntilDate.toISOString() : "",
  };

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt,
    notes:
      "Sauvegarde du contenu éditable (D1). Les images de la galerie et les modèles 3D uploadés dans KV ne sont pas inclus ; seules leurs métadonnées et références le sont.",
    classes: (data.classes || []).map((row) => ({
      slug: row.slug,
      name: String(row.name || "").trim().replace(/\s+/g, " ").slice(0, 60),
    })),
    accounts: (data.accounts || []).map((row) => {
      const imageSource = IMAGE_SOURCES.includes(row.image_source) ? row.image_source : "mono";
      const imageId = imageSource === "gallery" && galleryIds.has(row.image_id) ? row.image_id : null;
      return {
        id: row.id,
        platform: row.platform,
        username: row.username,
        url: row.url,
        category: row.category,
        visibility: row.visibility === "private" ? "private" : "public",
        notes: row.notes ?? null,
        hue: row.hue ?? null,
        imageSource: imageId ? imageSource : "mono",
        imageId,
        imageFocusX: Number.isInteger(row.image_focus_x) ? row.image_focus_x : 50,
        imageFocusY: Number.isInteger(row.image_focus_y) ? row.image_focus_y : 50,
      };
    }),
    projects: (data.projects || []).map((row) => ({
      id: row.id,
      sourceRepo: row.source_repo || null,
      title: row.title || "",
      summary: row.summary || "",
      description: row.description ?? null,
      type: row.type || "autre",
      tags: parseTags(row.tags),
      status: row.status || "en-cours",
      coverImageId:
        row.cover_image_id === "auto:github"
          ? "auto:github"
          : galleryIds.has(row.cover_image_id) ? row.cover_image_id : null,
      imageIds: (imagesByProject.get(row.id) || []).filter((id) => galleryIds.has(id)),
      links: parseLinks(parseStoredJson(row.links, {})),
      pinned: Boolean(row.pinned),
      visible: row.visible === undefined || row.visible === null ? true : Boolean(row.visible),
    })),
    projectOverrides: (data.projectOverrides || []).map((row) => ({
      repoName: row.repo_name,
      pinned: Boolean(row.pinned),
      hidden: Boolean(row.hidden),
      sortOrder: row.sort_order === null || row.sort_order === undefined ? null : Number(row.sort_order),
    })),
    skillCategories: (data.skillCategories || []).map((row) => ({ id: row.id, name: row.name })),
    skills: (data.skills || []).map((row) => ({
      id: row.id,
      categoryId: row.category_id,
      label: row.label,
      detail: row.detail || "",
      visible: Boolean(row.visible),
    })),
    experiments: (data.experiments || []).map((row) => {
      const view = experimentAdminView(row);
      // Une seule source de modèle est valide : l'upload KV prime sur le fichier local.
      const fileUrl = view.modelKey ? null : view.fileUrl;
      return {
        id: view.id,
        title: view.title,
        summary: view.summary,
        tags: view.tags,
        fileUrl,
        modelKey: view.modelKey,
        modelFormat: view.modelKey ? view.modelFormat : null,
        posterUrl: keepGalleryRef(view.posterUrl),
        author: view.author,
        license: view.license,
        visible: view.visible,
        animationEnabled: view.animationEnabled,
        animationSpeed: view.animationSpeed,
        animationIntensity: view.animationIntensity,
        interactivePoints: view.interactivePoints,
        mobileVisible: view.mobileVisible,
        sceneText: view.sceneText,
        ambience: view.ambience,
        backgroundColor: view.backgroundColor,
        accentColor: view.accentColor,
        modelColor: view.modelColor,
        textureUrl: keepGalleryRef(view.textureUrl) || "",
      };
    }),
    gallery: (data.gallery || []).map((row) => ({
      id: row.id,
      storageKey: row.storage_key,
      caption: row.caption ?? null,
      visibility: row.visibility === "private" ? "private" : "public",
      sizeBytes: Number(row.size_bytes) || 0,
    })),
    settings: {
      profile: {
        name: String(settingsMap.profile_name || "").trim().slice(0, 60),
        slogan: String(settingsMap.profile_slogan || "").trim().slice(0, 160),
        location: String(settingsMap.profile_location || "").trim().slice(0, 80),
      },
      appearance: {
        accent: /^#[0-9a-f]{6}$/i.test(accentRaw) ? accentRaw : "#22d3ee",
        theme: settingsMap.appearance_theme === "light" ? "light" : "dark",
        saison: estSaisonConnue(settingsMap.appearance_saison) ? String(settingsMap.appearance_saison).trim().toLowerCase() : "auto",
        ogSaison: estSaisonConnue(settingsMap.og_saison) ? String(settingsMap.og_saison).trim().toLowerCase() : "auto",
        saisonCouleurs: lireCouleursSaisons(settingsMap.saison_couleurs),
        fete: {
          mode: estFeteConnue(settingsMap.fete_mode) ? String(settingsMap.fete_mode).trim().toLowerCase() : "auto",
          debut: borneMinute(settingsMap.fete_debut),
          fin: borneMinute(settingsMap.fete_fin, "fin"),
          anniversaire: /^\d{4}-\d{2}-\d{2}$/.test(settingsMap.fete_anniversaire || "") ? settingsMap.fete_anniversaire : "",
        },
      },
      status: { text: String(settingsMap.status_text || "").trim().slice(0, 140) },
      presence,
    },
  };
}

function settingsFromMap(map = {}) {
  const s = map || {};
  const p = s.presence || {};
  return {
    profile: s.profile || {},
    appearance: s.appearance || {},
    status: s.status || {},
    presence: p,
  };
}

// Valide et normalise un document de sauvegarde complet. Tout refus (champ
// invalide, référence cassée, doublon, quota dépassé) annule la restauration.
export function normalizeBackupDocument(input, { validateAccount } = {}) {
  const errors = [];
  const fail = (message) => {
    if (errors.length < 60) errors.push(message);
    else if (errors.length === 60) errors.push("… trop d'erreurs, liste interrompue");
  };
  const pushErrors = (label, list) => {
    for (const message of list || []) fail(`${label} : ${message}`);
  };

  if (typeof validateAccount !== "function") return { errors: ["Validateur de comptes manquant"], value: null };
  if (!isPlainObject(input)) return { errors: ["Fichier de sauvegarde invalide (objet JSON attendu)"], value: null };
  if (input.format !== BACKUP_FORMAT) fail("Format inconnu : begy-dashboard-backup attendu");
  if (input.version !== BACKUP_VERSION) fail(`Version de sauvegarde non prise en charge (version ${BACKUP_VERSION} attendue)`);

  const readArray = (key) => {
    const raw = input[key];
    if (!Array.isArray(raw)) {
      fail(`${key} : tableau attendu`);
      return [];
    }
    if (raw.length > BACKUP_LIMITS[key]) {
      fail(`${key} : ${raw.length} entrées (maximum ${BACKUP_LIMITS[key]})`);
      return [];
    }
    return raw;
  };
  const checkRecord = (item, label) => {
    if (!isPlainObject(item)) {
      fail(`${label} : objet attendu`);
      return false;
    }
    if (hasForbiddenKey(item)) {
      fail(`${label} : champ interdit (mot de passe, code ou secret)`);
      return false;
    }
    return true;
  };
  const recordId = (raw, seen, label) => {
    if (raw === undefined || raw === null || raw === "") {
      const generated = randomToken(12);
      seen.add(generated);
      return generated;
    }
    if (typeof raw !== "string" || !ID_RE.test(raw)) {
      fail(`${label} : identifiant invalide`);
      return null;
    }
    if (seen.has(raw)) {
      fail(`${label} : identifiant en double (${raw})`);
      return null;
    }
    seen.add(raw);
    return raw;
  };

  const classesRaw = readArray("classes");
  const accountsRaw = readArray("accounts");
  const projectsRaw = readArray("projects");
  const overridesRaw = readArray("projectOverrides");
  const categoriesRaw = readArray("skillCategories");
  const skillsRaw = readArray("skills");
  const experimentsRaw = readArray("experiments");
  const galleryRaw = readArray("gallery");

  // --- Galerie (métadonnées ; les octets restent dans KV) ---
  const galleryIds = new Set();
  const galleryStorageKeys = new Set();
  const gallery = [];
  galleryRaw.forEach((item, index) => {
    const label = `gallery[${index}]`;
    if (!checkRecord(item, label)) return;
    const before = errors.length;
    const id = recordId(item.id, galleryIds, label);
    const storageKey = typeof item.storageKey === "string" ? item.storageKey.trim() : "";
    if (!GALLERY_STORAGE_KEY_RE.test(storageKey)) fail(`${label} : storageKey invalide (empreinte SHA-256 attendue)`);
    else if (galleryStorageKeys.has(storageKey)) fail(`${label} : storageKey en double`);
    if (!VISIBILITIES.includes(item.visibility)) fail(`${label} : visibility doit être public ou private`);
    let caption = null;
    if (item.caption !== undefined && item.caption !== null && item.caption !== "") {
      if (typeof item.caption !== "string") fail(`${label} : caption invalide`);
      else caption = item.caption.trim().slice(0, 200) || null;
    }
    let sizeBytes = 0;
    if (item.sizeBytes !== undefined && item.sizeBytes !== null) {
      if (!Number.isInteger(item.sizeBytes) || item.sizeBytes < 0 || item.sizeBytes > 100_000_000) {
        fail(`${label} : sizeBytes invalide`);
      } else sizeBytes = item.sizeBytes;
    }
    if (errors.length === before && id) {
      galleryStorageKeys.add(storageKey);
      gallery.push({ id, storageKey, caption, visibility: item.visibility, sizeBytes });
    }
  });

  // --- Classes de comptes ---
  const classSlugs = new Set();
  const classes = [];
  classesRaw.forEach((item, index) => {
    const label = `classes[${index}]`;
    if (!checkRecord(item, label)) return;
    const before = errors.length;
    if (!isClassSlug(item.slug)) fail(`${label} : slug de classe invalide`);
    else if (classSlugs.has(item.slug)) fail(`${label} : classe en double (${item.slug})`);
    const name = typeof item.name === "string" ? item.name.trim().replace(/\s+/g, " ") : "";
    if (!name || name.length > 60) fail(`${label} : nom de classe requis (1 à 60 caractères)`);
    if (errors.length === before) {
      classSlugs.add(item.slug);
      classes.push({ slug: item.slug, name });
    }
  });
  // La classe « autre » est protégée dans le dashboard (repli des comptes sans
  // classe) : on la rétablit si une sauvegarde ne la contient pas.
  if (!errors.length && !classSlugs.has("autre")) {
    classSlugs.add("autre");
    classes.push({ slug: "autre", name: "Autre" });
  }

  // --- Comptes ---
  const accountIds = new Set();
  const accounts = [];
  accountsRaw.forEach((item, index) => {
    const label = `accounts[${index}]`;
    if (!checkRecord(item, label)) return;
    const before = errors.length;
    const id = recordId(item.id, accountIds, label);
    const { clean, errors: errs } = validateAccount(item);
    pushErrors(label, errs);
    if (!errs.length) {
      if (!classSlugs.has(clean.category)) fail(`${label} : classe inconnue (${clean.category})`);
      if (clean.imageSource === "gallery" && !galleryIds.has(clean.imageId)) {
        fail(`${label} : image de galerie absente de la sauvegarde`);
      }
    }
    if (errors.length === before && id) {
      accounts.push({
        id,
        platform: clean.platform,
        username: clean.username,
        url: clean.url,
        category: clean.category,
        visibility: clean.visibility,
        notes: clean.notes ?? null,
        hue: clean.hue ?? null,
        imageSource: clean.imageSource || "mono",
        imageId: clean.imageId ?? null,
        imageFocusX: clean.imageFocusX ?? 50,
        imageFocusY: clean.imageFocusY ?? 50,
      });
    }
  });

  // --- Vitrine de projets ---
  const projectIds = new Set();
  const repoSeen = new Set();
  const projects = [];
  projectsRaw.forEach((item, index) => {
    const label = `projects[${index}]`;
    if (!checkRecord(item, label)) return;
    const before = errors.length;
    const id = recordId(item.id, projectIds, label);
    const { clean, errors: errs } = validateProject(item);
    pushErrors(label, errs);
    if (!errs.length) {
      if (clean.coverImageId && clean.coverImageId !== "auto:github" && !galleryIds.has(clean.coverImageId)) {
        fail(`${label} : image de couverture absente de la galerie sauvegardée`);
      }
      for (const imageId of clean.imageIds || []) {
        if (!galleryIds.has(imageId)) fail(`${label} : image de galerie absente de la sauvegarde (${imageId})`);
      }
      if (clean.sourceRepo) {
        const key = clean.sourceRepo.toLowerCase();
        if (repoSeen.has(key)) fail(`${label} : dépôt source en double (${clean.sourceRepo})`);
        else repoSeen.add(key);
      }
    }
    if (errors.length === before && id) {
      projects.push({
        id,
        title: clean.title,
        summary: clean.summary || "",
        description: clean.description ?? null,
        type: clean.type,
        tags: clean.tags || [],
        status: clean.status,
        coverImageId: clean.coverImageId ?? null,
        imageIds: clean.imageIds || [],
        links: clean.links || {},
        sourceRepo: clean.sourceRepo ?? null,
        pinned: clean.pinned ? 1 : 0,
        visible: clean.visible ? 1 : 0,
      });
    }
  });

  // --- Surcouches GitHub ---
  const overrideNames = new Set();
  const projectOverrides = [];
  overridesRaw.forEach((item, index) => {
    const label = `projectOverrides[${index}]`;
    if (!checkRecord(item, label)) return;
    const before = errors.length;
    const repoName = typeof item.repoName === "string" ? item.repoName.trim() : "";
    if (!REPO_NAME_RE.test(repoName)) fail(`${label} : repoName invalide`);
    else if (overrideNames.has(repoName.toLowerCase())) fail(`${label} : dépôt en double (${repoName})`);
    let sortOrder = null;
    if (item.sortOrder !== undefined && item.sortOrder !== null) {
      if (!Number.isInteger(item.sortOrder)) fail(`${label} : sortOrder doit être un entier ou null`);
      else sortOrder = item.sortOrder;
    }
    if (errors.length === before) {
      overrideNames.add(repoName.toLowerCase());
      projectOverrides.push({ repoName, pinned: item.pinned ? 1 : 0, hidden: item.hidden ? 1 : 0, sortOrder });
    }
  });

  // --- Compétences : catégories puis compétences ---
  const categoryIds = new Set();
  const skillCategories = [];
  categoriesRaw.forEach((item, index) => {
    const label = `skillCategories[${index}]`;
    if (!checkRecord(item, label)) return;
    const before = errors.length;
    let id = item.id;
    if (id === undefined || id === null || id === "") {
      const base = slugifySkillCategory(typeof item.name === "string" ? item.name : "");
      id = base;
      let suffix = 2;
      while (categoryIds.has(id)) id = `${base.slice(0, 44)}-${suffix++}`;
    } else if (!isSkillCategoryId(id)) {
      fail(`${label} : identifiant de catégorie invalide`);
      id = null;
    } else if (categoryIds.has(id)) {
      fail(`${label} : catégorie en double (${id})`);
      id = null;
    }
    const { name, error } = validateSkillCategory(item);
    if (error) fail(`${label} : ${error}`);
    if (errors.length === before && id) {
      categoryIds.add(id);
      skillCategories.push({ id, name });
    }
  });

  const skillIds = new Set();
  const skills = [];
  skillsRaw.forEach((item, index) => {
    const label = `skills[${index}]`;
    if (!checkRecord(item, label)) return;
    const before = errors.length;
    const id = recordId(item.id, skillIds, label);
    const { clean, errors: errs } = validateSkill(item);
    pushErrors(label, errs);
    if (!errs.length && !categoryIds.has(clean.categoryId)) {
      fail(`${label} : catégorie inconnue (${clean.categoryId})`);
    }
    if (errors.length === before && id) {
      skills.push({
        id,
        categoryId: clean.categoryId,
        label: clean.label,
        detail: clean.detail || "",
        visible: clean.visible ? 1 : 0,
      });
    }
  });

  // --- Expérimentations 3D ---
  const experimentIds = new Set();
  const experiments = [];
  experimentsRaw.forEach((item, index) => {
    const label = `experiments[${index}]`;
    if (!checkRecord(item, label)) return;
    const before = errors.length;
    const id = recordId(item.id, experimentIds, label);
    const { clean, errors: errs } = validateExperiment(item);
    pushErrors(label, errs);
    if (!errs.length) {
      for (const [field, value] of [["posterUrl", clean.posterUrl], ["textureUrl", clean.textureUrl]]) {
        if (!value) continue;
        const match = GALLERY_REF_RE.exec(value);
        if (match && !galleryIds.has(match[1])) {
          fail(`${label} : ${field} référence une image absente de la sauvegarde`);
        }
      }
    }
    if (errors.length === before && id) {
      experiments.push({
        id,
        title: clean.title,
        summary: clean.summary || "",
        tags: clean.tags || [],
        fileUrl: clean.fileUrl || null,
        modelKey: clean.modelKey || null,
        modelFormat: clean.modelKey ? clean.modelFormat || "glb" : null,
        posterUrl: clean.posterUrl || null,
        author: clean.author || "",
        license: clean.license || "",
        visible: clean.visible ? 1 : 0,
        animationEnabled: clean.animationEnabled ? 1 : 0,
        animationSpeed: clean.animationSpeed,
        animationIntensity: clean.animationIntensity,
        interactivePoints: clean.interactivePoints || [],
        mobileVisible: clean.mobileVisible ? 1 : 0,
        sceneText: clean.sceneText || "",
        ambience: clean.ambience,
        backgroundColor: clean.backgroundColor || "",
        accentColor: clean.accentColor,
        modelColor: clean.modelColor || "",
        textureUrl: clean.textureUrl || "",
      });
    }
  });

  // --- Réglages publics (profil, apparence, statut, présence) ---
  let settings = null;
  if (!isPlainObject(input.settings)) {
    fail("settings : objet attendu");
  } else {
    const before = errors.length;
    const raw = settingsFromMap(input.settings);
    const textField = (obj, key, max, label) => {
      if (!isPlainObject(obj) || typeof obj[key] !== "string") {
        fail(`${label}.${key} : texte attendu`);
        return "";
      }
      const value = obj[key].trim();
      if (value.length > max) {
        fail(`${label}.${key} : ${max} caractères max`);
        return "";
      }
      return value;
    };
    if (!isPlainObject(input.settings.profile)) fail("settings.profile : objet attendu");
    if (!isPlainObject(input.settings.appearance)) fail("settings.appearance : objet attendu");
    if (!isPlainObject(input.settings.status)) fail("settings.status : objet attendu");
    if (!isPlainObject(input.settings.presence)) fail("settings.presence : objet attendu");

    const profile = {
      name: textField(raw.profile, "name", 60, "settings.profile"),
      slogan: textField(raw.profile, "slogan", 160, "settings.profile"),
      location: textField(raw.profile, "location", 80, "settings.profile"),
    };

    const accent = typeof raw.appearance.accent === "string" ? raw.appearance.accent.trim().toLowerCase() : "";
    if (!/^#[0-9a-f]{6}$/.test(accent)) fail("settings.appearance.accent : couleur #rrggbb attendue");
    const theme = raw.appearance.theme;
    if (theme !== "dark" && theme !== "light") fail("settings.appearance.theme : dark ou light attendu");
    const saisonBrute = raw.appearance.saison === undefined ? "auto" : raw.appearance.saison;
    if (!estSaisonConnue(saisonBrute)) fail("settings.appearance.saison : auto, aucune ou une saison connue attendu");
    const ogSaisonBrute = raw.appearance.ogSaison === undefined ? "auto" : raw.appearance.ogSaison;
    if (!estSaisonConnue(ogSaisonBrute)) fail("settings.appearance.ogSaison : auto, aucune ou une saison connue attendu");
    const couleurs = raw.appearance.saisonCouleurs === undefined ? {} : raw.appearance.saisonCouleurs;
    if (!couleurs || typeof couleurs !== "object" || Array.isArray(couleurs)) fail("settings.appearance.saisonCouleurs : objet attendu");
    const saisonCouleurs = lireCouleursSaisons(couleurs);
    for (const [cle, valeur] of Object.entries(couleurs)) {
      if (!SAISONS.some((s) => s.id === cle)) fail("settings.appearance.saisonCouleurs : saison inconnue " + cle);
      if (!/^#[0-9a-f]{6}$/i.test(String(valeur || ""))) fail("settings.appearance.saisonCouleurs." + cle + " : couleur #rrggbb attendue");
    }
    const appearance = { accent, theme, saison: String(saisonBrute).trim().toLowerCase(), ogSaison: String(ogSaisonBrute).trim().toLowerCase(), saisonCouleurs };
    const feteBrute = raw.appearance.fete === undefined ? { mode: "auto", debut: "", fin: "", anniversaire: "" } : raw.appearance.fete;
    if (!isPlainObject(feteBrute)) fail("settings.appearance.fete : objet attendu");
    if (!estFeteConnue(feteBrute.mode)) fail("settings.appearance.fete.mode : auto, aucune ou une fête connue attendu");
    const feteDebut = borneMinute(feteBrute.debut);
    const feteFin = borneMinute(feteBrute.fin, "fin");
    if ((feteBrute.debut && !feteDebut) || (feteBrute.fin && !feteFin)) fail("settings.appearance.fete : plage AAAA-MM-JJ ou AAAA-MM-JJTHH:MM attendue");
    if (feteDebut && feteFin && feteFin < feteDebut) fail("settings.appearance.fete : fin avant début");
    const anniversaire = String(feteBrute.anniversaire || "").trim();
    if (anniversaire && !/^\d{4}-\d{2}-\d{2}$/.test(anniversaire)) fail("settings.appearance.fete.anniversaire : date AAAA-MM-JJ attendue");
    appearance.fete = { mode: String(feteBrute.mode || "auto").trim().toLowerCase(), debut: feteDebut, fin: feteFin, anniversaire };

    const status = { text: textField(raw.status, "text", 140, "settings.status") };

    const p = raw.presence;
    const presence = { enabled: true, showGame: true, showSpotify: false, discordId: "", hiddenGames: [], manualText: "", manualUntil: "" };
    if (isPlainObject(input.settings.presence)) {
      for (const key of ["enabled", "showGame", "showSpotify"]) {
        if (typeof p[key] !== "boolean") fail(`settings.presence.${key} : booléen attendu`);
        else presence[key] = p[key];
      }
      const discordId = typeof p.discordId === "string" ? p.discordId.trim() : "";
      if (!/^\d{17,20}$/.test(discordId)) fail("settings.presence.discordId : 17 à 20 chiffres attendus");
      else presence.discordId = discordId;
      if (!Array.isArray(p.hiddenGames) || p.hiddenGames.length > 50) {
        fail("settings.presence.hiddenGames : liste de 50 jeux max attendue");
      } else {
        const games = [];
        for (const entry of p.hiddenGames) {
          if (typeof entry !== "string" || entry.trim().length > 60) {
            fail("settings.presence.hiddenGames : chaque jeu doit être un texte de 60 caractères max");
            break;
          }
          const cleanEntry = entry.trim();
          if (cleanEntry) games.push(cleanEntry);
        }
        presence.hiddenGames = games;
      }
      const manualText = typeof p.manualText === "string" ? p.manualText.trim() : "";
      if (typeof p.manualText !== "string" || manualText.length > 80) fail("settings.presence.manualText : 80 caractères max");
      else presence.manualText = manualText;
      const manualUntil = typeof p.manualUntil === "string" ? p.manualUntil.trim() : "";
      if (typeof p.manualUntil !== "string") fail("settings.presence.manualUntil : texte attendu");
      else if (manualUntil && (manualUntil.length > 40 || Number.isNaN(Date.parse(manualUntil)))) {
        fail("settings.presence.manualUntil : date ISO invalide");
      } else presence.manualUntil = manualUntil;
    }
    if (errors.length === before) {
      settings = { profile, appearance, status, presence };
    }
  }

  if (errors.length) return { errors, value: null };
  return {
    errors: [],
    value: {
      classes,
      accounts,
      projects,
      projectOverrides,
      skillCategories,
      skills,
      experiments,
      gallery,
      settings,
    },
  };
}

// Retire les références dont le binaire KV est absent (restauration sur un
// stockage vide ou incomplet) et explique précisément ce qui a été ignoré.
export function pruneBackupForAssets(value, { kvAvailable = true, keyAvailability = new Map() } = {}) {
  const hasKey = (key) => Boolean(kvAvailable && key && keyAvailability.get(key) === true);
  let referencesCleared = 0;

  const gallery = value.gallery.filter((item) => hasKey(item.storageKey));
  const availableGalleryIds = new Set(gallery.map((item) => item.id));
  const droppedGallery = value.gallery.length - gallery.length;

  const experimentsWithModel = [];
  let droppedExperiments = 0;
  for (const item of value.experiments) {
    if (item.modelKey && !hasKey(item.modelKey)) {
      droppedExperiments += 1;
      continue;
    }
    let next = item;
    const posterMatch = item.posterUrl ? GALLERY_REF_RE.exec(item.posterUrl) : null;
    if (posterMatch && !availableGalleryIds.has(posterMatch[1])) {
      next = { ...next, posterUrl: null };
      referencesCleared += 1;
    }
    const textureMatch = item.textureUrl ? GALLERY_REF_RE.exec(item.textureUrl) : null;
    if (textureMatch && !availableGalleryIds.has(textureMatch[1])) {
      next = { ...next, textureUrl: "" };
      referencesCleared += 1;
    }
    experimentsWithModel.push(next);
  }

  const accounts = value.accounts.map((item) => {
    if (item.imageSource === "gallery" && !availableGalleryIds.has(item.imageId)) {
      referencesCleared += 1;
      return { ...item, imageSource: "mono", imageId: null };
    }
    return item;
  });

  const projects = value.projects.map((item) => {
    let next = item;
    if (item.coverImageId && item.coverImageId !== "auto:github" && !availableGalleryIds.has(item.coverImageId)) {
      next = { ...next, coverImageId: null };
      referencesCleared += 1;
    }
    if (item.imageIds.some((id) => !availableGalleryIds.has(id))) {
      const kept = item.imageIds.filter((id) => availableGalleryIds.has(id));
      referencesCleared += item.imageIds.length - kept.length;
      next = { ...next, imageIds: kept };
    }
    return next;
  });

  const warnings = [];
  if (!kvAvailable && (droppedGallery || droppedExperiments)) {
    warnings.push(
      `Stockage KV indisponible : ${droppedGallery} image(s) de galerie et ${droppedExperiments} expérimentation(s) sur modèle uploadé ignorée(s).`
    );
  } else {
    if (droppedGallery) {
      warnings.push(`${droppedGallery} image(s) de la galerie ignorée(s) : fichier absent du stockage KV.`);
    }
    if (droppedExperiments) {
      warnings.push(`${droppedExperiments} expérimentation(s) ignorée(s) : modèle uploadé absent du stockage KV.`);
    }
  }
  if (referencesCleared) {
    warnings.push(`${referencesCleared} référence(s) à des images ignorées ont été retirées.`);
  }

  return {
    value: { ...value, accounts, projects, experiments: experimentsWithModel, gallery },
    warnings,
    dropped: { gallery: droppedGallery, experiments: droppedExperiments, references: referencesCleared },
  };
}

export function flattenBackupSettings(settings) {
  const s = settings || {};
  const p = s.presence || {};
  return {
    profile_name: s.profile?.name || "",
    profile_slogan: s.profile?.slogan || "",
    profile_location: s.profile?.location || "",
    appearance_accent: s.appearance?.accent || "#22d3ee",
    appearance_theme: s.appearance?.theme === "light" ? "light" : "dark",
    appearance_saison: estSaisonConnue(s.appearance?.saison) ? String(s.appearance.saison).trim().toLowerCase() : "auto",
    og_saison: estSaisonConnue(s.appearance?.ogSaison) ? String(s.appearance.ogSaison).trim().toLowerCase() : "auto",
    saison_couleurs: JSON.stringify(lireCouleursSaisons(s.appearance?.saisonCouleurs)),
    fete_mode: estFeteConnue(s.appearance?.fete?.mode) ? String(s.appearance.fete.mode).trim().toLowerCase() : "auto",
    fete_debut: borneMinute(s.appearance?.fete?.debut),
    fete_fin: borneMinute(s.appearance?.fete?.fin, "fin"),
    fete_anniversaire: /^\d{4}-\d{2}-\d{2}$/.test(s.appearance?.fete?.anniversaire || "") ? s.appearance.fete.anniversaire : "",
    status_text: s.status?.text || "",
    presence_enabled: p.enabled === false ? "0" : "1",
    presence_show_game: p.showGame === false ? "0" : "1",
    presence_show_spotify: p.showSpotify ? "1" : "0",
    presence_discord_id: p.discordId || "",
    presence_hidden_games: JSON.stringify(Array.isArray(p.hiddenGames) ? p.hiddenGames : []),
    presence_manual_text: p.manualText || "",
    presence_manual_until: p.manualUntil || "",
  };
}

// Prépare les requêtes D1 de restauration : un seul batch (transactionnel),
// limité aux tables de contenu et aux clés de réglages publiques autorisées.
export function buildRestoreStatements(db, value, { now = new Date().toISOString() } = {}) {
  const statements = [];
  const add = (sql, ...args) => statements.push(db.prepare(sql).bind(...args));

  for (const table of [
    "project_images",
    "projects",
    "project_overrides",
    "skills",
    "skill_categories",
    "experiments",
    "accounts",
    "account_classes",
    "gallery_items",
  ]) {
    add(`DELETE FROM ${table}`);
  }

  add(
    `DELETE FROM settings WHERE key IN (${BACKUP_SETTING_KEYS.map(() => "?").join(", ")})`,
    ...BACKUP_SETTING_KEYS
  );
  const flat = flattenBackupSettings(value.settings);
  for (const key of BACKUP_SETTING_KEYS) {
    add(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      key,
      String(flat[key] ?? "")
    );
  }

  value.classes.forEach((item, index) => {
    add(
      "INSERT INTO account_classes (slug, name, sort_order, created_at) VALUES (?, ?, ?, ?)",
      item.slug,
      item.name,
      index,
      now
    );
  });

  value.accounts.forEach((item, index) => {
    add(
      "INSERT INTO accounts (id, platform, username, url, category, visibility, notes, hue, sort_order, created_at, updated_at, image_source, image_id, image_focus_x, image_focus_y) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      item.id,
      item.platform,
      item.username,
      item.url,
      item.category,
      item.visibility,
      item.notes,
      item.hue,
      index,
      now,
      now,
      item.imageSource,
      item.imageId,
      item.imageFocusX,
      item.imageFocusY
    );
  });

  value.projects.forEach((item, index) => {
    add(
      "INSERT INTO projects (id, title, summary, description, type, tags, status, cover_image_id, pinned, visible, links, source_repo, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      item.id,
      item.title,
      item.summary,
      item.description,
      item.type,
      JSON.stringify(item.tags),
      item.status,
      item.coverImageId,
      item.pinned,
      item.visible,
      JSON.stringify(item.links),
      item.sourceRepo,
      index,
      now,
      now
    );
    item.imageIds.forEach((imageId, position) => {
      add(
        "INSERT INTO project_images (project_id, image_id, sort_order) VALUES (?, ?, ?)",
        item.id,
        imageId,
        position
      );
    });
  });

  value.projectOverrides.forEach((item) => {
    add(
      "INSERT INTO project_overrides (repo_name, pinned, hidden, sort_order) VALUES (?, ?, ?, ?)",
      item.repoName,
      item.pinned,
      item.hidden,
      item.sortOrder
    );
  });

  value.skillCategories.forEach((item, index) => {
    add(
      "INSERT INTO skill_categories (id, name, sort_order, created_at) VALUES (?, ?, ?, ?)",
      item.id,
      item.name,
      index,
      now
    );
  });

  value.skills.forEach((item, index) => {
    add(
      "INSERT INTO skills (id, category_id, label, detail, visible, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      item.id,
      item.categoryId,
      item.label,
      item.detail,
      item.visible,
      index,
      now,
      now
    );
  });

  value.experiments.forEach((item, index) => {
    add(
      `INSERT INTO experiments (id, title, summary, tags, file_url, model_key, model_format, poster_url, author, license, visible, animation_enabled, animation_speed, animation_intensity, interactive_points, mobile_visible, scene_text, ambience, background_color, accent_color, model_color, texture_url, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      item.id,
      item.title,
      item.summary,
      JSON.stringify(item.tags),
      item.fileUrl,
      item.modelKey,
      item.modelFormat,
      item.posterUrl,
      item.author,
      item.license,
      item.visible,
      item.animationEnabled,
      item.animationSpeed,
      item.animationIntensity,
      JSON.stringify(item.interactivePoints),
      item.mobileVisible,
      item.sceneText,
      item.ambience,
      item.backgroundColor,
      item.accentColor,
      item.modelColor,
      item.textureUrl,
      index,
      now,
      now
    );
  });

  value.gallery.forEach((item, index) => {
    add(
      "INSERT INTO gallery_items (id, storage_key, caption, visibility, sort_order, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      item.id,
      item.storageKey,
      item.caption,
      item.visibility,
      index,
      item.sizeBytes,
      now
    );
  });

  return statements;
}
