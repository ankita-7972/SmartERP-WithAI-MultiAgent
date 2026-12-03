# 11. Deployment Guide — SmartERP AI

## 11.1 Target Production Topology (Vercel + AWS)

**SmartERP AI** separates static/edge frontend hosting on **Vercel** from stateful API, AI orchestration, database, and caching infrastructure on **AWS**.

```mermaid
flowchart TB
    Users["End Users (Browser)"] -->|HTTPS| Vercel["Vercel Edge Network\n(React.js + Tailwind CSS SPA)"]
    Users -->|HTTPS API Calls| Route53["AWS Route 53 + CloudFront / WAF"]
    Route53 --> ALB["Application Load Balancer (Public Subnets)"]

    subgraph VPC["AWS VPC (10.0.0.0/16)"]
        subgraph PrivateApp["Private Compute Subnets"]
            CoreECS["ECS Fargate: core-api\n(Node.js + Express + Prisma)"]
            WorkerECS["ECS Fargate: core-worker\n(BullMQ Workers)"]
            AIEcs["ECS Fargate: ai-engine\n(Python + FastAPI + LangGraph)"]
            AIWorkerECS["ECS Fargate: ai-worker\n(Async Event Agents)"]
        end

        subgraph IsolatedData["Isolated Data Subnets"]
            RDS[("AWS RDS PostgreSQL 16\nMulti-AZ + Automated Backups")]
            Redis[("AWS ElastiCache Redis 7\nReplication Group + TLS")]
        end
    end

    ALB --> CoreECS
    CoreECS <--> RDS
    CoreECS <--> Redis
    WorkerECS <--> RDS
    WorkerECS <--> Redis
    CoreECS <-->|Internal Service Discovery| AIEcs
    AIEcs <--> Redis
    AIWorkerECS <--> Redis
    AIWorkerECS <--> CoreECS
    AIEcs & AIWorkerECS -->|NAT Gateway / HTTPS| Gemini["Google Gemini API"]
```

---

## 11.2 Environments Matrix

| Environment | Frontend | Backend & AI | Database & Redis | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **Local Dev** | Vite Dev Server (`localhost:5173`) | Local Node (`:4000`) & FastAPI (`:8000`) | Docker Compose (PG 16 + Redis 7) | Feature development & unit testing |
| **Staging** | Vercel Preview / Staging Branch | AWS ECS Fargate (1 task each, smaller vCPU) | AWS RDS Single-AZ + ElastiCache Single Node | Integration, Playwright E2E, AI Golden Evals |
| **Production** | Vercel Production (`app.smarterp-ai.com`) | AWS ECS Fargate (Auto-scaling min 2 tasks/service) | AWS RDS Multi-AZ + ElastiCache Multi-AZ | Live customer workloads (99.9% SLA) |

---

## 11.3 Frontend Deployment (Vercel)

1. **Project Root:** `frontend/`
2. **Build Settings:**
   - Framework Preset: `Vite` (React.js)
   - Build Command: `npm run build`
   - Output Directory: `dist`
3. **Required Environment Variables (Vercel Dashboard):**
   - `VITE_API_BASE_URL=https://api.smarterp-ai.com/api/v1`
   - `VITE_APP_ENV=production`
4. **Security & Routing (`vercel.json`):**
   - Configure SPA fallback rewrite (`/*` → `/index.html`).
   - Enforce `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and strict `Content-Security-Policy` headers connecting only to `https://api.smarterp-ai.com`.

---

## 11.4 AWS Infrastructure Setup

### 1. Networking & Security Groups
- **VPC:** 2 Availability Zones, each with Public (ALB, NAT Gateway), Private App (ECS Fargate tasks), and Isolated Data (RDS, ElastiCache) subnets.
- **Security Groups:**
  - `sg-alb`: Allows inbound `443` from CloudFront/Internet; outbound to `sg-core-api`.
  - `sg-core-api`: Allows inbound `4000` from `sg-alb` and `sg-ai-engine` (for internal tool callbacks).
  - `sg-ai-engine`: Allows inbound `8000` **only** from `sg-core-api` (never publicly exposed).
  - `sg-data`: Allows inbound `5432` (RDS) from `sg-core-api` & `sg-core-worker` only; allows `6379` (Redis) from all ECS compute groups.

