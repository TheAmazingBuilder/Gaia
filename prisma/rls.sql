-- SECURITY MODEL — Gaïa currently uses its own application sessions (AuthSession)
-- and CUID User.id values. It does NOT authenticate browser requests with
-- Supabase Auth, whose auth.uid() is a UUID. Comparing those identities cannot
-- establish an owner, so direct anon/authenticated access is deliberately
-- denied below (fail closed). Do not replace false with auth.uid()::text
-- until a verified Supabase-Auth-to-Gaïa-user mapping and migration exist.
--
-- Prisma runs only on the trusted Next.js server and MUST connect with a
-- database role that has BYPASSRLS (normally Supabase's postgres role). Verify
-- this for DATABASE_URL before applying this script:
--   SELECT current_user, rolbypassrls FROM pg_roles WHERE rolname = current_user;
-- The browser must never receive DATABASE_URL or the Storage service-role key.
-- API handlers MUST still enforce ownership with the authenticated session's
-- userId on every query. If DATABASE_URL does not bypass RLS, these deny-all
-- policies will also block the application server and must not be applied.
-- Applying these scripts is a separate operator action; this commit does not
-- modify any Supabase project or production data.

-- Custom authentication tables contain emails, password hashes and session
-- digests. They are server-only and must never be exposed through PostgREST.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS users_deny_direct_client_access ON users;
CREATE POLICY users_deny_direct_client_access ON users
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);

ALTER TABLE auth_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS auth_sessions_deny_direct_client_access ON auth_sessions;
CREATE POLICY auth_sessions_deny_direct_client_access ON auth_sessions
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);

-- Gaïa — workspace de notes
-- ═════════════════════════════════════════════════════════════════════════════
-- Each table has per-operation policies that deliberately deny direct client access.
-- Les lignes en corbeille (deleted_at non nul) restent scopées au propriétaire ;
-- le filtre deleted_at est appliqué par le code serveur (src/server/gaia.ts).

-- gaia_notes
ALTER TABLE gaia_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_notes_select ON gaia_notes;
CREATE POLICY gaia_notes_select ON gaia_notes
  AS RESTRICTIVE
  FOR SELECT
  USING (false);

DROP POLICY IF EXISTS gaia_notes_insert ON gaia_notes;
CREATE POLICY gaia_notes_insert ON gaia_notes
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_notes_update ON gaia_notes;
CREATE POLICY gaia_notes_update ON gaia_notes
  AS RESTRICTIVE
  FOR UPDATE
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_notes_delete ON gaia_notes;
CREATE POLICY gaia_notes_delete ON gaia_notes
  AS RESTRICTIVE
  FOR DELETE
  USING (false);

-- gaia_folders
ALTER TABLE gaia_folders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_folders_select ON gaia_folders;
CREATE POLICY gaia_folders_select ON gaia_folders
  AS RESTRICTIVE
  FOR SELECT
  USING (false);

DROP POLICY IF EXISTS gaia_folders_insert ON gaia_folders;
CREATE POLICY gaia_folders_insert ON gaia_folders
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_folders_update ON gaia_folders;
CREATE POLICY gaia_folders_update ON gaia_folders
  AS RESTRICTIVE
  FOR UPDATE
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_folders_delete ON gaia_folders;
CREATE POLICY gaia_folders_delete ON gaia_folders
  AS RESTRICTIVE
  FOR DELETE
  USING (false);

-- gaia_tags
ALTER TABLE gaia_tags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_tags_select ON gaia_tags;
CREATE POLICY gaia_tags_select ON gaia_tags
  AS RESTRICTIVE
  FOR SELECT
  USING (false);

DROP POLICY IF EXISTS gaia_tags_insert ON gaia_tags;
CREATE POLICY gaia_tags_insert ON gaia_tags
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_tags_update ON gaia_tags;
CREATE POLICY gaia_tags_update ON gaia_tags
  AS RESTRICTIVE
  FOR UPDATE
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_tags_delete ON gaia_tags;
CREATE POLICY gaia_tags_delete ON gaia_tags
  AS RESTRICTIVE
  FOR DELETE
  USING (false);

