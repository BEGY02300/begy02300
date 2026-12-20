-- Paramètres avancés des pièces 3D / expérimentations.
-- Les valeurs par défaut conservent le comportement des pièces existantes.

ALTER TABLE experiments ADD COLUMN animation_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE experiments ADD COLUMN animation_speed REAL NOT NULL DEFAULT 1.0;
ALTER TABLE experiments ADD COLUMN animation_intensity REAL NOT NULL DEFAULT 1.0;
ALTER TABLE experiments ADD COLUMN interactive_points TEXT NOT NULL DEFAULT '[]';
ALTER TABLE experiments ADD COLUMN mobile_visible INTEGER NOT NULL DEFAULT 1;
ALTER TABLE experiments ADD COLUMN scene_text TEXT NOT NULL DEFAULT '';
ALTER TABLE experiments ADD COLUMN ambience TEXT NOT NULL DEFAULT 'studio';
ALTER TABLE experiments ADD COLUMN background_color TEXT NOT NULL DEFAULT '';
ALTER TABLE experiments ADD COLUMN accent_color TEXT NOT NULL DEFAULT '#22d3ee';
ALTER TABLE experiments ADD COLUMN model_color TEXT NOT NULL DEFAULT '';
ALTER TABLE experiments ADD COLUMN texture_url TEXT NOT NULL DEFAULT '';
