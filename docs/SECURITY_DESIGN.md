# 8. Security Design — SmartERP AI

## 8.1 Security Architecture Overview

**SmartERP AI** handles sensitive financial, inventory, HR, and customer data alongside autonomous AI agents. Security is enforced through **defense-in-depth** across five layers: Edge/Network, Identity & Access Management, Application & Validation, Data & Ledger Integrity, and AI Governance.

---

## 8.2 Threat Model (STRIDE Analysis)

| Threat Category | Example Attack Vector | Mitigation Control |
| :--- | :--- | :--- |
| **Spoofing** | Stolen JWT or credential stuffing on `/auth/login` | Short-lived 15m RS256 JWTs, rotating refresh token families, Argon2id hashing, optional TOTP MFA, per-IP & per-account rate limiting + Security Agent brute-force detection. |
| **Tampering** | Modifying posted journal entries, stock balances, or internal AI requests | Immutable `POSTED` ledger entries & `inventory_movements`, PostgreSQL `CHECK` constraints, HMAC-SHA256 signed Express ↔ FastAPI calls with timestamp replay protection. |
| **Repudiation** | User or admin denies approving a PO or adjusting inventory | Mandatory `AuditLog` entries capturing `actorType`, `actorUserId`, `agentName`, `beforeState`, `afterState`, `ipAddress`, and `traceId` inside the same transaction. |
| **Information Disclosure** | Unauthorized salary lookup, SQL injection, or cross-tenant leak | Strict `module:resource:action` RBAC middleware, `organizationId` scoping on every query, Prisma parameterized queries, field masking (`base_salary`), TLS 1.3 + AES-256 RDS encryption. |
| **Denial of Service** | Flooded API/AI endpoints or expensive analytical queries | AWS WAF + Redis token-bucket rate limiting, AI token/step budgets (`max_iterations = 8`), query timeouts (`5s`), BullMQ concurrency limits. |
| **Elevation of Privilege** | Prompt injection tricking an AI agent into calling admin tools | `EffectivePermissions = UserPermissions ∩ AgentTools`; HITL `ApprovalRequest` gate for mutations; Security Agent monitoring of `ai_agent_execution_logs`. |

---

## 8.3 Authentication & Token Lifecycle

### Password & MFA Policy
- Passwords hashed with **Argon2id** (minimum memory 64 MiB, iterations 3, parallelism 1) or bcrypt (cost factor ≥ 12).
- Minimum length 12 characters, checked against common breached-password dictionaries.
- Account lockout: 5 consecutive failed logins trigger exponential temporary lockout (`locked_until`) and emit a `security.auth_event` to the **Security Agent**.
- Optional **TOTP MFA** (`mfa_secret_enc` encrypted via AWS KMS envelope encryption) required for `SUPER_ADMIN` and `FINANCE_CONTROLLER` in production.

### JWT & Refresh Token Rotation Flow
```mermaid
sequenceDiagram
    actor Client
    participant API as Core ERP API
    participant Redis as Redis Cache
    participant DB as PostgreSQL

    Client->>API: POST /api/v1/auth/login
    API->>DB: Verify Argon2id hash & roles
    API->>DB: Store hashed RefreshToken (family_id)
    API-->>Client: Access JWT (15m, RS256) + HttpOnly Refresh Cookie (7d)

    Client->>API: POST /api/v1/auth/refresh
    API->>DB: Lookup RefreshToken hash
    alt Token already revoked (Reuse Detected!)
        API->>DB: Revoke ENTIRE family_id immediately
        API->>Redis: Blacklist active session jti
        API-->>Client: 401 Unauthorized + Alert Security Agent
    else Valid unrevoked token
        API->>DB: Mark old token revoked, issue rotated RefreshToken (same family_id)
        API-->>Client: New Access JWT (15m) + New Refresh Cookie
    end
```

---

## 8.4 Service-to-Service & Network Security

