import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import {
  getBackupStatus,
  runBackup,
  updateBackupSchedule,
} from "@/modules/notes/services/backups";

const settingsSchema = z.object({
  enabled: z.boolean().optional(),
  frequency: z.enum(["daily", "weekly"]).optional(),
  retention: z.number().int().min(1).max(30).optional(),
});

/** GET /api/gaia/backups : etat des sauvegardes (jamais le jeton).
 *  activated=false tant que les tables gaia_backups n'existent pas. */
export async function GET() {
  try {
    const session = await requireUser();
    const result = await getBackupStatus(session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/backups");
  }
}

/** POST /api/gaia/backups : lancer une sauvegarde maintenant. */
export async function POST() {
  try {
    const session = await requireUser();
    const result = await runBackup(session.user.id, "manual");
    return NextResponse.json(result, { status: result.backup ? 201 : 200 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/backups");
  }
}

/** PATCH /api/gaia/backups : reglages de programmation
 *  (enabled, frequency daily|weekly, retention 1..30). */
export async function PATCH(req: Request) {
  try {
    const session = await requireUser();
    const parsed = settingsSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "VALIDATION", message: "Invalid backup settings." },
        { status: 422 },
      );
    }
    const result = await updateBackupSchedule(session.user.id, parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/backups");
  }
}
