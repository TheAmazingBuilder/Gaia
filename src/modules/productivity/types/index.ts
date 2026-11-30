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