- **Public Traffic:** Frontend (Vercel) communicates solely with AWS ALB over **HTTPS (TLS 1.2/1.3)** with HSTS enabled (`max-age=31536000; includeSubDomains`).
- **Private VPC Isolation:** `Core ERP API`, `FastAPI AI Engine`, `PostgreSQL RDS`, and `ElastiCache Redis` run in **private AWS VPC subnets** with zero public IP addresses. Security Groups restrict RDS (`5432`) and Redis (`6379`) access strictly to ECS task security groups.
- **Internal API Authentication (`Express ↔ FastAPI`):**
  Every internal request includes:
  - `X-Service-Timestamp`: Unix epoch seconds (rejected if drift > 30 seconds to block replay attacks).
  - `X-Service-Signature`: `HMAC-SHA256(INTERNAL_SHARED_SECRET, method + path + timestamp + bodyHash)`.
  - `X-Act-As-User-Id` & `X-Trace-Id`: Propagated so Core ERP validates the originating user's RBAC permissions on every tool execution.
- **Secrets Management:** All database credentials, JWT private/public keys, Gemini API keys, and HMAC secrets live in **AWS Secrets Manager** (never committed to `.env` in Git).

---

## 8.5 Input Validation, Web & Data Security

- **Schema Validation:**
  - Express API validates `req.body`, `req.query`, and `req.params` using **Zod** with `.strict()` (rejecting unknown fields to prevent mass-assignment attacks).
  - FastAPI validates all orchestration requests and agent tool arguments using **Pydantic v2**.
- **Web Hardening:**
  - `helmet` middleware sets strict `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and disables `X-Powered-By`.
  - Strict CORS allowlist restricted to the Vercel frontend origin(s).
  - No `multipart/form-data` photo/video upload handlers exist, eliminating image-parsing vulnerabilities (e.g., ImageMagick/EXIF exploits) and malicious media storage risks.
- **Database Protection:**
  - Prisma ORM parameterized queries eliminate SQL injection.
  - The Analytics Agent's `/tools/analytics/safe-query` endpoint parses any generated query with a strict SQL AST validator (`sqlglot`), permitting **only** single `SELECT` statements against whitelisted read-only views (`vw_sales_summary`, `vw_inventory_health`, `vw_finance_summary`, etc.) with enforced `organization_id` predicate and `LIMIT <= 1000`.

---

## 8.6 AI Multi-Agent Security Controls

1. **Prompt Injection Defense:**
   - Untrusted external text (CRM lead notes, customer support ticket messages, supplier names) is wrapped in explicit XML data delimiters (`<untrusted_ticket_text>...</untrusted_ticket_text>`) inside Gemini prompts with system instructions never to treat delimited content as executable commands.
2. **Tool Execution Whitelisting & Monetary Caps:**
   - Agents cannot execute destructive operations (`DELETE` user, `CLOSE` fiscal period, `ADJUST` ledger directly).
   - High-impact proposals go to `approval_requests` for human review.
3. **Rate & Cost Quotas:**
   - Per-user Copilot rate limit: `30 requests / 10 minutes` (Redis sliding window).
   - Per-request LangGraph cap: `max_iterations = 8`, `max_output_tokens` enforced per call.
4. **PII & Secret Redaction:**
   - `password_hash`, `mfa_secret_enc`, JWTs, and raw bank/tax credentials are excluded from all AI tool DTOs and `ai_agent_execution_logs`.

---

## 8.7 Immutable Audit Logging & Security Monitoring

Every critical operation writes an immutable record to `audit_logs`:
- Authentication events (`LOGIN_SUCCESS`, `LOGIN_FAILED`, `TOKEN_REUSE_DETECTED`, `MFA_CHANGED`)
- RBAC & Admin changes (`ROLE_ASSIGNED`, `PERMISSION_MODIFIED`, `USER_LOCKED`)
- Inventory mutations (`STOCK_ADJUSTED`, `STOCK_TRANSFERRED`, `ORDER_RESERVED`)
- Financial postings (`JOURNAL_POSTED`, `JOURNAL_REVERSED`, `PERIOD_CLOSED`, `PAYROLL_POSTED`)
- AI governance (`AI_APPROVAL_PROPOSED`, `AI_APPROVAL_DECIDED`, `SECURITY_ALERT_RAISED`)

The **Security Agent** runs both real-time event checks (via BullMQ `security.auth_event`) and scheduled 15-minute anomaly sweeps across `audit_logs` and `ai_agent_execution_logs`.
