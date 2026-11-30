// Façade temporaire (migration modulaire, Étape 4 Shared) : le code vit
// désormais dans src/shared/storage/storage.ts. À supprimer après
// migration de tous les consommateurs (Étape 5).
export { isStorageConfigured, getStorageClient, storagePathFor, createSignedUploadUrl, uploadToStorage, downloadFromStorage, removeFromStorage } from "@/shared/storage/storage";
