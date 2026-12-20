import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_MODEL_BYTES,
  experimentAdminView,
  experimentPublicView,
  isValidPosterUrl,
  sniffModel,
  validateExperiment,
} from "../functions/_lib/experiments.js";
import { onRequest as publicExperiments } from "../functions/api/public/experiments.js";
import { onRequest as modelFile } from "../functions/api/models/[id].js";
import { createPreviewToken } from "../functions/_lib/preview.js";

function makeGlb(json = { asset: { version: "2.0" } }, overrides = {}) {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const pad = (4 - (jsonBytes.length % 4)) % 4;
  const chunkLength = jsonBytes.length + pad;
  const total = 12 + 8 + chunkLength;
  const buf = new Uint8Array(total);
  const view = new DataView(buf.buffer);
  view.setUint32(0, 0x46546c67, true); // "glTF"
  view.setUint32(4, overrides.version ?? 2, true);
  view.setUint32(8, overrides.declared ?? total, true);
  view.setUint32(12, overrides.chunkLength ?? chunkLength, true);
  view.setUint32(16, overrides.chunkType ?? 0x4e4f534a, true);
  buf.set(jsonBytes, 20);
  buf.fill(0x20, 20 + jsonBytes.length);
  return buf;
}

test("sniffModel : vrais GLB / glTF acceptés, conteneurs abîmés ou texte refusé", () => {
  const glb = makeGlb();
  assert.deepEqual(sniffModel(glb, "piece.glb"), { format: "glb", mime: "model/gltf-binary" });

  const gltf = new TextEncoder().encode(JSON.stringify({ asset: { version: "2.0" }, scenes: [] }));
  assert.deepEqual(sniffModel(gltf, "piece.gltf"), { format: "gltf", mime: "model/gltf+json" });
  assert.deepEqual(sniffModel(gltf, ""), { format: "gltf", mime: "model/gltf+json" });

  assert.equal(sniffModel(makeGlb(undefined, { version: 1 }), "piece.glb"), null);
  assert.equal(sniffModel(makeGlb(undefined, { declared: glb.length + 4 }), "piece.glb"), null);
  assert.equal(sniffModel(makeGlb(undefined, { chunkType: 0x004e4942 }), "piece.glb"), null);
  assert.equal(sniffModel(makeGlb(undefined, { chunkLength: 999999 }), "piece.glb"), null);
  assert.equal(sniffModel(new TextEncoder().encode("<html>pas un modele</html>"), "piece.glb"), null);
  assert.equal(sniffModel(new TextEncoder().encode(JSON.stringify({ hello: "world" })), "piece.gltf"), null);
  assert.equal(sniffModel(new Uint8Array(4), "piece.glb"), null);
});

