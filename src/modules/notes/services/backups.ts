import "server-only";

import { randomUUID } from "node:crypto";
import { recordAudit } from "@/shared/auth/audit";
import {
  downloadFromStorage,
  getStorageClient,
  isStorageConfigured,
  removeFromStorage,
  uploadToStorage,
} from "@/shared/storage/storage";
import {
  BACKUP_RETENTION_DEFAULT,
  backupFileName,
  backupStoragePath,
  generateBackupToken,
  hashBackupToken,
  isBackupDue,
  isBackupFrequency,
  normalizeBackupToken,
  planBackupRestore,
  selectBackupsToPrune,
  validateBackupRetention,
  type BackupFrequency,
} from "@/modules/notes/domain/backups";
import {
  createBackupRecord,
  deleteBackupRecords,
  findBackupRecord,
  findBackupScheduleByTokenHash,
  findBackupScheduleByUserId,
  isBackupTableMissingError,
  listBackupRecords,
  touchBackupScheduleRan,
  updateBackupScheduleSettings,
  upsertBackupScheduleToken,
  type BackupRecord,
  type BackupScheduleRecord,
} from "@/modules/notes/repositories/backups";
import { exportWorkspaceZip } from "@/modules/notes/services/export-api";
import { importZipArchive } from "@/modules/notes/services/import-api";
import type {
  GaiaBackupInfo,
  GaiaBackupRestoreResponse,
  GaiaBackupRunResponse,
  GaiaBackupScheduleInfo,
  GaiaBackupTokenResponse,
  GaiaBackupsStatusResponse,
} from "@/modules/notes/types";

/**
 * Module 11 tranche 10 - Automatic tested backups (no AI).
 *
 * A backup is the existing Module 8 workspace export ZIP
 * (exportWorkspaceZip, format "gaia-workspace-export" v1) stored
 * in the private gaia-files bucket under <userId>/backups/...,
 * with a metadata row in gaia_backups. Retention keeps the newest
 * N backups (schedule setting, default 7) and prunes the rest -
 * storage object and row together.
 *
 * Scheduling honesty: the app has no server-side scheduler (no
 * Vercel cron config, no cron library - audit, tranche 10). The
 * schedule is a per-user due check plus a secret-token trigger
 * endpoint (POST /api/gaia/backups/cron/<token>) that an external
 * scheduler (Vercel Cron, GitHub Actions, cron-job.org...) calls;
 * the endpoint runs a backup only when one is due. Manual
 * "back up now" works without any scheduler.
 *
 * Restore is additive only: the backup ZIP is validated
 * (planBackupRestore) then fed to the existing ZIP import, which
 * creates new notes and never deletes or overwrites anything.
 * Nothing in this service deletes user content.
 *
 * Every entry point degrades to { activated: false } while the
 * gaia_backups tables are missing (operator db push pending),
 * and the cron resolution returns null (the route answers 404),
 * so the app keeps working before activation. Same pattern as
 * the calendar feed service. Token contract identical to API
 * keys and the calendar feed: only the SHA-256 hash is stored,
 * the clear token is returned exactly once.
 */

function toBackupInfo(record: BackupRecord): GaiaBackupInfo {
  return {
    id: record.id,
    fileName: record.fileName,
    sizeBytes: record.sizeBytes,
    noteCount: record.noteCount,
    fileCount: record.fileCount,
    status: record.status === "failed" ? "failed" : "success",
    trigger: record.trigger === "scheduled" ? "scheduled" : "manual",
    error: record.error,
    createdAt: record.createdAt.toISOString(),
  };
}

