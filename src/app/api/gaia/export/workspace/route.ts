import { NextResponse } from "next/server";
import { requireUserId } from "@/shared/auth/api-key";
import { recordAudit } from "@/shared/auth/audit";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { exportWorkspaceZip } from "@/modules/notes/services/export-api";

/** GET /api/gaia/export/workspace — I08/I09/SEC08 : ZIP complet de l'espace. */
export async function GET(req: Request) {
  try {
    const userId = await requireUserId(req, "read");
    const zip = await exportWorkspaceZip(userId);
    await recordAudit(userId, "data.exported", "workspace-zip");
    return new NextResponse(new Uint8Array(zip), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="gaia-export-${new Date().toISOString().slice(0, 10)}.zip"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/export/workspace");
  }
}
