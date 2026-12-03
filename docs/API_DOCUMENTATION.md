# 5. API Documentation — SmartERP AI

## 5.1 API Design Standards

- **Base URL (Public Core ERP):** `https://api.smarterp-ai.example.com/api/v1`
- **Base URL (Internal AI Engine):** `http://ai-engine.internal:8000/internal/v1` (private VPC only, authenticated via HMAC service signature + propagated user context)
- **Content-Type:** `application/json; charset=utf-8` (Report downloads also support `text/csv` and `text/plain`).
- **Authentication:** `Authorization: Bearer <access_token>` (JWT). Refresh tokens use `HttpOnly`, `Secure`, `SameSite=Strict` cookies or explicit rotation payload.
- **Idempotency:** State-critical `POST` endpoints (order confirmation, payment recording, journal posting) accept an `Idempotency-Key` header.
- **Strict Media Restriction:** Multipart file/photo/video upload endpoints (`multipart/form-data` for images/videos) are **not implemented** anywhere in the API.

### Standard Response Envelope

**Success Response (`200 OK`, `201 Created`):**
```json
{
  "success": true,
  "data": {},
  "meta": {
    "traceId": "tr_01JEC9X7K2M9W4...",
    "timestamp": "2026-12-03T09:30:00.000Z",
    "pagination": {
      "page": 1,
      "limit": 20,
      "totalItems": 142,
      "totalPages": 8
    }
  }
}
```

**Error Response (`4xx` / `5xx`):**
```json
{
  "success": false,
  "error": {
    "code": "ERR_INSUFFICIENT_STOCK",
    "message": "Insufficient available stock for SKU-104 in Warehouse WH-MAIN.",
    "details": [
      {
        "field": "items[0].quantity",
        "issue": "Requested 50, available 12"
      }
    ],
    "traceId": "tr_01JEC9X7K2M9W4..."
  }
}
```

### Standard Error Codes
| HTTP Status | Error Code | Description |
| :--- | :--- | :--- |
| `400` | `ERR_VALIDATION_FAILED` | Zod / Pydantic input validation failed. |
| `401` | `ERR_UNAUTHORIZED` | Missing, expired, or invalid JWT access token. |
| `403` | `ERR_FORBIDDEN` | User role lacks required `module:resource:action` permission. |
| `404` | `ERR_NOT_FOUND` | Requested entity does not exist or is soft-deleted. |
| `409` | `ERR_INSUFFICIENT_STOCK` | Stock operation would result in negative available/on-hand stock. |
| `409` | `ERR_UNBALANCED_JOURNAL` | Journal entry debits do not equal credits. |
| `409` | `ERR_PERIOD_CLOSED` | Attempted financial posting into a closed fiscal period. |
| `409` | `ERR_THREE_WAY_MISMATCH` | Supplier bill quantities/prices mismatch PO and GRN beyond tolerance. |
| `422` | `ERR_APPROVAL_REQUIRED` | Action requires manager/controller approval via `ApprovalRequest`. |
| `429` | `ERR_RATE_LIMITED` | Rate limit exceeded; inspect `Retry-After` header. |

---

## 5.2 Authentication & Session Endpoints (`/api/v1/auth`)

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | Public | Authenticate with email + password (+ optional TOTP code); returns access token & sets refresh cookie. |
| `POST` | `/auth/refresh` | Refresh Token | Rotate refresh token and issue a fresh 15-minute access token. |
| `POST` | `/auth/logout` | Authenticated | Revoke current refresh token family and clear cookie. |
| `GET` | `/auth/me` | Authenticated | Return current user profile, assigned roles, and effective permission codes. |

**Example `POST /api/v1/auth/login` Request & Response:**
```json
// Request
{
  "email": "controller@acme.com",
  "password": "StrongPassword!23"
}

// 200 OK Response
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOiJSUzI1NiIs...",
    "expiresInSeconds": 900,
    "user": {
      "id": "usr_8f12...",
      "fullName": "Elena Vance",
      "roles": ["FINANCE_CONTROLLER"],
      "permissions": ["finance:journal:read", "finance:journal:post", "dashboard:read"]
    }
  }
}
```

---

