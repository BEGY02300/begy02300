import assert from "node:assert/strict";
import test from "node:test";
import { detectPlatformFromUrl, slugifyClassName } from "../functions/_lib/accounts.js";
import {
  activeManual,
  buildPresence,
  readPresenceSettings,
} from "../functions/_lib/presence.js";
import {
  parseLinks,
  parseTags,
  projectPublicView,
  validateProject,
} from "../functions/_lib/showcase.js";

test("présence : seuls statut, jeu et Spotify (si activé) sont exposés", () => {
  const settings = readPresenceSettings({});
  assert.equal(settings.enabled, true);
  assert.equal(settings.showSpotify, false);
  const lanyard = {
    success: true,
    data: {
      discord_status: "online",
      activities: [
        { type: 4, name: "Custom Status", state: "ne doit pas passer" },
        { type: 0, name: "Mon Jeu", details: "détail privé" },
        { type: 2, name: "Spotify", details: "Titre", state: "Artiste" },
      ],
      spotify: { song: "Titre", artist: "Artiste", album: "Album" },
    },
  };
  const presence = buildPresence(lanyard, settings);
  assert.equal(presence.status, "online");
  assert.deepEqual(presence.game, { name: "Mon Jeu" });
  assert.equal(presence.spotify, null, "Spotify masqué tant que non activé");
  assert.ok(!JSON.stringify(presence).includes("ne doit pas passer"));
  assert.ok(!JSON.stringify(presence).includes("détail privé"));

  const withSpotify = buildPresence(lanyard, { ...settings, showSpotify: true });
  assert.equal(withSpotify.spotify.title, "Titre");
  assert.equal(withSpotify.spotify.artist, "Artiste");

  const offline = buildPresence(
    { data: { discord_status: "offline", activities: [{ type: 0, name: "Ne doit pas passer" }] } },
    settings
  );
  assert.deepEqual(offline, { status: "offline", game: null, spotify: null });
  assert.equal(buildPresence(null, settings), null);
  assert.equal(buildPresence({ success: false }, settings), null);
});

test("présence : jeux masqués par l'utilisateur", () => {
  const settings = readPresenceSettings({
    presence_hidden_games: JSON.stringify(["visual studio"]),
  });
  const presence = buildPresence(
    { data: { discord_status: "idle", activities: [{ type: 0, name: "Visual Studio Code" }] } },
    settings
  );
  assert.equal(presence.game, null);
  assert.equal(presence.status, "idle");
});

test("statut manuel : prioritaire seulement avant expiration", () => {
  const now = new Date("2026-12-12T12:00:00.000Z");
  const settings = readPresenceSettings({
    presence_manual_text: "concentré",
    presence_manual_until: "2026-12-12T18:00:00.000Z",
  });
  assert.deepEqual(activeManual(settings, now), { text: "concentré", until: "2026-12-12T18:00:00.000Z" });
  const expired = readPresenceSettings({
    presence_manual_text: "concentré",
    presence_manual_until: "2026-12-12T11:00:00.000Z",
  });
  assert.equal(activeManual(expired, now), null);
  const noDate = readPresenceSettings({ presence_manual_text: "en pause déjeuner" });
  assert.deepEqual(activeManual(noDate, now), { text: "en pause déjeuner", until: null });
});

test("vitrine : validation, tags, liens https uniquement, vue publique", () => {
  assert.deepEqual(parseTags("python, three.js; python"), ["python", "three.js"]);
  assert.deepEqual(parseLinks({ github: "https://github.com/a/b", site: "javascript:alert(1)" }), {
    github: "https://github.com/a/b",
  });

  const bad = validateProject({
    title: "Projet",
    links: { github: "javascript:alert(1)" },
  });
  assert.ok(bad.errors.some((e) => e.includes("github")));

  const ok = validateProject({
    title: "Impression",
    summary: "résumé",
    type: "impression3d",
    status: "termine",
    tags: "pla, 3d",
    links: { cults: "https://cults3d.com/fr/users/a" },
    pinned: true,
  });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.clean.visible, 1);

  const view = projectPublicView({
    id: "p1", title: "T", summary: "S", description: "D", type: "code",
    tags: '["a"]', status: "en-cours", cover_image_id: "img12345678",
    links: '{"github":"https://github.com/a/b"}', source_repo: "b",
    pinned: 1, visible: 1, sort_order: 3,
  }, ["img12345678"]);
  assert.equal(view.coverUrl, "/api/gallery/img12345678");
  assert.deepEqual(view.images, ["/api/gallery/img12345678"]);
  assert.ok(!("sourceRepo" in view) && !("source_repo" in view));
  assert.ok(!("visible" in view));
});

test("détection étendue : discord.gg, impression 3D, vidéo", () => {
  const invite = detectPlatformFromUrl("https://discord.gg/begyville");
  assert.equal(invite.platform, "Discord");
  assert.equal(invite.category, "communaute");
  assert.equal(invite.className, "Communauté");

  const cults = detectPlatformFromUrl("https://cults3d.com/fr/users/begy02300");
  assert.equal(cults.platform, "Cults3D");
  assert.equal(cults.username, "begy02300");
  assert.equal(cults.category, "impression-3d");

  const printables = detectPlatformFromUrl("https://www.printables.com/@BEGY02300_1");
  assert.equal(printables.platform, "Printables");
  assert.equal(printables.category, "impression-3d");

  const maker = detectPlatformFromUrl("https://makerworld.com/@begy02300_42");
  assert.equal(maker.platform, "MakerWorld");

  const yt = detectPlatformFromUrl("https://www.youtube.com/@Begy02300");
  assert.equal(yt.category, "video");
  assert.equal(yt.className, "Vidéo");

  assert.equal(slugifyClassName("Impression 3D"), "impression-3d");
  assert.equal(slugifyClassName("Réseaux sociaux"), "reseaux-sociaux");
  assert.equal(slugifyClassName("  Vidéo!! "), "video");
});
