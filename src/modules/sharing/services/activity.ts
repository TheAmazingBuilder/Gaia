/** Module 7 - C11 : journal d'activité des collaborateurs (best-effort). */
import { db } from "@/shared/database/client";

export async function recordActivity(
  userId: string,
  noteId: string | null,
  action: string,
  detail = "",
): Promise<void> {
  await db.activityLog
    .create({ data: { userId, noteId, action, detail: detail.slice(0, 300) } })
    .catch(() => undefined);
}

export async function notifyUser(
  userId: string,
  kind: string,
  payload: Record<string, unknown>,
): Promise<void> {
  await db.notification
    .create({ data: { userId, kind, payload: JSON.stringify(payload) } })
    .catch(() => undefined);
}
