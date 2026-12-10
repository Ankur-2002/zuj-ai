# MCP sign-in and consent (plain-language guide)

This document describes how an **AI application** (for example Cursor) connects to Zuj’s **MCP server** over the network, how the user **signs in**, and how the user **approves** what the AI is allowed to do.

You do **not** need to know OAuth or MCP internals to follow this. Terms are explained as they appear.

---

## What we built (in one paragraph)

Zuj runs one **backend web server** (Express) and one **React website**. The same backend serves:

1. Normal API routes (`/api/auth`, `/api/memories`, …).
2. **MCP over HTTP** at `/mcp` (tools the AI can call).
3. **Login and permission endpoints** that follow the MCP OAuth pattern (`/authorize`, `/token`, `/register`, …).

When the AI connects without a valid access pass, the backend answers **401 Unauthorized** and points the AI to **metadata URLs** so it can open your **consent page** in the browser. After you sign in and click **Allow**, the AI receives a **short-lived access token** and sends it on every MCP request (`Authorization: Bearer …`).

---

## Words we use (no jargon)

| Term | Plain meaning |
|------|----------------|
| **MCP** | A standard way for an AI host to call **tools** on a server (for example “search my memories”). |
| **AI host** | The program that runs the assistant (for example Cursor). It speaks MCP on behalf of the user. |
| **MCP server** | Our backend logic that exposes Zuj tools (`health_check`, `zuj_get_context`, …). |
| **Streamable HTTP** | MCP messages sent over normal HTTPS/HTTP (`POST`/`GET`/`DELETE` on `/mcp`), not a local pipe. |
| **Access token** | A secret string proving “this AI client was allowed to act for this Zuj user.” Sent as `Authorization: Bearer …`. |
| **Authorization server** | The part of our API that handles **login**, **consent**, and **issuing tokens** (`/authorize`, `/token`, …). |
| **Protected resource** | The thing being protected—in our case the MCP endpoint `/mcp` and its tools. |
| **Client registration** | The AI host calls `POST /register` once to get a **client id** (like an app id) and registered **redirect URLs**. |
| **Authorization code** | A one-time code after you click **Allow**; the AI host swaps it for tokens at `POST /token`. |
| **PKCE** | Extra checks so only the same app that started login can finish login (handled by the MCP SDK). |
| **Scope** | Named permissions (for example `mcp:tools`, `memories:read`) shown on the consent screen. |
| **Consent ticket** | A temporary id in the URL while you decide Allow/Deny (`/oauth/consent?ticket=…`). |

---

## Big picture (diagram)

```mermaid
flowchart TB
  subgraph user_side [Your machine]
    Browser[Web browser]
    React[React app / consent page]
    Host[AI host e.g. Cursor]
  end

  subgraph zuj [Zuj backend same Express app]
    MCP_EP["/mcp tools"]
    OAUTH["/authorize /token /register"]
    API["/api/auth /api/mcp/oauth"]
    DOM[Domain services and MongoDB]
  end

  Host -->|"1. MCP request no token"| MCP_EP
  MCP_EP -->|"2. 401 + where to log in"| Host
  Host -->|"3. read metadata URLs"| OAUTH
  Host -->|"4. open login"| Browser
  Browser --> React
  React -->|"5. sign in email Google"| API
  React -->|"6. Allow or Deny"| API
  API --> DOM
  API -->|"7. redirect with code"| Host
  Host -->|"8. exchange code"| OAUTH
  OAUTH --> DOM
  OAUTH -->|"9. access token"| Host
  Host -->|"10. MCP with Bearer token"| MCP_EP
  MCP_EP --> DOM
```

---

## Step-by-step flow (matches product behavior)

```mermaid
sequenceDiagram
  participant H as AI host
  participant M as POST /mcp
  participant O as OAuth routes
  participant F as React consent
  participant A as /api/auth and /api/mcp/oauth
  participant DB as MongoDB

  H->>M: Connect initialize request
  M-->>H: 401 + link to resource metadata
  H->>O: Read .well-known metadata
  H->>O: POST /register store client
  O->>DB: Save MCP OAuth client
  H->>O: GET /authorize start login
  O->>DB: Save consent ticket
  O-->>H: Redirect browser to consent URL
  H->>F: Open /oauth/consent?ticket=
  F->>A: Sign in if needed
  A->>DB: User session JWT
  F->>A: GET consent details
  F->>A: POST Allow
  A->>DB: Create authorization code
  A-->>F: redirect URL with code
  F-->>H: Browser returns to host callback
  H->>O: POST /token code + PKCE
  O->>DB: Consume code issue tokens
  O-->>H: access_token refresh_token
  H->>M: MCP requests with Bearer token
  M-->>H: Tool results
```

### Step 1 — AI host adds the server

The host is configured with a URL, for example `http://localhost:4000/mcp`.

### Step 2 — First MCP call fails “closed”

