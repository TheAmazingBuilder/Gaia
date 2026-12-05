-- Module 11 tranche 9 - Passkeys WebAuthn (gaia_passkey_credentials)
-- Same security model as prisma/rls.sql: direct anon/authenticated
-- access is deliberately denied (fail closed). Prisma runs only on the
-- trusted Next.js server with a BYPASSRLS role, and API handlers still
-- enforce ownership with the authenticated session's userId.
-- Applying this script is a separate operator action, after
-- `npx prisma db push` has created the table.
-- Note: this table only holds public key material (WebAuthn private
-- keys never leave the authenticator), but it is still denied to
-- direct client access like every other table.

ALTER TABLE gaia_passkey_credentials ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gaia_passkey_credentials_deny_direct_client_access ON gaia_passkey_credentials;
CREATE POLICY gaia_passkey_credentials_deny_direct_client_access ON gaia_passkey_credentials
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);
