import {
  InvalidRequestError,
  InvalidTokenError,
} from "@modelcontextprotocol/sdk/server/auth/errors.js";
import { McpOAuthRefreshToken } from "../../models/McpOAuthRefreshToken.js";
import { MongoMcpOAuthClientsStore } from "./mcpOAuthClientsStore.js";
import {
  consumeAuthorizationCode,
  createConsentRequest,
} from "./mcpConsentService.js";
import {
  issueMcpRefreshToken,
  signMcpAccessToken,
  verifyMcpAccessToken,
  loadRefreshToken,
} from "./mcpOAuthTokenService.js";
import { McpOAuthAuthorizationCode } from "../../models/McpOAuthAuthorizationCode.js";

export class ZujMcpOAuthProvider {
  constructor() {
    this.clientsStore = new MongoMcpOAuthClientsStore();
  }

  async authorize(client, params, res) {
    if (!client.redirect_uris.includes(params.redirectUri)) {
      throw new InvalidRequestError("Unregistered redirect_uri");
    }
    const consentUrl = await createConsentRequest({
      clientId: client.client_id,
      redirectUri: params.redirectUri,
      codeChallenge: params.codeChallenge,
      scopes: params.scopes,
      resource: params.resource,
      state: params.state,
    });
    res.redirect(consentUrl);
  }

  async challengeForAuthorizationCode(client, authorizationCode) {
    const row = await McpOAuthAuthorizationCode.findOne({ code: authorizationCode });
    if (!row || row.clientId !== client.client_id) {
      throw new Error("Invalid authorization code");
    }
    return row.codeChallenge;
  }

  async exchangeAuthorizationCode(client, authorizationCode, _codeVerifier, redirectUri, resource) {
    const row = await consumeAuthorizationCode(authorizationCode, client.client_id);
    if (redirectUri && row.redirectUri !== redirectUri) {
      throw new Error("redirect_uri mismatch");
    }
    if (resource && row.resource && resource.href !== row.resource) {
      throw new Error(`Invalid resource: ${resource.href}`);
    }

    const { accessToken, expiresIn } = signMcpAccessToken({
      userId: row.userId,
      clientId: client.client_id,
      scopes: row.scopes,
      resource: row.resource,
    });
    const refreshToken = await issueMcpRefreshToken({
      userId: row.userId,
      clientId: client.client_id,
      scopes: row.scopes,
      resource: row.resource,
    });

    return {
      access_token: accessToken,
      token_type: "bearer",
      expires_in: expiresIn,
      refresh_token: refreshToken,
      scope: row.scopes.join(" "),
    };
  }

  async exchangeRefreshToken(client, refreshToken, scopes, resource) {
    const row = await loadRefreshToken(refreshToken);
    if (!row || row.clientId !== client.client_id) {
      throw new Error("Invalid refresh token");
    }
    const useScopes = scopes?.length ? scopes : row.scopes;
    if (resource && row.resource && resource.href !== row.resource) {
      throw new Error(`Invalid resource: ${resource.href}`);
    }

    const { accessToken, expiresIn } = signMcpAccessToken({
      userId: row.userId,
      clientId: client.client_id,
      scopes: useScopes,
      resource: row.resource,
    });

    return {
      access_token: accessToken,
      token_type: "bearer",
      expires_in: expiresIn,
      scope: useScopes.join(" "),
    };
  }

  async verifyAccessToken(token) {
    try {
      return await verifyMcpAccessToken(token);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Invalid or expired token";
      throw new InvalidTokenError(message);
    }
  }

  async revokeToken(client, request) {
    if (request.token_type_hint === "refresh_token" || !request.token_type_hint) {
      await McpOAuthRefreshToken.updateMany(
        { token: request.token, clientId: client.client_id, revokedAt: null },
        { revokedAt: new Date() }
      );
    }
  }
}