### 2. Managed Data Services
- **AWS RDS (PostgreSQL 16):**
  - Multi-AZ enabled in production, KMS encryption at rest, `rds.force_ssl = 1`, automated daily backups with **35-day retention** and Point-in-Time Recovery (PITR).
  - Read-only replica (optional for high-load Analytics Agent reporting queries).
- **AWS ElastiCache (Redis 7):**
  - Transit encryption (TLS) and at-rest encryption enabled, `AUTH` token stored in Secrets Manager, `appendonly` persistence enabled for BullMQ reliability.

### 3. Secrets & Configuration (AWS Secrets Manager)
Never bake secrets into Docker images. Inject via ECS Task Definition `secrets`:
- `DATABASE_URL` (Core ERP & Worker only)
- `REDIS_URL`
- `JWT_PRIVATE_KEY` & `JWT_PUBLIC_KEY` (RS256 PEM keys)
- `INTERNAL_HMAC_SECRET` (shared between `core-api` and `ai-engine`)
- `GEMINI_API_KEY` (`ai-engine` & `ai-worker` only)
- `TOTP_KMS_KEY_ARN`

---

## 11.5 Database Migration & Seeding Workflow

Prisma migrations run as an **isolated pre-deployment ECS one-off task** before new `core-api` containers receive traffic:
1. Build backend container containing `prisma/schema.prisma` and `prisma/migrations/`.
2. Run ECS task override: `npx prisma migrate deploy`.
3. Verify exit code `0` (includes custom SQL migrations for `stock_levels` `CHECK` constraints and double-entry `journal_entries` triggers).
4. On initial environment bootstrap only, run idempotent seed (`npx prisma db seed`) to populate system `Permissions`, standard `Roles`, default `Chart of Accounts`, and initial `SUPER_ADMIN` (forcing immediate password rotation).

---

## 11.6 CI/CD Pipeline (GitHub Actions)

```mermaid
flowchart LR
    Push["Merge to main"] --> Checks["Lint, Typecheck, Unit & Integration Tests"]
    Checks --> BuildPush["Build Docker Images & Push to AWS ECR"]
    BuildPush --> Migrate["Run ECS Task: prisma migrate deploy"]
    Migrate --> DeployECS["Rolling Update ECS Services\n(core-api, core-worker, ai-engine, ai-worker)"]
    DeployECS --> DeployVercel["Deploy Frontend to Vercel Production"]
    DeployVercel --> Smoke["Run Production Health & Smoke Checks"]
```

---

## 11.7 Observability, Health Checks & Scaling

- **Health Endpoints:**
  - Core ERP: `GET /api/v1/health/live` (process alive) and `GET /api/v1/health/ready` (verifies PostgreSQL + Redis connectivity).
  - AI Engine: `GET /internal/v1/health/ready` (verifies Redis checkpoint store + Gemini client config).
- **Logging & Tracing:** Structured JSON logs streamed to **AWS CloudWatch Logs** with `traceId`, `organizationId`, `userId`, and `agentName` for end-to-end correlation across Node.js and Python.
- **Auto-Scaling Policies (ECS Fargate):**
  - `core-api`: Scale on CPU > 65% or ALB RequestCountPerTarget > 500.
  - `core-worker` & `ai-worker`: Scale on BullMQ queue depth (`waiting` jobs > 100).
- **CloudWatch Alarms:**
  - HTTP `5xx` rate > 1% for 3 minutes.
  - RDS CPU > 80% or free storage < 20%.
  - BullMQ Dead-Letter Queue (DLQ) count > 0.
  - Security Agent `CRITICAL` alert emitted.

---

## 11.8 Backup, Disaster Recovery & Rollback Runbook

- **RPO (Recovery Point Objective):** ≤ 5 minutes via RDS automated transaction logs (PITR).
- **RTO (Recovery Time Objective):** ≤ 30 minutes via Multi-AZ automatic failover (1–2 min) or PITR restore + ECS redeployment.
- **Application Rollback:**
  1. **Frontend:** Instant one-click promotion of previous deployment in Vercel.
  2. **Backend / AI Engine:** Update ECS service to prior immutable ECR image digest (`:git-sha`).
  3. **Database:** Follow **expand-and-contract** backward-compatible migrations so code rollbacks never break schema compatibility; for catastrophic data issues, restore RDS from PITR snapshot.
