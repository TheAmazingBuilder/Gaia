import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { notifyUser } from "@/modules/sharing/services/activity";

const schema = z.object({
  email: z.string().email().max(200),
  role: z.enum(["admin", "member"]).default("member"),
});

/** POST /api/gaia/workspaces/[id]/members — invite un membre (owner/admin). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const me = await db.workspaceMember.findFirst({
      where: { workspaceId: id, userId: session.user.id, role: { in: ["owner", "admin"] } },
    });
    if (!me) {
      return NextResponse.json({ error: "FORBIDDEN", message: "Admins only." }, { status: 403 });
    }
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid email." }, { status: 422 });
    }
    const invitee = await db.user.findUnique({ where: { email: parsed.data.email.trim().toLowerCase() } });
    if (!invitee) {
      return NextResponse.json({ error: "NOT_FOUND", message: "No Gaïa account with this email." }, { status: 404 });
    }
    const member = await db.workspaceMember.upsert({
      where: { workspaceId_userId: { workspaceId: id, userId: invitee.id } },
      create: { workspaceId: id, userId: invitee.id, role: parsed.data.role },
      update: { role: parsed.data.role },
    });
    const workspace = await db.workspace.findUnique({ where: { id }, select: { name: true } });
    await notifyUser(invitee.id, "workspace.invited", { workspaceName: workspace?.name ?? "" });
    return NextResponse.json({ member }, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/workspaces/members");
  }
}
