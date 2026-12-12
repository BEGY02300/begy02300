import assert from "node:assert/strict";
import test from "node:test";
import { publicAccountView } from "../functions/_lib/accounts.js";
import { validateAccount } from "../functions/api/admin/[[path]].js";

const baseRow = {
  platform: "GitHub",
  username: "BEGY02300",
  url: "https://github.com/BEGY02300",
  category: "dev",
  sort_order: 0,
};

test("image par lien : monogramme par défaut, avatar GitHub auto, galerie publique", () => {
  const mono = publicAccountView({ ...baseRow });
  assert.deepEqual(mono.image, { source: "mono", url: null, focusX: 50, focusY: 50 });

  const github = publicAccountView({ ...baseRow, image_source: "github" });
  assert.equal(github.image.source, "github");
  assert.equal(github.image.url, "https://github.com/BEGY02300.png");

  const gallery = publicAccountView({
    ...baseRow,
    image_source: "gallery",
    image_id: "img12345678",
    image_public: true,
    image_focus_x: 20,
    image_focus_y: 80,
  });
  assert.deepEqual(gallery.image, { source: "gallery", url: "/api/gallery/img12345678", focusX: 20, focusY: 80 });

  const privateGallery = publicAccountView({
    ...baseRow,
    image_source: "gallery",
    image_id: "img12345678",
    image_public: false,
  });
  assert.equal(privateGallery.image.source, "mono", "une image privée retombe en monogramme en public");
  assert.equal(privateGallery.image.url, null);

  const clamped = publicAccountView({ ...baseRow, image_focus_x: 250, image_focus_y: -5 });
  assert.equal(clamped.image.focusX, 100);
  assert.equal(clamped.image.focusY, 0);

  const nonGithub = publicAccountView({
    ...baseRow, platform: "Steam", image_source: "github",
  });
  assert.equal(nonGithub.image.source, "mono", "avatar GitHub uniquement pour la plateforme GitHub");
});

test("validation image : source contrôlée, image requise pour gallery, focales bornées", () => {
  const ok = validateAccount({
    platform: "Steam", username: "s", url: "https://steamcommunity.com/id/s",
    category: "jeux", imageSource: "gallery", imageId: "img12345678",
    imageFocusX: 10, imageFocusY: 90,
  });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.clean.imageFocusX, 10);

  const missingImage = validateAccount({
    platform: "Steam", username: "s", url: "https://steamcommunity.com/id/s",
    category: "jeux", imageSource: "gallery",
  });
  assert.ok(missingImage.errors.some((e) => e.includes("image uploadée")));

  const badSource = validateAccount({
    platform: "Steam", username: "s", url: "https://steamcommunity.com/id/s",
    category: "jeux", imageSource: "evil",
  });
  assert.ok(badSource.errors.some((e) => e.includes("imageSource")));

  const badFocus = validateAccount(
    { imageFocusX: 150 },
    { partial: true }
  );
  assert.ok(badFocus.errors.some((e) => e.includes("imageFocusX")));
});
