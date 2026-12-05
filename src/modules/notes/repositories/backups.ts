import { db } from "@/shared/database/client";

/**
 * Module 11 tranche 10 - Backup persistence.
 *
 * The gaia_backups and gaia_backup_schedules tables only exist
 * after the operator runs `npx prisma db push` (see the tranche
 * 10 operator checklist). Until then every query fails with
 * Prisma P2021 ("table does not exist"), and a stale generated
 * client may not even expose the delegates. Both cases are
 * reported as BackupTableMissingError so services can degrade to
 * an "a activer" state and the public cron route can answer 404
 * instead of breaking the app. Same pattern as
 * repositories/calendar-feed.ts (productivity module).
 *
 * Backup rows hold metadata only - the ZIP itself lives in the
 * private gaia-files Storage bucket (see services/backups.ts).
 * Schedule rows hold the cron trigger token hash only (see
 * domain/backups.ts); the clear token exists only in the creation
 * / regeneration response.
 */

export class BackupTableMissingError extends Error {
  constructor() {
    super("gaia_backups tables are not available yet");
    this.name = "BackupTableMissingError";
  }
}

export function isBackupTableMissingError(error: unknown): boolean {
  if (error instanceof BackupTableMissingError) return true;
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "P2021" || code === "P2022") return true;
  const message = error instanceof Error ? error.message : "";
  return message.includes("gaia_backup") && message.includes("does not exist");
}

export interface BackupRecord {
  id: string;
  userId: string;
  storagePath: string;
  fileName: string;
  sizeBytes: number;
  noteCount: number;
  fileCount: number;
  status: string;
  trigger: string;
  error: string | null;
  createdAt: Date;
}

export interface BackupScheduleRecord {
  id: string;
  userId: string;
  enabled: boolean;
  frequency: string;
  retention: number;
  tokenHash: string;
  prefix: string;
  lastRunAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface BackupDelegate {
  findMany(args: Record<string, unknown>): Promise<BackupRecord[]>;
  findFirst(args: Record<string, unknown>): Promise<BackupRecord | null>;
  create(args: Record<string, unknown>): Promise<BackupRecord>;
  deleteMany(args: Record<string, unknown>): Promise<{ count: number }>;
}

interface BackupScheduleDelegate {
  findUnique(args: Record<string, unknown>): Promise<BackupScheduleRecord | null>;
  upsert(args: Record<string, unknown>): Promise<BackupScheduleRecord>;
  updateMany(args: Record<string, unknown>): Promise<{ count: number }>;
  update(args: Record<string, unknown>): Promise<BackupScheduleRecord>;
}

function backupDelegate(): BackupDelegate {
  const delegate = (db as unknown as { gaiaBackup?: BackupDelegate }).gaiaBackup;
  if (!delegate) throw new BackupTableMissingError();
  return delegate;
}

function backupScheduleDelegate(): BackupScheduleDelegate {
  const delegate = (db as unknown as { gaiaBackupSchedule?: BackupScheduleDelegate })
    .gaiaBackupSchedule;
  if (!delegate) throw new BackupTableMissingError();
  return delegate;
}

async function run<T>(query: () => Promise<T>): Promise<T> {
  try {
    return await query();
  } catch (error) {
    if (isBackupTableMissingError(error)) {
      throw new BackupTableMissingError();
    }
    throw error;
  }
}

// ── Backup records ──────────────────────────────────────────────────────────

/** Newest first, capped - the status payload never lists everything. */
export function listBackupRecords(userId: string, limit = 30): Promise<BackupRecord[]> {
  return run(() =>
    backupDelegate().findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
    }),
  );
}

export function findBackupRecord(
  userId: string,
  backupId: string,
): Promise<BackupRecord | null> {
  return run(() => backupDelegate().findFirst({ where: { id: backupId, userId } }));
}

export function createBackupRecord(data: {
  userId: string;
  storagePath: string;
  fileName: string;
  sizeBytes: number;
  noteCount: number;
  fileCount: number;
  status: string;
  trigger: string;
  error: string | null;
}): Promise<BackupRecord> {
  return run(() => backupDelegate().create({ data }));
}

/** Delete backup rows by id (owner-scoped). Returns the deleted count. */
export async function deleteBackupRecords(userId: string, ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const result = await run(() =>
    backupDelegate().deleteMany({ where: { userId, id: { in: ids } } }),
  );
  return result.count;
}

// ── Backup schedule ─────────────────────────────────────────────────────────

export function findBackupScheduleByUserId(
  userId: string,
): Promise<BackupScheduleRecord | null> {
  return run(() => backupScheduleDelegate().findUnique({ where: { userId } }));
}

export function findBackupScheduleByTokenHash(
  tokenHash: string,
): Promise<BackupScheduleRecord | null> {
  return run(() => backupScheduleDelegate().findUnique({ where: { tokenHash } }));
}

/**
 * Create the user's schedule row or replace its token
 * (regeneration). Settings are only written on creation; an
 * existing schedule keeps its enabled/frequency/retention when
 * the token rotates. The previous token stops working
 * immediately because its hash is overwritten.
 */
export function upsertBackupScheduleToken(
  userId: string,
  data: { tokenHash: string; prefix: string },
): Promise<BackupScheduleRecord> {
  return run(() =>
    backupScheduleDelegate().upsert({
      where: { userId },
      create: { userId, tokenHash: data.tokenHash, prefix: data.prefix },
      update: { tokenHash: data.tokenHash, prefix: data.prefix },
    }),
  );
}

/** Update schedule settings. Returns false when no schedule row exists. */
export async function updateBackupScheduleSettings(
  userId: string,
  data: { enabled?: boolean; frequency?: string; retention?: number },
): Promise<boolean> {
  const result = await run(() =>
    backupScheduleDelegate().updateMany({ where: { userId }, data }),
  );
  return result.count > 0;
}

/**
 * Stamp the last run attempt. Never throws: run bookkeeping must
 * neither break nor slow down a backup.
 */
export async function touchBackupScheduleRan(scheduleId: string, at: Date): Promise<boolean> {
  try {
    await backupScheduleDelegate().update({ where: { id: scheduleId }, data: { lastRunAt: at } });
    return true;
  } catch {
    return false;
  }
}
