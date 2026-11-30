/**
 * Module 8 - I15 : serveur MCP (Model Context Protocol) sur HTTP JSON-RPC.
 * Un assistant externe compatible MCP peut rechercher et consulter les
 * connaissances Gaïa avec une clé API (portées read/write respectées).
 */
import { blocksToMarkdown } from "@/modules/editor/domain/editor-helpers";
import { GAIA_MCP_TOOLS } from "@/modules/integrations/domain/mcp-tools";
import { getNote, listNotes, searchNotes } from "@/modules/notes/services/notes-read";
import { importMarkdownNote } from "@/modules/notes/services/import-api";
import { createTask, listTasks } from "@/modules/productivity/services/productivity-api";
import type { ApiScope } from "@/shared/auth/api-key-domain";

const exportT = (key: string) => key.split(".").pop() ?? key;

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

function result(id: JsonRpcRequest["id"], value: unknown) {
  return { jsonrpc: "2.0", id: id ?? null, result: value };
}

function rpcError(id: JsonRpcRequest["id"], code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

function textResult(text: string) {
  return { content: [{ type: "text", text }] };
}

async function callTool(
  userId: string,
  scopes: ApiScope[],
  name: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  const tool = GAIA_MCP_TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`Unknown tool: ${name}`);
  if (tool.write && !scopes.includes("write")) {
    throw new Error("This tool requires a write-scoped API key.");
  }
  switch (name) {
    case "search_notes": {
      const query = String(args.query ?? "");
      const limit = Math.min(Math.max(Number(args.limit) || 10, 1), 50);
      const found = await searchNotes(userId, query, { page: 1, pageSize: limit });
      return textResult(JSON.stringify(found, null, 2));
    }
    case "list_notes": {
      const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 100);
      const found = await listNotes(userId, { view: "all", page: 1, pageSize: limit });
      return textResult(
        JSON.stringify(
          found.notes.map((n) => ({ id: n.id, title: n.title, updatedAt: n.updatedAt })),
          null,
          2,
        ),
      );
    }
    case "get_note": {
      const note = await getNote(userId, String(args.id ?? ""));
      const markdown = blocksToMarkdown(note.note.title, note.note.blocks, exportT);
      return textResult(markdown);
    }
    case "create_note": {
      const created = await importMarkdownNote(userId, String(args.markdown ?? ""), {
        title: typeof args.title === "string" ? args.title : undefined,
      });
      return textResult(JSON.stringify(created));
    }
    case "list_tasks": {
      const tasks = await listTasks(userId);
      return textResult(JSON.stringify(tasks, null, 2));
    }
    case "create_task": {
      const task = await createTask(userId, {
        title: String(args.title ?? ""),
        priority: typeof args.priority === "string" ? args.priority : undefined,
        dueAt: typeof args.dueAt === "string" ? args.dueAt : undefined,
      });
      return textResult(JSON.stringify(task));
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export async function handleMcpRequest(
  userId: string,
  scopes: ApiScope[],
  body: unknown,
): Promise<unknown> {
  const req = (body ?? {}) as JsonRpcRequest;
  const id = req.id ?? null;
  switch (req.method) {
    case "initialize":
      return result(id, {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "gaia", version: "1.0.0" },
      });
    case "notifications/initialized":
      return result(id, {});
    case "ping":
      return result(id, {});
    case "tools/list":
      return result(id, {
        tools: GAIA_MCP_TOOLS.map(({ name, description, inputSchema }) => ({
          name,
          description,
          inputSchema,
        })),
      });
    case "tools/call": {
      const params = req.params ?? {};
      const name = String(params.name ?? "");
      const args = (params.arguments ?? {}) as Record<string, unknown>;
      try {
        return result(id, await callTool(userId, scopes, name, args));
      } catch (error) {
        return result(id, {
          content: [{ type: "text", text: error instanceof Error ? error.message : "Tool failed." }],
          isError: true,
        });
      }
    }
    default:
      return rpcError(id, -32601, `Method not found: ${req.method ?? ""}`);
  }
}
