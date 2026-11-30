// Façade temporaire (migration modulaire, Étape 4 Shared) : le code vit
// désormais dans src/shared/auth/password.ts. À supprimer après migration
// de tous les consommateurs (Étape 5).
export { hashPassword, verifyPassword } from "@/shared/auth/password";
