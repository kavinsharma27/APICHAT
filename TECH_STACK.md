# APICHAT — Tech Stack & Deployment Plan

> **Version 1.0 | December 2026 | Decision-Ready**

This document compares technology options, recommends a final stack, and lays out the complete development-to-production workflow so the team can start building immediately.

---

## 1. Technology Comparison Table

### 1.1 Backend Framework

| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| **Express.js** | Largest ecosystem, minimal overhead, easy onboarding | No enforced structure; manual routing/validation boilerplate | Acceptable but not ideal |
| **NestJS** | Opinionated architecture, TypeScript-native, built-in DI, Swagger auto-docs, guards/pipes/middleware ready, WebSocket adapter built in | Heavier bundle, steeper learning curve for Express-only devs | **(Recommended)** — enterprise-grade DX, scales well past MVP |
| Fastify | Blazing fast JSON parsing, plugin ecosystem | Smaller WebSocket community than NestJS | Good alternative if perf-critical early |
| Spring Boot (Java) | Battle-tested at massive scale | Language mismatch with TS frontend; heavier infra | Not chosen — overkill |
| Django/FastAPI (Python) | Great for ML/AI integrations | WebSocket support (Django Channels) is fragile; FastAPI lacks built-in architecture pattern | Not chosen — team uses JS/TS |

**Recommendation: NestJS**

---

### 1.2 Database

| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| **PostgreSQL** | ACID compliance, JSONB columns, full-text search, range types, mature ORM support, excellent replication/sharding docs | Slower writes than NoSQL at extreme scale | **(Recommended)** — perfect fit for relational message/chat data |
| MongoDB | Schema flexibility, horizontal sharding built-in | No JOINs; eventual consistency; harder transactional integrity for chat/participants | Not chosen — relational queries dominate |
| SQLite | Zero config, file-based, perfect for embedded/local | Cannot distribute; no concurrent write performance | Used only on-device (Room/Hive), not server-side |
| MySQL | Familiar, solid replication | Weaker JSON capabilities than PG; partitioning less flexible | Not chosen |

**Recommendation: PostgreSQL** — primary relational store for users, chats, messages, participants, settings.

---

### 1.3 WebSocket Engine

| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| **Socket.IO** | Auto-reconnect, fallback polling, room management, acknowledgements, namespace support, NestJS adapter exists | Extra payload size; occasional handshake latency | **(Recommended)** — best developer experience, battle-tested |
| Raw WebSocket (`ws`) | Minimal overhead, simple protocol | No reconnection, no rooms, no fallback; must build everything manually | Only if latency is absolutely critical |
| Ably / Pusher | Fully managed, global CDN | Expensive ($50+/mo at scale); vendor lock-in | Consider if managed > control |
| SignalR (.NET) | Excellent cross-platform WS | Requires .NET runtime; not aligned with Node stack | Not chosen |

**Recommendation: Socket.IO** — rooms per `chatId`, presence tracking via Redis adapter, automatic reconnection for mobile battery savings.

---

### 1.4 Cache / Pub-Sub / Message Broker

| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| **Redis** | In-memory speed, Pub/Sub, Streams, HyperLogLog (rate limiting), Session storage, Set operations (presence), Lua scripting | Single-node failure without cluster; persistence tuning needed | **(Recommended)** — multipurpose backbone |
| RabbitMQ | Reliable queues, dead-letter exchanges, visual management UI | More process overhead; separate install; no in-memory caching benefit | Not chosen — Redis covers all use cases |
| Kafka | Event sourcing at massive scale; persistent log | Over-engineered for messaging; complex ops | Not chosen |
| NATS | Ultra-fast pub/sub, lightweight | Fewer data structures; smaller ecosystem | Not chosen |

**Recommendation: Redis** — one service powers Pub/Sub for WS broadcasting, rate-limiting counters, session store, job queue back-end, and presence bitmaps.

---

### 1.5 File Storage

| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| **Cloudflare R2** | S3-compatible API, no egress fees, $0.015/GB/month, integrates with CF CDN | Newer platform; fewer third-party tool integrations vs AWS | **(Recommended)** — cheapest meaningful option |
| AWS S3 | Mature ecosystem, Lambda integration, lifecycle policies | $0.023/GB + significant egress fees; more complex | Acceptable but pricier |
| Firebase Storage | Simple SDK, great with FCM | Vendor lock-in; pricing surprises at high volume | Not chosen |
| Backblaze B2 | Very cheap storage ($0.006/GB), $5/free egress/month | Requires CloudFront for CDN; extra hop | Consider if costs shrink further |

**Recommendation: Cloudflare R2** — presigned URLs for direct client upload, zero egress cost behind Cloudflare CDN.

---

### 1.6 Queue System

| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| **BullMQ** | Redis-backed, job retries/concurrency, delayed jobs, priority queues, event emitter, NestJS module available | Depends on Redis availability | **(Recommended)** — natural companion to Redis |
| Agenda | MongoDB-based | Slower than Redis-native; limited advanced features | Not chosen |
| node-cron | Simple scheduling | No job persistence, no retry, no monitoring | Not chosen |
| Sidekiq (Ruby) | Production-proven at Twitter/GitHub | Ruby only; not aligned with Node stack | Not chosen |

**Recommendation: BullMQ** — queued tasks: push notification dispatch, image thumbnail generation, analytics aggregation, stale message archival.

---

### 1.7 Search

| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| **PostgreSQL Full-Text Search** | Built-in, GIN index, tsquery/tsvector, no separate infra | Limited ranking; no fuzzy matching beyond trigram | **(Recommended)** — sufficient for ~99% of use cases |
| Elasticsearch / OpenSearch | Powerful ranking, fuzzy match, aggregations | Heavy resource footprint; separate cluster to maintain | Not chosen until PG FTS is inadequate |
| Typesense | Lightweight, typo-tolerant, REST API | Additional service; stores its own copy of data | Consider later |

**Recommendation: PostgreSQL FTS** — add `pg_trgm` extension for fuzzy search; defer dedicated search engine until user base grows.

---

### 1.8 Push Notifications

| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| **Firebase Cloud Messaging (FCM)** | Free, Android native, iOS compatible, manageable from Node SDK | Google dependency; notification channel restrictions on Android | **(Recommended)** — industry standard |
| OneSignal | Multi-platform dashboard, segmentation | Free tier limits; more complex pricing | Alternative |
| Webpush / Service Workers | Browser-only, no dependency | No mobile push | Not chosen |

**Recommendation: Firebase Cloud Messaging (FCM)** — free, simple, works across Android and iOS.

---

### 1.9 Frontend

| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| **Next.js 14+ (App Router)** | SSR/SSG/CSR hybrid, React Server Components, API routes possible, Vercel one-click deploy, huge ecosystem | Requires Node.js backend for WS (Next cannot handle persistent WS connections natively) | **(Recommended)** — team already has scaffold running |
| React Native | Cross-platform (iOS + Android) from single codebase | Hermes debugging pain; platform-specific native modules needed | Long-term consideration |
| Flutter | True cross-platform, Material 3, compiled to native ARM | Dart language switch; larger binary | Mentioned in prompts as alt option |
| React Native + Expo | Easier RN development, OTA updates | Still need native modules for some features | Worth evaluating before v2 |

**Recommendation: Next.js** for web/dashboard. Evaluate React Native Expo or Flutter when cross-platform mobile is needed beyond Android-native.

---

### 1.10 Authentication

| Option | Pros | Cons | Ververt |
|--------|------|------|---------|
| **Clerk** | Drop-in sign-in/up, phone OTP, social providers, multitenancy, middleware, SDKs for all platforms | Paid above 50k MAU; vendor lock-in | **(Recommended)** — already integrated |
| Supabase Auth | Open-source, PostgreSQL-native | Less polished UX; smaller social provider set | Alternative |
| Auth0 / Okta | Enterprise-grade, standards-compliant | Complex configuration; expensive at scale | Overkill |
| Self-hosted JWT + Passport | Complete control | Massive security audit burden; reinventing wheel | Not chosen |

