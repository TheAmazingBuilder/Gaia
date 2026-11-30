/** Module 8 - I15 : définitions des outils MCP exposés par Gaïa (domaine pur). */

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  write?: boolean;
}

export const GAIA_MCP_TOOLS: McpToolDefinition[] = [
  {
    name: "search_notes",
    description: "Search the user's notes (full text, ranked). Supports operators: tag:, folder:, after:, before:, is:favorite.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string" }, limit: { type: "number" } },
      required: ["query"],
    },
  },
  {
    name: "list_notes",
    description: "List recent notes (title, id, updated date).",
    inputSchema: {
      type: "object",
      properties: { limit: { type: "number" } },
    },
  },
  {
    name: "get_note",
    description: "Get a note's full content as Markdown.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
  },
  {
    name: "create_note",
    description: "Create a note from Markdown content. Requires a write-scoped API key.",
    inputSchema: {
      type: "object",
      properties: { title: { type: "string" }, markdown: { type: "string" } },
      required: ["markdown"],
    },
    write: true,
  },
  {
    name: "list_tasks",
    description: "List the user's tasks with status, priority and due dates.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "create_task",
    description: "Create a task. Requires a write-scoped API key.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        priority: { type: "string", enum: ["low", "medium", "high"] },
        dueAt: { type: "string" },
      },
      required: ["title"],
    },
    write: true,
  },
];
