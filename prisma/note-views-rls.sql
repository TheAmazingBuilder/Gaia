-- Module 11 - Note views (gaia_note_views)
-- Same security model as prisma/rls.sql: direct anon/authenticated
-- access is deliberately denied (fail closed). Prisma runs only on the
-- trusted Next.js server with a BYPASSRLS role, and API handlers still
-- enforce ownership with the authenticated session's userId.
-- Applying this script is a separate operator action, after
-- `npx prisma db push` has created the table.

ALTER TABLE gaia_note_views ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gaia_note_views_deny_direct_client_access ON gaia_note_views;
CREATE POLICY gaia_note_views_deny_direct_client_access ON gaia_note_views
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);