**Recommendation: Clerk** — already scaffolded with `my-clerk-next-app`; supports phone OTP natively.

---

## 2. Recommended Stack Finalization

```
┌─────────────────────────────────────────────────────────────────┐
│                    APICHAT RECOMMENDED STACK                     │
├──────────┬──────────────────────────────────────────────────────┤
│ Layer     │ Choice                                                │
├──────────┼──────────────────────────────────────────────────────┤
│ Frontend  │ Next.js 14 (App Router, TypeScript, Tailwind CSS)   │
│ Mobile    │ Kotlin + Jetpack Compose (Android-first)             │
│ Auth      │ Clerk (phone OTP + social providers)                 │
│ API       │ NestJS (TypeScript)                                  │
│ WebSocket │ Socket.IO (room-per-chat, Redis adapter)             │
│ Database  │ PostgreSQL 16 (primary relational store)             │
│ Cache     │ Redis 7 (Pub/Sub, rate-limiting, presence, sessions)  │
│ Queue     │ BullMQ (Redis-backed job processing)                 │
│ File Store│ Cloudflare R2 (S3-compatible, zero egress)            │
│ Search    │ PostgreSQL FTS + pg_trgm                             │
│ Push      │ Firebase Cloud Messaging (FCM)                       │
│ CDN/WAF   │ Cloudflare (global edge, DNS, SSL, WAF rules)        │
│ CI/CD     │ GitHub Actions                                       │
│ Monitoring│ Sentry (error tracking) + Healthchecks.io (uptime)    │
│ Analytics │ PostHog (self-hosted, privacy-friendly)              │
└──────────┴──────────────────────────────────────────────────────┘
```

### Why This Stack?

| Requirement | How It Maps |
|-------------|-------------|
| **Real-time messaging** | Socket.IO rooms → Redis Pub/Sub → sub-millisecond delivery |
| **Scalability** | Stateless NestJS instances behind load balancer; PostgreSQL read replicas; horizontal Redis Sentinel cluster |
| **Developer Experience** | All TypeScript (Frontend + Backend share type definitions); NestJS CLI scaffolds modules/controllers/services; Docker Compose local dev in one command |
| **Cost Efficiency** | Cloudflare R2 eliminates egress fees; free-tier friendly (Clerk up to 50k MAU, Render free dynos for ≤1 instance, Supabase/Neon free PG tiers) |
| **Reliability** | BullMQ retries failed notifications; Socket.IO auto-reconnect; FCM handles offline delivery; Sentry catches errors in prod |
| **Maintainability** | Opinionated NestJS architecture prevents drift; strict TypeScript across services; shared Zod schemas for request/response validation |

---

## 3. Architecture Diagram

