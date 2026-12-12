import assert from "node:assert/strict";
import test from "node:test";

import { MAX_GALLERY_IMAGES, MAX_IMAGE_BYTES, sniffImage } from "../functions/_lib/gallery.js";

const PNG_HEADER = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_HEADER = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const WEBP_HEADER = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

test("sniffImage : JPEG, PNG et WebP réels reconnus par leurs octets magiques", () => {
  assert.deepEqual(sniffImage(JPEG_HEADER), { type: "image/jpeg", ext: "jpg" });
  assert.deepEqual(sniffImage(PNG_HEADER), { type: "image/png", ext: "png" });
  assert.deepEqual(sniffImage(WEBP_HEADER), { type: "image/webp", ext: "webp" });
});

test("sniffImage : SVG, texte et fichiers tronqués refusés", () => {
  assert.equal(sniffImage(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>")), null);
  assert.equal(sniffImage(new TextEncoder().encode("ceci n'est pas une image")), null);
  assert.equal(sniffImage(new Uint8Array([0xff, 0xd8])), null);
  assert.equal(sniffImage(new Uint8Array([])), null);
});

test("limites galerie : 60 images, 2 000 000 octets pièce", () => {
  assert.equal(MAX_GALLERY_IMAGES, 60);
  assert.equal(MAX_IMAGE_BYTES, 2_000_000);
});
