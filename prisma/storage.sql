-- Gaïa — Supabase Storage (private bucket; server-only access).
-- See prisma/rls.sql for the identity decision: application users use CUID
-- IDs and custom sessions, not Supabase Auth UUIDs. Direct anon/authenticated
-- Storage access is intentionally denied until an explicit identity mapping
-- is implemented. The server's service-role client bypasses these policies.
-- Applying this script is a separate operator action; no Supabase project is
-- modified by this repository change.

-- Bucket (idempotent). file_size_limit mirrors GAIA_MAX_FILE_BYTES
-- (25 MiB) so an oversized signed upload is rejected by Storage itself,
-- not only at finalize time.
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('gaia-files', 'gaia-files', false, 26214400)
ON CONFLICT (id) DO UPDATE SET file_size_limit = EXCLUDED.file_size_limit;

-- storage.objects : direct anon/authenticated access is denied until an
-- explicit Supabase Auth identity mapping exists.
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_files_select ON storage.objects;
CREATE POLICY gaia_files_select ON storage.objects
  AS RESTRICTIVE
  FOR SELECT
  USING (bucket_id = 'gaia-files' AND false);

DROP POLICY IF EXISTS gaia_files_insert ON storage.objects;
CREATE POLICY gaia_files_insert ON storage.objects
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (bucket_id = 'gaia-files' AND false);

DROP POLICY IF EXISTS gaia_files_update ON storage.objects;
CREATE POLICY gaia_files_update ON storage.objects
  AS RESTRICTIVE
  FOR UPDATE
  USING (bucket_id = 'gaia-files' AND false)
  WITH CHECK (bucket_id = 'gaia-files' AND false);

DROP POLICY IF EXISTS gaia_files_delete ON storage.objects;
CREATE POLICY gaia_files_delete ON storage.objects
  AS RESTRICTIVE
  FOR DELETE
  USING (bucket_id = 'gaia-files' AND false);
