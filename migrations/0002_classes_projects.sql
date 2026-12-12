-- Phase 3 : classes créées par l'utilisateur, vitrine de projets, images de projets.
-- Les comptes existants gardent leur valeur `category` : les slugs historiques
-- (jeux, dev, reseaux, autre) deviennent les classes initiales.

CREATE TABLE IF NOT EXISTS account_classes (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

INSERT OR IGNORE INTO account_classes (slug, name, sort_order, created_at) VALUES
  ('reseaux', 'Réseaux', 0, '2026-12-12T00:00:00.000Z'),
  ('jeux', 'Jeux', 1, '2026-12-12T00:00:00.000Z'),
  ('dev', 'Dev', 2, '2026-12-12T00:00:00.000Z'),
  ('autre', 'Autre', 3, '2026-12-12T00:00:00.000Z');

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  description TEXT,
  type TEXT NOT NULL DEFAULT 'autre',
  tags TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'en-cours',
  cover_image_id TEXT,
  pinned INTEGER NOT NULL DEFAULT 0,
  visible INTEGER NOT NULL DEFAULT 1,
  links TEXT NOT NULL DEFAULT '{}',
  source_repo TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS project_images (
  project_id TEXT NOT NULL,
  image_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (project_id, image_id)
);
