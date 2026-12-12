-- Phase 4 : image par lien (compte). Source : monogramme (defaut), avatar GitHub
-- automatique, ou image uploadee de la galerie KV. Recadrage = point focal
-- en pourcentages, applique cote client via object-position (cover).
ALTER TABLE accounts ADD COLUMN image_source TEXT NOT NULL DEFAULT 'mono';
ALTER TABLE accounts ADD COLUMN image_id TEXT;
ALTER TABLE accounts ADD COLUMN image_focus_x INTEGER NOT NULL DEFAULT 50;
ALTER TABLE accounts ADD COLUMN image_focus_y INTEGER NOT NULL DEFAULT 50;
