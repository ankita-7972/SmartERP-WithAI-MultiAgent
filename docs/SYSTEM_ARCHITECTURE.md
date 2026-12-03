# 3. System Architecture — SmartERP AI

## 3.1 Architectural Style & Design Philosophy

**SmartERP AI** adopts a **Dual-Service Modular Architecture** combining:
1. **Core ERP Service (Modular Monolith — Node.js + Express.js + Prisma ORM):** Owns all synchronous business logic, RBAC enforcement, PostgreSQL ACID transactions, financial ledger integrity, stock locking, and BullMQ job production.
2. **AI Multi-Agent Engine (Decoupled Service — Python + FastAPI + LangGraph + Gemini API):** Hosts the LangGraph Supervisor Orchestrator and 8 specialized agents, handling reasoning, forecasting, anomaly detection, and natural-language orchestration.

### Why This Architecture?
- **Strong Consistency Inside Core ERP:** Keeping Inventory, Sales, Purchase, Finance, HR, and CRM inside one transactional Express + Prisma service enables atomic cross-module database transactions (e.g., Sales Order fulfillment simultaneously deducting stock and posting COGS/Revenue journal entries) without brittle distributed 2-phase commits.
- **Best-in-Class AI Ecosystem:** Running the AI layer in Python/FastAPI unlocks native LangGraph state graphs, Pydantic structured outputs, and official Google Gemini SDK support without blocking the Node.js event loop.
- **Guarded AI Execution:** The AI Engine **never writes directly to PostgreSQL business tables**. It reads context via scoped read-only endpoints/views and executes mutations exclusively by calling authenticated Core ERP internal tool endpoints or submitting `ApprovalRequest` proposals.

---

## 3.2 High-Level System Architecture Diagram

```mermaid
flowchart TB
    subgraph ClientLayer["Client Layer (Vercel)"]
        WebApp["React.js + Tailwind CSS SPA"]
    end

    subgraph EdgeAWS["AWS Edge & Security"]
        ALB["AWS Application Load Balancer (HTTPS / TLS 1.3)"]
        WAF["AWS WAF & Rate Limiting"]
    end

    subgraph ComputeAWS["AWS Compute (ECS Fargate - Private Subnets)"]
        CoreAPI["Core ERP API\n(Node.js + Express.js + Prisma + Zod)"]
        Worker["Core ERP BullMQ Workers\n(Notifications, Ledger Sync, Scheduled Reports)"]
        AIEngine["AI Multi-Agent Engine\n(Python + FastAPI + LangGraph)"]
        AIWorker["AI Async Worker\n(Event Analysis, Anomaly Scans, Batch Forecasts)"]
    end

    subgraph DataAWS["AWS Managed Data Layer (Isolated Subnets)"]
        RDS[("PostgreSQL 16 (AWS RDS Multi-AZ)\nSystem of Record + AuditLog")]
        Redis[("Redis 7 (AWS ElastiCache)\nCache, Rate Limits, BullMQ, Agent Checkpoints")]
    end

    subgraph External["External AI Provider"]
        Gemini["Google Gemini API\n(Reasoning, Tool Calling, Structured Output)"]
    end

    WebApp -->|HTTPS REST + JWT| WAF --> ALB
    ALB --> CoreAPI
    CoreAPI <-->|Prisma ACID Transactions| RDS
    CoreAPI <-->|Cache & Enqueue Jobs| Redis
    Worker <-->|Consume BullMQ Jobs| Redis
    Worker <-->|Transactional Writes| RDS

    CoreAPI <-->|Internal mTLS / HMAC Service API| AIEngine
    AIEngine -->|Tool Execution Calls (User JWT + Service Key)| CoreAPI
    AIEngine <-->|LangGraph State / Queue| Redis
    AIWorker <-->|Consume AI Event Jobs| Redis
    AIWorker -->|Read Context / Propose Actions| CoreAPI
    AIEngine -->|LLM Inference| Gemini
    AIWorker -->|LLM Inference| Gemini
```

---

## 3.3 Component Responsibilities

| Component | Technology | Primary Responsibilities |
| :--- | :--- | :--- |
| **Web Frontend** | React.js, Tailwind CSS, React Router, TanStack Query | Role-aware UI for all 8 ERP modules, KPI charts, approval queue, and AI Copilot drawer. Hosted on **Vercel**. |
| **Core ERP API** | Node.js 20 LTS, Express.js, Prisma ORM, Zod | JWT verification, RBAC middleware, input validation, ACID transactions, double-entry posting, stock locking, audit logging, and API gateway to AI. |
| **Core ERP Worker** | Node.js + BullMQ | Processes background ERP jobs: scheduled CSV/JSON report generation, SLA breach checks, overdue invoice status transitions, and event fan-out. |
| **AI Multi-Agent Engine** | Python 3.12, FastAPI, LangGraph, Gemini API, Pydantic v2 | Hosts the Supervisor Graph and 8 specialized agents; handles synchronous user copilot queries and tool orchestration. |
| **AI Async Worker** | Python / Redis Queue Consumer | Listens for domain events (`STOCK_LOW`, `INVOICE_OVERDUE`, `LOGIN_FAILED_SPIKE`, `TICKET_CREATED`) to run proactive agent analyses. |
| **PostgreSQL (RDS)** | PostgreSQL 16 + Prisma Schema | Single relational database for all 8 modules, `AuditLog`, `ApprovalRequest`, and `AIAgentExecutionLog`. |
| **Redis (ElastiCache)** | Redis 7 | Session refresh token blocklist, dashboard KPI cache, API rate-limit counters, BullMQ queues, and LangGraph short-term conversation checkpoints. |

---

## 3.4 Core ERP Module Dependency Graph

