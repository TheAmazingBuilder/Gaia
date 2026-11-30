import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError, rateLimitedResponse } from "@/shared/http/api";
import { rateLimitDetailed } from "@/shared/http/rate-limit";
import { syncTextAcross } from "@/modules/editor/domain/tree";
import { parseJsonBlocks } from "@/modules/editor/domain/block-serialization";
import {
  findActiveNote,
  loadOtherActiveNotesForSync,
  updateNoteBlocksIfUnchanged,
} from "@/modules/notes/repositories/notes";
import {
  bumpPendingPropagationAttempts,
  deletePendingPropagation,
  listPendingPropagations,
} from "@/modules/notes/repositories/sync-pending";
import { retryPendingPropagations } from "@/modules/notes/services/sync-retry";

/**
 * POST /api/gaia/notes/sync-retry — retente les propagations de blocs
 * synchronisés persistées de l'utilisateur courant (LOT C3).
 */
export async function POST() {
  try {
    const session = await requireUser();
    const userId = session.user.id;
    const retryLimit = await rateLimitDetailed(`gaia:sync-retry:${userId}`, 30, 60 * 60 * 1000);
    if (!retryLimit.allowed) {
      return rateLimitedResponse(retryLimit, "Too many sync retries. Try again later.");
    }

    const result = await retryPendingPropagations(
      {
        listPending: listPendingPropagations,
        deletePending: deletePendingPropagation,
        bumpAttempts: bumpPendingPropagationAttempts,
        propagation: {
          loadTargets: loadOtherActiveNotesForSync,
          findActiveTarget: findActiveNote,
          updateTargetIfUnchanged: updateNoteBlocksIfUnchanged,
          parseStoredBlocks: parseJsonBlocks,
          syncTextAcross,
        },
      },
      userId,
    );
    return NextResponse.json(result);
  } catch (error) {
    return apiError(error, "gaia/notes/sync-retry");
  }
}
