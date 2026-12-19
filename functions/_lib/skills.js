// Compétences gérées à la main dans le dashboard : validation, vues admin et
// arbre public (catégories ordonnées, compétences visibles uniquement).
export const SKILL_CATEGORY_NAME_MAX = 60;
export const SKILL_LABEL_MAX = 60;
export const SKILL_DETAIL_MAX = 120;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;

export function slugifySkillCategory(name) {
  const base = String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return base || "categorie";
}

export function isSkillCategoryId(value) {
  return typeof value === "string" && SLUG_RE.test(value);
}

export function validateSkillCategory(body) {
  const name = typeof body?.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  if (!name || name.length > SKILL_CATEGORY_NAME_MAX) {
    return { error: `Nom de catégorie requis (1 à ${SKILL_CATEGORY_NAME_MAX} caractères)` };
  }
  return { name };
}

export function categoryView(row) {
  return {
    id: row.id,
    name: String(row.name || row.id),
    order: Number(row.sort_order) || 0,
  };
}

export function validateSkill(body, { partial = false } = {}) {
  const errors = [];
  const clean = {};
  const src = body && typeof body === "object" ? body : {};

  if (src.categoryId !== undefined) {
    if (!isSkillCategoryId(src.categoryId)) errors.push("categoryId invalide");
    else clean.categoryId = src.categoryId;
  } else if (!partial) {
    errors.push("categoryId est requis");
  }

  if (src.label !== undefined) {
    const label = typeof src.label === "string" ? src.label.trim().replace(/\s+/g, " ") : "";
    if (!label || label.length > SKILL_LABEL_MAX) errors.push(`label invalide (1 à ${SKILL_LABEL_MAX} caractères)`);
    else clean.label = label;
  } else if (!partial) {
    errors.push("label est requis");
  }

  if (src.detail !== undefined) {
    if (src.detail !== null && typeof src.detail !== "string") errors.push("detail invalide");
    else clean.detail = String(src.detail || "").trim().slice(0, SKILL_DETAIL_MAX);
  } else if (!partial) {
    clean.detail = "";
  }

  if (src.visible !== undefined) clean.visible = src.visible ? 1 : 0;
  else if (!partial) clean.visible = 1;

  return { clean, errors };
}

export function skillView(row) {
  return {
    id: row.id,
    categoryId: row.category_id,
    label: String(row.label || ""),
    detail: String(row.detail || ""),
    visible: Boolean(row.visible),
    order: Number(row.sort_order) || 0,
  };
}

// Arbre public : seules les compétences visibles (ou toutes en aperçu, avec
// `hidden: true` pour que la page d'aperçu puisse les signaler).
export function publicSkillsTree(categoryRows, skillRows, { includeHidden = false } = {}) {
  const byCategory = new Map();
  for (const row of skillRows || []) {
    if (!row || !row.category_id) continue;
    if (!includeHidden && !row.visible) continue;
    if (!byCategory.has(row.category_id)) byCategory.set(row.category_id, []);
    const item = {
      id: row.id,
      label: String(row.label || ""),
      detail: String(row.detail || ""),
      order: Number(row.sort_order) || 0,
    };
    if (includeHidden && !row.visible) item.hidden = true;
    byCategory.get(row.category_id).push(item);
  }
  return (categoryRows || [])
    .filter((cat) => cat && byCategory.has(cat.id))
    .map((cat) => ({ ...categoryView(cat), skills: byCategory.get(cat.id) }))
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, "fr"))
    .map((cat) => ({
      ...cat,
      skills: cat.skills.sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, "fr")),
    }));
}