All 8 ERP modules share one PostgreSQL schema while respecting strict domain service boundaries (modules call each other's **service interfaces**, never reaching directly into another module's internal mutation rules):

```mermaid
flowchart LR
    Dashboard["1. Dashboard"] --> Inventory["2. Inventory"]
    Dashboard --> Sales["3. Sales"]
    Dashboard --> Purchase["4. Purchase"]
    Dashboard --> Finance["5. Finance"]
    Dashboard --> HRM["6. HRM"]
    Dashboard --> CRM["7. CRM"]
    Dashboard --> Reports["8. Reports & Analytics"]

    Sales -->|Reserve / Deduct Stock| Inventory
    Sales -->|Post AR, Revenue, COGS| Finance
    Sales -->|Customer & Opportunity Link| CRM

    Purchase -->|Increment Stock via GRN| Inventory
    Purchase -->|Post AP & Inventory Asset| Finance

    HRM -->|Post Payroll Expense & Liabilities| Finance
    CRM -->|Convert Opportunity to Quote/Order| Sales
    Reports -->|Read-Only Aggregations| Inventory
    Reports -->|Read-Only Aggregations| Sales
    Reports -->|Read-Only Aggregations| Purchase
    Reports -->|Read-Only Aggregations| Finance
    Reports -->|Read-Only Aggregations| HRM
    Reports -->|Read-Only Aggregations| CRM
```

---

## 3.5 Inter-Service Communication Flows

### Flow A: Synchronous User AI Copilot Request
When a user asks: *"Check stock for SKU-104 and draft a purchase order if below reorder point."*

```mermaid
sequenceDiagram
    actor User
    participant FE as React Frontend (Vercel)
    participant API as Express Core ERP API
    participant AI as FastAPI + LangGraph Engine
    participant Gemini as Gemini API
    participant DB as PostgreSQL (RDS)

    User->>FE: Submit Copilot prompt
    FE->>API: POST /api/v1/ai/chat (Bearer JWT)
    API->>API: Verify JWT + extract userId, role, permissions
    API->>AI: POST /internal/v1/orchestrate (HMAC + userContext + traceId)
    AI->>Gemini: Supervisor routes to Inventory Agent
    AI->>API: GET /internal/v1/tools/inventory/stock?sku=SKU-104 (scoped to user)
    API->>DB: Read StockLevel & Product
    DB-->>API: Qty=12, ReorderPoint=25
    API-->>AI: Stock status response
    AI->>Gemini: Supervisor routes to Purchase Agent
    AI->>API: POST /internal/v1/tools/approvals (Draft PO Proposal)
    API->>DB: Insert ApprovalRequest (PENDING) + AuditLog
    DB-->>API: Created ApprovalRequest ID
    API-->>AI: Proposal queued for human approval
    AI-->>API: Structured Copilot response + action card
    API-->>FE: 200 OK (response + approvalRequestId)
    FE-->>User: Displays stock summary & "Approve Draft PO" card
```

### Flow B: Asynchronous Event-Driven Multi-Agent Workflow
When a Sales Order fulfillment drops a warehouse SKU below its `reorderPoint`:

```mermaid
sequenceDiagram
    participant API as Express Core ERP API
    participant DB as PostgreSQL (RDS)
    participant Q as Redis / BullMQ
    participant AIW as AI Async Worker (LangGraph)

    API->>DB: Prisma $transaction (Deduct Stock + Log InventoryMovement)
    DB-->>API: Commit OK (available = 8 <= reorderPoint = 20)
    API->>Q: Enqueue event "inventory.stock_low" { productId, warehouseId, traceId }
    Q-->>AIW: Dequeue "inventory.stock_low"
    AIW->>API: Fetch 90-day sales velocity & preferred suppliers
    AIW->>AIW: Inventory Agent + Purchase Agent calculate optimal EOQ & supplier
    AIW->>API: POST /internal/v1/tools/insights & /approvals (Create AIInsight + Draft PO ApprovalRequest)
    API->>DB: Save AIInsight + ApprovalRequest + AuditLog
```

---

## 3.6 Data Flow & Consistency Guarantees

1. **Idempotency Keys:** All financial postings, order confirmations, and BullMQ job consumers require or derive deterministic idempotency keys (`idempotencyKey`) to guarantee at-most-once mutation semantics under network retries.
2. **Pessimistic Row Locking:** Inventory reservations and deductions execute `SELECT ... FROM stock_levels WHERE id = $1 FOR UPDATE` inside `prisma.$transaction`, eliminating race conditions during concurrent checkout or fulfillment.
3. **Outbox / Event Reliability:** Domain events are enqueued to BullMQ immediately after transaction commit, with dead-letter queues (DLQ) and exponential backoff retries (`attempts: 5`).
4. **Graceful AI Degradation:** If the FastAPI AI Engine or Gemini API is unavailable or rate-limited, **100% of core ERP operations (Sales, Inventory, Purchase, Finance, HR, CRM) continue functioning normally** with zero downtime.

---

## 3.7 Extensibility Strategy (Future-Proofing)

While v1 strictly excludes photos, video, and CCTV, the architecture remains clean and extensible:
- **New ERP Modules:** Add a new domain folder in `backend/src/modules/<module>`, extend `schema.prisma`, and register module permissions in the RBAC registry.
- **New AI Agents:** Register a new LangGraph node and Pydantic tool contract in `ai-engine/app/agents/` and expose corresponding read/propose tool endpoints on the Core ERP API.
- **Multi-Tenancy Ready:** Every core entity includes an `organizationId` foreign key (defaulting to a single organization in single-tenant deployments and supporting isolated multi-tenant SaaS expansion without schema rewrites).
