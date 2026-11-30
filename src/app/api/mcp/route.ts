import { NextResponse } from "next/server";
import { requireApiKey } from "@/shared/auth/api-key";
import { handleMcpRequest } from "@/modules/integrations/services/mcp-server";

/** POST /api/mcp - I15 : serveur MCP (JSON-RPC), auth par clé API Bearer. */
export async function POST(req: Request) {
  let auth;
  try {
    auth = await requireApiKey(req, "read");
  } catch {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32001, message: "Unauthorized: API key required." } },
      { status: 401 },
    );
  }
  const body = await req.json().catch(() => null);
  const response = await handleMcpRequest(auth.userId, auth.scopes, body);
  return NextResponse.json(response);
}
