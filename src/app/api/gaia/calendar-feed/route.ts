import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import {
  createOrRegenerateCalendarFeed,
  getCalendarFeedStatus,
  revokeCalendarFeed,
  setCalendarFeedEnabled,
} from "@/modules/productivity/services/calendar-feed";

const toggleSchema = z.object({ enabled: z.boolean() });

/** GET /api/gaia/calendar-feed : etat du flux ICS (jamais le jeton).
 *  activated=false tant que la table gaia_calendar_feeds n'existe pas. */
export async function GET() {
  try {
    const session = await requireUser();
    const result = await getCalendarFeedStatus(session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/calendar-feed");
  }
}

/** POST /api/gaia/calendar-feed : creer ou regenerer le jeton du flux.
 *  Le jeton en clair n'est renvoye qu'ici (201, ou activated=false). */
export async function POST() {
  try {
    const session = await requireUser();
    const result = await createOrRegenerateCalendarFeed(session.user.id);
    return NextResponse.json(result, { status: result.token ? 201 : 200 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/calendar-feed");
  }
}

/** PATCH /api/gaia/calendar-feed { enabled } : activer ou couper le flux. */
export async function PATCH(req: Request) {
  try {
    const session = await requireUser();
    const parsed = toggleSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "VALIDATION", message: "Invalid enabled flag." },
        { status: 422 },
      );
    }
    const result = await setCalendarFeedEnabled(session.user.id, parsed.data.enabled);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/calendar-feed");
  }
}

/** DELETE /api/gaia/calendar-feed : revoquer le jeton (l'URL meurt aussitot). */
export async function DELETE() {
  try {
    const session = await requireUser();
    const result = await revokeCalendarFeed(session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/calendar-feed");
  }
}
