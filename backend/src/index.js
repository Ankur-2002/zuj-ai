import { config } from "./config.js";
import { bootstrap } from "./bootstrap.js";
import { createHttpApp } from "./app/createHttpApp.js";

await bootstrap();

const app = createHttpApp();

app.listen(config.port, () => {
  console.log(`HTTP API listening on http://localhost:${config.port}`);
  if (config.mcp.enabled && config.mcp.httpEnabled) {
    console.log(`MCP Streamable HTTP + OAuth: ${config.mcp.resourceUrl}`);
  }
});