import type { GaiaBlock } from "@/modules/editor/domain/block-schema";
import type { MasteryLevel } from "@/modules/knowledge/domain/spaced-repetition";

export type GaiaNotePropertyType = "text" | "number" | "date" | "checkbox" | "select";

export type GaiaNoteProperty = {
  key: string;
  value: string;
  type: GaiaNotePropertyType;
  options?: string[];
};

export type GaiaNoteRow = {
  id: string;
  title: string;
  icon: string | null;
  folderId: string | null;
  folderName: string | null;
  tagIds: string[];
  tagNames: string[];
  favorite: boolean;
  templateId: string | null;
  excerpt: string;
  wordCount: number;
  blockCount: number;
  refCount: number;
  todoOpen: number;
  cover: string | null;
  wordGoal: number | null;
  properties: GaiaNoteProperty[];
  createdAt: string;
  updatedAt: string;
  lastViewedAt: string | null;
  deletedAt: string | null;
  mastery: MasteryLevel;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  reviewCount: number;
  easeFactor: number;
  intervalDays: number;
};

export type GaiaNoteDTO = {
  id: string;
  userId: string;
  title: string;
  icon: string | null;
  folderId: string | null;
  tagIds: string[];
  favorite: boolean;
  templateId: string | null;
  blocks: GaiaBlock[];
  cover: string | null;
  wordGoal: number | null;
  properties: GaiaNoteProperty[];
  createdAt: string;
  updatedAt: string;
  lastViewedAt: string | null;
  deletedAt: string | null;
  mastery: MasteryLevel;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  reviewCount: number;
  easeFactor: number;
  intervalDays: number;
};

export type GaiaNoteResponse = {
  note: GaiaNoteDTO;
  /** Module 7 - accès de l'utilisateur courant à cette note. */
  access?: "owner" | "edit" | "comment" | "view";
  folderName: string | null;
  tagNames: string[];
  /** Target note IDs whose synced blocks need manual conflict resolution. */
  syncPropagationPendingNoteIds?: string[];
  /** True when propagation failed after the source note was successfully saved. */
  syncPropagationFailed?: boolean;
};

export type GaiaVersionSummary = {
  id: string;
  title: string;
  savedAt: string;
  wordCount: number;
};

export type GaiaVersionDetail = {
  id: string;
  title: string;
  savedAt: string;
  blocks: GaiaBlock[];
};


/** Query contract shared by the Notes API facade and list service. */
export type GaiaListQuery = {
  view?: string;
  folderId?: string;
  tagId?: string;
  q?: string;
  sort?: string;
  refKind?: string;
  refId?: string;
  mastery?: string;
  due?: boolean;
  period?: string;
  page?: number;
  pageSize?: number;
  collectionId?: string;
};


export type GaiaTemplateDTO = {
  id: string;
  name: string;
  description: string;
  icon: string;
  blocks: GaiaBlock[];
  builtIn: boolean;
  createdAt: string;
};

/**
 * Module 11 tranche 10 - automatic tested backups (no AI).
 * A backup is a full workspace export ZIP stored in the private
 * gaia-files bucket; the schedule carries the cron trigger token
 * (only its hash is stored, the clear token is returned once by
 * the create / regenerate call and never appears in the status
 * payload - only its display prefix does).
 */
export const BACKUP_CRON_URL_PREFIX = "/api/gaia/backups/cron/";

export type GaiaBackupFrequency = "daily" | "weekly";
export type GaiaBackupStatus = "success" | "failed";
export type GaiaBackupTrigger = "manual" | "scheduled";

export interface GaiaBackupInfo {
  id: string;
  fileName: string;
  sizeBytes: number;
  noteCount: number;
  fileCount: number;
  status: GaiaBackupStatus;
  trigger: GaiaBackupTrigger;
  error: string | null;
  createdAt: string;
}

export interface GaiaBackupScheduleInfo {
  enabled: boolean;
  frequency: GaiaBackupFrequency;
  retention: number;
  /** Displayable token prefix (first 8 chars), never the token. */
  prefix: string;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * activated=false means the gaia_backups tables do not exist yet
 * (operator db push pending): the UI shows an "a activer" state
 * instead of an error.
 */
export interface GaiaBackupsStatusResponse {
  activated: boolean;
  schedule: GaiaBackupScheduleInfo | null;
  backups: GaiaBackupInfo[];
}

export interface GaiaBackupTokenResponse {
  activated: boolean;
  /** Clear token, present in this response only; null when not activated. */
  token: string | null;
  schedule: GaiaBackupScheduleInfo | null;
}

export interface GaiaBackupRunResponse {
  activated: boolean;
  backup: GaiaBackupInfo | null;
}

export interface GaiaBackupRestoreResponse {
  activated: boolean;
  imported: number;
  skipped: number;
}
