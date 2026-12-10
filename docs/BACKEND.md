# Zuj Backend — Architecture & Data Design

Reference for HTTP API, domain services, MongoDB models, R2, Weaviate, and ingestion.

**Stack:** Express · MongoDB (Mongoose) · Cloudflare R2 · Weaviate Cloud · OpenAI (embeddings)  
**Layout:** `routes` → `domains/*` → `adapters` / `ingestion` / `services`

---

## 1. High-level architecture

```mermaid
flowchart TB
  subgraph clients [Clients]
    FE[React Frontend]
    MCP_HTTP[AI host HTTP MCP]
  end

  subgraph http [HTTP API]
    APP[createHttpApp]
    MCP_MOUNT[mountMcpHttp OAuth and /mcp]
    AUTH_R[routes/auth.js]
    MCP_CONSENT[routes/mcpOAuthConsent.js]
    MEM_R[routes/memories.js]
    MW[requireAuth middleware]
  end

  subgraph domains [Domain layer]
    AUTH_S[authService]
    MEM_S[memoryService]
    MEM_SEARCH[memorySearchService]
  end

  subgraph ingestion [Ingestion]
    EXT[textExtraction]
    CHK[chunking]
    ING[ingestMemoryItem]
    EMB[embeddings OpenAI]
  end

  subgraph stores [Data stores]
    MONGO[(MongoDB)]
    R2[(Cloudflare R2)]
    WV[(Weaviate Cloud)]
  end

  FE --> APP
  MCP_HTTP --> MCP_MOUNT
  APP --> MCP_MOUNT
  APP --> AUTH_R
  APP --> MCP_CONSENT
  APP --> MEM_R
  MEM_R --> MW
  AUTH_R --> AUTH_S
  MEM_R --> MW --> MEM_S
  AUTH_S --> MONGO
  MEM_S --> MONGO
  MEM_S --> R2
  MEM_S --> EXT
  MEM_S --> ING
  ING --> CHK
  ING --> EMB
  ING --> WV
  EXT --> ING
```

---

## 2. Application startup

```mermaid
sequenceDiagram
  participant IDX as index.js
  participant BOOT as bootstrap.js
  participant DB as MongoDB
  participant WV as weaviate.js

  IDX->>BOOT: bootstrap()
  BOOT->>DB: connectDb()
  BOOT->>WV: ensureWeaviateSchema()
  Note over WV: Reuse existing collection if cloud 1-collection limit
  IDX->>IDX: createHttpApp().listen(PORT)
```

---

## 3. Authentication flows

### 3.1 Email OTP — send

```mermaid
sequenceDiagram
  participant C as Client
  participant R as POST /api/auth/otp/send
  participant S as authService
  participant OTP as otpService
  participant MAIL as mail / dev console
  participant DB as MongoDB Otp

  C->>R: { email }
  R->>S: requestEmailOtp(email)
  S->>OTP: sendOtpToEmail
  OTP->>DB: delete old + insert codeHash, expiresAt
  OTP->>MAIL: send code
  R-->>C: { ok: true }
```

### 3.2 Email OTP — verify

```mermaid
sequenceDiagram
  participant C as Client
  participant R as POST /api/auth/otp/verify
  participant S as authService
  participant OTP as otpService
  participant DB as MongoDB User
  participant JWT as tokens.js

  C->>R: { email, code }
  R->>S: verifyEmailOtpAndSignIn
  S->>OTP: verifyOtp
  OTP->>DB: Otp collection
  S->>DB: find/create User authProvider=email
  S->>JWT: signAuthToken
  R-->>C: { token, user } + httpOnly cookie
```

### 3.3 Google OAuth

```mermaid
sequenceDiagram
  participant C as Browser
  participant R1 as GET /api/auth/google
  participant G as Google OAuth
  participant R2 as GET /api/auth/google/callback
  participant S as authService
  participant DB as MongoDB User
  participant FE as Frontend /app

  C->>R1: redirect
  R1->>G: authorization URL
  G->>R2: ?code=
  R2->>S: completeGoogleOAuth(code)
  S->>G: exchange + verify id_token
  S->>DB: upsert User authProvider=google
  R2->>FE: redirect ?token=JWT
```

