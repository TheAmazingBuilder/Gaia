/**
 * Gaia - Module 11 tranche 10 : sauvegardes automatiques testées
 * (sans IA). Pure domain logic only - no DB, no I/O beyond reading
 * the ZIP buffer handed in.
 *
 * A backup is a full workspace export ZIP in the existing Module 8
 * format ("gaia-workspace-export" v1, built by
 * domain/workspace-export.ts). There is no parallel backup format:
 * restoring a backup means feeding that ZIP to the existing
 * additive import (services/import-api.ts), which creates new
 * notes and never deletes anything.
 *
 * Scheduling: the app has no server-side scheduler (no Vercel cron
 * config, no cron library - audit, tranche 10). The schedule is
 * therefore a per-user due check (isBackupDue) plus a secret-token
 * trigger endpoint an external scheduler (Vercel Cron, GitHub
 * Actions, cron-job.org...) can call. The token follows the
 * established pattern (API keys, calendar feed): only its SHA-256
 * hash is stored, the clear token is shown once.
 */
import { createHash, randomBytes } from "node:crypto";
import JSZip from "jszip";
import { selectImportableEntries, type ImportableEntry } from "@/modules/notes/domain/zip-import";
import { WORKSPACE_EXPORT_FORMAT, WORKSPACE_EXPORT_VERSION } from "@/modules/notes/domain/workspace-export";

// ── Schedule ────────────────────────────────────────────────────────────────

export const BACKUP_FREQUENCIES = ["daily", "weekly"] as const;
export type BackupFrequency = (typeof BACKUP_FREQUENCIES)[number];

export const BACKUP_RETENTION_MIN = 1;
export const BACKUP_RETENTION_MAX = 30;
export const BACKUP_RETENTION_DEFAULT = 7;

export function isBackupFrequency(value: unknown): value is BackupFrequency {
  return value === "daily" || value === "weekly";
}

/** Validate a retention count; returns null outside [1, 30]. */
export function validateBackupRetention(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) return null;
  if (value < BACKUP_RETENTION_MIN || value > BACKUP_RETENTION_MAX) return null;
  return value;
}

export function backupIntervalMs(frequency: BackupFrequency): number {
  return frequency === "weekly" ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
}

export interface BackupScheduleState {
  enabled: boolean;
  frequency: BackupFrequency;
  lastRunAt: Date | null;
}

/**
 * Is a scheduled backup due at `now`? Disabled schedules are never
 * due; a schedule that never ran is due immediately; otherwise the
 * frequency interval must have fully elapsed since the last run.
 */
export function isBackupDue(schedule: BackupScheduleState, now: Date): boolean {
  if (!schedule.enabled) return false;
  if (!schedule.lastRunAt) return true;
  return now.getTime() - schedule.lastRunAt.getTime() >= backupIntervalMs(schedule.frequency);
}

// ── Retention ───────────────────────────────────────────────────────────────

export interface BackupRecordSummary {
  id: string;
  createdAt: Date;
}

/**
 * Deterministic retention: keep the `retention` newest records
 * (createdAt desc, id desc as tiebreak) and return the older ones
 * to prune. Input order does not matter.
 */
export function selectBackupsToPrune<T extends BackupRecordSummary>(
  records: T[],
  retention: number,
): T[] {
  const keep = Math.max(0, Math.floor(retention));
  const sorted = [...records].sort((a, b) => {
    const byDate = b.createdAt.getTime() - a.createdAt.getTime();
    if (byDate !== 0) return byDate;
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
  });
  return sorted.slice(keep);
}

// ── File naming ─────────────────────────────────────────────────────────────

/** `gaia-backup-YYYY-MM-DD.zip` (UTC date of the backup). */
export function backupFileName(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `gaia-backup-${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}.zip`;
}

/** Storage path of a backup ZIP inside the private gaia-files bucket. */
export function backupStoragePath(userId: string, backupId: string, fileName: string): string {
  return `${userId}/backups/${backupId}/${fileName}`;
}

// ── Cron trigger token ──────────────────────────────────────────────────────

export const BACKUP_TOKEN_BYTES = 32;

/** SHA-256 hex digest of a clear backup token (storage + lookup key). */
export function hashBackupToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * New backup trigger token: 32 random bytes as hex (64 chars),
 * with its hash and a displayable prefix. The clear token is
 * returned to the caller exactly once and never stored - same
 * contract as the calendar feed token.
 */
export function generateBackupToken(): { token: string; tokenHash: string; prefix: string } {
  const token = randomBytes(BACKUP_TOKEN_BYTES).toString("hex");
  return { token, tokenHash: hashBackupToken(token), prefix: token.slice(0, 8) };
}

const BACKUP_TOKEN_PATTERN = /^[a-f0-9]{64}$/;

/**
 * Normalize a token presented to the cron trigger endpoint: trim,
 * lowercase, then require the exact generated shape. Returns null
 * for anything else so the public route can answer 404 without
 * touching the database.
 */
export function normalizeBackupToken(raw: string): string | null {
  const token = raw.trim().toLowerCase();
  return BACKUP_TOKEN_PATTERN.test(token) ? token : null;
}

// ── Backup archive validation + restore planning ────────────────────────────

export interface BackupManifest {
  app: string;
  format: string;
  version: number;
  exportedAt: string;
  notes: number;
  files: number;
}

export class BackupFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackupFormatError";
  }
}

/**
 * Parse and validate the manifest.json of a backup archive. Only
 * the existing workspace export format is accepted - anything else
 * is refused before a single note is created.
 */
export function parseBackupManifest(jsonText: string): BackupManifest {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new BackupFormatError("manifest.json is not valid JSON");
  }
  const manifest = parsed as Partial<BackupManifest> | null;
  if (!manifest || typeof manifest !== "object") {
    throw new BackupFormatError("manifest.json is not an object");
  }
  if (manifest.format !== WORKSPACE_EXPORT_FORMAT) {
    throw new BackupFormatError(`unexpected export format: ${String(manifest.format)}`);
  }
  if (manifest.version !== WORKSPACE_EXPORT_VERSION) {
    throw new BackupFormatError(`unsupported export version: ${String(manifest.version)}`);
  }
  return {
    app: String(manifest.app ?? ""),
    format: manifest.format,
    version: manifest.version,
    exportedAt: String(manifest.exportedAt ?? ""),
    notes: typeof manifest.notes === "number" ? manifest.notes : 0,
    files: typeof manifest.files === "number" ? manifest.files : 0,
  };
}

export interface BackupRestorePlan {
  manifest: BackupManifest;
  /** Notes the existing ZIP import would create from this archive. */
  notes: ImportableEntry[];
  /** Archive entries the import would skip (data.json, .json twins...). */
  skipped: string[];
}

/**
 * Plan a restore: validate the archive is a Gaia workspace export
 * and list exactly what the existing additive ZIP import would
 * create from it (same entry selection, domain/zip-import.ts).
 * Throws BackupFormatError when the archive is not a valid backup.
 */
export async function planBackupRestore(data: ArrayBuffer | Buffer): Promise<BackupRestorePlan> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new BackupFormatError("archive is not a readable ZIP");
  }
  const manifestEntry = zip.file("manifest.json");
  if (!manifestEntry) {
    throw new BackupFormatError("manifest.json is missing");
  }
  const manifest = parseBackupManifest(await manifestEntry.async("string"));
  const { importable, skipped } = await selectImportableEntries(zip);
  return { manifest, notes: importable, skipped };
}
