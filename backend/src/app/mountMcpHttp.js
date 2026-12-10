import {
  getOAuthProtectedResourceMetadataUrl,
  mcpAuthRouter,
} from "@modelcontextprotocol/sdk/server/auth/router.js";
import { requireBearerAuth } from "@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { config } from "../config.js";
import { ZujMcpOAuthProvider } from "../domains/mcpOAuth/mcpOAuthProvider.js";
import { createMcpServer } from "../mcp/createMcpServer.js";

function mcpMethodNotAllowed(res) {
  res.status(405).json({
    jsonrpc: "2.0",
    error: { code: -32000, message: "Method not allowed." },
    id: null,
  });
}

export function mountMcpOAuthAndHttp(app) {
  const issuerUrl = new URL(config.publicApiUrl);
  const mcpServerUrl = new URL(config.mcp.resourceUrl);
  const provider = new ZujMcpOAuthProvider();

  app.use(
    mcpAuthRouter({
      provider,
      issuerUrl,
      baseUrl: issuerUrl,
      resourceServerUrl: mcpServerUrl,
      scopesSupported: [...config.mcp.oauth.scopes],
      resourceName: config.mcp.resourceName,
      serviceDocumentationUrl: new URL(config.frontendUrl),
    })
  );

  const authMiddleware = requireBearerAuth({
    verifier: provider,
    resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(mcpServerUrl),
    expectedResource: mcpServerUrl,
  });

  const mcpPostHandler = async (req, res) => {
    const server = createMcpServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    const cleanup = () => {
      transport.close().catch(() => {});
      server.close();
    };
    res.on("close", cleanup);

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error("MCP request error:", err);
      cleanup();
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: null,
        });
      }
    }
  };

  const mcpPath = new URL(mcpServerUrl).pathname || "/mcp";
  app.post(mcpPath, authMiddleware, mcpPostHandler);
  app.get(mcpPath, authMiddleware, (_req, res) => mcpMethodNotAllowed(res));
  app.delete(mcpPath, authMiddleware, (_req, res) => mcpMethodNotAllowed(res));

  return { provider, mcpServerUrl };
}