test("validateExperiment : titre, source unique (locale ou upload), tags, crédits, poster", () => {
  const created = validateExperiment({
    title: "  Supercar low poly ",
    summary: " Étude de volumes ",
    tags: "voiture, low-poly, Voiture",
    fileUrl: "/assets/models/supercar.glb",
    posterUrl: "/assets/lab/apercu.webp",
    author: " Kenney ",
    license: "CC0",
  });
  assert.deepEqual(created.errors, []);
  assert.equal(created.clean.title, "Supercar low poly");
  assert.equal(created.clean.summary, "Étude de volumes");
  assert.deepEqual(created.clean.tags, ["voiture", "low-poly"]);
  assert.equal(created.clean.visible, 1);
  assert.equal(created.clean.fileUrl, "/assets/models/supercar.glb");
  assert.equal(created.clean.modelKey, null);

  const upload = validateExperiment({
    title: "Avion",
    modelKey: "exp/" + "a".repeat(64),
    modelFormat: "glb",
    posterUrl: "/api/gallery/abcdefgh12345678",
    visible: false,
  });
  assert.deepEqual(upload.errors, []);
  assert.equal(upload.clean.visible, 0);
  assert.equal(upload.clean.posterUrl, "/api/gallery/abcdefgh12345678");

  const noSource = validateExperiment({ title: "Sans fichier" });
  assert.ok(noSource.errors.some((e) => e.includes("fichier")));
  const both = validateExperiment({
    title: "Double",
    fileUrl: "/assets/models/a.glb",
    modelKey: "exp/" + "b".repeat(64),
  });
  assert.ok(both.errors.some((e) => e.includes("pas les deux")));
  const traversal = validateExperiment({ title: "X", fileUrl: "/assets/models/../secret.glb" });
  assert.ok(traversal.errors.some((e) => e.includes("fileUrl")));
  const badPoster = validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", posterUrl: "https://evil.example/x.png" });
  assert.ok(badPoster.errors.some((e) => e.includes("posterUrl")));
  assert.ok(validateExperiment({ title: "", fileUrl: "/assets/models/a.glb" }).errors.some((e) => e.includes("title")));
  assert.equal(isValidPosterUrl("/assets/lab/x.svg"), true);
  assert.equal(isValidPosterUrl("/assets/../x.svg"), false);
  assert.equal(isValidPosterUrl("javascript:alert(1)"), false);

  const partial = validateExperiment({ title: "Nouveau titre", visible: true }, { partial: true });
  assert.deepEqual(partial.errors, []);
  assert.deepEqual(partial.clean, { title: "Nouveau titre", visible: 1 });
  assert.ok(MAX_MODEL_BYTES === 3 * 1024 * 1024);
});

