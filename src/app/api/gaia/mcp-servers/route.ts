import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

const createSchema = z.object({
  name: z.string().min(1).max(80),
  url: z.string().url().max(1000),
  authHeader: z.string().max(500).optional(),
});

/** GET /api/gaia/mcp-servers - serveurs MCP externes configurés (sans l'en-tête d'auth). */
export async function GET() {
  try {
    const session = await requireUser();
    const servers = await db.mcpServerConfig.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, url: true, createdAt: true },
    });
    return NextResponse.json({ servers });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/mcp-servers");
  }
}

/** POST /api/gaia/mcp-servers - ajoute un serveur MCP externe. */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const parsed = createSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid server config." }, { status: 422 });
    }
    const server = await db.mcpServerConfig.create({
      data: { userId: session.user.id, ...parsed.data, authHeader: parsed.data.authHeader ?? null },
      select: { id: true, name: true, url: true, createdAt: true },
    });
    return NextResponse.json({ server }, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/mcp-servers");
  }
}
