# SnapShare

**Secure, temporary file and code snippet sharing — built for real-world reliability.**

[![CI](https://github.com/umangjain2805/SnapShare/actions/workflows/ci.yml/badge.svg)](https://github.com/umangjain2805/SnapShare/actions/workflows/ci.yml)

> **Status:** Feature-complete portfolio project, tested locally (lint, typecheck, 48 unit/integration tests, browser end-to-end, k6 benchmarks). File shares stay quarantined until a malware scanner is integrated (the gate is built; the scanner is a planned pluggable step), so snippets can be shared immediately. Not deployed to AWS/hosting. See [progress](docs/progress.md).

![SnapShare workspace](docs/screenshots/ui-workspace-desktop.png)

### Highlights

- **One-time claim under concurrency:** atomic MongoDB update inside a transaction, so two recipients can never claim the same link.
- **Resumable multipart uploads** straight to private S3, with incremental SHA-256 hashing in the browser.
- **Secure by default:** Argon2id, HTTP-only cookie sessions, rate limits, and downloads streamed through the API (no reusable S3 URL).
- **Reliable background work:** outbox pattern + Redis/BullMQ workers for notifications and storage cleanup, with reconciliation for lost jobs.
- **Tested:** Vitest + Supertest integration tests, Playwright end-to-end, k6 benchmarks, GitHub Actions CI.

**Quick start:** `pnpm install --frozen-lockfile && cp .env.example .env && pnpm services:up && pnpm storage:setup && pnpm dev`, then open http://localhost:5173 (details in [Local development](#local-development)).

SnapShare is a full-stack platform for uploading files or sharing code snippets through secure links with **expiration policies, password protection, download limits, resumable uploads, notifications, and automatic cloud cleanup**.

The flagship policy is **24-hour expiry + one-time claim + required password + uploader notification**.

## Contents

- [Why SnapShare?](#why-snapshare)
- [Core features](#core-features)
- [Technology stack](#technology-stack)
- [System architecture](#system-architecture)
- [Repository structure](#repository-structure)
- [Data model](#data-model)
- [End-to-end workflows](#end-to-end-workflows)
- [API design](#api-design)
- [Security and concurrency](#security-and-concurrency)
- [Workers and cleanup](#workers-and-cleanup)
- [Local development](#local-development)
- [Testing](#testing)
- [Roadmap](#roadmap)
- [Engineering decisions](#engineering-decisions)
- [Demo and documentation](#demo-and-documentation)

## Why SnapShare?

Permanent cloud folders aren't ideal when someone only needs a document or snippet briefly. SnapShare focuses on **temporary access with explicit controls**: *who can open it, how long it remains available, and how many times it may be claimed.*

This project is designed to demonstrate full-stack engineering beyond basic CRUD: cloud upload protocols, authorization, MongoDB atomic operations, background job reliability, failure recovery, and operational observability.

## Implemented foundation

- [x] pnpm workspaces, strict TypeScript and shared Zod contracts/config.
- [x] React/Vite, Tailwind, shadcn-style Button, React Router and TanStack Query.
- [x] Sign In, Sign Up and protected Dashboard with mobile layouts.
- [x] Express, environment validation, Helmet, CORS, origin checks, safe errors and structured logs.
- [x] Argon2id passwords, opaque cookie sessions and hashed session tokens in MongoDB.
- [x] Registration/login/logout, current-account endpoint and authentication rate limits.
- [x] MongoDB replica-set and Redis Compose configuration; separate worker scaffold.
- [x] Unit/integration tests, browser smoke checks and baseline CI configuration.
- [ ] Verify Compose services and Redis worker startup with Docker installed.

## Core features

### Sharing experience

- [x] Upload supported files (documents, images, archives, etc.) to **private S3 storage**.
- [x] Create syntax-highlighted code snippets with a copy-friendly viewer.
- [x] Generate high-entropy, unguessable share URLs.
- [x] Enforce the default **24-hour** expiry.
- [ ] Choose alternate expiration presets (1 hour or 7 days).
- [x] Protect links with a required password (Argon2id hashing).
- [x] Support a **single-use claim**, with one committed claim per share.
- [ ] Configure alternate download limits.
- [x] View, revoke, and track shares from a user dashboard.
- [x] Show owner-only link status and claim count.
- [x] Deliver idempotent in-app claim notifications; optional email webhook adapter (disabled by default).

### Advanced engineering

- [x] Upload large files directly to S3 with **multipart uploads** and retry/resume support.
- [x] Atomically claim one-time links even under concurrent requests.
- [x] Stream protected downloads through the API without exposing reusable object URLs.
- [x] Create transfer tickets and outbox events in the same MongoDB transaction as a successful claim.
- [x] Run Redis/BullMQ workers for notifications and cloud-object cleanup.
- [x] Recover from failed cleanup, lost jobs, and abandoned uploads via reconciliation.
- [x] Enforce API rate limits, atomic quotas, validation and minimal claim/outbox records.
- [x] Emit structured request timing and reconciliation metrics; define operational alert thresholds.
- [ ] Verify target alert delivery and shared rate limits before horizontal scaling.
- [x] Test authorization, concurrency, failure recovery, and end-to-end sharing.

## Technology stack

| Layer | Technology | Role |
|---|---|---|
| Frontend | React, Vite, TypeScript, Tailwind CSS, shadcn/ui | User interface |
| Client data | TanStack Query | Remote state and mutations |
| Backend | Node.js, Express, TypeScript | REST API and business logic |
| Validation | Zod | Shared request/response contracts |
| Database | MongoDB Atlas, Mongoose | Metadata, sessions, claims, outbox |
| Object storage | AWS S3 | Private file bytes, multipart uploads |
| Queues | Redis, BullMQ | Background jobs and retries |
| Authentication | Secure HTTP-only cookie sessions | Account authentication |
| Password hashing | Argon2id | Share/account password verification |
| Tests | Vitest, Supertest, Playwright, k6 | Unit, integration, E2E, load |
| DevOps | Docker, GitHub Actions | Local infrastructure and CI/CD |

Start with a **modular monolith** for the API and a **separately deployed worker**; do not introduce microservices without demonstrated need.

## System architecture

```mermaid
flowchart TD
  B[React + TypeScript Client] -->|HTTPS REST| A[Express API]
  B -->|Signed multipart PUT| S3[(Private AWS S3)]
  A --> AUTH[Auth, validation, share policy]
  AUTH --> DB[(MongoDB)]
  A -->|Initiate/complete multipart uploads| S3
  A -->|Authorized download stream| S3
  DB -->|Pending outbox events| D[Outbox Dispatcher]
  D --> Q[(Redis / BullMQ)]
  Q --> W[Background Workers]
  W -->|Object cleanup| S3
  W -->|Notification status, cleanup state| DB
  W --> N[Email / In-app notifications]
```

**Key distinction:** Upload bytes flow **browser → S3** using scoped, short-lived signed URLs. Protected single-use download bytes flow **S3 → Express → recipient** after an atomic claim and ticket redemption.

## Repository structure

This is the **target** monorepo layout, not a statement that every file currently exists:

```text
snapshare/
├── apps/
│   ├── web/
│   │   └── src/
│   │       ├── app/                 # Routes and providers
│   │       ├── pages/               # Upload, share access, dashboard
│   │       ├── features/            # auth, uploads, shares, analytics
│   │       ├── components/
│   │       ├── hooks/
│   │       └── lib/
│   ├── api/
│   │   └── src/
│   │       ├── app.ts
│   │       ├── server.ts
│   │       ├── config/
│   │       ├── middleware/          # auth, rate limiting, errors
│   │       ├── modules/
│   │       │   ├── auth/
│   │       │   ├── uploads/
│   │       │   ├── shares/
│   │       │   ├── transfers/
│   │       │   ├── snippets/
│   │       │   ├── notifications/
│   │       │   └── analytics/
│   │       └── infrastructure/      # database, S3, queues, logging
│   └── worker/
│       └── src/
│           ├── index.ts
│           ├── cleanup.worker.ts
│           ├── notification.worker.ts
│           ├── outbox.dispatcher.ts
│           └── reconciliation.worker.ts
├── packages/
│   ├── contracts/                   # Shared Zod schemas and DTOs
│   ├── config/
│   └── utilities/
├── tests/
│   ├── integration/
│   ├── concurrency/
│   └── e2e/
├── infra/docker/
├── docs/
├── .github/workflows/
├── docker-compose.yml
├── pnpm-workspace.yaml
└── README.md
```

Within each backend feature module, use **routes → controller → service → repository → model**, with policy checks separated from HTTP concerns.

## Data model

| Collection | Selected fields | Purpose |
|---|---|---|
| `users` | `email`, `passwordHash`, `name` | Accounts |
| `sessions` | `userId`, `tokenHash`, `expiresAt` | Authenticated sessions |
| `upload_sessions` | `ownerId`, `uploadId`, `objectKey`, `parts`, `status` | Multipart upload recovery |
| `shares` | `ownerId`, `tokenHash`, `objectKey` or `snippetId`, `passwordHash`, `expiresAt`, `status`, `downloadCount`, `cleanupStatus` | Share policy and lifecycle |
| `transfer_tickets` | `ticketHash`, `shareId`, `status`, `expiresAt` | One-time transfer authorization |
| `snippets` | `shareId`, `language`, `content`, `version` | Text/code sharing |
| `outbox_events` | `type`, `shareId`, `payload`, `processedAt` | Durable asynchronous actions |
| `notifications` | `userId`, `sourceEventId`, `readAt` | Owner alerts |
| `download_events` | `shareId`, `type`, `createdAt` | Minimal auditing/analytics |

Suggested indexes:

```javascript
db.shares.createIndex({ tokenHash: 1 }, { unique: true });
db.shares.createIndex({ status: 1, expiresAt: 1 });
db.shares.createIndex({ ownerId: 1, createdAt: -1 });
db.transfer_tickets.createIndex({ ticketHash: 1 }, { unique: true });
db.notifications.createIndex({ sourceEventId: 1 }, { unique: true });
```

**Do not TTL-delete `shares` at `expiresAt`:** object storage cleanup may still be pending. Reject access immediately based on `expiresAt`; only assign a separate `purgeAfter` TTL timestamp after confirmed cleanup and the intended retention period.

## End-to-end workflows

### A. Resumable upload

1. Authenticated client calls `POST /api/uploads/initiate` with file metadata.
2. API validates quotas, size, type, and ownership and initiates an S3 multipart upload.
3. Client requests signed URLs for individual parts, then uploads parts **directly to S3**.
4. Server lists storage-confirmed parts and ETags; the browser skips completed parts and can resume after reselecting the original file.
5. Client calls `POST /api/uploads/:id/complete`; API verifies session ownership, parts, and resulting object.
6. A verified upload enters quarantine pending malware scanning. A trusted clean scan is required before file share creation. Owners can abort unfinished uploads; automatic reconciliation remains Phase 4 work.

### B. Secure share creation

1. Authenticated owner selects a verified upload or snippet.
2. API validates the selected share policy and hashes the share password with Argon2id.
3. API generates a cryptographically random token and stores **only its hash**.
4. API stores `expiresAt = createdAt + 24 hours`, `maxDownloads = 1`, `downloadCount = 0`, and `notificationsEnabled = true`.
5. Owner receives a URL such as `https://<your-domain>/s/<random-token>`.

### C. One-time claim and download

```mermaid
sequenceDiagram
  participant R as Recipient
  participant API as Express API
  participant DB as MongoDB
  participant S3 as Private S3
  participant W as Worker
  R->>API: POST /shares/:token/claim + password
  API->>DB: Lookup non-expired active share
  API->>API: Verify Argon2id hash, check rate limit
  API->>DB: Transaction: atomic claim + transfer ticket + outbox event
  alt first valid claim
    DB-->>API: committed
    API-->>R: short-lived opaque transfer ticket
    R->>API: GET /transfers/:ticket
    API->>DB: Atomically redeem unused ticket
    API->>S3: GetObject
    S3-->>API: private object stream
    API-->>R: streamed file bytes
    W->>DB: Consume outbox event and record notification
  else already claimed or expired
    DB-->>API: no eligible share / conflict
    API-->>R: 410 Gone (or normalized unavailable response)
  end
```

**Semantics:** A one-time link permits **at most one committed claim**, not guaranteed exactly-once successful delivery. If a transfer fails after the claim, the link remains consumed. A returned S3 presigned GET URL is **not** used because it can be reused while valid.

### D. Automatic cleanup

1. Share becomes unavailable when expired, revoked, or claimed.
2. Cleanup is queued after there is no active transfer or the transfer's maximum window has elapsed.
3. Worker deletes the S3 object, recording completion or retryable failure.
4. Reconciliation scans for overdue/dead-lettered cleanup and abandoned upload sessions.
5. Metadata receives `purgeAfter` only after required cleanup and retention obligations are satisfied.

## API design

**Implemented through Phase 3:** auth, uploads/snippets, share creation/management, atomic claims and transfers. Notification routes are implemented in Phase 4; owner analytics is implemented in Phase 5. See [Phase 3 API](docs/phase-3.md#api) for exact inputs and response semantics.

| Method | Route | Behavior |
|---|---|---|
| `POST` | `/api/auth/register` | Register |
| `POST` | `/api/auth/login` | Start authenticated session |
| `POST` | `/api/auth/logout` | End session |
| `POST` | `/api/uploads/initiate` | Begin multipart upload |
| `POST` | `/api/uploads/:id/parts` | Request signed part URLs |
| `GET` | `/api/uploads/:id` | Inspect upload progress |
| `POST` | `/api/uploads/:id/complete` | Complete and verify upload |
| `DELETE` | `/api/uploads/:id` | Abort multipart upload |
| `POST` | `/api/shares` | Create share from verified upload/snippet |
| `GET` | `/api/shares/:token` | Safe public metadata only |
| `POST` | `/api/shares/:token/claim` | Verify password and atomically claim |
| `GET` | `/api/transfers/:ticket` | Redeem ticket and stream private bytes |
| `GET` | `/api/me/shares` | Owner's share history |
| `DELETE` | `/api/me/shares/:id` | Revoke an owned share |
| `GET` | `/api/me/notifications` | Owner's in-app notifications |
| `GET` | `/api/me/analytics` | Aggregated share activity |

Example share creation payload:

```json
{
  "sourceType": "snippet",
  "sourceId": "24-character-owned-snippet-id",
  "password": "choose-a-strong-password"
}
```

The server fixes expiry at 24 hours, the claim limit at one and notificationsEnabled at true. In-app notification delivery uses the worker; email is optional and disabled by default.

The server must resolve `sourceId` to a verified clean upload or snippet owned by the authenticated user. Never trust an arbitrary client-supplied S3 object key.

## Security and concurrency

### Share claim invariant

The claim must atomically transition **`active → claimed`** only when:

```text
status == active
AND expiresAt > now
AND downloadCount < maxDownloads
AND password was verified
```

Implement a conditional MongoDB `findOneAndUpdate` inside a transaction that also writes the **transfer ticket** and **outbox event**. In concurrent races, only one transaction may commit the successful claim. Handle write conflicts and bounded retries carefully. Use a MongoDB **replica set** for multi-document transactions.

### Transfer tickets

- Generate high-entropy opaque tickets; store their hashes.
- Create ticket **in the same transaction** as the claim.
- Use short ticket start deadlines and atomic `issued → redeemed` transition.
- Reject replays; stream private objects only from the authorized backend route.
- Do not support unrestricted HTTP range replay in the initial one-time implementation.
- Optionally support client-provided idempotency keys so a lost claim response does not consume the link without a recoverable ticket.

### Security checklist

- HTTP-only, `Secure`, appropriately `SameSite` cookies; CSRF defenses where needed.
- Strong share token entropy; never log raw tokens or passwords.
- Argon2id for share passwords and account passwords.
- Rate limiting on login, share password attempts, upload creation, and claims.
- Validate size, MIME/content type, allowed extensions, and user quotas.
- S3 bucket private by default; least-privilege IAM access and scoped presigned upload URLs.
- Quarantine/scan risky uploads before making them downloadable.
- Render snippets as inert text, never executable HTML.
- Restrict CORS origins, sanitize file download headers, and handle all errors safely.
- Collect minimal access analytics; avoid logging sensitive URLs.

## Workers and cleanup

**Outbox dispatcher:** Polls unpublished MongoDB events, enqueues BullMQ jobs with stable event IDs, and marks dispatch progress. Dispatch may repeat, so consumers must be idempotent.

**Notification worker:** Creates one in-app notification per unique event and optionally sends an email. Notification text says **"share claimed"**, not "recipient finished downloading," unless completion is separately verified.

**Cleanup worker:** Deletes expired, revoked, or consumed file objects only after authorized transfers finish/time out. Uses retries with backoff and explicit cleanup states.

**Reconciliation worker:** Periodically identifies missing cleanup jobs, failed object deletions, orphaned objects, and incomplete multipart uploads.

## Local development

> Auth, uploads/snippets and secure shares are runnable. Follow [storage setup](docs/phase-2.md) and [share usage](docs/phase-3.md). Snippet shares work immediately; file shares require a trusted clean scan result. Docker service runtime remains unverified locally.

### Prerequisites

- Node.js 22.12+, pnpm 12.11.2, Docker + Docker Compose
- A MongoDB replica set (local or Atlas) and Redis
- Local S3 emulator included in Compose, or a separately provisioned private AWS S3 bucket.

### Current commands

```bash
pnpm install --frozen-lockfile
cp .env.example .env
pnpm services:up
pnpm storage:setup
pnpm dev
```

Open `http://localhost:5173`; the frontend proxies `/api` to port 4000. On PowerShell use `Copy-Item .env.example .env`. The root `.env` is read only by backend processes. `APP_URL` must match the browser's exact origin without a trailing slash.

Available routes: `GET /api/health`, `GET /api/ready`, `GET /api/auth/me`, and `POST /api/auth/register`, `/api/auth/login`, `/api/auth/logout`. Mutations require the allowed Origin and JSON content type. Upload and snippet routes are also implemented; see [Phase 2 API](docs/phase-2.md#api-and-policy). Share creation, claims, transfer streaming and owner management are also implemented; see [Phase 3 API](docs/phase-3.md#api). Notifications and mark-read routes are implemented; owner analytics is implemented in Phase 5.

### Current `.env.example` keys

```dotenv
NODE_ENV=development
APP_URL=http://localhost:5173
API_PORT=4000
MONGODB_URI=mongodb://localhost:27017/snapshare?replicaSet=rs0
REDIS_URL=redis://localhost:6379
SESSION_DAYS=7
LOG_LEVEL=info
S3_BUCKET=snapshare-private
S3_REGION=us-east-1
S3_ENDPOINT=http://127.0.0.1:9000
S3_ACCESS_KEY_ID=local-development
S3_SECRET_ACCESS_KEY=local-development
```

Sessions use random opaque secrets with hashes stored server-side; a cookie-signing secret is unnecessary for this lookup design. S3 example credentials are for the loopback development emulator only. Use an IAM role and private AWS bucket for production; email delivery is disabled by default; optional webhook settings are documented in Phase 4. **Never place secrets in frontend variables or source control.** Ensure the MongoDB URI matches the replica-set configuration.

## Testing

Current tests cover authentication plus upload ownership, part verification, quota races, completion recovery, abort retries and snippet byte limits. Browser checks cover account flows and HTTP multipart resume, byte verification, anonymous access denial and inert snippet rendering. Phase 3 adds 20-way claim concurrency, atomic outbox rollback, ticket replay/expiry and real browser downloads with lost-response recovery. Phase 4 adds duplicate delivery, deletion/dispatch failure, shared-reference protection, lease recovery, quota release and notification ownership tests. Broader planned coverage:

| Level | What to verify |
|---|---|
| Unit | Expiration, policy decisions, token generation, validators |
| Integration | Auth, MongoDB transactions, upload state, ticket redemption |
| Concurrency | 20 simultaneous valid claims → exactly **one** success |
| Storage | Multipart retries, complete/abort, missing object, interrupted stream |
| Workers | Duplicate jobs, backoff, cleanup failure, reconciliation |
| Security | Wrong password, brute-force limits, unauthorized object access |
| E2E | Upload → link → password → claim → download → expire/cleanup |
| Load | API latency, simultaneous transfers, memory, queue lag |

### Current foundation checks

```bash
pnpm test
pnpm test:integration
pnpm test:browser
pnpm test:worker
pnpm test:browser:workspace
pnpm benchmark # Requires k6 and Python Moto dependencies.
pnpm lint
pnpm typecheck
```

Actual local k6 medians, p95s, throughput, baseline comparison and environment are recorded in [docs/performance.md](docs/performance.md). The documented small-sample/emulator limits apply.

## Roadmap

| Phase | Deliverable | Status |
|---|---|---|
| **1. Foundation** | Monorepo, React UI shell, Express API, MongoDB, Docker | Implemented; Docker runtime verification pending |
| **2. Private storage and snippets** | Multipart upload/resume/abort, quarantine, safe snippet editor | Implemented; real AWS/Compose verification pending |
| **3. Secure sharing** | Passwords, expiry, atomic claims, tickets, controlled streaming, outbox | Implemented; trusted scanner integration and infrastructure verification pending |
| **4. Durable background work** | Notifications, cleanup, retries, reconciliation | Implemented and locally verified; target infrastructure verification pending |
| **5. Product and performance** | Full UI, analytics, hardening, measured benchmarks | Implemented and locally verified; documented nonproduction limits |
| **6. Deployment and operations** | Containers, release configuration, health checks, runbooks, portfolio documentation | Implemented configuration; Docker/remote CI/target deployment unverified |

Phases follow [prompt.md](prompt.md). The earlier roadmap grouped streaming/background work differently; the implementation plan is now reflected here.

## Engineering decisions

| Decision | Why |
|---|---|
| **MongoDB for metadata; S3 for objects** | Database queries remain small while binary files live in purpose-built storage |
| **Direct-to-S3 multipart uploads** | Large uploads do not monopolize API bandwidth and can be resumed |
| **API-proxied one-time downloads** | A reusable S3 presigned URL cannot enforce strict single-use access |
| **Atomic claim + ticket + outbox transaction** | Prevents multiple winners and partially persisted claims |
| **Outbox + BullMQ** | Durable intent for async processing, with retries and deduplication |
| **TTL only after cleanup** | Avoids losing the object key before cloud deletion succeeds |
| **Modular monolith + worker** | Clear boundaries without premature microservices |

### Known trade-offs

- **One claim ≠ verified successful download.** A failed transfer still consumes the share in the first version.
- **API-proxied downloads cost bandwidth.** This is the deliberate trade-off for strict single-use behavior; benchmark and provision accordingly.
- **Queues are not exactly-once systems.** Handlers should tolerate redelivery.
- **24-hour expiry means immediate access rejection, not guaranteed immediate S3 deletion.** Cleanup is asynchronous and monitored.

## Demo and documentation

- **Current setup and deployment:** [Operations](docs/operations.md)
- **API examples:** [API reference](docs/api.md)
- **Demo and interview explanation:** [Portfolio guide](docs/portfolio.md)
- **Performance evidence:** [Measured local results](docs/performance.md)
- **Screenshots:** [Sign in](docs/screenshots/ui-signin-desktop.png), [recipient page](docs/screenshots/ui-recipient-desktop.png), [mobile workspace](docs/screenshots/ui-workspace-mobile.png), [Workspace](docs/screenshots/phase-5-workspace-desktop.png), [analytics desktop](docs/screenshots/phase-5-analytics-desktop.png), [analytics mobile](docs/screenshots/phase-5-analytics-mobile.png)
- **Live app/video:** not published; use the reproducible local demo.

### Entity relationships

```mermaid
erDiagram
  USER ||--o{ SESSION : authenticates
  USER ||--o{ UPLOAD_SESSION : owns
  USER ||--o{ SNIPPET : owns
  USER ||--o{ SHARE : creates
  SHARE }o--o| UPLOAD_SESSION : references
  SHARE }o--o| SNIPPET : references
  SHARE ||--o{ TRANSFER_TICKET : authorizes
  SHARE ||--o{ OUTBOX_EVENT : emits
  OUTBOX_EVENT ||--o| NOTIFICATION : delivers
```

A share references one file or one snippet; multiple shares can reference an asset. Cleanup waits for all references and transfer windows. These relationships are enforced by application transactions/policy rather than Mongo foreign keys.

---

**Built as a full-stack SDE portfolio project focused on secure file handling, concurrency, cloud infrastructure, and production-grade backend design.**
