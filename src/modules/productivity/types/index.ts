/** Module 6 - DTO productivité (contrat API). */

export interface GaiaTaskDTO {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  dueAt: string | null;
  recurrence: string;
  noteId: string | null;
  position: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GaiaHabitDTO {
  id: string;
  name: string;
  icon: string | null;
  checkedDates: string[];
  currentStreak: number;
  bestStreak: number;
  createdAt: string;
}

export interface GaiaGoalDTO {
  id: string;
  title: string;
  description: string;
  target: number | null;
  progress: number;
  unit: string;
  deadline: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface GaiaBookmarkDTO {
  id: string;
  url: string;
  title: string;
  description: string;
  kind: string;
  readAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Module 11 tranche 8 - calendar ICS feed (no AI). The feed URL is
 * `${origin}${CALENDAR_FEED_URL_PREFIX}${token}.ics`; the clear
 * token is returned once by the create / regenerate call and never
 * appears in the status payload (only its display prefix does).
 */
export const CALENDAR_FEED_URL_PREFIX = "/api/gaia/calendar-feed/feed/";

export interface GaiaCalendarFeedInfo {
  enabled: boolean;
  /** Displayable token prefix (first 8 chars), never the token. */
  prefix: string;
  lastFetchedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * activated=false means the gaia_calendar_feeds table does not
 * exist yet (operator db push pending): the UI shows an "a activer"
 * state instead of an error.
 */
export interface GaiaCalendarFeedStatusResponse {
  activated: boolean;
  feed: GaiaCalendarFeedInfo | null;
}

export interface GaiaCalendarFeedCreateResponse {
  activated: boolean;
  /** Clear token, present in this response only; null when not activated. */
  token: string | null;
  feed: GaiaCalendarFeedInfo | null;
}

export interface GaiaProductivityStats {
  tasks: {
    total: number;
    done: number;
    open: number;
    overdue: number;
    dueToday: number;
    completedThisWeek: number;
    completionRate: number;
  };
  habits: { total: number; checkedToday: number };
  goals: { active: number; done: number };
  reading: { toRead: number; read: number };
}