```
                           ┌─────────────────────────────────────────────┐
                           │                  USERS                        │
                           │  Android App  │  Next.js Web  │  Flutter    │
                           └──────┬────────┴──────┬────────┴─────┬──────┘
                                  │                │              │
                          (HTTPS + TLS)    (HTTPS + TLS)  (HTTPS + TLS)
                                  │                │              │
                           ┌──────▼────────────────▼──────────────▼──────┐
                           │           Cloudflare CDN / WAF               │
                           │       (DNS · SSL/TLS · Edge Cache · DDoS)    │
                           └─────────────────────┬───────────────────────┘
                                                 │
                                    ┌────────────┴────────────┐
                                    │    Next.js Application   │
                                    │   (Vercel Deployment)   │
                                    │  Static pages + SSR +   │
                                    │  API Routes (lightweight)│
                                    └────────────┬────────────┘
                                                 │
                                    ┌────────────▼────────────┐
                                    │    NestJS Backend API     │
                                    │   (Render / AWS ECS)     │
                                    │                         │
                                    │  REST Endpoints         │
                                    │  WebSocket Server       │
                                    │  Auth Middleware (Clerk) │
                                    └────┬─────┬──────┬───────┘
                                         │     │      │
                    ┌────────────────────┘     │      └────────────────────┐
                    │                          │                          │
           ┌────────▼────────┐         ┌──────▼──────┐          ┌────────▼────────┐
           │   PostgreSQL     │         │    Redis     │          │  Cloudflare R2   │
           │   (Primary DB)   │         │   (Cache)    │          │  (Media Storage)  │
           │                  │         │              │          │                   │
           │ • users          │         │ • Pub/Sub    │          │ • avatars         │
           │ • chats          │         │ • Presence   │          │ • message images  │
           │ • messages       │         │ • Rate limit │          │ • group pics      │
           │ • participants   │         │ • Sessions   │          │ • file attachments│
           │ • unread_counts  │         │ • Keys       │          └───────────────────┘
           │ • settings       │         └──────┬──────┘
           │ • devices (FCM)  │                │
           └──────────────────┘         ┌──────▼──────┐
                                        │  BullMQ     │
                                        │  (Job Queue) │
                                        │              │
                                        │ • Push notes │
                                        │ • Thumbnails │
                                        │ • Analytics  │
                                        │ • Archival   │
                                        └──────────────┘

                           ┌─────────────────────────────────────────────┐
                           │           EXTERNAL SERVICES                   │
                           │                                             │
                           │  Clerk  │  FCM  │  Cloudflare  │  Sentry   │
                           │  Auth   │  Push │  CDN/WAF     │  Errors   │
                           └─────────────────────────────────────────────┘
```

### Data Flow Examples

**Sending a message:**
```
Client → HTTPS → Cloudflare → Next.js/NestJS
    → Validate auth (Clerk JWT)
    → Save to PostgreSQL (messages table)
    → Update chat.updated_at
    → Publish to Redis Pub/Sub (channel: chat:{chatId})
    → Socket.IO broadcasts to connected clients in room
    → If recipient offline: enqueue push notification (BullMQ → FCM)
```

**Reading chat history:**
```
Client → HTTPS → Cloudflare → NestJS
    → Query PostgreSQL (SELECT ... FROM messages WHERE chat_id = ? LIMIT 50 OFFSET ?)
    → Return paginated results with participant info (JOIN chat_participants)
```

**File upload:**
```
Client → POST /api/upload/prepare → NestJS
    → Generate presigned URL from Cloudflare R2 (expires 60s)
    → Client uploads directly to R2
    → Callback confirms → update database record with file URL
```

---

## 4. Development Setup

### 4.1 Prerequisites

```bash
# Required software
Node.js 20 LTS
npm 10+ or pnpm 9+
Docker 24+ and Docker Compose v2
Java 17+ (for Android/Kotlin native development)
Android Studio Hedgehog+ (for Emulator)
Git
```

### 4.2 Project Structure

```
APICHAT/
├── frontend/                     # Next.js application
│   ├── package.json
│   ├── next.config.ts
│   ├── tailwind.config.ts
│   └── src/
│       ├── app/                  # App Router pages
│       ├── components/           # Reusable UI
│       ├── lib/                  # API helpers, Clerk client
│       └── types/                # Shared TypeScript interfaces
├── backend/                      # NestJS application
│   ├── package.json
│   ├── nest-cli.json
│   ├── tsconfig.json
│   ├── docker-compose.dev.yml
│   └── src/
│       ├── main.ts               # Entry point
│       ├── auth/                 # Clerk verification middleware
│       ├── users/                # User CRUD
│       ├── chats/                # Chat creation/participants
│       ├── messages/             # WebSocket + REST handlers
│       ├── uploads/              # Presigned URL generation
│       ├── queues/               # BullMQ workers
│       └── common/               # Guards, filters, interceptors
├── android-app/                  # Kotlin + Jetpack Compose
│   ├── app/
│   └── ...
├── docker-compose.dev.yml        # Local dev services
├── docker-compose.prod.yml       # Production compose (optional self-host)
└── scripts/                      # Utility scripts
```

