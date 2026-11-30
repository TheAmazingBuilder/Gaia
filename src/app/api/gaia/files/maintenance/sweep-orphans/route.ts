import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError, rateLimitedResponse } from "@/shared/http/api";
import { rateLimitDetailed } from "@/shared/http/rate-limit";
import { getStorageClient, isStorageConfigured, removeFromStorage } from "@/shared/storage/storage";
import {
  listExpiredPendingUploadIntents,
  markUploadIntentExpired,
} from "@/modules/files/repositories/upload-intents";
import { sweepExpiredUploadIntents } from "@/modules/files/services/orphan-sweep";

/**
 * POST /api/gaia/files/maintenance/sweep-orphans - balaye les uploads
 * directs expirés de l'utilisateur courant (objets Storage orphelins).
 * Borné à 50 intents par appel ; un échec Storage laisse l'intent pending.
 */
export async function POST() {
  try {
    const session = await requireUser();
    const userId = session.user.id;
    const sweepLimit = await rateLimitDetailed(`gaia:file-sweep:${userId}`, 10, 60 * 60 * 1000);
    if (!sweepLimit.allowed) {
      return rateLimitedResponse(sweepLimit, "Too many maintenance sweeps. Try again later.");
    }
    if (!isStorageConfigured()) {
      return NextResponse.json(
        { error: "STORAGE_NOT_CONFIGURED", message: "File storage is not configured." },
        { status: 503 },
      );
    }
    const client = getStorageClient();
    if (!client) {
      return NextResponse.json(
        { error: "STORAGE_NOT_CONFIGURED", message: "File storage is not configured." },
        { status: 503 },
      );
    }

    const result = await sweepExpiredUploadIntents(
      {
        listExpiredPendingIntents: listExpiredPendingUploadIntents,
        removeObjects: (paths) => removeFromStorage(client, paths),
        markIntentExpired: markUploadIntentExpired,
      },
      userId,
    );
    return NextResponse.json(result);
  } catch (error) {
    return apiError(error, "gaia/files/maintenance/sweep-orphans");
  }
}