function toScheduleInfo(record: BackupScheduleRecord): GaiaBackupScheduleInfo {
  return {
    enabled: record.enabled,
    frequency: isBackupFrequency(record.frequency) ? record.frequency : "daily",
    retention: validateBackupRetention(record.retention) ?? BACKUP_RETENTION_DEFAULT,
    prefix: record.prefix,
    lastRunAt: record.lastRunAt?.toISOString() ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

const NOT_ACTIVATED_STATUS: GaiaBackupsStatusResponse = {
  activated: false,
  schedule: null,
  backups: [],
};

/** Current schedule + recent backups of the user (never the token). */
export async function getBackupStatus(userId: string): Promise<GaiaBackupsStatusResponse> {
  try {
    const [schedule, backups] = await Promise.all([
      findBackupScheduleByUserId(userId),
      listBackupRecords(userId),
    ]);
    return {
      activated: true,
      schedule: schedule ? toScheduleInfo(schedule) : null,
      backups: backups.map(toBackupInfo),
    };
  } catch (error) {
    if (isBackupTableMissingError(error)) return NOT_ACTIVATED_STATUS;
    throw error;
  }
}

/**
 * Create the cron trigger token, or regenerate it when one
 * already exists (the previous token stops working immediately).
 * The clear token is part of this response only.
 */
export async function createOrRegenerateBackupToken(
  userId: string,
): Promise<GaiaBackupTokenResponse> {
  try {
    const { token, tokenHash, prefix } = generateBackupToken();
    const record = await upsertBackupScheduleToken(userId, { tokenHash, prefix });
    await recordAudit(userId, "backup.token_regenerated", prefix);
    return { activated: true, token, schedule: toScheduleInfo(record) };
  } catch (error) {
    if (isBackupTableMissingError(error)) {
      return { activated: false, token: null, schedule: null };
    }
    throw error;
  }
}

/**
 * Update schedule settings (enabled, frequency, retention). The
 * schedule row is created by the token call; without one there is
 * nothing to update and the status stays schedule-less.
 */
export async function updateBackupSchedule(
  userId: string,
  settings: { enabled?: boolean; frequency?: BackupFrequency; retention?: number },
): Promise<GaiaBackupsStatusResponse> {
  try {
    await updateBackupScheduleSettings(userId, settings);
    return await getBackupStatus(userId);
  } catch (error) {
    if (isBackupTableMissingError(error)) return NOT_ACTIVATED_STATUS;
    throw error;
  }
}

function truncateError(error: unknown): string {
  const message = error instanceof Error ? error.message : "Unknown backup error.";
  return message.slice(0, 300);
}

/** Prune backups beyond the retention count (storage + rows). Best-effort. */
async function pruneBackups(userId: string, retention: number): Promise<void> {
  try {
    const records = await listBackupRecords(userId, 100);
    const toPrune = selectBackupsToPrune(records, retention);
    if (toPrune.length === 0) return;
    const paths = toPrune.map((r) => r.storagePath).filter((p) => p !== "");
    const client = getStorageClient();
    if (client && paths.length > 0) {
      await removeFromStorage(client, paths).catch(() => undefined);
    }
    await deleteBackupRecords(userId, toPrune.map((r) => r.id));
  } catch {
    // Retention is housekeeping: a failure here must not fail the
    // backup that just succeeded. The next run retries the prune.
  }
}

/**
 * Run one backup now: build the workspace export ZIP, store it in
 * the private bucket, record it, then prune beyond retention.
 * Failures are recorded as failed backup rows (when the tables
 * exist) instead of crashing; the caller sees the failed record.
 */
export async function runBackup(
  userId: string,
  trigger: "manual" | "scheduled",
  now: Date = new Date(),
): Promise<GaiaBackupRunResponse> {
  let schedule: BackupScheduleRecord | null;
  try {
    schedule = await findBackupScheduleByUserId(userId);
  } catch (error) {
    if (isBackupTableMissingError(error)) return { activated: false, backup: null };
    throw error;
  }
  const retention =
    validateBackupRetention(schedule?.retention ?? BACKUP_RETENTION_DEFAULT) ??
    BACKUP_RETENTION_DEFAULT;
  const fileName = backupFileName(now);

  const recordFailure = async (error: unknown): Promise<GaiaBackupRunResponse> => {
    const record = await createBackupRecord({
      userId,
      storagePath: "",
      fileName,
      sizeBytes: 0,
      noteCount: 0,
      fileCount: 0,
      status: "failed",
      trigger,
      error: truncateError(error),
    });
    if (schedule) await touchBackupScheduleRan(schedule.id, now);
    return { activated: true, backup: toBackupInfo(record) };
  };

  if (!isStorageConfigured() || !getStorageClient()) {
    return recordFailure(new Error("STORAGE_NOT_CONFIGURED"));
  }
  const client = getStorageClient();
  if (!client) return recordFailure(new Error("STORAGE_NOT_CONFIGURED"));

  let zip: Buffer;
  let noteCount = 0;
  let fileCount = 0;
  try {
    zip = await exportWorkspaceZip(userId);
    // Validate the archive we just built and read its counts from
    // the manifest - a backup that cannot be planned for restore
    // is recorded as failed instead of stored as if it were good.
    const plan = await planBackupRestore(zip);
    noteCount = plan.manifest.notes;
    fileCount = plan.manifest.files;
  } catch (error) {
    return recordFailure(error);
  }

  const storagePath = backupStoragePath(userId, randomUUID(), fileName);
  const uploaded = await uploadToStorage(client, storagePath, zip, "application/zip");
  if (!uploaded.ok) {
    return recordFailure(new Error(uploaded.error ?? "UPLOAD_FAILED"));
  }

  const record = await createBackupRecord({
    userId,
    storagePath,
    fileName,
    sizeBytes: zip.length,
    noteCount,
    fileCount,
    status: "success",
    trigger,
    error: null,
  });
  if (schedule) await touchBackupScheduleRan(schedule.id, now);
  await recordAudit(userId, "backup.created", fileName);
  await pruneBackups(userId, retention);
  return { activated: true, backup: toBackupInfo(record) };
}

/**
 * Resolve a cron trigger token and run a backup when one is due.
 * Returns null for every credential failure (malformed token,
 * unknown hash, tables not created yet) so the public route can
 * answer one undifferentiated 404. A valid token whose schedule
 * is disabled or not due answers { ran: false } without leaking
 * anything else.
 */
export async function runScheduledBackup(
  rawToken: string,
  now: Date = new Date(),
): Promise<{ ran: boolean; backup: GaiaBackupInfo | null } | null> {
  const token = normalizeBackupToken(rawToken);
  if (!token) return null;
  let schedule: BackupScheduleRecord | null;
  try {
    schedule = await findBackupScheduleByTokenHash(hashBackupToken(token));
  } catch (error) {
    if (isBackupTableMissingError(error)) return null;
    throw error;
  }
  if (!schedule) return null;
  const frequency = isBackupFrequency(schedule.frequency) ? schedule.frequency : "daily";
  if (!isBackupDue({ enabled: schedule.enabled, frequency, lastRunAt: schedule.lastRunAt }, now)) {
    return { ran: false, backup: null };
  }
  const result = await runBackup(schedule.userId, "scheduled", now);
  return { ran: true, backup: result.backup };
}

/**
 * Restore a backup: validate the archive, then run the existing
 * additive ZIP import (creates new notes, never deletes). The
 * original notes are untouched; restored copies are new notes.
 */
export async function restoreBackup(
  userId: string,
  backupId: string,
): Promise<GaiaBackupRestoreResponse> {
  let record: BackupRecord | null;
  try {
    record = await findBackupRecord(userId, backupId);
  } catch (error) {
    if (isBackupTableMissingError(error)) {
      return { activated: false, imported: 0, skipped: 0 };
    }
    throw error;
  }
  if (!record || record.status !== "success" || record.storagePath === "") {
    throw new Error("BACKUP_NOT_FOUND");
  }
  const client = getStorageClient();
  if (!client) throw new Error("STORAGE_NOT_CONFIGURED");
  const downloaded = await downloadFromStorage(client, record.storagePath);
  if (!downloaded.ok) throw new Error("BACKUP_DOWNLOAD_FAILED");
  const bytes = await downloaded.blob.arrayBuffer();
  // Refuse anything that is not a valid Gaia workspace export
  // before a single note is created.
  await planBackupRestore(bytes);
  const report = await importZipArchive(userId, bytes);
  await recordAudit(userId, "backup.restored", record.fileName);
  return { activated: true, imported: report.imported.length, skipped: report.skipped.length };
}

/** Download payload of one backup (owner-scoped), or null. */
export async function getBackupDownload(
  userId: string,
  backupId: string,
): Promise<{ fileName: string; blob: Blob } | null> {
  let record: BackupRecord | null;
  try {
    record = await findBackupRecord(userId, backupId);
  } catch (error) {
    if (isBackupTableMissingError(error)) return null;
    throw error;
  }
  if (!record || record.status !== "success" || record.storagePath === "") return null;
  const client = getStorageClient();
  if (!client) return null;
  const downloaded = await downloadFromStorage(client, record.storagePath);
  if (!downloaded.ok) return null;
  return { fileName: record.fileName, blob: downloaded.blob };
}

/** Delete one backup (storage object first, then the row). */
export async function deleteBackup(
  userId: string,
  backupId: string,
): Promise<{ activated: boolean; deleted: boolean }> {
  let record: BackupRecord | null;
  try {
    record = await findBackupRecord(userId, backupId);
  } catch (error) {
    if (isBackupTableMissingError(error)) return { activated: false, deleted: false };
    throw error;
  }
  if (!record) return { activated: true, deleted: false };
  const client = getStorageClient();
  if (client && record.storagePath !== "") {
    await removeFromStorage(client, [record.storagePath]);
  }
  const deleted = await deleteBackupRecords(userId, [record.id]);
  if (deleted > 0) await recordAudit(userId, "backup.deleted", record.fileName);
  return { activated: true, deleted: deleted > 0 };
}
