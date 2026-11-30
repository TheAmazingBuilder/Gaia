import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { generateApiKey, parseScopes } from "@/shared/auth/api-key";
import { recordAudit } from "@/shared/auth/audit";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

const createSchema = z.object({
  name: z.string().min(1).max(80),
  scopes: z.array(z.enum(["read", "write"])).min(1).default(["read"]),
});

/** GET /api/gaia/api-keys — liste les clés (jamais la valeur en clair). */
export async function GET() {
  try {
    const session = await requireUser();
    const keys = await db.apiKey.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, prefix: true, scopes: true, lastUsedAt: true, expiresAt: true, createdAt: true },
    });
    return NextResponse.json({
      keys: keys.map((k) => ({ ...k, scopes: parseScopes(k.scopes) })),
    });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/api-keys");
  }
}

/** POST /api/gaia/api-keys — crée une clé ; la valeur n'est renvoyée qu'ici. */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const parsed = createSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid name or scopes." }, { status: 422 });
    }
    const { key, keyHash, prefix } = generateApiKey();
    const row = await db.apiKey.create({
      data: {
        userId: session.user.id,
        name: parsed.data.name,
        keyHash,
        prefix,
        scopes: JSON.stringify(parsed.data.scopes),
      },
    });
    await recordAudit(session.user.id, "api_key.created", parsed.data.name);
    return NextResponse.json({ id: row.id, key, prefix, name: row.name, scopes: parsed.data.scopes });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/api-keys");
  }
}