**Function:** `requireBearerAuth` (from `@modelcontextprotocol/sdk`, wired in `mountMcpHttp.js`).

- Runs **before** any MCP handler.
- If there is no `Authorization: Bearer …` header, or the token is invalid, the response is **401**.
- The response includes a **WWW-Authenticate** header with a link to **protected resource metadata** (where login is described).

**Function:** `getOAuthProtectedResourceMetadataUrl` — builds that metadata URL for `/mcp`.

### Step 3 — Host discovers how to log in

The host fetches:

- `/.well-known/oauth-protected-resource/mcp` — “this MCP URL is protected; log in here.”
- `/.well-known/oauth-authorization-server` — lists `/authorize`, `/token`, `/register`, etc.

**Function:** `mcpAuthRouter` (SDK) registers these routes on the Express app in `mountMcpOAuthAndHttp`.

### Step 4 — Host opens authorize URL

The host sends the user’s browser to **`GET /authorize`** with query parameters (client id, redirect URI, PKCE challenge, scopes, state).

**Function:** `authorizationHandler` (SDK) validates parameters, then calls our provider:

**Function:** `ZujMcpOAuthProvider.authorize` (`domains/mcpOAuth/mcpOAuthProvider.js`).

- Does **not** issue a code immediately.
- **Function:** `createConsentRequest` (`mcpConsentService.js`) — saves a **ticket** in MongoDB and returns the React URL `/oauth/consent?ticket=…`.
- Responds with **HTTP redirect** to that URL.

### Step 5 — User signs in on the website

**Page:** `frontend/src/pages/OAuthConsentPage.jsx`.

- If not logged in, shows the same **Welcome** / **email code** / **Google** UI as the main app (`AuthPanel`).
- **Functions:** existing `api.sendOtp`, `api.verifyOtp`, `api/me`; Google via `GET /api/auth/google` with optional `return_to` so the user lands back on the consent page (`routes/auth.js`).

### Step 6 — Consent screen

After login:

- **Function:** `GET /api/mcp/oauth/consent/:ticket` (`routes/mcpOAuthConsent.js` → `getConsentDetails`).
- Loads client display name and scope labels from MongoDB.
- **Function:** `scopeLabels` — maps scope ids to human-readable lines.

### Step 7 — User clicks Allow

- **Function:** `POST /api/mcp/oauth/consent/:ticket` with `{ allow: true }` → `completeConsent`.
- Creates a **single-use authorization code** in `McpOAuthAuthorizationCode` collection, deletes the ticket, returns **redirect URL** to the AI host’s callback with `code` and `state`.
- **Deny** redirects with OAuth error `access_denied`.

### Step 8 — Host receives the code

Browser returns to the redirect URI registered at client registration (loopback URL on the user’s machine).

### Step 9 — Host exchanges the code

**`POST /token`** (SDK `tokenHandler`):

- Verifies PKCE using **Function:** `challengeForAuthorizationCode` (reads stored challenge for that code).
- **Function:** `exchangeAuthorizationCode` — **Function:** `consumeAuthorizationCode` deletes the code; **Function:** `signMcpAccessToken` issues JWT access token; **Function:** `issueMcpRefreshToken` stores refresh token in MongoDB.

### Step 10 — Tokens returned

JSON body includes `access_token`, `expires_in`, optional `refresh_token`, `scope`.

### Step 11 — MCP calls include the token

Every `POST/GET/DELETE /mcp` request includes `Authorization: Bearer <access_token>`.

**Function:** `verifyAccessToken` on `ZujMcpOAuthProvider` — **Function:** `verifyMcpAccessToken` checks JWT shape (`typ: mcp_access`, user id in `sub`).

**Functions:** `registerMcpTools` → `requireUserFromMcpAuth` uses `extra.authInfo.extra.userId` from the verified Bearer token (tool arguments do not carry credentials).

---

## Where the code lives (file by file)

### HTTP app wiring

| File | Role in plain language |
|------|-------------------------|
| `app/createHttpApp.js` | Builds the Express app: CORS, JSON, health check, mounts MCP OAuth + HTTP, auth routes, consent API, memories. |
| `app/mountMcpHttp.js` | Attaches OAuth routes (`mcpAuthRouter`), bearer check on `/mcp`, and stateless Streamable HTTP (`sessionIdGenerator: undefined`, new server+transport per `POST`). |
| `index.js` | Starts HTTP server after `bootstrap()`. |

### OAuth logic (our code)

| File | Role in plain language |
|------|-------------------------|
| `domains/mcpOAuth/mcpOAuthProvider.js` | **Brain** for OAuth: redirect to consent, exchange codes, refresh tokens, verify access tokens, revoke refresh tokens. Implements what the MCP SDK expects from an OAuth provider. |
| `domains/mcpOAuth/mcpOAuthClientsStore.js` | **Saves and loads** registered AI clients (`client_id`, redirect URIs, name) in MongoDB. |
| `domains/mcpOAuth/mcpConsentService.js` | **Consent tickets**, human-readable scopes, **Allow/Deny** → authorization code or error redirect. |
| `domains/mcpOAuth/mcpOAuthTokenService.js` | **Creates and checks** MCP access JWTs and refresh token rows. |
| `routes/mcpOAuthConsent.js` | **HTTP API** for the React consent page (`GET`/`POST` …/consent/:ticket). Requires normal user login (`requireAuth`). |

