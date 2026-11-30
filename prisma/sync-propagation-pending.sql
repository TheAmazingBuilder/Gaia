-- Gaïa — propagations de blocs synchronisés en attente (LOT C3).
-- Table créée aussi par `prisma db push` (modèle SyncPropagationPending) ;
-- ce script sert aux environnements où le schéma est appliqué à la main.
-- Applying this script is a separate operator action; no Supabase project
-- is modified by this repository change.

CREATE TABLE IF NOT EXISTS gaia_sync_propagation_pending (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  source_note_id TEXT NOT NULL,
  target_note_id TEXT NOT NULL,
  synced_texts TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS gaia_sync_propagation_pending_user_source_target_key
  ON gaia_sync_propagation_pending (user_id, source_note_id, target_note_id);

CREATE INDEX IF NOT EXISTS gaia_sync_propagation_pending_user_updated_idx
  ON gaia_sync_propagation_pending (user_id, updated_at);

ALTER TABLE gaia_sync_propagation_pending ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_sync_propagation_pending_deny_all ON gaia_sync_propagation_pending;
CREATE POLICY gaia_sync_propagation_pending_deny_all ON gaia_sync_propagation_pending
  AS RESTRICTIVE FOR ALL
  USING (false)
  WITH CHECK (false);