## 5.3 Dashboard & Approvals Endpoints (`/api/v1/dashboard`)

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/dashboard/summary?range=30d` | `dashboard:kpi:read` | Returns role-filtered KPIs (cached in Redis for 60s). |
| `GET` | `/dashboard/insights?status=OPEN` | `ai:insight:read` | Lists prioritized `AIInsight` alerts across authorized modules. |
| `GET` | `/dashboard/approvals?status=PENDING` | `approval:request:read` | Lists pending human/AI `ApprovalRequest` items for the user's authority level. |
| `POST` | `/dashboard/approvals/:id/decision` | `approval:request:decide` | Approve or reject a pending proposal (`APPROVE` executes downstream service atomically). |

---

## 5.4 Inventory Endpoints (`/api/v1/inventory`)

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/inventory/products` | `inventory:product:read` | List/search products with aggregated stock levels. |
| `POST` | `/inventory/products` | `inventory:product:write` | Create SKU (text metadata, pricing, reorder thresholds—no images). |
| `GET` | `/inventory/stock?warehouseId=...` | `inventory:stock:read` | View `quantityOnHand`, `quantityReserved`, and `available` per warehouse. |
| `POST` | `/inventory/adjustments` | `inventory:stock:adjust` | Adjust stock up or down with mandatory reason; rejects negative result (`409`). |
| `POST` | `/inventory/transfers` | `inventory:stock:transfer` | Atomically transfer stock between two warehouses. |
| `GET` | `/inventory/movements?productId=...` | `inventory:movement:read` | Paginated immutable `InventoryMovement` audit ledger. |

**Example `POST /api/v1/inventory/adjustments` Request:**
```json
{
  "productId": "prod_a12b...",
  "warehouseId": "wh_main...",
  "adjustmentType": "ADJUSTMENT_OUT",
  "quantity": 5,
  "reason": "Damaged units written off during cycle count #CC-2026-12"
}
```

---

## 5.5 Sales Endpoints (`/api/v1/sales`)

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/sales/quotations` | `sales:quotation:write` | Create sales quotation linked to a CRM customer. |
| `POST` | `/sales/orders` | `sales:order:write` | Create draft sales order. |
| `POST` | `/sales/orders/:id/confirm` | `sales:order:confirm` | Confirm order and atomically reserve stock (`FOR UPDATE`). |
| `POST` | `/sales/orders/:id/fulfill` | `sales:order:fulfill` | Dispatch goods, deduct stock, log `SALE_DISPATCH`, and generate invoice/COGS entry. |
| `GET` | `/sales/invoices` | `sales:invoice:read` | List invoices with aging and payment status. |
| `POST` | `/sales/payments` | `sales:payment:write` | Record customer payment against invoice and post Cash/AR journal entry. |

---

## 5.6 Purchase Endpoints (`/api/v1/purchase`)

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/purchase/suppliers` | `purchase:supplier:read` | List and filter supplier profiles. |
| `POST` | `/purchase/orders` | `purchase:order:write` | Create a Purchase Order (from requisition or AI draft). |
| `POST` | `/purchase/orders/:id/approve` | `purchase:order:approve` | Approve PO (checks role amount limit). |
| `POST` | `/purchase/goods-receipts` | `purchase:grn:write` | Record GRN against PO; atomically increments `StockLevel` and posts Inventory/GRNI entry. |
| `POST` | `/purchase/bills` | `purchase:bill:write` | Submit supplier bill; runs automated 3-way match (PO vs GRN vs Bill). |

---

