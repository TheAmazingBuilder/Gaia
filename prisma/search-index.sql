-- Gaïa — index de recherche (LOT C5, optionnel mais recommandé à l'échelle).
-- La recherche pré-filtre en ILIKE sur gaia_notes.title et gaia_notes.blocks
-- (voir src/modules/notes/repositories/notes.ts, searchWhere). Sans index,
-- PostgreSQL fait un scan séquentiel borné aux notes de l'utilisateur ;
-- avec pg_trgm, les contains insensibles à la casse deviennent indexés.
-- Applying this script is a separate operator action; no Supabase project
-- is modified by this repository change.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS gaia_notes_title_trgm_idx
  ON gaia_notes USING gin (title gin_trgm_ops);

CREATE INDEX IF NOT EXISTS gaia_notes_blocks_trgm_idx
  ON gaia_notes USING gin (blocks gin_trgm_ops);

-- Module 5 (S12) : index fichiers — la recherche fichiers (F12) fait des
-- contains sur le nom et le texte extrait (OCR).
CREATE INDEX IF NOT EXISTS gaia_files_name_trgm_idx
  ON gaia_files USING gin (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS gaia_files_ocr_trgm_idx
  ON gaia_files USING gin (ocr_text gin_trgm_ops);
