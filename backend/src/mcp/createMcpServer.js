import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerMcpTools } from "./registerTools.js";

export function createMcpServer() {
  const server = new McpServer({
    name: "zuj-backend",
    version: "1.0.0",
  });

  registerMcpTools(server);
  return server;
}