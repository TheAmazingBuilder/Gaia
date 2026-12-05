-- Module 11 - Calendar ICS feed (gaia_calendar_feeds)
-- Same security model as prisma/rls.sql: direct anon/authenticated
-- access is deliberately denied (fail closed). Prisma runs only on the
-- trusted Next.js server with a BYPASSRLS role, and API handlers still
-- enforce ownership with the authenticated session's userId (the public
-- feed route resolves the owner from the token hash server-side).
-- Applying this script is a separate operator action, after
-- `npx prisma db push` has created the table.

ALTER TABLE gaia_calendar_feeds ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gaia_calendar_feeds_deny_direct_client_access ON gaia_calendar_feeds;
CREATE POLICY gaia_calendar_feeds_deny_direct_client_access ON gaia_calendar_feeds
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);
