import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { createTemplate, listTemplates } from "@/modules/notes/services/templates-api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/**
 * GET  /api/gaia/templates : modèles built-in + modèles de l'utilisateur.
 * POST /api/gaia/templates : créer un modèle utilisateur (201).
 */
export async function GET() {
  try {
    const session = await requireUser();
    const result = await listTemplates(session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/templates");
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const body = await req.json().catch(() => null);
    const result = await createTemplate(session.user.id, body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/templates");
  }
}
