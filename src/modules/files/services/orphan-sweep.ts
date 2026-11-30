/**
 * Balayage des uploads directs orphelins (LOT B5).
 *
 * Un intent `pending` expiré sans finalize ni cancel laisse son objet dans
 * le bucket indéfiniment : ces octets échappent au quota et sont invisibles
 * pour l'utilisateur. Ce service, borné par lot, supprime l'objet Storage
 * puis marque l'intent `expired`. Si la suppression Storage échoue, l'intent
 * reste `pending` (il sera retenté au prochain balayage) - jamais de
 * libération de quota sans suppression confirmée, même règle que cancel.
 *
 * Dépendances injectables pour les tests (même patron que le lifecycle des
 * notes) : la logique de sélection/décision est testée sans base ni Storage.
 */

export interface ExpiredUploadIntent {
  id: string;
  storagePath: string;
  size: number;
}

export interface OrphanSweepDeps {
  /** Intents `pending` expirés de l'utilisateur, bornés à `limit`. */
  listExpiredPendingIntents: (userId: string, now: Date, limit: number) => Promise<ExpiredUploadIntent[]>;
  /** Supprime les objets Storage ; rejette si la suppression n'est pas confirmée. */
  removeObjects: (storagePaths: string[]) => Promise<void>;
  /** Marque un intent `expired` (uniquement après suppression confirmée). */
  markIntentExpired: (intentId: string) => Promise<void>;
}

export interface OrphanSweepResult {
  /** Intents expirés examinés dans ce lot. */
  examined: number;
  /** Objets supprimés et intents marqués `expired`. */
  swept: number;
  /** Octets récupérés (somme des tailles réservées balayées). */
  bytesReclaimed: number;
  /** Intents dont la suppression a échoué : toujours `pending`, à retenter. */
  failed: number;
}

export const ORPHAN_SWEEP_BATCH_LIMIT = 50;

export async function sweepExpiredUploadIntents(
  deps: OrphanSweepDeps,
  userId: string,
  now: Date = new Date(),
  limit: number = ORPHAN_SWEEP_BATCH_LIMIT,
): Promise<OrphanSweepResult> {
  const boundedLimit = Math.max(1, Math.min(limit, ORPHAN_SWEEP_BATCH_LIMIT));
  const intents = await deps.listExpiredPendingIntents(userId, now, boundedLimit);

  let swept = 0;
  let bytesReclaimed = 0;
  let failed = 0;

  for (const intent of intents) {
    try {
      await deps.removeObjects([intent.storagePath]);
    } catch {
      // Suppression non confirmée : l'intent reste pending, on retentera.
      failed += 1;
      continue;
    }
    await deps.markIntentExpired(intent.id);
    swept += 1;
    bytesReclaimed += intent.size;
  }

  return { examined: intents.length, swept, bytesReclaimed, failed };
}