## 5.7 Finance Endpoints (`/api/v1/finance`)

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/finance/accounts` | `finance:account:read` | Retrieve hierarchical Chart of Accounts with live balances. |
| `POST` | `/finance/journal-entries` | `finance:journal:write` | Create and optionally post a double-entry journal (`SUM(debit) == SUM(credit)`). |
| `POST` | `/finance/journal-entries/:id/reverse` | `finance:journal:post` | Create an immutable reversing journal entry for a `POSTED` entry. |
| `POST` | `/finance/expenses` | `finance:expense:write` | Submit text-based expense record for approval (no receipt photos). |
| `GET` | `/finance/reports/trial-balance` | `finance:report:read` | Generate Trial Balance (`?from=2026-01-01&to=2026-12-31`). |
| `GET` | `/finance/reports/pnl` | `finance:report:read` | Generate Profit & Loss statement. |
| `GET` | `/finance/reports/balance-sheet` | `finance:report:read` | Generate Balance Sheet as of a specified date. |

**Example `POST /api/v1/finance/journal-entries` Request:**
```json
{
  "entryDate": "2026-12-03",
  "description": "Record monthly office utilities expense",
  "postImmediately": true,
  "lines": [
    { "accountId": "acc_utilities_6100", "debit": "450.00", "credit": "0.00", "description": "Electricity Nov" },
    { "accountId": "acc_ap_2000", "debit": "0.00", "credit": "450.00", "description": "Payable to GridCo" }
  ]
}
```

---

## 5.8 HRM Endpoints (`/api/v1/hr`)

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/hr/employees` | `hr:employee:read` | List employees (salary fields masked unless `hr:payroll:read` granted). |
| `POST` | `/hr/employees` | `hr:employee:write` | Onboard new employee record (text profile only). |
| `POST` | `/hr/attendance` | `hr:attendance:write` | Log check-in / check-out timestamps. |
| `POST` | `/hr/leave-requests` | `hr:leave:request` | Submit leave request; validates `leave_balances`. |
| `POST` | `/hr/leave-requests/:id/decide` | `hr:leave:approve` | Approve or reject leave request; updates balance atomically. |
| `POST` | `/hr/payroll-runs` | `hr:payroll:write` | Generate draft payroll run and individual `Payslip` calculations. |
| `POST` | `/hr/payroll-runs/:id/post` | `hr:payroll:approve` | Approve payroll run and post Salary Expense/Payable journal entry to Finance. |

---

## 5.9 CRM Endpoints (`/api/v1/crm`)

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/crm/leads` | `crm:lead:write` | Create lead record. |
| `POST` | `/crm/leads/:id/convert` | `crm:lead:convert` | Convert lead into `Customer` and optional `Opportunity`. |
| `PATCH` | `/crm/opportunities/:id/stage` | `crm:opportunity:write` | Advance opportunity pipeline stage (`DISCOVERY` → `WON`/`LOST`). |
| `POST` | `/crm/tickets` | `crm:ticket:write` | Create text-based customer support ticket with auto-calculated SLA deadline. |
| `POST` | `/crm/tickets/:id/messages` | `crm:ticket:reply` | Append text reply or internal note to support ticket thread. |

---

## 5.10 Reports & Analytics Endpoints (`/api/v1/reports`)

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/reports/definitions` | `reports:read` | List available pre-built and scheduled report templates. |
| `POST` | `/reports/execute` | `reports:execute` | Run report synchronously or queue large export via BullMQ (`CSV`, `JSON`, `TEXT`). |
| `GET` | `/reports/executions/:id` | `reports:read` | Poll execution status and retrieve structured text/CSV/JSON payload. |

---

## 5.11 AI Copilot & Internal Agent Tool Endpoints

### Public Copilot Gateway (Core ERP API → FastAPI)
| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/ai/chat` | `ai:copilot:use` | Send natural-language prompt (with `conversationId` & `activeModule`); returns assistant narrative, structured cards, and any created `approvalRequestId`. |
| `GET` | `/api/v1/ai/conversations/:id` | `ai:copilot:use` | Retrieve chat history and agent trace metadata for a user's conversation. |

### Internal FastAPI Orchestration Contract (`ai-engine`)
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/internal/v1/orchestrate` | HMAC Service Key | Receives `{ traceId, organizationId, userContext: { userId, roles, permissions }, conversationId, message }`; invokes LangGraph Supervisor. |
| `POST` | `/internal/v1/events/analyze` | HMAC Service Key | Triggered by AI Async Worker for domain events (`inventory.stock_low`, `security.anomaly_check`). |

### Internal Core ERP Tool Endpoints (Called by AI Agents)
Every tool call from the AI Engine passes `X-Service-Signature` + `X-Act-As-User-Id` so Core ERP enforces the invoking user's RBAC permissions:
- `GET /internal/v1/tools/inventory/stock`
- `GET /internal/v1/tools/sales/velocity`
- `GET /internal/v1/tools/purchase/suppliers/recommended`
- `GET /internal/v1/tools/finance/cashflow-summary`
- `GET /internal/v1/tools/hr/leave-eligibility`
- `GET /internal/v1/tools/crm/ticket-context`
- `POST /internal/v1/tools/analytics/safe-query` (whitelisted read-only parameterized SQL views only)
- `GET /internal/v1/tools/security/audit-feed`
- `POST /internal/v1/tools/approvals` (queues state-changing proposals into `approval_requests`)
- `POST /internal/v1/tools/insights` (persists `ai_insights` alerts)
