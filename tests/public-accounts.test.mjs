import assert from "node:assert/strict";
import test from "node:test";
import {
  detectPlatformFromUrl,
  normalizeHttpsUrl,
  parsePastedUrls,
} from "../functions/_lib/accounts.js";
import { onRequest as publicAccounts } from "../functions/api/public/accounts.js";

test("détection par motif d'URL : plateforme, pseudo et catégorie", () => {
  const cases = [
    ["https://github.com/BEGY02300", "GitHub", "BEGY02300", "dev"],
    ["https://gitlab.com/begy02", "GitLab", "begy02", "dev"],
    ["https://www.twitch.tv/begy02300", "Twitch", "begy02300", "video"],
    ["https://www.youtube.com/@Begy02300", "YouTube", "Begy02300", "video"],
    ["https://x.com/begy02300", "X", "begy02300", "reseaux"],
    ["https://twitter.com/begy02300", "X", "begy02300", "reseaux"],
    ["https://www.instagram.com/auguste_begy02300/", "Instagram", "auguste_begy02300", "reseaux"],
    ["https://www.reddit.com/user/begy02300", "Reddit", "begy02300", "reseaux"],
    ["https://open.spotify.com/user/begy02300", "Spotify", "begy02300", "reseaux"],
    ["https://steamcommunity.com/id/begy02300", "Steam", "begy02300", "jeux"],
    ["https://steamcommunity.com/profiles/76561198612871711/", "Steam", "76561198612871711", "jeux"],
    ["https://www.playstation.com/en-us/profile/BEGY02300/", "PlayStation", "BEGY02300", "jeux"],
    ["https://www.xbox.com/en-US/play/profile/Begy%2002300", "Xbox", "Begy 02300", "jeux"],
    ["https://www.epicgames.com/id/begy02300", "Epic Games", "begy02300", "jeux"],
    ["https://account.battle.net/profile/begy-1234", "Battle.net", "begy", "jeux"],
    ["https://www.gog.com/u/begy02300", "GOG", "begy02300", "jeux"],
    ["https://begy02300.itch.io/mon-jeu", "itch.io", "begy02300", "jeux"],
    ["https://discord.com/users/1125783712316002424", "Discord", "1125783712316002424", "reseaux"],
  ];
  for (const [url, platform, username, category] of cases) {
    const d = detectPlatformFromUrl(url);
    assert.equal(d.platform, platform, url);
    assert.equal(d.username, username, url);
    assert.equal(d.category, category, url);
    assert.equal(d.url, new URL(url).href, url);
  }
});

test("domaine inconnu : « Lien » générique, sans pseudo inventé", () => {
  const d = detectPlatformFromUrl("https://example.org/auguste/page");
  assert.equal(d.platform, "Lien");
  assert.equal(d.username, "");
  assert.equal(d.category, "autre");
  assert.equal(d.url, "https://example.org/auguste/page");
});

test("https uniquement : javascript:, data: et http: refusés, fragment retiré", () => {
  assert.equal(normalizeHttpsUrl("javascript:alert(1)"), null);
  assert.equal(normalizeHttpsUrl("data:text/html,<script>1</script>"), null);
  assert.equal(normalizeHttpsUrl("http://github.com/BEGY02300"), null);
  assert.equal(normalizeHttpsUrl("https://github.com/BEGY02300#section"), "https://github.com/BEGY02300");
  assert.equal(detectPlatformFromUrl("javascript:alert(1)").valid, false);
  assert.equal(detectPlatformFromUrl("http://github.com/BEGY02300").valid, false);
});

test("ajout en masse : une URL par ligne, lignes vides et commentaires ignorés", () => {
  const entries = parsePastedUrls("https://github.com/a\n\n# commentaire\nhttps://steamcommunity.com/id/b\n");
  assert.equal(entries.length, 2);
  assert.equal(entries[0].line, 1);
  assert.equal(entries[1].line, 4);
  assert.equal(entries[1].detected.platform, "Steam");
});

function fakeDb(rows) {
  return {
    prepare() {
      return { all: async () => ({ results: rows }) };
    },
  };
}

