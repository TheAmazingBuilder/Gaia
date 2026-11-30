import { db } from "@/shared/database/client";

/** Module 10 - UX12 : dates des notes pour les stats d'utilisation. */
export function loadUsageNoteDates(userId: string) {
  return db.note.findMany({
    where: { userId, deletedAt: null },
    select: { createdAt: true, updatedAt: true },
  });
}