### MCP tools

| File | Role in plain language |
|------|-------------------------|
| `mcp/createMcpServer.js` | Creates the MCP server instance (name, version). |
| `mcp/registerTools.js` | Registers tools; `requireUserFromMcpAuth` resolves the Zuj user from OAuth Bearer context on each call. |

### React

| File | Role in plain language |
|------|-------------------------|
| `pages/OAuthConsentPage.jsx` | Consent route; login if needed; Allow/Deny; browser navigates to host callback. |
| `components/auth/*` | Shared sign-in UI; supports `oauthReturnPath` and Google `return_to`. |
| `lib/api.js` | `mcpOAuthConsent`, `mcpOAuthDecide`; `googleAuthUrl(returnPath)`. |

### Configuration

| File | Role in plain language |
|------|-------------------------|
| `config.js` | `publicApiUrl`, `mcp.resourceUrl`, OAuth scopes, token lifetimes, feature flags `MCP_ENABLED`, `MCP_HTTP_ENABLED`. |

---

## What we store in MongoDB (and why)

```mermaid
erDiagram
  McpOAuthClient ||--o{ McpOAuthConsentRequest : "client_id"
  McpOAuthClient ||--o{ McpOAuthAuthorizationCode : "client_id"
  User ||--o{ McpOAuthAuthorizationCode : "userId"
  User ||--o{ McpOAuthRefreshToken : "userId"

  McpOAuthClient {
    string client_id
    string client_name
    array redirect_uris
  }
  McpOAuthConsentRequest {
    string ticket
    string codeChallenge
    date expiresAt
  }
  McpOAuthAuthorizationCode {
    string code
    ObjectId userId
    date expiresAt
  }
  McpOAuthRefreshToken {
    string token
    ObjectId userId
    date expiresAt
  }
```

| Collection | Stored data | Why |
|------------|-------------|-----|
| **McpOAuthClient** | AI app id, name, redirect URLs | Registration and consent UI; validate redirect on authorize/token. |
| **McpOAuthConsentRequest** | Ticket, PKCE challenge, scopes, pending redirect | Bridge between `/authorize` and React Allow/Deny. |
| **McpOAuthAuthorizationCode** | One-time code, user id, challenge | Swap for tokens at `/token`; deleted when used. |
| **McpOAuthRefreshToken** | Opaque refresh token | Get new access tokens without opening the browser again. |

User accounts still live in the existing **User** collection; web login JWT and MCP access JWT are **different token types** (MCP tokens are marked `typ: mcp_access` in the payload).

---

## External library pieces (we do not reimplement these)

These come from **`@modelcontextprotocol/sdk`**:

| SDK piece | What it does for us |
|-----------|---------------------|
| `mcpAuthRouter` | Mounts `/authorize`, `/token`, `/register`, `/revoke`, and metadata URLs. |
| `requireBearerAuth` | Enforces Bearer token on `/mcp`; sets `req.auth` for the transport. |
| `StreamableHTTPServerTransport` | Speaks MCP over HTTP (stateless JSON responses per `POST`; no `mcp-session-id`). |
| `authorizationHandler` / `tokenHandler` | Standard OAuth request validation and PKCE. |

Our custom work is **`ZujMcpOAuthProvider`** (login UX + MongoDB + JWT shape) and the **React consent** flow.

---

## Configuration (environment variables)

| Variable | Meaning |
|----------|---------|
| `PUBLIC_API_URL` | Public base URL of the API (issuer), e.g. `http://localhost:4000`. |
| `MCP_HTTP_ENABLED` | Set to `false` to disable `/mcp` and OAuth routes on HTTP. |
| `MCP_OAUTH_SCOPES` | Comma-separated scopes offered and shown on consent. |
| `MCP_ACCESS_TOKEN_TTL_SEC` | How long an access token lives (seconds). |
| `JWT_SECRET` | Signs both web session tokens and MCP access tokens (different payloads). |
| `FRONTEND_URL` | React origin; used for consent redirects and CORS. |

---

## Running MCP

AI hosts connect to `{PUBLIC_API_URL}/mcp` over Streamable HTTP. Authentication is OAuth + consent; each MCP request includes `Authorization: Bearer <access_token>`.

---

## Related documentation

- **[BACKEND.md](./BACKEND.md)** — Overall backend architecture, memories, ingestion.
- **`backend/src/mcp/README.md`** — Endpoint list and dev commands.

---

*Update this document when OAuth routes, consent UI, or MCP tools change.*