### 4.3 Docker Compose (Local Development)

```yaml
# docker-compose.dev.yml — spin up all backend dependencies
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: apichat
      POSTGRES_PASSWORD: dev_password_123
      POSTGRES_DB: apichat_dev
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
      - ./backend/sql/init.sql:/docker-entrypoint-initdb.d/init.sql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U apichat"]
      interval: 5s
      timeout: 3s
      retries: 5

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    command: redis-server --appendonly yes
    volumes:
      - redisdata:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 5

  minio:                        # S3-compatible local storage
    image: minio/minio:latest
    ports:
      - "9000:9000"
      - "9001:9001"
    environment:
      MINIO_ROOT_USER: apichat
      MINIO_ROOT_PASSWORD: dev_password_123
    command: server /data --console-address ":9001"
    volumes:
      - miniodata:/data

volumes:
  pgdata:
  redisdata:
  miniodata:
```

### 4.4 Environment Variables

```bash
# backend/.env.development
DATABASE_URL=postgresql://apichat:dev_password_123@localhost:5432/apichat_dev
REDIS_URL=redis://localhost:6379
CLOUDFLARE_R2_ACCOUNT_ID=local-development
CLOUDFLARE_R2_ACCESS_KEY=minioadmin
CLOUDFLARE_R2_SECRET_KEY=minioadmin
CLOUDFLARE_R2_ENDPOINT=http://localhost:9000
CLOUDFLARE_R2_BUCKET=apichat-media

JWT_SECRET=dev-jwt-secret-change-in-production
SENTRY_DSN=

# frontend/.env.development
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_clerk_publishable_key
CLERK_SECRET_KEY=sk_test_clerk_secret_key
NEXT_PUBLIC_API_BASE_URL=http://localhost:3001/api

# Common
NODE_ENV=development
PORT=3001
```

### 4.5 Local Development Workflow

```bash
# Terminal 1: Start infrastructure
cd APICHAT
docker-compose -f docker-compose.dev.yml up -d

# Terminal 2: Backend with hot reload
cd backend
npm run seed                   # Run database migrations
npm run start:dev              # NestJS watch mode (hot reload)

# Terminal 3: Frontend with hot reload
cd frontend
npm install
npm run dev                    # Next.js dev server (port 3000)

# Terminal 4: MinIO console (browse S3 buckets locally)
open http://localhost:9001
```

### 4.6 Database Migrations

```bash
# Using Prisma ORM (recommended with NestJS)
cd backend
npx prisma migrate dev --name init      # Create initial migration
npx prisma generate                      # Regenerate client after schema changes
npx prisma db seed                       # Seed development data
```

---

## 5. Production Deployment

### 5.1 Platform Selection

| Component | Platform | Reason |
|-----------|----------|--------|
| Frontend (Next.js) | **Vercel** | Automatic CI/CD from Git; edge functions; preview deployments; free tier generous |
| Backend (NestJS) | **Render** or **AWS ECS Fargate** | Render: simple YAML config, auto-deploy, free tier. AWS: full control, auto-scaling |
| PostgreSQL | **Neon.tech** or **Render Postgres** | Neon: branching, autoscaling storage. Render: managed fully |
| Redis | **Upstash** or **Redis Cloud** | Upstash: serverless Redis, pay-per-request. Redis Cloud: managed with backup |
| Object Storage | **Cloudflare R2** | Zero egress, S3 API, $0.015/GB |
| CI/CD | **GitHub Actions** | YAML workflows for lint → test → build → deploy |

### 5.2 GitHub Actions CI/CD Pipeline