### 3.4 Session — me / logout

```mermaid
flowchart LR
  A[GET /api/auth/me] --> B[requireAuth]
  B --> C[getUserFromAccessToken]
  C --> D[User.findById]
  D --> E[JSON user DTO]

  F[POST /api/auth/logout] --> G[clearCookie token]
```

---

## 4. Memories (buckets & items)

### 4.1 Create bucket

```mermaid
sequenceDiagram
  participant C as Client
  participant R as POST /api/memories/buckets
  participant M as memoryService
  participant DB as MongoDB Bucket

  C->>R: Bearer JWT { name, description? }
  R->>M: createBucket(userId, body)
  M->>DB: Bucket.create
  R-->>C: { bucket }
```

### 4.2 List buckets & storage summary

```mermaid
flowchart TD
  A[GET /api/memories/buckets] --> B[requireAuth]
  B --> C[Bucket.find userId]
  C --> D[{ buckets }]

  E[GET /api/memories/storage] --> B
  B --> F[sum sizeBytes itemCount]
  F --> G[{ totalBytes totalLabel bucketCount }]
```

### 4.3 Delete bucket

```mermaid
sequenceDiagram
  participant C as Client
  participant M as memoryService
  participant DB as MongoDB
  participant R2 as R2
  participant WV as Weaviate

  C->>M: deleteBucket
  loop each MemoryItem
    M->>R2: deleteFromR2 r2Key
    M->>WV: deleteMemoryVectorsByItemId
  end
  M->>DB: delete items + bucket
```

### 4.4 Create text note

```mermaid
sequenceDiagram
  participant C as Client
  participant R as POST .../items/text
  participant M as memoryService
  participant DB as MongoDB MemoryItem
  participant I as ingestMemoryItem

  C->>R: { title?, textContent }
  R->>M: createTextItem
  M->>DB: kind=text extractedText=textContent
  M->>I: runIngestion
  Note over I: See section 5
  M->>M: recomputeBucketStats
  R-->>C: { item }
```

### 4.5 Upload document file

```mermaid
sequenceDiagram
  participant C as Client
  participant R as POST .../items/upload multipart
  participant M as memoryService
  participant P as mimePolicy + documentTypes
  participant E as textExtraction
  participant R2 as R2
  participant DB as MongoDB
  participant I as ingestMemoryItem

  C->>R: file
  R->>P: assertAllowedMediaMime
  R->>E: extractTextFromFile buffer
  E-->>M: plain text
  M->>R2: uploadToR2 original bytes
  M->>DB: kind=media extractedText r2Key
  M->>I: runIngestion
  M->>M: recomputeBucketStats
  R-->>C: { item, viewUrl? }
```

### 4.6 Edit text note (files not editable)

```mermaid
sequenceDiagram
  participant C as Client
  participant R as PATCH .../items/:itemId
  participant M as memoryService
  participant DB as MongoDB
  participant I as ingestMemoryItem
  participant WV as Weaviate

  C->>R: { title?, textContent }
  R->>M: updateTextItem kind=text only
  M->>DB: update textContent extractedText
  M->>I: re-ingest full pipeline
  Note over WV: delete by itemId then insert new chunks
  R-->>C: { item }
```

### 4.7 Delete memory item

```mermaid
flowchart TD
  A[DELETE .../items/:itemId] --> B[find item]
  B --> C{r2Key?}
  C -->|yes| D[deleteFromR2]
  C -->|no| E[deleteMemoryVectorsByItemId]
  D --> E
  E --> F[MemoryItem.deleteOne]
  F --> G[recomputeBucketStats]
```

---

## 5. Ingestion pipeline (vectors)

