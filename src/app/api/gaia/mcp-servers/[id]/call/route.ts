import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { callExternalMcpTool } from "@/modules/integrations/services/mcp-client";

/** POST /api/gaia/mcp-servers/[id]/call { tool, arguments } - appelle un outil externe. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const body: unknown = await req.json().catch(() => ({}));
    const tool =
      typeof body === "object" && body !== null && "tool" in body
        ? String((body as { tool?: unknown }).tool ?? "")
        : "";
    const args =
      typeof body === "object" && body !== null && "arguments" in body
        ? ((body as { arguments?: unknown }).arguments as Record<string, unknown>)
        : {};
    if (tool === "") {
      return NextResponse.json({ error: "VALIDATION", message: "Missing tool name." }, { status: 422 });
    }
    const result = await callExternalMcpTool(session.user.id, id, tool, args ?? {});
    return NextResponse.json({ result });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/mcp-servers/call");
  }
}
