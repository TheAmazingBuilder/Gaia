import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

const createSchema = z.object({ name: z.string().min(1).max(80) });

/** GET /api/gaia/workspaces - espaces dont l'utilisateur est membre. */
export async function GET() {
  try {
    const session = await requireUser();
    const memberships = await db.workspaceMember.findMany({
      where: { userId: session.user.id },
      include: {
        workspace: {
          include: {
            members: { include: { user: { select: { id: true, email: true, displayName: true } } } },
            notes: { include: { note: { select: { id: true, title: true, updatedAt: true } } } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({
      workspaces: memberships.map((m) => ({
        id: m.workspace.id,
        name: m.workspace.name,
        role: m.role,
        members: m.workspace.members.map((member) => ({
          userId: member.userId,
          role: member.role,
          email: member.user.email,
          displayName: member.user.displayName,
        })),
        notes: m.workspace.notes.map((n) => ({
          noteId: n.note.id,
          title: n.note.title,
          updatedAt: n.note.updatedAt,
        })),
      })),
    });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/workspaces");
  }
}

/** POST /api/gaia/workspaces - crée un espace (créateur = owner). */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const parsed = createSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid name." }, { status: 422 });
    }
    const workspace = await db.workspace.create({
      data: {
        name: parsed.data.name,
        ownerId: session.user.id,
        members: { create: { userId: session.user.id, role: "owner" } },
      },
    });
    return NextResponse.json({ workspace }, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/workspaces");
  }
}