-- gaia_templates
ALTER TABLE gaia_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_templates_select ON gaia_templates;
CREATE POLICY gaia_templates_select ON gaia_templates
  AS RESTRICTIVE
  FOR SELECT
  USING (false);

DROP POLICY IF EXISTS gaia_templates_insert ON gaia_templates;
CREATE POLICY gaia_templates_insert ON gaia_templates
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_templates_update ON gaia_templates;
CREATE POLICY gaia_templates_update ON gaia_templates
  AS RESTRICTIVE
  FOR UPDATE
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_templates_delete ON gaia_templates;
CREATE POLICY gaia_templates_delete ON gaia_templates
  AS RESTRICTIVE
  FOR DELETE
  USING (false);

-- gaia_versions
ALTER TABLE gaia_versions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_versions_select ON gaia_versions;
CREATE POLICY gaia_versions_select ON gaia_versions
  AS RESTRICTIVE
  FOR SELECT
  USING (false);

DROP POLICY IF EXISTS gaia_versions_insert ON gaia_versions;
CREATE POLICY gaia_versions_insert ON gaia_versions
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_versions_update ON gaia_versions;
CREATE POLICY gaia_versions_update ON gaia_versions
  AS RESTRICTIVE
  FOR UPDATE
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_versions_delete ON gaia_versions;
CREATE POLICY gaia_versions_delete ON gaia_versions
  AS RESTRICTIVE
  FOR DELETE
  USING (false);

-- Module 2 — Knowledge Management System (K06, K08, K09, K12)
-- ═════════════════════════════════════════════════════════════════════════════
-- Mêmes 4 policies par table (SELECT / INSERT / UPDATE / DELETE),
-- direct client access is denied until the application identity is mapped.

-- gaia_note_relations
ALTER TABLE gaia_note_relations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_note_relations_select ON gaia_note_relations;
CREATE POLICY gaia_note_relations_select ON gaia_note_relations
  AS RESTRICTIVE
  FOR SELECT
  USING (false);

DROP POLICY IF EXISTS gaia_note_relations_insert ON gaia_note_relations;
CREATE POLICY gaia_note_relations_insert ON gaia_note_relations
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_note_relations_update ON gaia_note_relations;
CREATE POLICY gaia_note_relations_update ON gaia_note_relations
  AS RESTRICTIVE
  FOR UPDATE
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_note_relations_delete ON gaia_note_relations;
CREATE POLICY gaia_note_relations_delete ON gaia_note_relations
  AS RESTRICTIVE
  FOR DELETE
  USING (false);

-- gaia_smart_collections
ALTER TABLE gaia_smart_collections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_smart_collections_select ON gaia_smart_collections;
CREATE POLICY gaia_smart_collections_select ON gaia_smart_collections
  AS RESTRICTIVE
  FOR SELECT
  USING (false);

DROP POLICY IF EXISTS gaia_smart_collections_insert ON gaia_smart_collections;
CREATE POLICY gaia_smart_collections_insert ON gaia_smart_collections
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_smart_collections_update ON gaia_smart_collections;
CREATE POLICY gaia_smart_collections_update ON gaia_smart_collections
  AS RESTRICTIVE
  FOR UPDATE
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_smart_collections_delete ON gaia_smart_collections;
CREATE POLICY gaia_smart_collections_delete ON gaia_smart_collections
  AS RESTRICTIVE
  FOR DELETE
  USING (false);

-- gaia_knowledge_canvases
ALTER TABLE gaia_knowledge_canvases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_knowledge_canvases_select ON gaia_knowledge_canvases;
CREATE POLICY gaia_knowledge_canvases_select ON gaia_knowledge_canvases
  AS RESTRICTIVE
  FOR SELECT
  USING (false);

