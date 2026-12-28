# CMS Architecture

## 1. High-Level Design (HLD)

### Overview

The system is designed as a multi-user, multi-website **Content Management System (CMS)** that exposes its functionality through REST APIs.

The CMS operates as a **Backend-as-a-Service (BaaS)** for connected websites. Each account can manage content for its connected websites through the CMS APIs, removing the need to manually modify, commit, or redeploy a website's project repository whenever new content is published.

### Core Architecture

- **Multi-Tenant Accounts:** Isolated user accounts identified by a unique 16-character GUID.
- **Multi-Website Support:** One account can register and manage one or more connected websites.
- **API-Driven Content Lifecycle:** Separate upload (`u*`) and fetch (`f*`) endpoints per content category.
- **Hybrid Redis + Firebase Persistence:**
  - **Redis** handles authentication sessions/refresh tokens, API key lookup caching, response caching, and distributed rate limiting.
  - **Firebase Firestore** stores structured account, website, and content metadata (blogs, products, research papers, video metadata, versions).
  - **Firebase Storage** stores binary assets (images, long/short-form videos, research paper PDFs, and attachments).
- **Decoupled Website Clients:** Connected websites fetch published content directly from CMS `f*` APIs at runtime or build time.

```text
+-------------------+        HTTPS / REST        +----------------------------------+
|  CMS Dashboard /  | -------------------------> |         ExpressJS API            |
|  Admin Clients    |   JWT + Account GUID       |                                  |
+-------------------+                            |  - Auth & GUID Middleware        |
                                                 |  - Rate Limiter & Validators     |
+-------------------+        HTTPS / REST        |  - Upload Controllers (u*)       |
| Connected Website | -------------------------> |  - Fetch Controllers  (f*)       |
| Backends / Apps   |   API Key + Website ID     +---------+--------------+---------+
+-------------------+                                      |              |
                                                           v              v
                                                 +---------------+  +------------------+
                                                 |     Redis     |  |     Firebase     |
                                                 | - Auth/Tokens |  | - Firestore DB   |
                                                 | - Cache (f*)  |  | - Cloud Storage  |
                                                 | - Rate Limits |  +------------------+
                                                 +---------------+
```

---

## 2. User Workflow

1. **Account Creation:** A user registers an account on the CMS (`POST /api/v1/auth/register`).
2. **GUID Generation:** The CMS generates a unique 16-character `accountGuid` for the account and persists it.
3. **Credential & Website Setup:** The user saves their `accountGuid`, registers one or more websites under their account (`POST /api/v1/websites`), and receives scoped Website API Keys.
4. **Website Integration:** The user connects their website's backend/client to the CMS using the `accountGuid`, `websiteId`, and API key.
5. **Content Creation & Upload:** The user uploads media/documents or publishes structured content using the `POST` upload endpoints (`uBLOG`, `uPRODS`, `uRPAPR`, `uLVID`, `uSVID`).
6. **Cache Invalidation & Availability:** Uploaded metadata is written to Firestore, media files are saved to Firebase Storage, and the Redis fetch-cache version for that website/category is incremented.
7. **Live Website Fetching:** The connected website calls the `GET` fetch endpoints (`fBLOG`, `fPRODS`, `fRPAPR`, `fLVID`, `fSVID`) to serve live updates without touching the website's own repository.

---

## 3. Database and Storage Architecture

The CMS uses a custom **Redis + Firebase** architecture with clear separation of concerns:

### Redis

Responsibilities:
- **Login & Session Data:** Active user sessions, refresh tokens, revoked JWT blocklists, and short-lived API key resolution caches.
- **Response Caching:** Cached responses for high-read `f*` fetch endpoints, keyed by account, website, category, cache-version epoch, and query hash.
- **Rate Limiting:** Atomic counters for per-IP, per-account, and per-API-key throttling.

### Firebase (Firestore + Cloud Storage)

Responsibilities:
- **Firebase Storage (Media & Documents):** Images, long-form videos (`uLVID`), short-form videos (`uSVID`), research paper PDFs (`uRPAPR`), thumbnails, and attachments.
- **Firebase Firestore (Structured Metadata):** Account records, website registrations, content documents (blog bodies, product attributes, paper abstracts/authors, video metadata), and content version history.

---

## 4. Account Identification

