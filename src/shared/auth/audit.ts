/**
 * Module 9 - SEC09 : journal d'audit des opérations sensibles.
 * Best-effort : un échec d'écriture ne doit jamais faire échouer l'action
 * auditée (connexion, suppression…). Server-only.
 */
import { db } from "@/shared/database/client";

export type AuditAction =
  | "auth.login"
  | "auth.login_failed"
  | "auth.logout"
  | "auth.signup"
  | "auth.session_revoked"
  | "auth.sessions_revoked_all"
  | "auth.totp_enabled"
  | "auth.totp_disabled"
  | "auth.passkey_registered"
  | "auth.passkey_deleted"
  | "auth.passkey_login"
  | "auth.passkey_login_failed"
  | "auth.account_deleted"
  | "note.shared"
  | "note.share_revoked"
  | "note.published"
  | "note.unpublished"
  | "api_key.created"
  | "api_key.revoked"
  | "calendar_feed.created"
  | "calendar_feed.regenerated"
  | "calendar_feed.revoked"
  | "backup.created"
  | "backup.restored"
  | "backup.deleted"
  | "backup.token_regenerated"
  | "data.exported";

export async function recordAudit(
  userId: string,
  action: AuditAction,
  detail?: string,
  ip?: string | null,
): Promise<void> {
  try {
    await db.auditLog.create({
      data: { userId, action, detail: detail?.slice(0, 500) ?? null, ip: ip ?? null },
    });
  } catch {
    // Best-effort : l'audit ne bloque jamais l'opération.
  }
}

export async function listAuditLogs(userId: string, limit = 100) {
  return db.auditLog.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(limit, 1), 200),
    select: { id: true, action: true, detail: true, ip: true, createdAt: true },
  });
}
