import dotenv from "dotenv";

dotenv.config();

const port = Number(process.env.PORT) || 4000;
const publicApiUrl = (process.env.PUBLIC_API_URL || `http://localhost:${port}`).replace(
  /\/$/,
  ""
);
const mcpPath = process.env.MCP_HTTP_PATH || "/mcp";

export const config = {
  port,
  publicApiUrl,
  mcp: {
    enabled: process.env.MCP_ENABLED !== "false",
    httpEnabled: process.env.MCP_HTTP_ENABLED !== "false",
    name: process.env.MCP_SERVER_NAME || "zuj-backend",
    resourceName: process.env.MCP_RESOURCE_NAME || "Zuj",
    resourceUrl: `${publicApiUrl.replace(/\/$/, "")}${mcpPath.startsWith("/") ? mcpPath : `/${mcpPath}`}`,
    oauth: {
      scopes: (process.env.MCP_OAUTH_SCOPES || "mcp:tools,memories:read")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      accessTokenTtlSec: Number(process.env.MCP_ACCESS_TOKEN_TTL_SEC) || 3600,
      refreshTokenTtlMs: Number(process.env.MCP_REFRESH_TOKEN_TTL_MS) || 30 * 24 * 60 * 60 * 1000,
    },
  },
  mongoUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/zuj_auth",
  jwtSecret: process.env.JWT_SECRET || "dev-only-secret",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    redirectUri:
      process.env.GOOGLE_REDIRECT_URI ||
      "http://localhost:4000/api/auth/google/callback",
  },
  otpExpiryMinutes: Number(process.env.OTP_EXPIRY_MINUTES) || 10,
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.SMTP_FROM || "noreply@localhost",
  },
  r2: {
    accountId: process.env.R2_ACCOUNT_ID || "",
    accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
    bucket: process.env.R2_BUCKET || "",
    publicBaseUrl: process.env.R2_PUBLIC_BASE_URL || "",
    endpoint: process.env.R2_ENDPOINT || "",
  },
  weaviate: {
    /** Weaviate Cloud cluster URL (e.g. https://xxx.weaviate.network) */
    url: process.env.WEAVIATE_URL || "",
    apiKey: process.env.WEAVIATE_API_KEY || "",
    /** Set WEAVIATE_USE_LOCAL=true only for docker/local Weaviate */
    useLocal: process.env.WEAVIATE_USE_LOCAL === "true",
    localHost: process.env.WEAVIATE_LOCAL_HOST || "localhost:8080",
    collection: process.env.WEAVIATE_COLLECTION || "MemoryChunk",
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY || "",
    embeddingModel: process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small",
  },
  ingestion: {
    chunkSizeChars: Number(process.env.INGEST_CHUNK_CHARS) || 1500,
    chunkOverlapChars: Number(process.env.INGEST_CHUNK_OVERLAP) || 200,
    maxChunksPerItem: Number(process.env.INGEST_MAX_CHUNKS) || 200,
    visionModel: process.env.OPENAI_VISION_MODEL || "gpt-4o-mini",
  },
  upload: {
    maxFileBytes: Number(process.env.MAX_UPLOAD_BYTES) || 25 * 1024 * 1024,
  },
};