DROP POLICY IF EXISTS gaia_knowledge_canvases_insert ON gaia_knowledge_canvases;
CREATE POLICY gaia_knowledge_canvases_insert ON gaia_knowledge_canvases
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_knowledge_canvases_update ON gaia_knowledge_canvases;
CREATE POLICY gaia_knowledge_canvases_update ON gaia_knowledge_canvases
  AS RESTRICTIVE
  FOR UPDATE
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_knowledge_canvases_delete ON gaia_knowledge_canvases;
CREATE POLICY gaia_knowledge_canvases_delete ON gaia_knowledge_canvases
  AS RESTRICTIVE
  FOR DELETE
  USING (false);

-- gaia_inbox_items
ALTER TABLE gaia_inbox_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_inbox_items_select ON gaia_inbox_items;
CREATE POLICY gaia_inbox_items_select ON gaia_inbox_items
  AS RESTRICTIVE
  FOR SELECT
  USING (false);

DROP POLICY IF EXISTS gaia_inbox_items_insert ON gaia_inbox_items;
CREATE POLICY gaia_inbox_items_insert ON gaia_inbox_items
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_inbox_items_update ON gaia_inbox_items;
CREATE POLICY gaia_inbox_items_update ON gaia_inbox_items
  AS RESTRICTIVE
  FOR UPDATE
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_inbox_items_delete ON gaia_inbox_items;
CREATE POLICY gaia_inbox_items_delete ON gaia_inbox_items
  AS RESTRICTIVE
  FOR DELETE
  USING (false);

-- ── Module 3 — File & Document Management (F01–F15) ─────────────────────
-- gaia_files
ALTER TABLE gaia_files ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_files_select ON gaia_files;
CREATE POLICY gaia_files_select ON gaia_files
  AS RESTRICTIVE
  FOR SELECT
  USING (false);

DROP POLICY IF EXISTS gaia_files_insert ON gaia_files;
CREATE POLICY gaia_files_insert ON gaia_files
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_files_update ON gaia_files;
CREATE POLICY gaia_files_update ON gaia_files
  AS RESTRICTIVE
  FOR UPDATE
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_files_delete ON gaia_files;
CREATE POLICY gaia_files_delete ON gaia_files
  AS RESTRICTIVE
  FOR DELETE
  USING (false);

-- gaia_file_versions
ALTER TABLE gaia_file_versions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_file_versions_select ON gaia_file_versions;
CREATE POLICY gaia_file_versions_select ON gaia_file_versions
  AS RESTRICTIVE
  FOR SELECT
  USING (false);

DROP POLICY IF EXISTS gaia_file_versions_insert ON gaia_file_versions;
CREATE POLICY gaia_file_versions_insert ON gaia_file_versions
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_file_versions_update ON gaia_file_versions;
CREATE POLICY gaia_file_versions_update ON gaia_file_versions
  AS RESTRICTIVE
  FOR UPDATE
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_file_versions_delete ON gaia_file_versions;
CREATE POLICY gaia_file_versions_delete ON gaia_file_versions
  AS RESTRICTIVE
  FOR DELETE
  USING (false);

-- gaia_file_annotations
ALTER TABLE gaia_file_annotations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_file_annotations_select ON gaia_file_annotations;
CREATE POLICY gaia_file_annotations_select ON gaia_file_annotations
  AS RESTRICTIVE
  FOR SELECT
  USING (false);

DROP POLICY IF EXISTS gaia_file_annotations_insert ON gaia_file_annotations;
CREATE POLICY gaia_file_annotations_insert ON gaia_file_annotations
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_file_annotations_update ON gaia_file_annotations;
CREATE POLICY gaia_file_annotations_update ON gaia_file_annotations
  AS RESTRICTIVE
  FOR UPDATE
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_file_annotations_delete ON gaia_file_annotations;
CREATE POLICY gaia_file_annotations_delete ON gaia_file_annotations
  AS RESTRICTIVE
  FOR DELETE
  USING (false);

