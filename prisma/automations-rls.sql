-- Module 11 - Automations (gaia_automation_rules, gaia_automation_runs)
-- Same security model as prisma/rls.sql: direct anon/authenticated
-- access is deliberately denied (fail closed). Prisma runs only on the
-- trusted Next.js server with a BYPASSRLS role, and API handlers still
-- enforce ownership with the authenticated session's userId.
-- Applying this script is a separate operator action, after
-- `npx prisma db push` has created the tables.

ALTER TABLE gaia_automation_rules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gaia_automation_rules_deny_direct_client_access ON gaia_automation_rules;
CREATE POLICY gaia_automation_rules_deny_direct_client_access ON gaia_automation_rules
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);

ALTER TABLE gaia_automation_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gaia_automation_runs_deny_direct_client_access ON gaia_automation_runs;
CREATE POLICY gaia_automation_runs_deny_direct_client_access ON gaia_automation_runs
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);
