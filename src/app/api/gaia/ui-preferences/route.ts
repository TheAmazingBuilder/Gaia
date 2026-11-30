import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { getUiPreferences, updateUiPreferences } from "@/shared/ui/ui-preferences-api";

/** GET/PATCH /api/gaia/ui-preferences : préférences d'interface (Module 10). */
export async function GET() {
  try {
    const session = await requireUser();
    return NextResponse.json({ preferences: await getUiPreferences(session.user.id) });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/ui-preferences");
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await requireUser();
    const body: unknown = await req.json().catch(() => ({}));
    return NextResponse.json({ preferences: await updateUiPreferences(session.user.id, body) });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/ui-preferences");
  }
}
