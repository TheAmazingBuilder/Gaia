/**
 * Gaïa - domaine productivité (Module 6).
 *
 * Logique pure : récurrences de tâches (P07), séries d'habitudes (P08),
 * constantes de statut/priorité (P03). Aucune dépendance externe  - 
 * testable directement par Node.
 */

export const TASK_STATUSES = ["todo", "doing", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["low", "medium", "high"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_RECURRENCES = ["none", "daily", "weekly", "monthly"] as const;
export type TaskRecurrence = (typeof TASK_RECURRENCES)[number];

export const BOOKMARK_KINDS = ["bookmark", "reading"] as const;
export type BookmarkKind = (typeof BOOKMARK_KINDS)[number];

/**
 * Prochaine échéance d'une tâche récurrente, à partir de l'échéance
 * courante (ou de `from` si absente). Retourne null si pas de récurrence.
 */
export function nextRecurrenceDue(
  recurrence: string,
  currentDue: Date | null,
  from: Date = new Date(),
): Date | null {
  if (recurrence !== "daily" && recurrence !== "weekly" && recurrence !== "monthly") {
    return null;
  }
  const base = currentDue ?? from;
  const next = new Date(base.getTime());
  if (recurrence === "daily") next.setUTCDate(next.getUTCDate() + 1);
  else if (recurrence === "weekly") next.setUTCDate(next.getUTCDate() + 7);
  else next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
}

/** Formate une date en YYYY-MM-DD (UTC) pour les check-ins d'habitudes. */
export function dateKeyOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function shiftDateKey(key: string, days: number): string {
  const date = new Date(`${key}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return dateKeyOf(date);
}

/**
 * Série courante (jours consécutifs jusqu'à aujourd'hui ou hier) et
 * meilleure série, à partir des dates cochées (YYYY-MM-DD).
 */
export function habitStreaks(
  checkedDates: string[],
  today: string,
): { current: number; best: number } {
  const set = new Set(checkedDates);
  let current = 0;
  let cursor = set.has(today) ? today : shiftDateKey(today, -1);
  while (set.has(cursor)) {
    current += 1;
    cursor = shiftDateKey(cursor, -1);
  }

  let best = 0;
  const sorted = [...set].sort();
  let run = 0;
  let previous: string | null = null;
  for (const date of sorted) {
    run = previous !== null && shiftDateKey(previous, 1) === date ? run + 1 : 1;
    if (run > best) best = run;
    previous = date;
  }
  return { current, best };
}

/** Taux de complétion 0..1 (0 quand il n'y a aucune tâche). */
export function completionRate(done: number, total: number): number {
  return total === 0 ? 0 : done / total;
}
