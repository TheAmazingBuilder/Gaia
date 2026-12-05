-- Module 11 - Flashcards (gaia_flashcards)
-- Same security model as prisma/rls.sql: direct anon/authenticated
-- access is deliberately denied (fail closed). Prisma runs only on the
-- trusted Next.js server with a BYPASSRLS role, and API handlers still
-- enforce ownership with the authenticated session's userId.
-- Applying this script is a separate operator action, after
-- `npx prisma db push` has created the table.

ALTER TABLE gaia_flashcards ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gaia_flashcards_deny_direct_client_access ON gaia_flashcards;
CREATE POLICY gaia_flashcards_deny_direct_client_access ON gaia_flashcards
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);
