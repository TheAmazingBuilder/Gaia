import "server-only";
import { db } from "@/shared/database/client";
import {
  mergeUiPreferences,
  parseUiPreferences,
  type UiPreferences,
} from "@/shared/ui/ui-preferences-domain";

/** Module 10 - UX13/UX07 : lecture/écriture des préférences d'interface. */
export async function getUiPreferences(userId: string): Promise<UiPreferences> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { uiPreferences: true },
  });
  return parseUiPreferences(user?.uiPreferences ?? "{}");
}

export async function updateUiPreferences(
  userId: string,
  patch: unknown,
): Promise<UiPreferences> {
  const current = await getUiPreferences(userId);
  const next = mergeUiPreferences(current, patch);
  await db.user.update({
    where: { id: userId },
    data: { uiPreferences: JSON.stringify(next) },
  });
  return next;
}
