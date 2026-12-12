// Galerie : validation des images par octets magiques (jamais par extension
// ni par le type déclaré par le navigateur).
// Limites du plan gratuit KV : 1 Go de stockage, 25 MiB par valeur,
// 1 000 écritures/jour — nos images sont plafonnées bien en dessous.

export const MAX_IMAGE_BYTES = 2_000_000;
export const MAX_GALLERY_IMAGES = 60;

const SIGNATURES = [
  { type: "image/jpeg", ext: "jpg", test: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    type: "image/png",
    ext: "png",
    test: (b) => b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a,
  },
  {
    type: "image/webp",
    ext: "webp",
    test: (b) =>
      b.length >= 12 &&
      b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && // RIFF
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50, // WEBP
  },
];

export function sniffImage(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (const sig of SIGNATURES) {
    if (sig.test(view)) return { type: sig.type, ext: sig.ext };
  }
  return null;
}
