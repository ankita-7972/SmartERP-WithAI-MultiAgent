# 9. Development Roadmap — SmartERP AI

## 9.1 Delivery Strategy

**SmartERP AI** will be built incrementally across **7 structured phases** (~18–20 weeks total for full production readiness), prioritizing the transactional ERP core and data invariants before layering on the multi-agent AI capabilities.

```mermaid
flowchart LR
    P0["Phase 0\nSetup & Infra\n(W1-2)"] --> P1["Phase 1\nAuth, RBAC & Audit\n(W3-4)"]
    P1 --> P2["Phase 2\nInventory, Purchase & Finance\n(W5-8)"]
    P2 --> P3["Phase 3\nSales, CRM & HRM\n(W9-11)"]
    P3 --> P4["Phase 4\nDashboard, Reports & BullMQ\n(W12-13)"]
    P4 --> P5["Phase 5\nLangGraph AI Agents\n(W14-17)"]
    P5 --> P6["Phase 6\nSecurity & QA Hardening\n(W18-19)"]
    P6 --> P7["Phase 7\nProduction Launch\n(W20)"]
```

---

## 9.2 Phase-by-Phase Plan & Milestones

### Phase 0: Repository, Tooling & Infrastructure Foundation (Weeks 1–2)
- **Objectives:** Establish monorepo layout, local Docker Compose (PostgreSQL 16 + Redis 7), linting/formatting, CI checks, and baseline Prisma schema.
- **Deliverables:**
  - `/frontend` (React + Vite + Tailwind CSS), `/backend` (Node.js + Express + TypeScript + Prisma), `/ai-engine` (Python + FastAPI + LangGraph + Poetry/uv).
  - Initial `schema.prisma` with UUID, `DECIMAL(18,2)`, and custom SQL migration for PostgreSQL `CHECK` constraints and double-entry trigger.
  - Standardized Express error handler, Zod validation middleware, and structured JSON logger (`traceId`).
- **Exit Criteria:** Local dev stack boots cleanly; initial Prisma migration applies and passes constraint smoke tests.

### Phase 1: Authentication, RBAC & Audit Core (Weeks 3–4)
- **Objectives:** Build secure identity, session lifecycle, permission enforcement, and audit logging.
- **Deliverables:**
  - Auth endpoints (`/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/me`) with Argon2id, RS256 JWT, and refresh token family reuse detection.
  - Seeded system roles (`SUPER_ADMIN` through `EMPLOYEE`) and permission registry (`module:resource:action`).
  - Transactional `AuditLogService` and Admin user/role management APIs + React UI pages.
- **Exit Criteria:** 100% of RBAC integration tests pass; failed logins and role edits appear in `audit_logs`.

### Phase 2: Inventory, Purchase & Finance Core Ledger (Weeks 5–8)
- **Objectives:** Implement the three foundational accounting and stock-integrity modules.
- **Deliverables:**
  - **Inventory:** Products, Warehouses, `StockLevel` (`FOR UPDATE` locking), `InventoryMovement` ledger, adjustments, transfers, low-stock Redis event emission.
  - **Finance:** Chart of Accounts, Fiscal Periods, `JournalEntry` + `JournalLine` posting engine, immutable reversals, Expenses (text-only), Trial Balance / P&L / Balance Sheet.
  - **Purchase:** Suppliers, Requisitions, POs with tiered approval, Goods Receipts (GRN incrementing stock + GRNI accounting), Supplier Bills with 3-way matching.
- **Exit Criteria:** Concurrent stock deduction tests prove zero negative stock; unbalanced journals are rejected at both service and DB levels.

### Phase 3: Sales, CRM & HRM Modules (Weeks 9–11)
- **Objectives:** Complete customer-facing revenue cycles and internal workforce operations.
- **Deliverables:**
  - **CRM:** Leads, Lead conversion, Opportunities pipeline, text-only Interactions, Support Tickets with SLA tracking & text threads.
  - **Sales:** Quotations, Sales Orders (atomic stock reservation on confirm, COGS + Revenue + AR posting on fulfill), Invoices, Payments.
  - **HRM:** Departments, Employees (salary masking), Attendance logs, Leave Balances & Approvals, Payroll Runs + Payslips posting to Finance.