```mermaid
flowchart TD
  IN[Input: extractedText + metadata] --> CAN[buildCanonicalDocument]
  CAN --> CH[chunkText size/overlap]
  CH --> EM[embedTexts OpenAI batch]
  EM --> DEL[Weaviate deleteMany itemId]
  DEL --> INS[insert each chunk + vector]
  INS --> MON[Mongo: chunkCount ingestionStatus=ready weaviateChunkIds]
  EM -->|fail| FAL[ingestionStatus=failed ingestionError]
```

```mermaid
sequenceDiagram
  participant M as memoryService
  participant I as ingestMemoryItem
  participant CH as chunking
  participant O as OpenAI embeddings
  participant WV as weaviate adapter
  participant DB as MemoryItem

  M->>I: ingestMemoryItem(item, bodyText)
  I->>CH: chunkText canonical
  I->>O: embedTexts per chunk
  I->>WV: deleteMemoryVectorsByItemId
  I->>WV: replaceMemoryChunks
  I->>DB: save extractedText chunkCount status
```

**Weaviate object (per chunk):**

| Property | Type | Purpose |
|----------|------|---------|
| userId | text | Tenant scope |
| bucketId | text | Bucket scope |
| itemId | text | Parent memory item |
| kind | text | text \| media |
| title | text | Display title |
| content | text | Chunk text embedded |
| chunkIndex | int | Order in item |
| totalChunks | int | Chunk count |
| vector | float[] | OpenAI embedding |

---

## 6. Document extraction routing

```mermaid
flowchart TD
  UP[Upload buffer] --> K[detectDocumentKind]
  K --> PDF[pdf-parse]
  K --> DOC[word-extractor]
  K --> DOCX[mammoth]
  K --> RTF[rtf-to-text]
  K --> ODT[officeparser]
  K --> PPT[officeparser]
  K --> XLS[xlsx sheets to CSV text]
  K --> EPUB[jszip + html-to-text]
  K --> HTML[html-to-text]
  K --> JSON[JSON stringify]
  K --> TXT[UTF-8]
  PDF --> OUT[extractedText]
  DOC --> OUT
  DOCX --> OUT
  RTF --> OUT
  ODT --> OUT
  PPT --> OUT
  XLS --> OUT
  EPUB --> OUT
  HTML --> OUT
  JSON --> OUT
  TXT --> OUT
```

