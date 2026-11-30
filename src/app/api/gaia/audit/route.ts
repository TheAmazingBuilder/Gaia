import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { listAuditLogs } from "@/shared/auth/audit";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** GET /api/gaia/audit — SEC09 : journal d'audit de l'utilisateur. */
export async function GET() {
  try {
    const session = await requireUser();
    return NextResponse.json({ logs: await listAuditLogs(session.user.id) });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/audit");
  }
}