```yaml
# .github/workflows/ci-cd.yml
name: CI/CD Pipeline

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

jobs:
  lint-and-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npm run lint
      - run: npm run test
      - run: npm run build

  deploy-frontend:
    needs: lint-and-test
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: amondnet/vercel-action@v25
        with:
          vercelToken: ${{ secrets.VERCEL_TOKEN }}
          vercelOrgId: ${{ secrets.VERCEL_ORG_ID }}
          vercelProjectId: ${{ secrets.VERCEL_PROJECT_ID }}
          workingDirectory: ./frontend

  deploy-backend:
    needs: lint-and-test
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Deploy to Render
        uses: johnbeynon/render-deploy-action@v0.0.8
        with:
          service-id: ${{ secrets.RENDER_SERVICE_ID }}
          api-key: ${{ secrets.RENDER_API_KEY }}
```

### 5.3 Monitoring & Observability

```
┌──────────────────────────────────────────────────────────────┐
│                   MONITORING STACK                            │
├──────────────┬───────────────────────────────────────────────┤
│ Tool         │ Purpose                                       │
├──────────────┼───────────────────────────────────────────────┤
│ Sentry       │ Error tracking (frontend + backend)           │
│              │ Real-user sessions · breadcrumbs · source maps│
├──────────────┼───────────────────────────────────────────────┤
│ Healthchecks │ Uptime monitoring · heartbeat alerts          │
├──────────────┼───────────────────────────────────────────────┤
│ PostHog      │ Product analytics · funnel analysis           │
│ (self-hosted)│ Event tracking · feature flags                │
├──────────────┼───────────────────────────────────────────────┤
│ Prometheus   │ Metrics collection (if self-hosted)           │
│ + Grafana    │ Dashboards · alerts for CPU/Memory/DB queries │
├──────────────┼───────────────────────────────────────────────┤
│ Logtail      │ Structured logging · search · retention       │
│ (Datadog alt)│ JSON logs from NestJS Winston/Pino            │
└──────────────┴───────────────────────────────────────────────┘
```

### 5.4 Domain & SSL

```
Domain registration (Namecheap / Cloudflare Registrar)
    ↓
DNS managed by Cloudflare
    ├─ *.apichat.com → Cloudflare proxy (orange cloud)
    ├─ api.apichat.com → NestJS backend (A record → Render)
    ├─ app.apichat.com → Next.js (CNAME → Vercel)
    └─ fcm.apichat.com → Firebase project link
```

---

## 6. Scaling Strategy

### 6.1 When to Scale Vertically vs Horizontally

| Metric | Action | Timeline |
|--------|--------|----------|
| < 100 concurrent WS connections | Single NestJS instance + single Redis node | MVP phase |
| 100–500 concurrent connections | Add second NestJS instance behind NGINX/LB | Month 2–3 |
| > 500 connections or high CPU | Horizontal scale: auto-scaling group (Render/AWS) | Month 4–6 |
| DB query latency > 50ms avg | Add Read Replica, enable connection pooling (PgBouncer) | At any time |
| Redis memory > 50% RAM | Vertical resize or shard by tenant/chat prefix | As needed |

### 6.2 Connection Pooling

```
PostgreSQL → PgBouncer (connection pooler)
    ↓
Multiple app instances share pooled connections

Config (postgresql.conf):
max_connections = 200
shared_buffers = 256MB
work_mem = 4MB

PgBouncer:
pool_mode = transaction
max_client_conn = 1000
default_pool_size = 20
```

### 6.3 Database Sharding Considerations

```
Phase 1 (0–100K users): Single PostgreSQL instance
    └─ All tables on one node

Phase 2 (100K–1M users): Read Replicas + Partitioning
    └─ Partition messages table by month (CREATE TABLE messages_2026_01 ...)
    └─ Read replica for chat-list queries (heavy JOINs)

Phase 3 (1M+ users): Horizontal Sharding
    └─ Shard chats/messages by user_id hash
    └─ Each shard: independent PostgreSQL instance
    └─ Routing layer: Citus extension or custom proxy

Phase 4 (10M+ users): Geo-sharding
    └─ Region-local databases (US-East, EU-West, APAC)
    └─ Async replication between regions
    └─ Leader election for conflict resolution
```

