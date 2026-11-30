import { fileKindOf } from "@/modules/files/domain/files";
import type {
  FileAnnotationDTORecord,
  FileDTORecord,
  FileVersionDTORecord,
  GaiaFileAnnotationDTO,
  GaiaFileDTO,
  GaiaFileVersionDTO,
} from "@/modules/files/types";

export function fileToDTO(
  row: FileDTORecord,
  folderName: string | null,
  versionCount: number,
  noteCount: number,
): GaiaFileDTO {
  return {
    id: row.id,
    name: row.name,
    mimeType: row.mimeType,
    kind: fileKindOf(row.mimeType, row.name),
    size: row.size,
    folderId: row.folderId,
    folderName,
    hasText: row.ocrText !== "",
    versionCount,
    noteCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function fileVersionToDTO(
  row: FileVersionDTORecord,
  currentPath: string,
): GaiaFileVersionDTO {
  return {
    version: row.version,
    size: row.size,
    createdAt: row.createdAt.toISOString(),
    current: row.storagePath === currentPath,
  };
}

export function fileAnnotationToDTO(
  row: FileAnnotationDTORecord,
): GaiaFileAnnotationDTO {
  return {
    id: row.id,
    fileId: row.fileId,
    page: row.page,
    x: row.x,
    y: row.y,
    width: row.width,
    height: row.height,
    type: row.type,
    text: row.text,
    color: row.color,
    createdAt: row.createdAt.toISOString(),
  };
}
