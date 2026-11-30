/**
 * Module 8 - I16 : client MCP vers des serveurs externes (HTTP JSON-RPC).
 * Permet de lister et d'appeler les outils d'un serveur MCP configuré.
 */
import { db } from "@/shared/database/client";

interface McpServerRow {
  id: string;
  url: string;
  authHeader: string | null;
}

async function rpc(server: McpServerRow, method: string, params?: Record<string, unknown>) {
  const response = await fetch(server.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(server.authHeader ? { Authorization: server.authHeader } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`MCP_HTTP_${response.status}`);
  const data = (await response.json()) as {
    result?: unknown;
    error?: { message?: string };
  };
  if (data.error) throw new Error(data.error.message ?? "MCP error");
  return data.result;
}

async function loadServer(userId: string, serverId: string): Promise<McpServerRow> {
  const server = await db.mcpServerConfig.findFirst({ where: { id: serverId, userId } });
  if (!server) throw new Error("MCP_SERVER_NOT_FOUND");
  return server;
}

export async function listExternalMcpTools(userId: string, serverId: string) {
  const server = await loadServer(userId, serverId);
  await rpc(server, "initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "gaia", version: "1.0.0" },
  }).catch(() => undefined);
  return rpc(server, "tools/list");
}

export async function callExternalMcpTool(
  userId: string,
  serverId: string,
  tool: string,
  args: Record<string, unknown>,
) {
  const server = await loadServer(userId, serverId);
  return rpc(server, "tools/call", { name: tool, arguments: args });
}
