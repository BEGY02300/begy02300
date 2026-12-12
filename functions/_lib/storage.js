// Interface de stockage d'images (derrière ce module, on peut changer de backend).
// Choix actuel : Cloudflare KV (namespace GALLERY_KV) — gratuit sans carte,
// suppression réelle des octets, aucun jeton d'écriture tiers exposé.
// Limites gratuites KV vérifiées le 12/12/2026 : 100 000 lectures/jour,
// 1 000 écritures/jour, 1 Go stocké, 25 Mio par valeur. Les requêtes Pages
// Functions (100 000/jour) sont partagées entre toutes les routes.

export function createKvStorage(kv) {
  return {
    async put(key, bytes, contentType) {
      await kv.put(key, bytes, { metadata: { contentType } });
    },
    async getWithMetadata(key) {
      return kv.getWithMetadata(key, { type: "arrayBuffer" });
    },
    async delete(key) {
      await kv.delete(key);
    },
  };
}

export function imageStorage(env) {
  if (!env?.GALLERY_KV) return null;
  return createKvStorage(env.GALLERY_KV);
}