Each account receives a randomly generated 16-character alphanumeric string, referred to as its **`accountGuid`**.

- **Format:** 16 characters from `[A-Za-z0-9]` (`^[A-Za-z0-9]{16}$`).
- **Purpose:** Serves as the canonical tenant identifier across CMS APIs, Firestore collections, Firebase Storage paths, and Redis namespaces.
- **Security Note:** The `accountGuid` is an **identifier**, not a secret. Write operations require a valid JWT or scoped Write API key; read operations require a Website API key (or configured public fetch key).

---

## 5. Backend Architecture

**Backend Framework:** ExpressJS (Node.js)

The backend follows a layered architecture:
1. **Routes (`src/routes/`):** Maps versioned URL paths (`/api/v1/...`) to middleware chains and controllers.
2. **Middleware (`src/middleware/`):** Handles request correlation IDs, authentication (JWT + API key), GUID validation, rate limiting, multipart file parsing, schema validation, and centralized error handling.
3. **Controllers (`src/controllers/`):** Extracts validated request parameters/files and delegates to services.
4. **Services (`src/services/`):** Encapsulates business logic, Redis caching/invalidation, Firestore persistence, and Firebase Storage uploads.
5. **Repositories / Clients (`src/config/`):** Initializes and exposes Express app config, Redis client, and Firebase Admin SDK (`firestore`, `storage`).

---

## 6. API Architecture

The API naming convention distinguishes between upload and fetch operations:
- `u` = **Upload / Create** (`POST`)
- `f` = **Fetch / Read** (`GET`)

Base prefix: `/api/v1`

### Upload APIs — `POST`

| Endpoint identifier | Route path | Content category |
|---|---|---|
| `uBLOG` | `POST /api/v1/content/uBLOG` | Blogs |
| `uPRODS` | `POST /api/v1/content/uPRODS` | Products being sold |
| `uRPAPR` | `POST /api/v1/content/uRPAPR` | Research papers (separate document pipeline) |
| `uLVID` | `POST /api/v1/content/uLVID` | Long-form videos |
| `uSVID` | `POST /api/v1/content/uSVID` | Short-form videos |

### Fetch APIs — `GET`

| Endpoint identifier | Route path | Content category |
|---|---|---|
| `fBLOG` | `GET /api/v1/content/fBLOG` (and `/:id`) | Blogs |
| `fPRODS` | `GET /api/v1/content/fPRODS` (and `/:id`) | Products being sold |
| `fRPAPR` | `GET /api/v1/content/fRPAPR` (and `/:id`) | Research papers |
| `fLVID` | `GET /api/v1/content/fLVID` (and `/:id`) | Long-form videos |
| `fSVID` | `GET /api/v1/content/fSVID` (and `/:id`) | Short-form videos |

---

## 7. Architecture Decisions & Answers

### 7.1 Exact API Route Paths and Request/Response Schemas

All routes are mounted under `/api/v1`:

- **Auth Routes:**
  - `POST /api/v1/auth/register` — `{ email, password, displayName }` -> `201 { accountGuid, user, accessToken, refreshToken }`
  - `POST /api/v1/auth/login` — `{ email, password }` -> `200 { accountGuid, accessToken, refreshToken }`
  - `POST /api/v1/auth/refresh` — `{ refreshToken }` -> `200 { accessToken, refreshToken }`
  - `POST /api/v1/auth/logout` — `{ refreshToken }` -> `200 { loggedOut: true }`
- **Website Management Routes:**
  - `POST /api/v1/websites` — `{ name, domains, allowedOrigins }` -> `201 { website, apiKeys: { readKey, writeKey } }`
  - `GET /api/v1/websites` -> `200 { websites: [...] }`
  - `DELETE /api/v1/websites/:websiteId` -> `200 { deleted: true }`