- **Exit Criteria:** End-to-end Quote → Order → Fulfill → Invoice → Payment → GL Balance Sheet reconciliation passes with zero rounding drift.

### Phase 4: Dashboard, Reports & Async Worker Engine (Weeks 12–13)
- **Objectives:** Unify operational visibility and asynchronous background processing.
- **Deliverables:**
  - BullMQ worker queues for scheduled CSV/JSON/text reports, SLA breach monitors, and overdue invoice transitions.
  - Redis-cached Executive & Role-scoped Dashboard KPIs + Approval Queue UI (`/dashboard/approvals`).
  - Pre-built report library across all modules (no image/video attachments).
- **Exit Criteria:** Scheduled reports generate asynchronously; Dashboard p95 response < 150 ms under cache.

### Phase 5: AI Multi-Agent System (Weeks 14–17)
- **Objectives:** Build and integrate the FastAPI + LangGraph + Gemini API multi-agent engine.
- **Deliverables:**
  - HMAC-authenticated Express ↔ FastAPI gateway and Internal Tool Endpoints (`/internal/v1/tools/*`).
  - LangGraph Supervisor Graph with Redis checkpointing and RBAC tool filtering.
  - **Wave 1 Agents (Weeks 14–15):** Inventory Agent, Purchase Agent, Sales Agent, Finance Agent + `ApprovalRequest` HITL flow.
  - **Wave 2 Agents (Weeks 16–17):** HR Agent, Customer Support Agent, Analytics Agent (AST-validated SQL views), Security Agent + AI Async Worker.
  - React Copilot Chat Drawer + AI Insights Feed UI.
- **Exit Criteria:** All 8 agents pass golden evaluation datasets, RBAC isolation tests (zero privilege escalation), and HITL approval tests.

### Phase 6: Security Hardening, Performance & QA (Weeks 18–19)
- **Objectives:** Execute full end-to-end verification, load testing, and security audits.
- **Deliverables:**
  - Automated Playwright E2E suite, k6 load testing on inventory locking and dashboard endpoints.
  - Prompt injection red-teaming, OWASP API Top 10 audit, dependency vulnerability scans.
- **Exit Criteria:** Zero critical/high security findings; invariant stress tests pass under 100 concurrent checkout threads.

### Phase 7: Staging & Production Deployment (Week 20)
- **Objectives:** Provision production Vercel & AWS environments and go live.
- **Deliverables:**
  - Terraform/IaC provisioning for AWS VPC, ECS Fargate, RDS Multi-AZ, ElastiCache Redis, ALB, WAF, and CloudWatch alarms.
  - Vercel production deployment for React SPA with automated CI/CD pipelines.
  - Production smoke tests, backup/restore drill, and operational runbooks verified.
- **Exit Criteria:** Production health checks green, monitoring dashboards active, DR restore verified.

---

## 9.3 Module Dependency & Risk Mitigation Matrix

| Risk | Likelihood | Impact | Mitigation |
| :--- | :---: | :---: | :--- |
| Concurrent inventory overselling | Medium | High | Pessimistic `FOR UPDATE` row locking + PostgreSQL `CHECK` constraint verified in Phase 2 load tests. |
| LLM hallucinating financial figures | Medium | High | Deterministic math in Python/Node services; tool-grounded prompt rules; HITL `ApprovalRequest` before posting. |
| Gemini API latency or quota outage | Medium | Medium | Timeouts + circuit breaker in FastAPI; Core ERP operates 100% independently of AI availability. |
| Scope creep into media uploads | Low | Medium | Architecture & Zod schemas explicitly prohibit photo/video/CCTV endpoints; PR review gate enforced. |
