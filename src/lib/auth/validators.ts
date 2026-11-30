// Façade temporaire (migration modulaire, Étape 4 Shared) : le code vit
// désormais dans src/shared/auth/validators.ts. À supprimer après
// migration de tous les consommateurs (Étape 5).
export { loginSchema, signupSchema, zodFieldErrors } from "@/shared/auth/validators";
export type { LoginInput, SignupInput } from "@/shared/auth/validators";
