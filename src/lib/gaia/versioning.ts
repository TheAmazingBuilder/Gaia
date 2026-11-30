// Façade temporaire (migration modulaire) : le code vit désormais dans
// src/modules/notes/domain/versioning.ts. À supprimer après migration de
// tous les consommateurs (Étape 5).
export { VERSION_MIN_INTERVAL_MS, VERSION_CAP, shouldSnapshot, applyRetention, sortVersionsNewestFirst, versionsBeyondCap } from "@/modules/notes/domain/versioning";