-- gaia_note_files (lien fichier ↔ note : scoping via le fichier ou la note)
ALTER TABLE gaia_note_files ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_note_files_select ON gaia_note_files;
CREATE POLICY gaia_note_files_select ON gaia_note_files
  AS RESTRICTIVE
  FOR SELECT
  USING (false);

DROP POLICY IF EXISTS gaia_note_files_insert ON gaia_note_files;
CREATE POLICY gaia_note_files_insert ON gaia_note_files
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_note_files_update ON gaia_note_files;
CREATE POLICY gaia_note_files_update ON gaia_note_files
  AS RESTRICTIVE
  FOR UPDATE
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_note_files_delete ON gaia_note_files;
CREATE POLICY gaia_note_files_delete ON gaia_note_files
  AS RESTRICTIVE
  FOR DELETE
  USING (false);

-- Shared rate-limit buckets are server implementation details. Never expose
-- account/IP-derived counters through the browser's PostgREST role.
ALTER TABLE rate_limit_buckets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rate_limit_buckets_deny_direct_client_access ON rate_limit_buckets;
CREATE POLICY rate_limit_buckets_deny_direct_client_access ON rate_limit_buckets
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);

-- Temporary direct-upload reservations are server-only, just like file metadata.
ALTER TABLE gaia_file_upload_intents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gaia_file_upload_intents_select ON gaia_file_upload_intents;
CREATE POLICY gaia_file_upload_intents_select ON gaia_file_upload_intents
  AS RESTRICTIVE
  FOR SELECT
  USING (false);

DROP POLICY IF EXISTS gaia_file_upload_intents_insert ON gaia_file_upload_intents;
CREATE POLICY gaia_file_upload_intents_insert ON gaia_file_upload_intents
  AS RESTRICTIVE
  FOR INSERT
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_file_upload_intents_update ON gaia_file_upload_intents;
CREATE POLICY gaia_file_upload_intents_update ON gaia_file_upload_intents
  AS RESTRICTIVE
  FOR UPDATE
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS gaia_file_upload_intents_delete ON gaia_file_upload_intents;
CREATE POLICY gaia_file_upload_intents_delete ON gaia_file_upload_intents
  AS RESTRICTIVE
  FOR DELETE
  USING (false);

-- Module 6 — Productivity (tâches, habitudes, objectifs, signets) :
-- mêmes règles deny-all que le reste du schéma.
ALTER TABLE gaia_tasks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gaia_tasks_deny_direct_client_access ON gaia_tasks;
CREATE POLICY gaia_tasks_deny_direct_client_access ON gaia_tasks
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);

ALTER TABLE gaia_habits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gaia_habits_deny_direct_client_access ON gaia_habits;
CREATE POLICY gaia_habits_deny_direct_client_access ON gaia_habits
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);

ALTER TABLE gaia_habit_checks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gaia_habit_checks_deny_direct_client_access ON gaia_habit_checks;
CREATE POLICY gaia_habit_checks_deny_direct_client_access ON gaia_habit_checks
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);

ALTER TABLE gaia_goals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gaia_goals_deny_direct_client_access ON gaia_goals;
CREATE POLICY gaia_goals_deny_direct_client_access ON gaia_goals
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);

ALTER TABLE gaia_bookmarks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gaia_bookmarks_deny_direct_client_access ON gaia_bookmarks;
CREATE POLICY gaia_bookmarks_deny_direct_client_access ON gaia_bookmarks
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);

-- Table de propagation des blocs synchronisés (LOT C3) : oubliée lors de
-- l'audit Module 9 (22/23 tables couvertes) — ajoutée ici.
ALTER TABLE gaia_sync_propagation_pending ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gaia_sync_propagation_pending_deny_direct_client_access ON gaia_sync_propagation_pending;
CREATE POLICY gaia_sync_propagation_pending_deny_direct_client_access ON gaia_sync_propagation_pending
  AS RESTRICTIVE
  FOR ALL
  USING (false)
  WITH CHECK (false);


