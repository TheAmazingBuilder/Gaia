-- Gaïa — direct file-upload reservations.
-- Apply this schema patch before prisma/rls.sql.
-- This file only changes database schema when an operator explicitly runs it;
-- it is never executed by the application or by this repository workflow.
--
-- The reservation binds one authenticated application user to one server-
-- generated Storage path and a bounded byte count. The uploaded object is not
-- a GaiaFile until a server-side finalization step validates it.

BEGIN;

CREATE TABLE IF NOT EXISTS gaia_file_upload_intents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  folder_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMPTZ,
  CONSTRAINT gaia_file_upload_intents_size_positive CHECK (size > 0),
  CONSTRAINT gaia_file_upload_intents_status_valid
    CHECK (status IN ('pending', 'completed', 'failed', 'expired')),
  CONSTRAINT gaia_file_upload_intents_user_fk
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS gaia_file_upload_intents_storage_path_key
  ON gaia_file_upload_intents(storage_path);

CREATE INDEX IF NOT EXISTS gaia_file_upload_intents_user_status_idx
  ON gaia_file_upload_intents(user_id, status);

CREATE INDEX IF NOT EXISTS gaia_file_upload_intents_expiry_status_idx
  ON gaia_file_upload_intents(expires_at, status);

ALTER TABLE gaia_file_upload_intents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_file_upload_intents_deny_direct_client_access
  ON gaia_file_upload_intents;

CREATE POLICY gaia_file_upload_intents_deny_direct_client_access
  ON gaia_file_upload_intents
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);

COMMIT;
