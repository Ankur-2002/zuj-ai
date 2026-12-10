import { randomUUID } from "node:crypto";
import { config } from "../../config.js";
import { AppError } from "../../lib/errors.js";
import { McpOAuthClient } from "../../models/McpOAuthClient.js";
import { McpOAuthConsentRequest } from "../../models/McpOAuthConsentRequest.js";
import { McpOAuthAuthorizationCode } from "../../models/McpOAuthAuthorizationCode.js";

const CONSENT_TTL_MS = 15 * 60 * 1000;
const CODE_TTL_MS = 5 * 60 * 1000;

const SCOPE_LABELS = {
  "mcp:tools": "Call Zuj MCP tools on your behalf",
  "memories:read": "Read your memory buckets and context",
};

export function scopeLabels(scopes) {
  return (scopes.length ? scopes : config.mcp.oauth.scopes).map((s) => ({
    id: s,
    label: SCOPE_LABELS[s] || s,
  }));
}

export async function createConsentRequest({
  clientId,
  redirectUri,
  codeChallenge,
  scopes,
  resource,
  state,
}) {
  const ticket = randomUUID();
  const expiresAt = new Date(Date.now() + CONSENT_TTL_MS);
  await McpOAuthConsentRequest.create({
    ticket,
    clientId,
    redirectUri,
    codeChallenge,
    scopes: scopes?.length ? scopes : [...config.mcp.oauth.scopes],
    resource: resource?.href,
    state,
    expiresAt,
  });
  const url = new URL(`${config.frontendUrl}/oauth/consent`);
  url.searchParams.set("ticket", ticket);
  return url.toString();
}

export async function getConsentDetails(ticket, userId) {
  const pending = await McpOAuthConsentRequest.findOne({ ticket });
  if (!pending || pending.expiresAt.getTime() < Date.now()) {
    throw new AppError("Authorization request expired or not found", {
      status: 404,
      code: "CONSENT_NOT_FOUND",
    });
  }
  const client = await McpOAuthClient.findOne({ client_id: pending.clientId });
  return {
    ticket: pending.ticket,
    clientName: client?.client_name || pending.clientId,
    scopes: scopeLabels(pending.scopes),
    userId: userId?.toString(),
  };
}

function buildRedirect(redirectUri, params) {
  const url = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  }
  return url.toString();
}

export async function completeConsent(ticket, userId, allow) {
  const pending = await McpOAuthConsentRequest.findOne({ ticket });
  if (!pending || pending.expiresAt.getTime() < Date.now()) {
    throw new AppError("Authorization request expired or not found", {
      status: 404,
      code: "CONSENT_NOT_FOUND",
    });
  }

  const { redirectUri, state } = pending;

  if (!allow) {
    await pending.deleteOne();
    return {
      redirectUrl: buildRedirect(redirectUri, {
        error: "access_denied",
        error_description: "User denied the request",
        state,
      }),
    };
  }

  const code = randomUUID();
  await McpOAuthAuthorizationCode.create({
    code,
    clientId: pending.clientId,
    userId,
    redirectUri: pending.redirectUri,
    codeChallenge: pending.codeChallenge,
    scopes: pending.scopes,
    resource: pending.resource,
    state: pending.state,
    expiresAt: new Date(Date.now() + CODE_TTL_MS),
  });
  await pending.deleteOne();

  return {
    redirectUrl: buildRedirect(redirectUri, { code, state }),
  };
}

export async function consumeAuthorizationCode(code, clientId) {
  const row = await McpOAuthAuthorizationCode.findOneAndDelete({ code });
  if (!row || row.expiresAt.getTime() < Date.now()) {
    throw new Error("Invalid authorization code");
  }
  if (row.clientId !== clientId) {
    throw new Error("Authorization code was not issued to this client");
  }
  return row;
}