- **Content Upload (`u*`), Fetch (`f*`), Update & Delete Routes:**
  - `POST /api/v1/content/uBLOG` — JSON or `multipart/form-data` (`title`, `slug`, `body`, `tags[]`, `status`, optional `coverImage`)
  - `POST /api/v1/content/uPRODS` — JSON or `multipart/form-data` (`name`, `sku`, `price`, `currency`, `stock`, `description`, `images[]`)
  - `POST /api/v1/content/uRPAPR` — `multipart/form-data` (`title`, `abstract`, `authors[]`, `publishedYear`, `doi?`, `keywords[]`, `paperFile` PDF)
  - `POST /api/v1/content/uLVID` — `multipart/form-data` or pre-uploaded storage reference (`title`, `description`, `durationSec`, `chapters[]`, `videoFile`, optional `thumbnail`)
  - `POST /api/v1/content/uSVID` — `multipart/form-data` (`title`, `caption`, `durationSec <= 180`, `aspectRatio`, `videoFile`, optional `thumbnail`)
  - `GET /api/v1/content/fBLOG|fPRODS|fRPAPR|fLVID|fSVID` — Query params: `?websiteId=...&page=1&limit=20&tag=...&status=published`
  - `GET /api/v1/content/fBLOG|fPRODS|fRPAPR|fLVID|fSVID/:id` — Fetch single item by `id`
  - `PATCH /api/v1/content/:category/:id` — Partial update of metadata/status (where `:category` is `BLOG|PRODS|RPAPR|LVID|SVID`)
  - `DELETE /api/v1/content/:category/:id` — Soft delete by default (`?hard=true` for permanent purge)

**Standard Response Envelope:**

```json
{
  "success": true,
  "data": {},
  "meta": {
    "requestId": "req_...",
    "cached": false,
    "pagination": { "page": 1, "limit": 20, "total": 42 }
  }
}
```

