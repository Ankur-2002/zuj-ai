# MCP server

Add tools in `registerTools.js` and domain logic in `src/domains/<name>/`.

## Streamable HTTP + OAuth (AI hosts)

Mounted on the main API (`npm run start`). Clients authenticate with OAuth, then send the access token on every MCP request:

`Authorization: Bearer <access_token>`

| Endpoint | Purpose |
| -------- | ------- |
| `POST /mcp` | MCP Streamable HTTP (stateless; requires Bearer token) |
| `GET/DELETE /mcp` | 405 — no session/SSE (stateless mode) |
| `GET /authorize` | OAuth authorization (redirects to React consent) |
| `POST /token` | Code + PKCE exchange |
| `POST /register` | Dynamic client registration |
| `POST /revoke` | Refresh token revocation |
| `/.well-known/oauth-authorization-server` | AS metadata |
| `/.well-known/oauth-protected-resource/mcp` | PRM for MCP RS |

Consent UI: `{FRONTEND_URL}/oauth/consent`.

Env:

- `PUBLIC_API_URL` — issuer / resource base (default `http://localhost:4000`)
- `MCP_HTTP_ENABLED=false` — disable HTTP MCP
- `MCP_OAUTH_SCOPES` — default `mcp:tools,memories:read`