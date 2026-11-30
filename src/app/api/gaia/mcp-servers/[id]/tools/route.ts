import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { listExternalMcpTools } from "@/modules/integrations/services/mcp-client";

/** GET /api/gaia/mcp-servers/[id]/tools — outils du serveur MCP externe. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const tools = await listExternalMcpTools(session.user.id, id);
    return NextResponse.json({ tools });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/mcp-servers/tools");
  }
}
