import { z } from "zod";
import { getUserById } from "../domains/auth/authService.js";
import {
  listBucketsForMcp,
  searchMemoryContext,
} from "../domains/memories/memorySearchService.js";
import { AppError } from "../lib/errors.js";

function toolError(message) {
  return {
    content: [{ type: "text", text: JSON.stringify({ error: message }) }],
    isError: true,
  };
}

/** User identity comes from `Authorization: Bearer` (verified before tools run). */
async function requireUserFromMcpAuth(authInfo) {
  const userId = authInfo?.extra?.userId;
  if (!userId) {
    throw new AppError("Unauthorized", { code: "UNAUTHORIZED", status: 401 });
  }
  const user = await getUserById(userId);
  if (!user) {
    throw new AppError("Unauthorized", { code: "UNAUTHORIZED", status: 401 });
  }
  return user;
}

/**
 * Register MCP tools. Add new domains here.
 * Tools must call domain services — not HTTP routes.
 */
export function registerMcpTools(server) {
  server.registerTool(
    "health_check",
    {
      description: "Check API/database readiness for this MCP server.",
      inputSchema: {},
    },
    async () => ({
      content: [{ type: "text", text: JSON.stringify({ ok: true }) }],
    })
  );

  server.registerTool(
    "zuj_get_context",
    {
      description:
        "Zuj AI context tool: semantic search over the user's memory buckets. " +
        "Use when the user asks for Zuj context or relevant personal/project knowledge. " +
        "Omit bucketNames (or pass an empty array) to search all buckets globally. " +
        "Pass bucketNames to restrict search to specific buckets by name. " +
        "Always returns at most 10 matching chunks for use in chat.",
      inputSchema: {
        query: z
          .string()
          .min(1)
          .describe("Natural-language question or topic to find relevant stored memories for"),
        bucketNames: z
          .array(z.string().min(1))
          .optional()
          .describe("Optional bucket names to search; omit for global search across all buckets"),
      },
    },
    async ({ query, bucketNames }, extra) => {
      try {
        const user = await requireUserFromMcpAuth(extra?.authInfo);
        const payload = await searchMemoryContext(user._id, query, {
          bucketNames,
          limit: 10,
        });
        return { content: [{ type: "text", text: JSON.stringify(payload) }] };
      } catch (err) {
        const msg = err instanceof AppError ? err.message : "Context search failed";
        return toolError(msg);
      }
    }
  );

  server.registerTool(
    "zuj_list_buckets",
    {
      description:
        "List memory bucket names and ids for the authenticated user. " +
        "Use before zuj_get_context when the user names specific buckets to search.",
      inputSchema: {},
    },
    async (_args, extra) => {
      try {
        const user = await requireUserFromMcpAuth(extra?.authInfo);
        const buckets = await listBucketsForMcp(user._id);
        return {
          content: [{ type: "text", text: JSON.stringify({ buckets }) }],
        };
      } catch (err) {
        const msg = err instanceof AppError ? err.message : "Failed to list buckets";
        return toolError(msg);
      }
    }
  );
}