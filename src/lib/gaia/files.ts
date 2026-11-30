// Façade temporaire (migration modulaire) : le code vit désormais dans
// src/modules/files/domain/files.ts. À supprimer après migration de tous
// les consommateurs (Étape 5).
export { GAIA_FILE_BUCKET, GAIA_MAX_FILE_BYTES, GAIA_STORAGE_QUOTA_BYTES, GAIA_FILE_KINDS, fileKindOf, fileUploadError, sanitizeFileName, formatFileSize, fileExtension } from "@/modules/files/domain/files";
export type { GaiaFileKind } from "@/modules/files/domain/files";
