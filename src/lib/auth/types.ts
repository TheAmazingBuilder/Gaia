// Façade temporaire (migration modulaire, Étape 4 Shared) : le code vit
// désormais dans src/shared/auth/types.ts. À supprimer après migration
// de tous les consommateurs (Étape 5).
export { EMPTY_PREFERENCES } from "@/shared/auth/types";
export type { SessionUser, ProfilePreferences, SessionProfile, SessionPayload, ApiErrorBody } from "@/shared/auth/types";
