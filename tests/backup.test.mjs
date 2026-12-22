import test from "node:test";
import assert from "node:assert/strict";
import {
  BACKUP_CONFIRM,
  BACKUP_FORMAT,
  BACKUP_SETTING_KEYS,
  BACKUP_VERSION,
  assembleBackupDocument,
  buildRestoreStatements,
  flattenBackupSettings,
  normalizeBackupDocument,
  pruneBackupForAssets,
} from "../functions/_lib/backup.js";
import { validateAccount } from "../functions/api/admin/[[path]].js";

const GALLERY_KEY = "a".repeat(64);
const MODEL_KEY = "exp/" + "b".repeat(64);

function rawData() {
  return {
    classes: [
      { slug: "dev", name: "Dev" },
      { slug: "autre", name: "Autre" },
    ],
    accounts: [
      {
        id: "acc_00000001",
        platform: "GitHub",
        username: "begy",
        url: "https://github.com/begy",
        category: "dev",
        visibility: "public",
        notes: "note privée",
        hue: 190,
        image_source: "gallery",
        image_id: "gal_00000001",
        image_focus_x: 30,
        image_focus_y: 70,
      },
    ],
    projects: [
      {
        id: "prj_00000001",
        title: "Projet test",
        summary: "Résumé",
        description: "Description",
        type: "code",
        tags: JSON.stringify(["Web", "3D"]),
        status: "en-cours",
        cover_image_id: "gal_00000001",
        pinned: 1,
        visible: 1,
        links: JSON.stringify({ github: "https://github.com/exemple/projet", site: "" }),
        source_repo: "begy02300",
      },
    ],
    projectImages: [{ project_id: "prj_00000001", image_id: "gal_00000001", sort_order: 0 }],
    projectOverrides: [{ repo_name: "begy02300", pinned: 1, hidden: 0, sort_order: 2 }],
    skillCategories: [{ id: "web", name: "Web" }],
    skills: [{ id: "skl_00000001", category_id: "web", label: "HTML", detail: "Sémantique", visible: 1 }],
    experiments: [
      {
        id: "exp_00000001",
        title: "Pièce 3D",
        summary: "Test",
        tags: '["3D"]',
        file_url: null,
        model_key: MODEL_KEY,
        model_format: "glb",
        poster_url: "/api/gallery/gal_00000001",
        author: "Auguste",
        license: "CC0",
        visible: 1,
        animation_enabled: 0,
        animation_speed: 2.5,
        animation_intensity: 0.5,
        interactive_points: JSON.stringify([
          { label: "Roue", x: 32, y: 68, url: "https://exemple.fr/roue", description: "Pièce" },
        ]),
        mobile_visible: 0,
        scene_text: "Vue éclatée",
        ambience: "nuit",
        background_color: "#050b14",
        accent_color: "#38bdf8",
        model_color: "#abcdef",
        texture_url: "/api/gallery/gal_00000001",
      },
    ],
    gallery: [
      {
        id: "gal_00000001",
        storage_key: GALLERY_KEY,
        caption: "aperçu",
        visibility: "private",
        size_bytes: 123,
      },
    ],
    settingsMap: {
      profile_name: "Auguste",
      profile_slogan: "Slogan",
      profile_location: "France",
      appearance_accent: "#22D3EE",
      appearance_theme: "light",
      appearance_saison: "F1",
      og_saison: "motogp",
      saison_couleurs: '{"f1":"#FF0000"}',
      fete_mode: "Halloween",
      fete_debut: "2026-10-31T18:00",
      fete_fin: "2026-11-01",
      fete_anniversaire: "2000-06-10",
      status_text: "En cours",
      presence_enabled: "1",
      presence_show_game: "0",
      presence_show_spotify: "1",
      presence_discord_id: "1125783712316002424",
      presence_hidden_games: '["Secret Game"]',
      presence_manual_text: "Manuel",
      presence_manual_until: "2099-01-01T00:00:00.000Z",
      preview_token_hash: "HASH-SECRET-A-NE-PAS-EXPORTER",
      preview_token_expires: "2099-01-01T00:00:00.000Z",
      webauthn_user_handle: "HANDLE-SECRET",
    },
  };
}