**Standard Error Envelope:**

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid account GUID format",
    "details": []
  }
}
```

---

### 7.2 Authentication and Authorization Mechanisms

Two complementary authentication mechanisms separate **account management** from **connected website consumption**:

1. **Account Dashboard Auth (JWT + Redis Sessions):**
   - Passwords are hashed using `argon2id` (or `bcrypt` with cost >= 12).
   - Login issues a short-lived signed JWT **Access Token** (15 min TTL) containing `{ sub, accountGuid, role }` and an opaque **Refresh Token** (7–30 days TTL) stored in Redis.
   - Logout or password reset revokes the refresh token in Redis immediately.
2. **Website BaaS Auth (Scoped API Keys + Account GUID):**
   - Each registered website has a **Read/Fetch Key** (`cms_read_<token>`, scoped only to `f*` `GET` routes) and an optional **Write Key** (`cms_write_<token>`, scoped to `u*`, `PATCH`, `DELETE`).
   - Only SHA-256 hashes of API keys are persisted in Firestore and cached in Redis.
   - Requests pass `x-account-guid` + `x-api-key` (or `Authorization: Bearer <token>`).

---

### 7.3 How Multiple Websites Are Associated with an Account

- **Data Model (`1 : N` Relationship):**
  - An **Account** (`accountGuid`) owns zero or more **Websites** (`websiteId`).
  - Each website document stores: `websiteId`, `accountGuid`, `name`, `domains[]`, `allowedOrigins[]`, `readKeyHash`, `writeKeyHash`, `status`, `createdAt`.
- **Content Scoping:**
  - Every content item stores both `accountGuid` and `websiteId`.
  - When a website calls `f*` using its `readKey`, the CMS automatically binds the request to that key's `(accountGuid, websiteId)` pair so websites only retrieve their own content.
  - Optional cross-website sharing within the same account can be enabled via `sharedWithWebsiteIds[]` on a content item.

---

### 7.4 Whether One Account Can Manage Multiple Websites

**Yes.** One account (`accountGuid`) can register, configure, and manage multiple independent websites.

- An account owner authenticated via JWT can pass `?websiteId=<id>` or `x-website-id: <id>` on `u*` and `f*` routes to target any website belonging to their `accountGuid`.
- Each website maintains independent API keys, CORS origin allowlists, and Redis cache partitions.

---

### 7.5 Content Ownership and Access-Control Rules

- **Tenant Isolation:** Every database query and storage path is prefixed/filtered by `accountGuid` and `websiteId`. Cross-account reads or writes are rejected with `403 Forbidden`.
- **Role & Scope Matrix:**
  - `JWT (owner/editor)` -> Full `u*`, `f*` (including `draft`/`archived`), `PATCH`, `DELETE`, and website management for their `accountGuid`.
  - `Write API Key` -> `u*`, `PATCH`, `DELETE`, and `f*` scoped strictly to its bound `websiteId`.
  - `Read API Key` -> `f*` (`GET`) **only**, restricted to `status === "published"` items for its bound `websiteId`.
- **Origin Enforcement:** Browser-based fetch requests are validated against the website's `allowedOrigins[]` via dynamic CORS middleware.

---

### 7.6 Redis Key Structure and Cache Invalidation Strategy

All Redis keys follow a strict colon-delimited namespace:

| Purpose | Key Pattern | TTL |
|---|---|---|
| Refresh token | `auth:refresh:<tokenHash>` | 14 days |
| Revoked access JTI | `auth:revoked:<jti>` | Remaining JWT TTL |
| Account GUID lookup | `guid:account:<accountGuid>` | 1 hour |
| API key metadata | `auth:apikey:<keyHash>` | 1 hour |
| Category cache epoch | `cache:ver:<accountGuid>:<websiteId>:<category>` | No expiry (integer counter) |
| Fetch list/item cache | `cache:f:<accountGuid>:<websiteId>:<category>:v<ver>:<queryHash>` | 10 minutes |
| Rate limiter bucket | `rl:<scope>:<identifier>` | Window duration (60s) |

**Cache Invalidation Strategy (O(1) Versioned Keys):**
- Every `f*` read first checks `cache:ver:<accountGuid>:<websiteId>:<category>` (defaulting to `1`) and reads/writes under `...:v<ver>:<queryHash>`.
- Whenever `u*` (`POST`), `PATCH`, or `DELETE` mutates content in that `(accountGuid, websiteId, category)`, the service executes `INCR cache:ver:<accountGuid>:<websiteId>:<category>`.
- All stale paginated/filtered caches immediately become unreachable in O(1) without expensive `KEYS` or `SCAN` operations, and naturally expire via TTL.

---

### 7.7 Firebase Storage Organization and Media Metadata Handling

- **Storage Bucket Path Hierarchy:**
  ```text
  accounts/<accountGuid>/websites/<websiteId>/<category>/<contentId>/<filename>
  ```
  Examples:
  - `accounts/K9mP2xQ7vL4nR8wZ/websites/web_abc123/uBLOG/cnt_001/cover.webp`
  - `accounts/K9mP2xQ7vL4nR8wZ/websites/web_abc123/uRPAPR/cnt_002/paper.pdf`
  - `accounts/K9mP2xQ7vL4nR8wZ/websites/web_abc123/uLVID/cnt_003/video.mp4`
- **Metadata Handling (Firestore):**
  - Binary files live in Firebase Storage; structured file metadata is saved on the Firestore content document inside a `media` array:
    `{ mediaId, storagePath, url, mimeType, sizeBytes, checksumSha256, dimensions?, durationSec? }`.
  - **Research Papers (`uRPAPR`)** are handled by a dedicated pipeline/service enforcing PDF/document MIME validation, bibliographic fields (`authors`, `abstract`, `doi`, `publishedYear`, `keywords`), and higher upload size allowances than blog images.

---

### 7.8 GUID Generation, Collision Handling, and Validation

- **Generation:** Cryptographically secure 16-character random string using Node's `crypto.randomInt` over the 62-character alphabet `[A-Za-z0-9]` (`62^16 ≈ 4.77 × 10^28` possible values).
- **Collision Handling:** Account creation executes an atomic Firestore `create()` (fail-if-exists) keyed by `accountGuid`. On the statistically near-zero chance of collision (`ALREADY_EXISTS`), the generator retries up to `5` times before returning an error.
- **Validation:** Request middleware validates `^[A-Za-z0-9]{16}$` on `x-account-guid` / route params before hitting Redis or Firestore, returning `400 Bad Request` for malformed values.

---

### 7.9 Content Update, Deletion, and Versioning Mechanisms

- **Updates (`PATCH /api/v1/content/:category/:id`):**
  - Validates partial payload against the category schema.
  - Runs a Firestore transaction that copies the current state into `content/<id>/versions/<version>`, increments `version`, updates `updatedAt`, and writes the new fields.
  - Increments the Redis cache version for that category.
- **Deletion (`DELETE /api/v1/content/:category/:id`):**
  - **Soft Delete (Default):** Marks `status: "deleted"` and sets `deletedAt`; excluded from all `f*` fetch queries and recoverable until purged.
  - **Hard Delete (`?hard=true`):** Deletes associated objects from Firebase Storage and removes the Firestore document and version subcollection.
- **Versioning (`GET /api/v1/content/:category/:id/versions`):**
  - Allows authenticated account owners to inspect or restore prior revisions of blogs, products, or research papers.

---

### 7.10 API Rate Limiting and Request Validation

- **Redis-Backed Rate Limiting:**
  - Auth routes (`/auth/*`): `15 requests / min` per IP (brute-force protection).
  - Upload/mutation routes (`u*`, `PATCH`, `DELETE`): `60 requests / min` per `accountGuid` + IP.
  - Fetch routes (`f*`): `600 requests / min` per Website API Key / IP.
  - Standard `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `Retry-After` headers returned on responses.
- **Request & File Validation:**
  - Schema validation middleware validates headers, query params, and request bodies per content category (`BLOG`, `PRODS`, `RPAPR`, `LVID`, `SVID`).
  - Upload middleware enforces category-specific MIME allowlists and file size limits (e.g., images <= 10 MB, research paper PDFs <= 50 MB, short videos <= 100 MB, long videos <= 2 GB or signed-URL upload).

---

## 8. Repository Directory Structure

```text
CMS/
├── .env.example                 # Environment variable template (Express, Redis, Firebase, JWT)
├── .gitignore                   # Git ignore rules (node_modules, .env, logs, uploads)
├── ARCHITECTURE.md              # System architecture, design Q&A, and repo layout
├── README.md                    # Setup, scripts, and API quick-start guide
├── package.json                 # Project dependencies and npm scripts
└── src/
    ├── server.js                # HTTP server entrypoint and graceful shutdown
    ├── app.js                   # Express application setup, global middleware, and route mounting
    ├── config/
    │   ├── env.js               # Validated environment configuration loader
    │   ├── redis.js             # Redis client initialization and health check
    │   └── firebase.js          # Firebase Admin SDK (Firestore + Storage) initialization
    ├── constants/
    │   └── contentCategories.js # Definitions for uBLOG/fBLOG, uPRODS/fPRODS, uRPAPR/fRPAPR, uLVID/fLVID, uSVID/fSVID
    ├── middleware/
    │   ├── auth.js              # JWT and Website API key authentication + scope checks
    │   ├── validateGuid.js      # 16-char Account GUID format validation
    │   ├── rateLimiter.js       # Redis-backed sliding/fixed window rate limiter
    │   ├── upload.js            # Multipart upload parsing and category file validation
    │   ├── validateRequest.js   # Schema validation middleware for params, query, and body
    │   └── errorHandler.js      # Standardized error & 404 handlers
    ├── routes/
    │   ├── index.js             # /api/v1 router aggregator and /health endpoint
    │   ├── auth.routes.js       # /auth/register, /login, /refresh, /logout
    │   ├── website.routes.js    # /websites CRUD and API key management
    │   └── content.routes.js    # u* (POST), f* (GET), PATCH, DELETE, and versions routes
    ├── controllers/
    │   ├── auth.controller.js   # Account registration, login, token refresh, logout
    │   ├── website.controller.js# Multi-website creation, listing, and deletion
    │   └── content.controller.js# Unified handlers for uBLOG..uSVID, fBLOG..fSVID, update, delete
    ├── services/
    │   ├── auth.service.js      # Password hashing, JWT/refresh token lifecycle, 16-char GUID creation
    │   ├── website.service.js   # Website registration, API key hashing, and tenant ownership
    │   ├── content.service.js   # Content CRUD, versioning, soft/hard delete, cache-aware reads
    │   ├── paper.service.js     # Dedicated research paper (uRPAPR/fRPAPR) processing & metadata
    │   ├── cache.service.js     # Redis key builders, versioned fetch caching, O(1) invalidation
    │   └── storage.service.js   # Firebase Storage pathing, upload, and cleanup
    ├── validators/
    │   ├── auth.validator.js    # Auth request payload schemas
    │   ├── website.validator.js # Website request payload schemas
    │   └── content.validator.js # Category-specific schemas (BLOG, PRODS, RPAPR, LVID, SVID)
    └── utils/
        ├── apiResponse.js       # Consistent success/error JSON response envelopes
        ├── appError.js          # Typed HTTP error classes
        ├── guid.js              # Cryptographic 16-char GUID generator & validator
        └── logger.js            # Structured application logger
```