test("validateExperiment : paramètres 3D (animations, points interactifs, texte, mobile)", () => {
  const defaults = validateExperiment({ title: "Scène", fileUrl: "/assets/models/a.glb" });
  assert.deepEqual(defaults.errors, []);
  assert.equal(defaults.clean.animationEnabled, 1);
  assert.equal(defaults.clean.animationSpeed, 1);
  assert.equal(defaults.clean.animationIntensity, 1);
  assert.equal(defaults.clean.mobileVisible, 1);
  assert.equal(defaults.clean.sceneText, "");
  assert.deepEqual(defaults.clean.interactivePoints, []);
  assert.equal(defaults.clean.ambience, "studio");
  assert.equal(defaults.clean.backgroundColor, "");
  assert.equal(defaults.clean.accentColor, "#22d3ee");
  assert.equal(defaults.clean.modelColor, "");
  assert.equal(defaults.clean.textureUrl, "");

  const custom = validateExperiment({
    title: "Scène",
    fileUrl: "/assets/models/a.glb",
    animationEnabled: false,
    animationSpeed: 2.5,
    animationIntensity: 0.5,
    mobileVisible: false,
    sceneText: "  Vue éclatée  ",
    interactivePoints: [
      { label: "Roue", x: 32, y: 68, url: "https://exemple.fr/roue", description: "Pièce" },
    ],
    ambience: "NEON",
    backgroundColor: "#abc",
    accentColor: "#FF8800",
    modelColor: "#123456",
    textureUrl: "/api/gallery/AbCdEfGh12345678",
  });
  assert.deepEqual(custom.errors, []);
  assert.equal(custom.clean.animationEnabled, 0);
  assert.equal(custom.clean.animationSpeed, 2.5);
  assert.equal(custom.clean.animationIntensity, 0.5);
  assert.equal(custom.clean.mobileVisible, 0);
  assert.equal(custom.clean.sceneText, "Vue éclatée");
  assert.deepEqual(custom.clean.interactivePoints, [
    { label: "Roue", x: 32, y: 68, url: "https://exemple.fr/roue", description: "Pièce" },
  ]);
  assert.equal(custom.clean.ambience, "neon");
  assert.equal(custom.clean.backgroundColor, "#aabbcc");
  assert.equal(custom.clean.accentColor, "#ff8800");
  assert.equal(custom.clean.modelColor, "#123456");
  assert.equal(custom.clean.textureUrl, "/api/gallery/AbCdEfGh12345678");

  const fromString = validateExperiment(
    { interactivePoints: JSON.stringify([{ label: "Avant", x: 10, y: 20 }]) },
    { partial: true },
  );
  assert.deepEqual(fromString.errors, []);
  assert.deepEqual(fromString.clean.interactivePoints, [{ label: "Avant", x: 10, y: 20 }]);

  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", animationSpeed: 6 }).errors.some((e) => e.includes("animationSpeed")));
  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", animationIntensity: -1 }).errors.some((e) => e.includes("animationIntensity")));
  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", interactivePoints: { label: "X" } }).errors.some((e) => e.includes("interactivePoints")));
  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", interactivePoints: [{ label: "X", x: 150, y: 0 }] }).errors.some((e) => e.includes("interactivePoints")));
  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", interactivePoints: [{ label: "X", url: "javascript:alert(1)" }] }).errors.some((e) => e.includes("interactivePoints")));
  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", interactivePoints: [{ label: "X", url: "/../secret" }] }).errors.some((e) => e.includes("interactivePoints")));
  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", interactivePoints: [{ label: "X", url: "https://" }] }).errors.some((e) => e.includes("interactivePoints")));
  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", interactivePoints: [{ label: "X", url: "https://user:pass@exemple.fr/" }] }).errors.some((e) => e.includes("interactivePoints")));
  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", interactivePoints: [{ label: "X", url: "/a b" }] }).errors.some((e) => e.includes("interactivePoints")));
  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", interactivePoints: [{ label: "X", url: "/\\evil" }] }).errors.some((e) => e.includes("interactivePoints")));
  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", interactivePoints: [{ label: "X", url: "//evil.example/a" }] }).errors.some((e) => e.includes("interactivePoints")));
  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", interactivePoints: [{ x: 10, y: 10 }] }).errors.some((e) => e.includes("interactivePoints")));
  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", ambience: "disco" }).errors.some((e) => e.includes("ambience")));
  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", backgroundColor: "red" }).errors.some((e) => e.includes("backgroundColor")));
  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", accentColor: "#12" }).errors.some((e) => e.includes("accentColor")));
  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", modelColor: "#gggggg" }).errors.some((e) => e.includes("modelColor")));
  assert.ok(validateExperiment({ title: "X", fileUrl: "/assets/models/a.glb", textureUrl: "https://evil.example/t.png" }).errors.some((e) => e.includes("textureUrl")));
});

test("vues expérimentation : fichier uploadé servi par /api/models/<id>, brouillon marqué", () => {
  const uploaded = experimentPublicView({
    id: "AbCdEfGh12345678", title: "Circuit", summary: "", tags: "[]", model_key: "exp/" + "c".repeat(64),
    model_format: "gltf", file_url: null, poster_url: null, author: "", license: "", visible: 0, sort_order: 2,
    animation_enabled: 0, animation_speed: 2.5, animation_intensity: 0.5,
    interactive_points: JSON.stringify([{ label: "Départ", x: 20, y: 80, url: "/projets" }]),
    mobile_visible: 0, scene_text: "Vue éclatée",
    ambience: "nuit", background_color: "#050B14", accent_color: "#38BDF8",
    model_color: "#ABCDEF", texture_url: "/api/gallery/AbCdEfGh12345678",
  });
  assert.equal(uploaded.fileUrl, "/api/models/AbCdEfGh12345678");
  assert.equal(uploaded.format, "gltf");
  assert.equal(uploaded.hidden, true);
  assert.equal(uploaded.animationEnabled, false);
  assert.equal(uploaded.animationSpeed, 2.5);
  assert.equal(uploaded.animationIntensity, 0.5);
  assert.equal(uploaded.mobileVisible, false);
  assert.equal(uploaded.sceneText, "Vue éclatée");
  assert.deepEqual(uploaded.interactivePoints, [{ label: "Départ", x: 20, y: 80, url: "/projets" }]);
  assert.equal(uploaded.ambience, "nuit");
  assert.equal(uploaded.backgroundColor, "#050b14");
  assert.equal(uploaded.accentColor, "#38bdf8");
  assert.equal(uploaded.modelColor, "#abcdef");
  assert.equal(uploaded.textureUrl, "/api/gallery/AbCdEfGh12345678");
  const local = experimentAdminView({
    id: "x", title: "Locale", model_key: null, file_url: "/assets/models/local.glb", visible: 1, sort_order: 0,
  });
  assert.equal(local.fileUrl, "/assets/models/local.glb");
  assert.equal(local.visible, true);
  assert.equal(local.animationEnabled, true);
  assert.equal(local.animationSpeed, 1);
  assert.equal(local.mobileVisible, true);
  assert.deepEqual(local.interactivePoints, []);
  assert.equal(local.ambience, "studio");
  assert.equal(local.backgroundColor, "");
  assert.equal(local.accentColor, "#22d3ee");
  assert.equal(local.modelColor, "");
  assert.equal(local.textureUrl, "");
});

