import { fetchCached, fetchJson } from "./shared.js";

const CACHE_AGE_MS = 60 * 60 * 1000;

export async function fetchData() {
  return fetchCached("portfolio-api-github", CACHE_AGE_MS, async () => {
    const payload = await fetchJson("/api/github");
    const data = payload && payload.data;
    if (!data || !Array.isArray(data.repositories)) {
      throw new Error("La réponse GitHub ne contient pas la liste des dépôts attendue.");
    }
    return { repositories: data.repositories };
  });
}
