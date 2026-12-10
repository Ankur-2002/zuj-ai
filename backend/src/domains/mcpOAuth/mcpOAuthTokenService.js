import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { config } from "../../config.js";
import { McpOAuthRefreshToken } from "../../models/McpOAuthRefreshToken.js";

const MCP_TOKEN_ISSUER = "zuj-mcp-oauth";

export function signMcpAccessToken({ userId, clientId, scopes, resource }) {
  const expiresInSec = config.mcp.oauth.accessTokenTtlSec;
  const token = jwt.sign(
    {
      iss: MCP_TOKEN_ISSUER,
      typ: "mcp_access",
      sub: userId.toString(),
      client_id: clientId,
      scope: scopes.join(" "),
      aud: resource || config.mcp.resourceUrl,
    },
    config.jwtSecret,
    { expiresIn: expiresInSec }
  );
  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSec;
  return { accessToken: token, expiresIn: expiresInSec, expiresAt };
}

export async function issueMcpRefreshToken({ userId, clientId, scopes, resource }) {
  const token = randomUUID();
  const expiresAt = new Date(Date.now() + config.mcp.oauth.refreshTokenTtlMs);
  await McpOAuthRefreshToken.create({
    token,
    clientId,
    userId,
    scopes,
    resource,
    expiresAt,
  });
  return token;
}

export async function verifyMcpAccessToken(token) {
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new Error("Invalid or expired token");
  }
  if (payload.typ !== "mcp_access" || payload.iss !== MCP_TOKEN_ISSUER) {
    throw new Error("Invalid MCP access token");
  }
  const scopes =
    typeof payload.scope === "string" && payload.scope.length > 0
      ? payload.scope.split(" ")
      : [];
  let resource;
  if (payload.aud) {
    const aud =
      Array.isArray(payload.aud) && payload.aud.length > 0
        ? payload.aud[0]
        : payload.aud;
    try {
      resource = new URL(String(aud));
    } catch {
      throw new Error("Invalid token audience");
    }
  }
  return {
    token,
    clientId: payload.client_id,
    scopes,
    expiresAt: payload.exp,
    resource,
    extra: { userId: payload.sub },
  };
}

export async function loadRefreshToken(token) {
  const doc = await McpOAuthRefreshToken.findOne({ token, revokedAt: null });
  if (!doc || doc.expiresAt.getTime() < Date.now()) return null;
  return doc;
}