-- Module 8 — intégrations (clés API, webhooks, flux, serveurs MCP).
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS api_keys_deny_direct_client_access ON api_keys;
CREATE POLICY api_keys_deny_direct_client_access ON api_keys
  AS RESTRICTIVE FOR ALL USING (false) WITH CHECK (false);

ALTER TABLE webhooks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS webhooks_deny_direct_client_access ON webhooks;
CREATE POLICY webhooks_deny_direct_client_access ON webhooks
  AS RESTRICTIVE FOR ALL USING (false) WITH CHECK (false);

ALTER TABLE webhook_deliveries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS webhook_deliveries_deny_direct_client_access ON webhook_deliveries;
CREATE POLICY webhook_deliveries_deny_direct_client_access ON webhook_deliveries
  AS RESTRICTIVE FOR ALL USING (false) WITH CHECK (false);

ALTER TABLE feeds ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS feeds_deny_direct_client_access ON feeds;
CREATE POLICY feeds_deny_direct_client_access ON feeds
  AS RESTRICTIVE FOR ALL USING (false) WITH CHECK (false);

ALTER TABLE feed_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS feed_items_deny_direct_client_access ON feed_items;
CREATE POLICY feed_items_deny_direct_client_access ON feed_items
  AS RESTRICTIVE FOR ALL USING (false) WITH CHECK (false);

ALTER TABLE mcp_server_configs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_server_configs_deny_direct_client_access ON mcp_server_configs;
CREATE POLICY mcp_server_configs_deny_direct_client_access ON mcp_server_configs
  AS RESTRICTIVE FOR ALL USING (false) WITH CHECK (false);


-- Module 7 — collaboration & partage.
ALTER TABLE note_shares ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS note_shares_deny_direct_client_access ON note_shares;
CREATE POLICY note_shares_deny_direct_client_access ON note_shares
  AS RESTRICTIVE FOR ALL USING (false) WITH CHECK (false);

ALTER TABLE note_share_links ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS note_share_links_deny_direct_client_access ON note_share_links;
CREATE POLICY note_share_links_deny_direct_client_access ON note_share_links
  AS RESTRICTIVE FOR ALL USING (false) WITH CHECK (false);

ALTER TABLE gaia_workspaces ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gaia_workspaces_deny_direct_client_access ON gaia_workspaces;
CREATE POLICY gaia_workspaces_deny_direct_client_access ON gaia_workspaces
  AS RESTRICTIVE FOR ALL USING (false) WITH CHECK (false);

ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS workspace_members_deny_direct_client_access ON workspace_members;
CREATE POLICY workspace_members_deny_direct_client_access ON workspace_members
  AS RESTRICTIVE FOR ALL USING (false) WITH CHECK (false);

ALTER TABLE workspace_notes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS workspace_notes_deny_direct_client_access ON workspace_notes;
CREATE POLICY workspace_notes_deny_direct_client_access ON workspace_notes
  AS RESTRICTIVE FOR ALL USING (false) WITH CHECK (false);

ALTER TABLE collection_shares ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS collection_shares_deny_direct_client_access ON collection_shares;
CREATE POLICY collection_shares_deny_direct_client_access ON collection_shares
  AS RESTRICTIVE FOR ALL USING (false) WITH CHECK (false);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notifications_deny_direct_client_access ON notifications;
CREATE POLICY notifications_deny_direct_client_access ON notifications
  AS RESTRICTIVE FOR ALL USING (false) WITH CHECK (false);

ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS activity_logs_deny_direct_client_access ON activity_logs;
CREATE POLICY activity_logs_deny_direct_client_access ON activity_logs
  AS RESTRICTIVE FOR ALL USING (false) WITH CHECK (false);