function roleDb({ settings = {}, experiments = [] }) {
  return {
    prepare(sql) {
      const stmt = {
        args: [],
        bind(...args) {
          stmt.args = args;
          return stmt;
        },
        async all() {
          if (/FROM settings/.test(sql)) {
            return { results: stmt.args.filter((k) => k in settings).map((key) => ({ key, value: settings[key] })) };
          }
          if (/FROM experiments/.test(sql)) return { results: experiments };
          throw new Error("table inconnue : " + sql);
        },
        async first() {
          if (/FROM experiments WHERE id = \?/.test(sql)) {
            return experiments.find((row) => row.id === stmt.args[0]) || null;
          }
          throw new Error("requête inconnue : " + sql);
        },
      };
      return stmt;
    },
  };
}

const ROWS = [
  {
    id: "piecevisible0001", title: "Supercar", summary: "Volumes", tags: JSON.stringify(["auto"]),
    file_url: "/assets/models/supercar.glb", model_key: null, model_format: null, poster_url: "/assets/lab/x.webp",
    author: "Moi", license: "CC-BY", visible: 1, sort_order: 0,
  },
  {
    id: "piececachee00002", title: "Brouillon 3D", summary: "", tags: "[]",
    file_url: null, model_key: "exp/" + "d".repeat(64), model_format: "glb", poster_url: null,
    author: "", license: "", visible: 0, sort_order: 1,
  },
];

test("route publique expérimentations : visibles seules, brouillons en aperçu sans cache", async () => {
  const env = { DB: roleDb({ experiments: ROWS }) };
  const res = await publicExperiments({ request: new Request("https://site.example/api/public/experiments"), env });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("Cache-Control") || "", /s-maxage=60/);
  const data = await res.json();
  assert.deepEqual(data.items.map((item) => item.title), ["Supercar"]);
  assert.equal(data.items[0].fileUrl, "/assets/models/supercar.glb");
  assert.equal(data.items[0].hidden, false);
  assert.equal(JSON.stringify(data).includes("Brouillon 3D"), false);
  const etag = res.headers.get("ETag");
  assert.ok(etag);
  const cached = await publicExperiments({
    request: new Request("https://site.example/api/public/experiments", { headers: { "If-None-Match": etag } }),
    env,
  });
  assert.equal(cached.status, 304);

  const settings = {};
  const { token } = await createPreviewToken({
    prepare: () => ({ bind: (key, value) => ({ run: async () => { settings[key] = value; } }) }),
    batch: async (stmts) => { for (const stmt of stmts) await stmt.run(); },
  });
  const preview = await publicExperiments({
    request: new Request("https://site.example/api/public/experiments?preview=" + token),
    env: { DB: roleDb({ settings, experiments: ROWS }) },
  });
  assert.equal(preview.status, 200);
  assert.match(preview.headers.get("Cache-Control") || "", /private, no-store/);
  assert.equal(preview.headers.get("X-Robots-Tag"), "noindex, nofollow");
  const previewData = await preview.json();
  assert.equal(previewData.preview, true);
  assert.deepEqual(previewData.items.map((item) => item.title), ["Supercar", "Brouillon 3D"]);
  assert.equal(previewData.items[1].hidden, true);
  assert.equal(previewData.items[1].fileUrl, "/api/models/piececachee00002");
});

