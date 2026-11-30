// Façade temporaire (migration modulaire, Étape 4 Shared) : le code vit
// désormais dans src/shared/auth/session.ts. À supprimer après migration
// de tous les consommateurs (Étape 5).
export { SESSION_COOKIE, UnauthorizedError, toSessionPayload, createSession, destroySession, getSession, requireUser } from "@/shared/auth/session";