**Blocked:** image/*, video/*, audio/*

---

## 7. Database model design (MongoDB)

### 7.1 Entity relationship

```mermaid
erDiagram
  User ||--o{ Bucket : owns
  User ||--o{ MemoryItem : owns
  Bucket ||--o{ MemoryItem : contains
  User ||--o| Otp : "email OTP transient"

  User {
    ObjectId _id PK
    string email UK sparse
    string googleId UK sparse
    string name
    string picture
    enum authProvider "email|google"
    date lastLoginAt
    date createdAt
    date updatedAt
  }

  Otp {
    ObjectId _id PK
    string email
    string codeHash
    date expiresAt TTL
    number attempts
    date createdAt
    date updatedAt
  }

  Bucket {
    ObjectId _id PK
    ObjectId userId FK
    string name
    string description
    number sizeBytes "aggregated"
    number itemCount "aggregated"
    date createdAt
    date updatedAt
  }

  MemoryItem {
    ObjectId _id PK
    ObjectId userId FK
    ObjectId bucketId FK
    enum kind "text|media"
    string title
    string textContent "text notes UI"
    string extractedText "source for search+vectors"
    string mimeType
    string fileName
    string r2Key "media only"
    number sizeBytes
    number chunkCount
    string[] weaviateChunkIds
    enum ingestionStatus "pending|ready|failed"
    string ingestionError
    date createdAt
    date updatedAt
  }
```

### 7.2 Indexes

| Collection | Index | Notes |
|------------|-------|-------|
| User | email (unique partial) | When email set |
| User | googleId (unique partial) | When googleId set |
| Bucket | userId | List buckets |
| Bucket | userId + name | Uniqueness aid |
| MemoryItem | userId | Scoped queries |
| MemoryItem | bucketId | List items |
| Otp | email | Lookup |
| Otp | expiresAt TTL | Auto-expire |

### 7.3 External stores (not MongoDB)

```mermaid
flowchart LR
  subgraph mongo [MongoDB truth]
    MI[MemoryItem.extractedText]
    META[metadata stats]
  end

  subgraph r2 [R2]
    FILE[original file bytes]
  end

  subgraph wv [Weaviate]
    CH[chunk objects + vectors]
  end

  MI --> CH
  MI -.->|media only| FILE
```

| Store | What lives there |
|-------|------------------|
| **MongoDB** | Users, OTPs, buckets, items, **full extracted text**, ingestion status, aggregates |
| **R2** | Original uploaded file (`users/{userId}/buckets/{bucketId}/{uuid}-file`) |
| **Weaviate** | Chunked text + embedding vectors (search / MCP future) |

---

## 8. HTTP API map

### Auth (`/api/auth`)

| Method | Path | Auth | Handler |
|--------|------|------|---------|
| POST | /otp/send | No | requestEmailOtp |
| POST | /otp/verify | No | verifyEmailOtpAndSignIn |
| GET | /google | No | redirect Google |
| GET | /google/callback | No | completeGoogleOAuth |
| GET | /me | Yes | user DTO |
| POST | /logout | No | clear cookie |

### Memories (`/api/memories`)

| Method | Path | Auth | Handler |
|--------|------|------|---------|
| GET | /storage | Yes | getStorageSummary |
| GET | /buckets | Yes | listBuckets |
| POST | /buckets | Yes | createBucket |
| DELETE | /buckets/:id | Yes | deleteBucket |
| GET | /buckets/:id/items | Yes | listItems |
| POST | /buckets/:id/items/text | Yes | createTextItem → ingest |
| POST | /buckets/:id/items/upload | Yes | createMediaItem → extract → ingest |
| PATCH | /buckets/:id/items/:itemId | Yes | updateTextItem → re-ingest |
| DELETE | /buckets/:id/items/:itemId | Yes | deleteItem |

---

## 9. MCP

HTTP MCP (`mountMcpHttp.js`) shares `registerTools` and `memorySearchService` with the main API process. AI hosts connect at `{PUBLIC_API_URL}/mcp` with a **Bearer access token** from the OAuth consent flow (`Authorization` header on every MCP request).

**Full sign-in, consent, MongoDB collections, and step-by-step diagrams (plain language):** [MCP-OAUTH.md](./MCP-OAUTH.md)

---

## 10. Configuration reference

| Variable | Used by |
|----------|---------|
| MONGODB_URI | MongoDB |
| JWT_SECRET | Auth tokens |
| GOOGLE_* | OAuth |
| SMTP_* | OTP email |
| R2_* | File storage |
| WEAVIATE_URL, WEAVIATE_API_KEY, WEAVIATE_COLLECTION | Vectors |
| OPENAI_API_KEY, OPENAI_EMBEDDING_MODEL | Embeddings |
| INGEST_CHUNK_CHARS, INGEST_CHUNK_OVERLAP, INGEST_MAX_CHUNKS | Chunking |
| PUBLIC_API_URL, MCP_HTTP_ENABLED, MCP_OAUTH_SCOPES | MCP HTTP + OAuth ([MCP-OAUTH.md](./MCP-OAUTH.md)) |

---

## 11. Error & security notes

- All memory routes use `requireAuth` (Bearer JWT or cookie).
- Bucket/item operations enforce `userId` ownership in `memoryService`.
- OTP: bcrypt hash, 5 attempts, TTL on `expiresAt`.
- Ingestion failures set `ingestionStatus=failed`; Mongo item may still exist; Weaviate may be partial until retry on edit.

---

*Update this doc when adding domains or MCP tools; update [MCP-OAUTH.md](./MCP-OAUTH.md) when OAuth or consent behavior changes.*