test("modèle KV : visible servi en cache, brouillon seulement avec jeton d'aperçu", async () => {
  const bytes = makeGlb();
  const visible = {
    ...ROWS[1], id: "piecevisiblekv03", title: "Avion", visible: 1,
    model_key: "exp/" + "e".repeat(64), model_format: "glb",
  };
  const rows = [visible, ROWS[1]];
  const kv = {
    async get(key) {
      if (key === "exp/" + "d".repeat(64)) return bytes;
      if (key === "exp/" + "e".repeat(64)) return bytes;
      return null;
    },
  };
  const settings = {};
  const { token } = await createPreviewToken({
    prepare: () => ({ bind: (key, value) => ({ run: async () => { settings[key] = value; } }) }),
    batch: async (stmts) => { for (const stmt of stmts) await stmt.run(); },
  });
  const env = { DB: roleDb({ experiments: rows }), GALLERY_KV: kv };

  const publicFile = await modelFile({
    request: new Request("https://site.example/api/models/piecevisiblekv03"),
    env,
    params: { id: "piecevisiblekv03" },
  });
  assert.equal(publicFile.status, 200);
  assert.equal(publicFile.headers.get("Content-Type"), "model/gltf-binary");
  assert.match(publicFile.headers.get("Cache-Control") || "", /public, max-age=300/);
  assert.equal(publicFile.headers.get("X-Robots-Tag"), null);
  assert.equal((await publicFile.arrayBuffer()).byteLength, bytes.byteLength);
  const head = await modelFile({
    request: new Request("https://site.example/api/models/piecevisiblekv03", { method: "HEAD" }),
    env,
    params: { id: "piecevisiblekv03" },
  });
  assert.equal(head.status, 200);
  assert.equal((await head.arrayBuffer()).byteLength, 0);

  const hidden = await modelFile({
    request: new Request("https://site.example/api/models/piececachee00002"),
    env,
    params: { id: "piececachee00002" },
  });
  assert.equal(hidden.status, 404);

  const viaPreview = await modelFile({
    request: new Request("https://site.example/api/models/piececachee00002?preview=" + token),
    env: { DB: roleDb({ settings, experiments: rows }), GALLERY_KV: kv },
    params: { id: "piececachee00002" },
  });
  assert.equal(viaPreview.status, 200);
  assert.equal(viaPreview.headers.get("Content-Type"), "model/gltf-binary");
  assert.match(viaPreview.headers.get("Cache-Control") || "", /private, no-store/);
  assert.equal(viaPreview.headers.get("X-Robots-Tag"), "noindex, nofollow");

  // Fichier local uniquement : /api/models ne sert rien.
  const localOnly = await modelFile({
    request: new Request("https://site.example/api/models/piecevisible0001"),
    env,
    params: { id: "piecevisible0001" },
  });
  assert.equal(localOnly.status, 404);

  const badId = await modelFile({
    request: new Request("https://site.example/api/models/../x"),
    env,
    params: { id: "../x" },
  });
  assert.equal(badId.status, 404);
  const wrongMethod = await modelFile({
    request: new Request("https://site.example/api/models/piececachee00002", { method: "POST" }),
    env,
    params: { id: "piececachee00002" },
  });
  assert.equal(wrongMethod.status, 405);
});
