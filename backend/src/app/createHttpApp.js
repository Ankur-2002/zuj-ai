import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { config } from "../config.js";
import authRoutes from "../routes/auth.js";
import memoryRoutes from "../routes/memories.js";
import mcpOAuthConsentRoutes from "../routes/mcpOAuthConsent.js";
import { mountMcpOAuthAndHttp } from "./mountMcpHttp.js";

export function createHttpApp() {
  const app = express();
  console.log(config)
  app.use(
    cors({
      origin: config.frontendUrl,
      credentials: true,
    })
  );
  app.use(express.json());
  app.use(cookieParser());
  app.use((req, res, next) => {
    console.error(`${req.method} ${req.url}`, req.body);
    next();
  });
  app.get("/api/health", (_req, res) => {
    const transports = ["http"];
    if (config.mcp.enabled && config.mcp.httpEnabled) transports.push("mcp-http");
    res.json({ ok: true, transports });
  });

  if (config.mcp.enabled && config.mcp.httpEnabled) {
    mountMcpOAuthAndHttp(app);
  }
  // Add logging middleware
  
  app.use("/api/auth", authRoutes);
  app.use("/api/mcp/oauth", mcpOAuthConsentRoutes);
  app.use("/api/memories", memoryRoutes);

  return app;
}