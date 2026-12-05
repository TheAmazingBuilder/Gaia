-- Module 11 - Automatic tested backups (gaia_backups, gaia_backup_schedules)
-- Same security model as prisma/rls.sql: direct anon/authenticated
-- access is deliberately denied (fail closed). Prisma runs only on the
-- trusted Next.js server with a BYPASSRLS role, and API handlers still
-- enforce ownership with the authenticated session's userId (the public
-- cron trigger route resolves the owner from the token hash server-side).
-- Applying this script is a separate operator action, after
-- `npx prisma db push` has created the tables.

ALTER TABLE gaia_backups ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gaia_backups_deny_direct_client_access ON gaia_backups;
CREATE POLICY gaia_backups_deny_direct_client_access ON gaia_backups
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);

ALTER TABLE gaia_backup_schedules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gaia_backup_schedules_deny_direct_client_access ON gaia_backup_schedules;
CREATE POLICY gaia_backup_schedules_deny_direct_client_access ON gaia_backup_schedules
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);