### 6.4 WebSocket Scaling

```
With Socket.IO + Redis Adapter:
    Node A ↔ Redis Pub/Sub ↔ Node B ↔ Node C
    (All nodes receive all room events automatically)

Horizontal limit: ~50K connections per instance
    ↓
At 100K connections: 2 instances minimum
    ↓
At 200K+: Monitor CPU/memory per instance
    ↓
Consider: Move to raw WebSockets + custom Redis adapter
         if Socket.IO overhead becomes measurable
```

### 6.5 Load Testing Plan

```bash
# Using k6 for load testing
npx k6 run ws-load-test.js

# Key metrics to track
- Messages per second (target: >10,000 msg/s per node)
- WebSocket connect/disconnect rate
- Redis Pub/Sub publish latency (< 5ms p99)
- PostgreSQL query latency (< 20ms p99 for message list)
- Memory usage per NestJS worker (< 512MB)
```

---

## 7. Cost Estimates

### 7.1 Free Tier / Hobby Phase (0–1,000 users)

| Service | Provider | Monthly Cost | Notes |
|---------|----------|-------------|-------|
| Frontend | Vercel Hobby | $0 | Up to 100GB bandwidth/month |
| Backend | Render Free | $0 | 1 dyno (sleeps after 15 min idle) |
| PostgreSQL | Neon Free | $0 | 512MB storage, 0.5 vCPU |
| Redis | Upstash Free | $0 | 10K commands/day |
| File Storage | Cloudflare R2 | $0 | 10GB free + 1M reads/month |
| CDN/WAF | Cloudflare Free | $0 | Unlimited DNS, basic WAF |
| Auth | Clerk Hobby | $0 | Up to 10k MAU |
| Push | FCM | $0 | Unlimited |
| Monitoring | Sentry Free | $0 | 5K errors/month |
| CI/CD | GitHub Actions | $0 | 2,000 mins/month |
| **Total** | | **$0** | Fully functional at hobby scale |

### 7.2 Small Production (1,000–10,000 users)

| Service | Provider | Monthly Cost | Notes |
|---------|----------|-------------|-------|
| Frontend | Vercel Pro | $20 | Preview deployments, analytics |
| Backend | Render Standard | $15 | Always-on, 2GB RAM |
| PostgreSQL | Neon Pro / Render | $15 | 10GB storage, backups |
| Redis | Upstash Pro / Redis Cloud | $15 | 1M commands/day |
| File Storage | Cloudflare R2 | $5 | 1TB stored, 100GB transferred |
| CDN/WAF | Cloudflare Pro | $5 | Advanced WAF rules, analytics |
| Auth | Clerk Growth | $25 | Up to 50k MAU |
| Push | FCM | $0 | Still free |
| Monitoring | Sentry Pro | $25 | 50K errors/month |
| SMS OTP | Twilio | ~$5 | 500 SMS credits |
| **Total** | | **~$110/mo** | Comfortable for startup phase |

### 7.3 Growing Production (10,000–100,000 users)

| Service | Provider | Monthly Cost | Notes |
|---------|----------|-------------|-------|
| Frontend | Vercel Pro | $20 | |
| Backend | AWS ECS Fargate / Render High | $75 | Auto-scaling, 2+ instances |
| PostgreSQL | AWS RDS / Neon Pro | $50 | Read replicas added |
| Redis | AWS ElastiCache / Upstash Pro | $30 | Cluster mode |
| File Storage | Cloudflare R2 | $20 | Larger media library |
| CDN/WAF | Cloudflare Pro | $5 | |
| Auth | Clerk Growth | $25 | |
| Push | FCM | $0 | |
| Monitoring | Sentry Pro + PostHog | $50 | Combined stack |
| SMS OTP | Twilio | ~$25 | Higher volume |
| **Total** | | **~$275/mo** | Scales comfortably to 100K users |

