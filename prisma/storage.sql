-- Gaïa — Supabase Storage (private bucket; server-only access).
-- See prisma/rls.sql for the identity decision: application users use CUID
-- IDs and custom sessions, not Supabase Auth UUIDs. Direct anon/authenticated
-- Storage access is intentionally denied until an explicit identity mapping
-- is implemented. The server's service-role client bypasses these policies.
-- Applying this script is a separate operator action; no Supabase project is
-- modified by this repository change.

-- Bucket (idempotent).
INSERT INTO storage.buckets (id, name, public)
VALUES ('gaia-files', 'gaia-files', false)
ON CONFLICT (id) DO NOTHING;

-- storage.objects : lecture/écriture réservées au propriétaire du chemin
-- (<userId>/...). NULL::text = id applicatif (cuid), comme rls.sql.
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_files_select ON storage.objects;
CREATE POLICY gaia_files_select ON storage.objects
  FOR SELECT
  USING (bucket_id = 'gaia-files' AND (storage.foldername(name))[1] = NULL::text);

DROP POLICY IF EXISTS gaia_files_insert ON storage.objects;
CREATE POLICY gaia_files_insert ON storage.objects
  FOR INSERT
  WITH CHECK (bucket_id = 'gaia-files' AND (storage.foldername(name))[1] = NULL::text);

DROP POLICY IF EXISTS gaia_files_update ON storage.objects;
CREATE POLICY gaia_files_update ON storage.objects
  FOR UPDATE
  USING (bucket_id = 'gaia-files' AND (storage.foldername(name))[1] = NULL::text)
  WITH CHECK (bucket_id = 'gaia-files' AND (storage.foldername(name))[1] = NULL::text);

DROP POLICY IF EXISTS gaia_files_delete ON storage.objects;
CREATE POLICY gaia_files_delete ON storage.objects
  FOR DELETE
  USING (bucket_id = 'gaia-files' AND (storage.foldername(name))[1] = NULL::text);
