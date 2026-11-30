import type { Prisma } from "@prisma/client";
import { GAIA_STORAGE_QUOTA_BYTES } from "@/modules/files/domain/files";

/**
 * Serialize every file-byte reservation/commit for one user and enforce the
 * physical-storage quota inside the same transaction as its metadata write.
 *
 * FileVersion rows are history entries, not necessarily distinct objects:
 * restores can point several versions at one Storage path. Legacy files that
 * predate FileVersion are counted from gaia_files as a fallback.
 */
export async function assertStorageQuotaWithinTransaction(
  tx: Prisma.TransactionClient,
  userId: string,
  additionalBytes: number,
): Promise<void> {
  if (!Number.isSafeInteger(additionalBytes) || additionalBytes < 0) {
    throw new Error("INVALID_STORAGE_QUOTA_INCREMENT");
  }

  const lockedUsers = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM users WHERE id = ${userId} FOR UPDATE
  `;
  if (lockedUsers.length !== 1) throw new Error("STORAGE_QUOTA_USER_NOT_FOUND");

  const storedRows = await tx.$queryRaw<Array<{ bytes: bigint }>>`
    SELECT COALESCE(SUM(stored.size), 0)::bigint AS bytes
    FROM (
      SELECT version.storage_path, MAX(version.size) AS size
      FROM gaia_file_versions AS version
      INNER JOIN gaia_files AS file ON file.id = version.file_id
      WHERE file.user_id = ${userId}
      GROUP BY version.storage_path
      UNION ALL
      SELECT file.storage_path, file.size
      FROM gaia_files AS file
      WHERE file.user_id = ${userId}
        AND NOT EXISTS (
          SELECT 1
          FROM gaia_file_versions AS version
          WHERE version.file_id = file.id
        )
    ) AS stored
  `;
  const storedBytes = storedRows[0]?.bytes ?? BigInt(0);

  // Keep legacy uploads operational before the optional direct-upload SQL
  // patch is applied. Once the table exists, pending intents participate in
  // the exact same serialized quota calculation.
  const intentTable = await tx.$queryRaw<Array<{ table_exists: boolean }>>`
    SELECT to_regclass('public.gaia_file_upload_intents') IS NOT NULL AS table_exists
  `;
  let pendingBytes = BigInt(0);
  if (intentTable[0]?.table_exists) {
    const pendingRows = await tx.$queryRaw<Array<{ bytes: bigint }>>`
      SELECT COALESCE(SUM(size), 0)::bigint AS bytes
      FROM gaia_file_upload_intents
      WHERE user_id = ${userId}
        AND status = 'pending'
        AND expires_at > CURRENT_TIMESTAMP
    `;
    pendingBytes = pendingRows[0]?.bytes ?? BigInt(0);
  }

  const total = storedBytes + pendingBytes + BigInt(additionalBytes);
  if (total > BigInt(GAIA_STORAGE_QUOTA_BYTES)) {
    throw new Error("STORAGE_QUOTA_EXCEEDED");
  }
}