### 7.4 SMS OTP Cost Breakdown

```
Twilio Pricing (India region):
- Domestic SMS: ~$0.00795/SMS
- International: varies by country
- At 1,000 new signups/day with 3 retries: ~$25/month
- Mitigation: CAPTCHA throttle · email OTP fallback · daily cap
```

---

## 8. Alternative Stacks

### 8.1 Python/Django

| Aspect | Verdict |
|--------|---------|
| Django REST Framework | Solid, but WebSocket support (Channels + Redis) is less mature than NestJS + Socket.IO |
| Celery + Redis | Excellent task queue, but adds operational complexity vs BullMQ |
| SQLAlchemy/Prisma | Both good; TypeScript offers better cross-team type safety |
| **Why not chosen**: Team already invested in Next.js + TypeScript; Django would require hiring/training Python specialists; WebSocket ecosystem less polished |

### 8.2 Go

| Aspect | Verdict |
|--------|---------|
| Gorilla/websocket or Nhooyr | Excellent raw WebSocket performance; lower memory footprint |
| Gin/Echo | Lightweight HTTP frameworks |
| gorilla/mux or Chi | Simple routing |
| **Why not chosen**: Learning curve for a JavaScript-heavy team; less rich ORM/ecosystem; NestJS provides equal structural benefits with shared TypeScript types between front and back ends — this DX advantage outweighs Go's ~10-15% throughput gain for a chat app where IO latency dominates |

### 8.3 Firebase (Full Suite)

| Aspect | Verdict |
|--------|---------|
| Firestore | Real-time sync out of the box; great for chat messages |
| Firebase Auth | Drop-in auth with phone OTP |
| Cloud Functions | Serverless backend logic |
| Firebase Storage | Managed object storage |
| **Why not chosen**: (a) Vendor lock-in makes exit painful; (b) Firestore cold starts add ~50-200ms latency per read — unacceptable for real-time chat feel; (c) No native WebSocket support; must use Firestore listeners which poll internally; (d) Pricing explodes past free tier; (e) Hard to implement custom business logic (complex validation, media processing pipelines) |
| **When Firebase makes sense**: Internal tools, prototypes, or teams with zero backend engineers. For a production-grade messaging platform, the above concerns make it unsuitable. |

### 8.4 Summary Comparison Matrix

```
                        Our Stack      Django        Go           Firebase
                        (NestJS)       (Python)      (Go)         (Suite)
----------------------------------------------------
Real-time Messaging     ★★★★★         ★★★☆☆       ★★★★☆       ★★★☆☆
Developer Experience    ★★★★★         ★★★★☆       ★★★☆☆       ★★★★★
Cost (early stage)      ★★★★★         ★★★★☆       ★★★★☆       ★★★☆☆
Scale (100K+)           ★★★★☆         ★★★★☆       ★★★★★       ★★☆☆☆
Team Fit (JS/TS)        ★★★★★         ★★☆☆☆       ★★☆☆☆       ★★★★☆
Vendor Lock-in          ★★★★★         ★★★★★       ★★★★★       ★★☆☆☆
Monitoring/Ops          ★★★★☆         ★★★★☆       ★★★★☆       ★★★★☆
```

---

## Quick-Start Checklist

- [ ] `cd backend && npm i @nestjs/platform-socket.io @socket.io/redis-adapter bullmq ioredis`
- [ ] Spin up Docker: `docker-compose -f docker-compose.dev.yml up -d`
- [ ] Run Prisma migrations: `npx prisma migrate dev`
- [ ] Verify Clerk integration in frontend: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=... npm run dev`
- [ ] Test end-to-end: login → create chat → send message → verify WebSocket delivery
- [ ] Configure Cloudflare R2 bucket + CORS policy
- [ ] Set up GitHub Actions workflow from section 5.2
- [ ] Deploy to Vercel (frontend) + Render (backend)

---

*This document is decision-ready. Every technology choice includes a named recommendation, justification, and concrete next steps for implementation.*