test("endpoint public : seuls les comptes publics, seuls les champs sûrs, jamais les notes", async () => {
  const rows = [
    {
      platform: "GitHub", username: "BEGY02300", url: "https://github.com/BEGY02300",
      category: "dev", sort_order: 1, visibility: "public", notes: "NOTE-PRIVEE-XYZ", hue: 265,
    },
    {
      platform: "Discord", username: "pseudo-prive", url: "https://discord.com/users/1",
      category: "reseaux", sort_order: 2, visibility: "private", notes: "NOTE-PRIVEE-XYZ", hue: 235,
    },
    {
      platform: "Ancien", username: "http-only", url: "http://example.com/x",
      category: "autre", sort_order: 3, visibility: "public", notes: "NOTE-PRIVEE-XYZ", hue: null,
    },
  ];
  const res = await publicAccounts({
    request: new Request("https://site.example/api/public/accounts"),
    env: { DB: fakeDb(rows) },
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("Cache-Control") || "", /s-maxage=60/);
  const text = await res.text();
  assert.ok(!text.includes("NOTE-PRIVEE-XYZ"), "la note privée ne doit apparaître nulle part");
  assert.ok(!text.includes("pseudo-prive"));
  assert.ok(!text.includes("hiddenPlatforms"));
  assert.ok(!text.includes("http-only"), "une ancienne URL http ne doit pas être exposée");
  const data = JSON.parse(text);
  assert.equal(data.accounts.length, 1);
  assert.deepEqual(Object.keys(data.accounts[0]).sort(), ["category", "image", "order", "platform", "url", "username"]);
  assert.equal(data.accounts[0].order, 1);

  const etag = res.headers.get("ETag");
  assert.ok(etag);
  const res2 = await publicAccounts({
    request: new Request("https://site.example/api/public/accounts", { headers: { "If-None-Match": etag } }),
    env: { DB: fakeDb(rows) },
  });
  assert.equal(res2.status, 304);
});

test("aperçu : comptes privés et images privées inclus, marqués brouillons, sans cache", async () => {
  const { createPreviewToken } = await import("../functions/_lib/preview.js");
  const settings = {};
  const { token } = await createPreviewToken({
    prepare: () => ({ bind: (key, value) => ({ run: async () => { settings[key] = value; } }) }),
    batch: async (stmts) => { for (const stmt of stmts) await stmt.run(); },
  });
  const accountRows = [
    {
      platform: "GitHub", username: "BEGY02300", url: "https://github.com/BEGY02300",
      category: "dev", sort_order: 0, visibility: "public", image_source: "mono",
      image_id: null, image_focus_x: 50, image_focus_y: 50,
    },
    {
      platform: "Discord", username: "pseudo-prive", url: "https://discord.com/users/1",
      category: "reseaux", sort_order: 1, visibility: "private", image_source: "gallery",
      image_id: "imageprivee00001", image_focus_x: 50, image_focus_y: 50,
    },
  ];
  const galleryRows = [{ id: "imageprivee00001", visibility: "private" }];
  const db = {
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
          if (/FROM accounts/.test(sql)) {
            return { results: /WHERE visibility = 'public'/.test(sql)
              ? accountRows.filter((row) => row.visibility === "public")
              : accountRows };
          }
          if (/FROM gallery_items/.test(sql)) return { results: galleryRows };
          if (/FROM account_classes/.test(sql)) return { results: [] };
          throw new Error("table inconnue : " + sql);
        },
        async first() {
          return galleryRows.find((row) => row.id === stmt.args[0]) || null;
        },
      };
      return stmt;
    },
  };
  const res = await publicAccounts({
    request: new Request("https://site.example/api/public/accounts?preview=" + token),
    env: { DB: db },
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("Cache-Control") || "", /private, no-store/);
  assert.equal(res.headers.get("X-Robots-Tag"), "noindex, nofollow");
  assert.equal(res.headers.get("ETag"), null);
  const data = await res.json();
  assert.equal(data.preview, true);
  assert.equal(data.accounts.length, 2);
  const github = data.accounts.find((a) => a.platform === "GitHub");
  assert.equal("hidden" in github, false);
  const discord = data.accounts.find((a) => a.platform === "Discord");
  assert.equal(discord.hidden, true);
  assert.equal(discord.image.source, "gallery");
  assert.equal(discord.image.url, "/api/gallery/imageprivee00001");

  // Sans jeton d'aperçu, le compte privé reste absent.
  const pub = await publicAccounts({
    request: new Request("https://site.example/api/public/accounts"),
    env: { DB: db },
  });
  const pubData = await pub.json();
  assert.deepEqual(pubData.accounts.map((a) => a.platform), ["GitHub"]);
});
