import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { createSource, listSources } from "@/modules/knowledge/services/citations";

/** GET /api/gaia/sources : sources bibliographiques de l'utilisateur.
 *  activated=false tant que la table gaia_sources n'existe pas. */
export async function GET() {
  try {
    const session = await requireUser();
    const result = await listSources(session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/sources");
  }
}

/** POST /api/gaia/sources { type, title, authors, year, ... } :
 *  creer une source (201, ou activated=false). */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const body = await req.json().catch(() => null);
    const result = await createSource(session.user.id, body);
    return NextResponse.json(result, { status: result.source ? 201 : 200 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/sources");
  }
}