function sampleDoc() {
  return assembleBackupDocument(rawData(), { exportedAt: "2026-12-19T12:00:00.000Z" });
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

test("sauvegarde : assemble le contenu éditable sans aucun secret", () => {
  const doc = sampleDoc();
  assert.equal(doc.format, BACKUP_FORMAT);
  assert.equal(doc.version, BACKUP_VERSION);
  assert.equal(doc.exportedAt, "2026-12-19T12:00:00.000Z");
  assert.equal(doc.classes.length, 2);
  assert.equal(doc.accounts[0].imageSource, "gallery");
  assert.equal(doc.accounts[0].imageId, "gal_00000001");
  assert.equal(doc.accounts[0].imageFocusX, 30);
  assert.deepEqual(doc.projects[0].tags, ["Web", "3D"]);
  assert.deepEqual(doc.projects[0].imageIds, ["gal_00000001"]);
  assert.deepEqual(doc.projects[0].links, { github: "https://github.com/exemple/projet" });
  assert.equal(doc.projects[0].pinned, true);
  assert.equal(doc.projectOverrides[0].repoName, "begy02300");
  assert.equal(doc.gallery[0].storageKey, GALLERY_KEY);
  assert.equal(doc.experiments[0].modelKey, MODEL_KEY);
  assert.equal(doc.experiments[0].animationEnabled, false);
  assert.equal(doc.experiments[0].animationSpeed, 2.5);
  assert.equal(doc.experiments[0].animationIntensity, 0.5);
  assert.equal(doc.experiments[0].ambience, "nuit");
  assert.equal(doc.experiments[0].backgroundColor, "#050b14");
  assert.equal(doc.experiments[0].accentColor, "#38bdf8");
  assert.equal(doc.experiments[0].modelColor, "#abcdef");
  assert.equal(doc.experiments[0].textureUrl, "/api/gallery/gal_00000001");
  assert.equal(doc.experiments[0].sceneText, "Vue éclatée");
  assert.equal(doc.experiments[0].mobileVisible, false);
  assert.deepEqual(doc.experiments[0].interactivePoints, [
    { label: "Roue", x: 32, y: 68, url: "https://exemple.fr/roue", description: "Pièce" },
  ]);
  assert.deepEqual(doc.settings.profile, { name: "Auguste", slogan: "Slogan", location: "France" });
  assert.deepEqual(doc.settings.appearance, {
    accent: "#22d3ee", theme: "light", saison: "f1", ogSaison: "motogp", saisonCouleurs: { f1: "#ff0000" },
    fete: { mode: "halloween", debut: "2026-10-31T18:00", fin: "2026-11-01T23:59", anniversaire: "2000-06-10" },
  });
  assert.equal(doc.settings.status.text, "En cours");
  assert.equal(doc.settings.presence.showGame, false);
  assert.equal(doc.settings.presence.showSpotify, true);
  assert.deepEqual(doc.settings.presence.hiddenGames, ["Secret Game"]);

  const serialized = JSON.stringify(doc);
  assert.ok(!serialized.includes("HASH-SECRET"));
  assert.ok(!serialized.includes("HANDLE-SECRET"));
  assert.ok(!serialized.includes("preview_token"));
  assert.ok(!serialized.includes("webauthn_user_handle"));
  assert.ok(!("settingsMap" in doc));
});

test("sauvegarde : normalisation aller-retour valide, réglages aplatis limités à la liste blanche", () => {
  const doc = sampleDoc();
  const { errors, value } = normalizeBackupDocument(doc, { validateAccount });
  assert.deepEqual(errors, []);
  assert.equal(value.accounts.length, 1);
  assert.equal(value.accounts[0].id, "acc_00000001");
  assert.equal(value.accounts[0].notes, "note privée");
  assert.equal(value.accounts[0].imageSource, "gallery");
  assert.equal(value.accounts[0].imageFocusY, 70);
  assert.equal(value.projects[0].description, "Description");
  assert.deepEqual(value.projects[0].imageIds, ["gal_00000001"]);
  assert.equal(value.experiments[0].modelFormat, "glb");
  assert.equal(value.experiments[0].animationSpeed, 2.5);
  assert.equal(value.experiments[0].interactivePoints[0].url, "https://exemple.fr/roue");
  assert.equal(value.settings.status.text, "En cours");

  const flat = flattenBackupSettings(value.settings);
  assert.deepEqual(Object.keys(flat).sort(), [...BACKUP_SETTING_KEYS].sort());
  assert.equal(flat.profile_name, "Auguste");
  assert.equal(flat.appearance_theme, "light");
  assert.equal(flat.appearance_saison, "f1");
  assert.equal(flat.og_saison, "motogp");
  assert.equal(flat.saison_couleurs, '{"f1":"#ff0000"}');
  assert.equal(flat.fete_mode, "halloween");
  assert.equal(flat.fete_fin, "2026-11-01T23:59");
  assert.equal(flat.fete_anniversaire, "2000-06-10");
  assert.equal(flat.presence_show_game, "0");
  assert.equal(flat.presence_hidden_games, '["Secret Game"]');
  assert.ok(!("preview_token_hash" in flat));
  assert.ok(!("webauthn_user_handle" in flat));
});

test("sauvegarde : refuse les formats, versions, tableaux manquants et quotas dépassés", () => {
  assert.ok(normalizeBackupDocument(null, { validateAccount }).errors.length > 0);
  const badFormat = clone(sampleDoc());
  badFormat.format = "autre";
  assert.ok(normalizeBackupDocument(badFormat, { validateAccount }).errors.some((e) => e.includes("Format inconnu")));

  const badVersion = clone(sampleDoc());
  badVersion.version = 99;
  assert.ok(normalizeBackupDocument(badVersion, { validateAccount }).errors.some((e) => e.includes("Version")));

  const missing = clone(sampleDoc());
  delete missing.skills;
  assert.ok(normalizeBackupDocument(missing, { validateAccount }).errors.some((e) => e.includes("skills : tableau attendu")));

  const tooManyAccounts = clone(sampleDoc());
  tooManyAccounts.accounts = Array.from({ length: 501 }, () => clone(tooManyAccounts.accounts[0]));
  assert.ok(normalizeBackupDocument(tooManyAccounts, { validateAccount }).errors.some((e) => e.includes("maximum 500")));

  const tooManyExps = clone(sampleDoc());
  tooManyExps.experiments = Array.from({ length: 25 }, (_, i) => ({ ...clone(tooManyExps.experiments[0]), id: "exp_" + String(i).padStart(8, "0") }));
  assert.ok(normalizeBackupDocument(tooManyExps, { validateAccount }).errors.some((e) => e.includes("maximum 24")));

  assert.ok(normalizeBackupDocument(sampleDoc(), {}).errors.some((e) => e.includes("Validateur")));
});

test("sauvegarde : la classe protégée « autre » est rétablie si elle manque", () => {
  const doc = sampleDoc();
  doc.classes = doc.classes.filter((c) => c.slug !== "autre");
  const { errors, value } = normalizeBackupDocument(doc, { validateAccount });
  assert.deepEqual(errors, []);
  assert.deepEqual(value.classes.map((c) => c.slug), ["dev", "autre"]);
  assert.equal(value.classes[1].name, "Autre");

  const docWithAutreAccount = clone(doc);
  docWithAutreAccount.accounts[0].category = "autre";
  const result = normalizeBackupDocument(docWithAutreAccount, { validateAccount });
  assert.deepEqual(result.errors, []);
  assert.equal(result.value.accounts[0].category, "autre");
});

test("sauvegarde : nettoie les références orphelines et les réglages invalides", () => {
  const data = rawData();
  data.accounts[0].image_id = "gal_disparue";
  data.projects[0].cover_image_id = "gal_disparue";
  data.projectImages.push({ project_id: "prj_00000001", image_id: "gal_disparue", sort_order: 1 });
  data.experiments[0].poster_url = "/api/gallery/gal_disparue";
  data.experiments[0].texture_url = "/api/gallery/gal_disparue";
  data.experiments[0].file_url = "/assets/models/avion.glb";
  data.settingsMap.presence_discord_id = "pas-un-id";
  data.settingsMap.presence_manual_until = "demain";
  data.settingsMap.presence_hidden_games = JSON.stringify(["x".repeat(80)]);
  data.settingsMap.profile_name = "n".repeat(70);
  const doc = assembleBackupDocument(data, { exportedAt: "2026-12-19T12:00:00.000Z" });
  assert.equal(doc.accounts[0].imageSource, "mono");
  assert.equal(doc.accounts[0].imageId, null);
  assert.equal(doc.projects[0].coverImageId, null);
  assert.deepEqual(doc.projects[0].imageIds, ["gal_00000001"]);
  assert.equal(doc.experiments[0].posterUrl, null);
  assert.equal(doc.experiments[0].textureUrl, "");
  assert.equal(doc.experiments[0].fileUrl, null);
  assert.equal(doc.experiments[0].modelKey, MODEL_KEY);
  assert.match(doc.settings.presence.discordId, /^\d{17,20}$/);
  assert.equal(doc.settings.presence.manualUntil, "");
  assert.equal(doc.settings.presence.hiddenGames[0].length, 60);
  assert.equal(doc.settings.profile.name.length, 60);
  const { errors } = normalizeBackupDocument(doc, { validateAccount });
  assert.deepEqual(errors, []);
});

test("sauvegarde : refuse les champs interdits, doublons et références cassées", () => {
  const forbidden = clone(sampleDoc());
  forbidden.accounts[0].password = "hunter2";
  assert.ok(normalizeBackupDocument(forbidden, { validateAccount }).errors.some((e) => e.includes("champ interdit")));

  const badUrl = clone(sampleDoc());
  badUrl.accounts[0].url = "javascript:alert(1)";
  assert.ok(normalizeBackupDocument(badUrl, { validateAccount }).errors.some((e) => e.includes("url")));

  const unknownClass = clone(sampleDoc());
  unknownClass.accounts[0].category = "jeux";
  assert.ok(normalizeBackupDocument(unknownClass, { validateAccount }).errors.some((e) => e.includes("classe inconnue")));

  const missingAccountImage = clone(sampleDoc());
  missingAccountImage.accounts[0].imageId = "gal_99999999";
  assert.ok(normalizeBackupDocument(missingAccountImage, { validateAccount }).errors.some((e) => e.includes("image de galerie absente")));

  const duplicateAccount = clone(sampleDoc());
  duplicateAccount.accounts.push(clone(duplicateAccount.accounts[0]));
  assert.ok(normalizeBackupDocument(duplicateAccount, { validateAccount }).errors.some((e) => e.includes("identifiant en double")));

  const badClass = clone(sampleDoc());
  badClass.classes.push({ slug: "Dev!", name: "Mauvais" });
  assert.ok(normalizeBackupDocument(badClass, { validateAccount }).errors.some((e) => e.includes("slug de classe invalide")));

  const badProjectLink = clone(sampleDoc());
  badProjectLink.projects[0].links = { github: "http://exemple.fr" };
  assert.ok(normalizeBackupDocument(badProjectLink, { validateAccount }).errors.some((e) => e.includes("lien github")));

  const missingProjectImage = clone(sampleDoc());
  missingProjectImage.projects[0].coverImageId = "gal_99999999";
  missingProjectImage.projects[0].imageIds = ["gal_88888888"];
  const projectErrors = normalizeBackupDocument(missingProjectImage, { validateAccount }).errors;
  assert.ok(projectErrors.some((e) => e.includes("image de couverture absente")));
  assert.ok(projectErrors.some((e) => e.includes("image de galerie absente")));

  const duplicateRepo = clone(sampleDoc());
  duplicateRepo.projects.push({ ...clone(duplicateRepo.projects[0]), id: "prj_00000002" });
  assert.ok(normalizeBackupDocument(duplicateRepo, { validateAccount }).errors.some((e) => e.includes("dépôt source en double")));

  const badOverride = clone(sampleDoc());
  badOverride.projectOverrides[0].sortOrder = "deux";
  assert.ok(normalizeBackupDocument(badOverride, { validateAccount }).errors.some((e) => e.includes("sortOrder")));

  const badSkillCategory = clone(sampleDoc());
  badSkillCategory.skills[0].categoryId = "inconnue";
  assert.ok(normalizeBackupDocument(badSkillCategory, { validateAccount }).errors.some((e) => e.includes("catégorie inconnue")));

  const duplicateCategory = clone(sampleDoc());
  duplicateCategory.skillCategories.push(clone(duplicateCategory.skillCategories[0]));
  assert.ok(normalizeBackupDocument(duplicateCategory, { validateAccount }).errors.some((e) => e.includes("catégorie en double")));

  const badExperimentLook = clone(sampleDoc());
  badExperimentLook.experiments[0].ambience = "disco";
  badExperimentLook.experiments[0].accentColor = "rouge";
  const lookErrors = normalizeBackupDocument(badExperimentLook, { validateAccount }).errors;
  assert.ok(lookErrors.some((e) => e.includes("ambience")));
  assert.ok(lookErrors.some((e) => e.includes("accentColor")));

  const badExperimentPoster = clone(sampleDoc());
  badExperimentPoster.experiments[0].posterUrl = "/api/gallery/gal_99999999";
  badExperimentPoster.experiments[0].textureUrl = "/api/gallery/gal_88888888";
  const refErrors = normalizeBackupDocument(badExperimentPoster, { validateAccount }).errors;
  assert.ok(refErrors.some((e) => e.includes("posterUrl")));
  assert.ok(refErrors.some((e) => e.includes("textureUrl")));

  const badGallery = clone(sampleDoc());
  badGallery.gallery[0].storageKey = "pas-un-hash";
  badGallery.gallery[0].visibility = "bientot";
  badGallery.gallery[0].sizeBytes = -1;
  const galleryErrors = normalizeBackupDocument(badGallery, { validateAccount }).errors;
  assert.ok(galleryErrors.some((e) => e.includes("storageKey")));
  assert.ok(galleryErrors.some((e) => e.includes("visibility")));
  assert.ok(galleryErrors.some((e) => e.includes("sizeBytes")));

  const duplicateStorageKey = clone(sampleDoc());
  duplicateStorageKey.gallery.push({ ...clone(duplicateStorageKey.gallery[0]), id: "gal_00000002" });
  assert.ok(normalizeBackupDocument(duplicateStorageKey, { validateAccount }).errors.some((e) => e.includes("storageKey en double")));
});

test("sauvegarde : valide strictement les réglages publics restaurés", () => {
  const badAccent = clone(sampleDoc());
  badAccent.settings.appearance.accent = "cyan";
  assert.ok(normalizeBackupDocument(badAccent, { validateAccount }).errors.some((e) => e.includes("appearance.accent")));

  const badTheme = clone(sampleDoc());
  badTheme.settings.appearance.theme = "auto";
  assert.ok(normalizeBackupDocument(badTheme, { validateAccount }).errors.some((e) => e.includes("appearance.theme")));

  const badSaison = clone(sampleDoc());
  badSaison.settings.appearance.saison = "formule-1";
  assert.ok(normalizeBackupDocument(badSaison, { validateAccount }).errors.some((e) => e.includes("appearance.saison")));

  const badCouleur = clone(sampleDoc());
  badCouleur.settings.appearance.saisonCouleurs.f1 = "rouge";
  assert.ok(normalizeBackupDocument(badCouleur, { validateAccount }).errors.some((e) => e.includes("saisonCouleurs.f1")));

  const saisonInconnue = clone(sampleDoc());
  saisonInconnue.settings.appearance.saisonCouleurs.formule2 = "#ffffff";
  assert.ok(normalizeBackupDocument(saisonInconnue, { validateAccount }).errors.some((e) => e.includes("saison inconnue")));

  const badFete = clone(sampleDoc());
  badFete.settings.appearance.fete.mode = "paques";
  assert.ok(normalizeBackupDocument(badFete, { validateAccount }).errors.some((e) => e.includes("fete.mode")));

  const badPlage = clone(sampleDoc());
  badPlage.settings.appearance.fete.fin = "2026-01-01";
  badPlage.settings.appearance.fete.debut = "2026-12-24";
  assert.ok(normalizeBackupDocument(badPlage, { validateAccount }).errors.some((e) => e.includes("fin avant début")));

  // Les anciennes sauvegardes sans fête restent valides (auto, sans plage).
  const sansFete = clone(sampleDoc());
  delete sansFete.settings.appearance.fete;
  const sansFeteNormalisee = normalizeBackupDocument(sansFete, { validateAccount });
  assert.deepEqual(sansFeteNormalisee.errors, []);
  assert.deepEqual(sansFeteNormalisee.value.settings.appearance.fete, { mode: "auto", debut: "", fin: "", anniversaire: "" });

  // Les anciennes sauvegardes sans saison restent valides (auto par défaut).
  const ancienne = clone(sampleDoc());
  delete ancienne.settings.appearance.saison;
  const normalisee = normalizeBackupDocument(ancienne, { validateAccount });
  assert.deepEqual(normalisee.errors, []);
  assert.equal(normalisee.value.settings.appearance.saison, "auto");

  const longStatus = clone(sampleDoc());
  longStatus.settings.status.text = "x".repeat(141);
  assert.ok(normalizeBackupDocument(longStatus, { validateAccount }).errors.some((e) => e.includes("status.text")));

  const badPresence = clone(sampleDoc());
  badPresence.settings.presence.discordId = "123";
  badPresence.settings.presence.enabled = "oui";
  badPresence.settings.presence.hiddenGames = "pas une liste";
  const presenceErrors = normalizeBackupDocument(badPresence, { validateAccount }).errors;
  assert.ok(presenceErrors.some((e) => e.includes("discordId")));
  assert.ok(presenceErrors.some((e) => e.includes("presence.enabled")));
  assert.ok(presenceErrors.some((e) => e.includes("hiddenGames")));

  const badDate = clone(sampleDoc());
  badDate.settings.presence.manualUntil = "demain";
  assert.ok(normalizeBackupDocument(badDate, { validateAccount }).errors.some((e) => e.includes("manualUntil")));

  const badProfile = clone(sampleDoc());
  badProfile.settings.profile = null;
  badProfile.settings.presence = null;
  assert.ok(normalizeBackupDocument(badProfile, { validateAccount }).errors.some((e) => e.includes("settings.profile")));
});

test("restauration : les binaires KV absents sont ignorés proprement avec avertissements", () => {
  const doc = sampleDoc();
  const { value } = normalizeBackupDocument(doc, { validateAccount });

  const allAvailable = pruneBackupForAssets(value, {
    kvAvailable: true,
    keyAvailability: new Map([[GALLERY_KEY, true], [MODEL_KEY, true]]),
  });
  assert.deepEqual(allAvailable.warnings, []);
  assert.deepEqual(allAvailable.dropped, { gallery: 0, experiments: 0, references: 0 });
  assert.equal(allAvailable.value.experiments.length, 1);
  assert.equal(allAvailable.value.accounts[0].imageSource, "gallery");

  const missingModel = pruneBackupForAssets(value, {
    kvAvailable: true,
    keyAvailability: new Map([[GALLERY_KEY, true], [MODEL_KEY, false]]),
  });
  assert.equal(missingModel.value.experiments.length, 0);
  assert.equal(missingModel.value.gallery.length, 1);
  assert.equal(missingModel.dropped.experiments, 1);
  assert.ok(missingModel.warnings.some((w) => w.includes("modèle uploadé absent")));

  const missingGallery = pruneBackupForAssets(value, {
    kvAvailable: true,
    keyAvailability: new Map([[GALLERY_KEY, false], [MODEL_KEY, true]]),
  });
  assert.equal(missingGallery.value.gallery.length, 0);
  assert.equal(missingGallery.value.accounts[0].imageSource, "mono");
  assert.equal(missingGallery.value.accounts[0].imageId, null);
  assert.equal(missingGallery.value.projects[0].coverImageId, null);
  assert.deepEqual(missingGallery.value.projects[0].imageIds, []);
  assert.equal(missingGallery.value.experiments[0].posterUrl, null);
  assert.equal(missingGallery.value.experiments[0].textureUrl, "");
  assert.equal(missingGallery.value.experiments[0].modelKey, MODEL_KEY);
  assert.equal(missingGallery.dropped.gallery, 1);
  assert.equal(missingGallery.dropped.references, 5);
  assert.ok(missingGallery.warnings.some((w) => w.includes("image(s) de la galerie ignorée(s)")));
  assert.ok(missingGallery.warnings.some((w) => w.includes("5 référence(s)")));

  const noKv = pruneBackupForAssets(value, { kvAvailable: false });
  assert.equal(noKv.value.gallery.length, 0);
  assert.equal(noKv.value.experiments.length, 0);
  assert.ok(noKv.warnings.some((w) => w.includes("Stockage KV indisponible")));
  assert.ok(noKv.warnings.some((w) => w.includes("référence(s)")));
});

test("restauration : requêtes SQL limitées au contenu, sans table d'authentification ni jeton", () => {
  const doc = sampleDoc();
  const staticExperiment = clone(doc.experiments[0]);
  staticExperiment.id = "exp_00000002";
  staticExperiment.title = "Pièce locale";
  staticExperiment.modelKey = null;
  staticExperiment.modelFormat = null;
  staticExperiment.fileUrl = "/assets/models/supercar.glb";
  doc.experiments.push(staticExperiment);
  const { value } = normalizeBackupDocument(doc, { validateAccount });
  assert.deepEqual(value.experiments.map((e) => e.id), ["exp_00000001", "exp_00000002"]);

  const prepared = [];
  const fakeDb = {
    prepare(sql) {
      return {
        bind(...args) {
          const statement = { sql, args };
          prepared.push(statement);
          return statement;
        },
      };
    },
  };
  const statements = buildRestoreStatements(fakeDb, value, { now: "2026-12-19T12:30:00.000Z" });
  assert.equal(statements.length, prepared.length);
  const allSql = prepared.map((s) => s.sql).join("\n");
  assert.ok(!/credentials|recovery_codes|sessions|auth_challenges|login_attempts|audit_log|preview_token|webauthn/i.test(allSql));

  const deletes = prepared.filter((s) => s.sql.startsWith("DELETE FROM"));
  assert.deepEqual(
    deletes.map((s) => s.sql),
    [
      "DELETE FROM project_images",
      "DELETE FROM projects",
      "DELETE FROM project_overrides",
      "DELETE FROM skills",
      "DELETE FROM skill_categories",
      "DELETE FROM experiments",
      "DELETE FROM accounts",
      "DELETE FROM account_classes",
      "DELETE FROM gallery_items",
      `DELETE FROM settings WHERE key IN (${BACKUP_SETTING_KEYS.map(() => "?").join(", ")})`,
    ]
  );
  assert.deepEqual(deletes[deletes.length - 1].args, BACKUP_SETTING_KEYS);
  const settingsInserts = prepared.filter((s) => s.sql.startsWith("INSERT INTO settings"));
  assert.equal(settingsInserts.length, BACKUP_SETTING_KEYS.length);
  assert.ok(settingsInserts.every((s) => BACKUP_SETTING_KEYS.includes(s.args[0])));
  assert.ok(settingsInserts.some((s) => s.args[0] === "profile_name" && s.args[1] === "Auguste"));
  assert.ok(!settingsInserts.some((s) => String(s.args[0]).includes("preview") || String(s.args[0]).includes("webauthn")));

  assert.equal(prepared.filter((s) => s.sql.startsWith("INSERT INTO accounts")).length, 1);
  assert.equal(prepared.filter((s) => s.sql.startsWith("INSERT INTO projects ")).length, 1);
  assert.equal(prepared.filter((s) => s.sql.startsWith("INSERT INTO project_images")).length, 1);
  assert.equal(prepared.filter((s) => s.sql.startsWith("INSERT INTO project_overrides")).length, 1);
  assert.equal(prepared.filter((s) => s.sql.startsWith("INSERT INTO skill_categories")).length, 1);
  assert.equal(prepared.filter((s) => s.sql.startsWith("INSERT INTO skills")).length, 1);
  assert.equal(prepared.filter((s) => s.sql.startsWith("INSERT INTO experiments")).length, 2);
  assert.equal(prepared.filter((s) => s.sql.startsWith("INSERT INTO gallery_items")).length, 1);

  const accountInsert = prepared.find((s) => s.sql.startsWith("INSERT INTO accounts"));
  assert.equal(accountInsert.args[0], "acc_00000001");
  assert.equal(accountInsert.args.length, 15);
  const experimentInsert = prepared.find((s) => s.sql.startsWith("INSERT INTO experiments") && s.args[0] === "exp_00000001");
  assert.equal(experimentInsert.args.length, 25);
  assert.equal(experimentInsert.args[19], "#38bdf8");
  assert.equal(experimentInsert.args[20], "#abcdef");
  assert.equal(experimentInsert.args[22], 0);
  assert.equal(experimentInsert.args[23], "2026-12-19T12:30:00.000Z");
});
