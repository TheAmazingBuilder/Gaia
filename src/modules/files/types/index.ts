import type { GaiaFileKind } from "@/modules/files/domain/files";

/** Structural persistence records consumed by Files DTO mappers and services. */
export type FileDTORecord = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  folderId: string | null;
  ocrText: string;
  createdAt: Date;
  updatedAt: Date;
};

/** Persistence shape needed by file replacement, restore and deletion workflows. */
export type FileLifecycleRecord = FileDTORecord & {
  userId: string;
  storagePath: string;
  versions: Array<{ version: number }>;
};

/** Association-list record: a file row with its loaded version identifiers. */
export type FileAssociationRecord = FileDTORecord & {
  versions: Array<{ id: string }>;
};

export type FileVersionDTORecord = {
  version: number;
  size: number;
  createdAt: Date;
  storagePath: string;
};

export type FileAnnotationDTORecord = {
  id: string;
  fileId: string;
  page: number;
  x: number;
  y: number;
  width: number | null;
  height: number | null;
  type: string;
  text: string;
  color: string;
  createdAt: Date;
};

/** Server-injected persistence and cross-module operations for file commands. */
export type FileCommandDependencies = {
  findFolderForFile: (userId: string, folderId: string) => Promise<{ id: string; name: string } | null>;
  countNotesAttachedToFile: (fileId: string) => Promise<number>;
  createFileWithFirstVersion: (data: {
    id: string; userId: string; name: string; mimeType: string; size: number;
    storagePath: string; folderId: string | null;
  }) => Promise<FileDTORecord>;
  findOwnedFileRecord: (userId: string, fileId: string) => Promise<FileDTORecord | null>;
  updateFileRecord: (fileId: string, data: { name?: string; folderId: string | null }) => Promise<FileDTORecord>;
  saveFileOcrText: (fileId: string, text: string) => Promise<FileDTORecord>;
  countFileVersions: (fileId: string) => Promise<number>;
  createFileAnnotationRecord: (data: {
    fileId: string; userId: string; page: number; x: number; y: number;
    width: number | null; height: number | null; type: "note" | "highlight";
    text: string; color: string;
  }) => Promise<FileAnnotationDTORecord>;
  findOwnedFileAnnotation: (userId: string, fileId: string, annotationId: string) => Promise<{ id: string } | null>;
  deleteFileAnnotationRecord: (annotationId: string) => Promise<unknown>;
};

/** Server-injected persistence operations for file version lifecycle commands. */
export type FileLifecycleDependencies = {
  findOwnedFileForLifecycle: (userId: string, fileId: string) => Promise<FileLifecycleRecord | null>;
  createReplacementFileVersion: (input: {
    userId: string; fileId: string; currentStoragePath: string; name: string;
    mimeType: string; size: number; storagePath: string; version: number;
  }) => Promise<{ file: FileDTORecord; nextVersion: number } | null>;
  createRestoredFileVersion: (input: {
    userId: string; fileId: string; currentStoragePath: string; targetStoragePath: string;
    targetSize: number; version: number;
  }) => Promise<{ file: FileDTORecord; nextVersion: number } | null>;
  findFileVersion: (fileId: string, version: number) => Promise<{ storagePath: string; size: number } | null>;
  deleteFileAndVersions: (
    userId: string, fileId: string, removeStorage: (paths: string[]) => Promise<void>,
  ) => Promise<boolean>;
  findFolderForFile: (userId: string, folderId: string) => Promise<{ id: string; name: string } | null>;
  countNotesAttachedToFile: (fileId: string) => Promise<number>;
};

/** Shared filters accepted by the Files repository list query. */
export type FileListFilters = {
  q: string;
  folderId?: string;
  kind?: GaiaFileKind;
  sort?: "newest" | "name" | "size";
};

/** Server-injected persistence operations for Files read queries. */
export type FileQueryDependencies = {
  findOwnedFileForDownload: (userId: string, fileId: string) => Promise<{
    storagePath: string; name: string; mimeType: string; size: number;
  } | null>;
  loadFileListData: (userId: string, filters: FileListFilters) => Promise<{
    rows: FileDTORecord[];
    total: number;
    versionCounts: Map<string, number>;
  }>;
  listFoldersForFiles: (userId: string) => Promise<Array<{ id: string; name: string }>>;
  countNotesAttachedToFiles: (fileIds: string[]) => Promise<Map<string, number>>;
  findOwnedFileDetail: (userId: string, fileId: string) => Promise<(
    FileDTORecord & {
      ocrText: string | null;
      storagePath: string;
      versions: FileVersionDTORecord[];
      annotations: FileAnnotationDTORecord[];
    }
  ) | null>;
  listNotesAttachedToFile: (userId: string, fileId: string) => Promise<Array<{
    id: string; title: string; updatedAt: Date;
  }>>;
  loadUserFileStorageRows: (userId: string) => Promise<Array<{
    id: string; name: string; mimeType: string; size: number;
  }>>;
};

export type GaiaFileDTO = {
  id: string;
  name: string;
  mimeType: string;
  kind: GaiaFileKind;
  size: number;
  folderId: string | null;
  folderName: string | null;
  /** true si un texte extrait (PDF / OCR) est stocké. */
  hasText: boolean;
  versionCount: number;
  noteCount: number;
  createdAt: string;
  updatedAt: string;
};

export type GaiaFileVersionDTO = {
  version: number;
  size: number;
  createdAt: string;
  current: boolean;
};

export type GaiaFileAnnotationDTO = {
  id: string;
  fileId: string;
  page: number;
  x: number;
  y: number;
  width: number | null;
  height: number | null;
  type: string;
  text: string;
  color: string;
  createdAt: string;
};

export type GaiaFileDetailDTO = GaiaFileDTO & {
  ocrText: string;
  versions: GaiaFileVersionDTO[];
  annotations: GaiaFileAnnotationDTO[];
  notes: Array<{ id: string; title: string; updatedAt: string }>;
};

export type GaiaStorageUsageDTO = {
  totalBytes: number;
  quotaBytes: number;
  fileCount: number;
  byKind: Array<{ kind: GaiaFileKind; count: number; bytes: number }>;
  largest: Array<{ id: string; name: string; size: number; mimeType: string }>;
};
