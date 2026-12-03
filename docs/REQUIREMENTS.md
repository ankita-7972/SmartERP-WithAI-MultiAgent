# 2. System Requirements — SmartERP AI

This document defines the functional requirements (FR), non-functional requirements (NFR), business invariants, and scope exclusions for **SmartERP AI**.

---

## 2.1 Functional Requirements by Module

### Module 1: Dashboard
| ID | Requirement | Priority |
| :--- | :--- | :--- |
| **FR-DASH-01** | Display role-filtered executive KPIs: total revenue, gross margin, cash balance, inventory valuation, open sales orders, pending purchase orders, and overdue invoices. | Must Have |
| **FR-DASH-02** | Render an **AI Insights & Alerts Feed** surfacing prioritized recommendations from all 8 AI agents (e.g., stockout warnings, cash flow alerts, suspicious login alerts). | Must Have |
| **FR-DASH-03** | Provide an **Approval Queue Widget** allowing authorized users to approve or reject AI-proposed actions (e.g., draft Purchase Orders, leave approvals, journal adjustments) with one click and mandatory audit reason. | Must Have |
| **FR-DASH-04** | Support date-range filtering (Today, 7D, 30D, Quarter, YTD, Custom) and warehouse/department scoping. | Should Have |
| **FR-DASH-05** | Embed a contextual **AI Copilot Chat Drawer** accessible from any dashboard view for natural-language queries routed to the LangGraph Orchestrator. | Must Have |

---

### Module 2: Inventory Management
| ID | Requirement | Priority |
| :--- | :--- | :--- |
| **FR-INV-01** | Manage product/SKU catalog (SKU code, name, text description, category, unit of measure, cost price, selling price, reorder point, reorder quantity, active status). **No product photo uploads.** | Must Have |
| **FR-INV-02** | Support multiple warehouses/locations with independent `StockLevel` records (`quantityOnHand`, `quantityReserved`, `available = quantityOnHand - quantityReserved`). | Must Have |
| **FR-INV-03** | **Prevent Negative Stock:** Reject any stock deduction, reservation, or outbound transfer that would cause `quantityOnHand < 0` or `quantityReserved > quantityOnHand`. | Must Have |
| **FR-INV-04** | Record every stock change in an append-only `InventoryMovement` ledger (`PURCHASE_RECEIPT`, `SALE_DISPATCH`, `RESERVATION`, `RELEASE`, `ADJUSTMENT_IN`, `ADJUSTMENT_OUT`, `TRANSFER_IN`, `TRANSFER_OUT`) with reference document ID and actor. | Must Have |
| **FR-INV-05** | Support inter-warehouse stock transfers executed atomically (decrement source, increment destination in a single ACID transaction). | Should Have |
| **FR-INV-06** | Emit low-stock events to Redis/BullMQ whenever `available <= reorderPoint`, triggering the **Inventory Agent** and **Purchase Agent**. | Must Have |

---

### Module 3: Sales Management
| ID | Requirement | Priority |
| :--- | :--- | :--- |
| **FR-SLS-01** | Create and manage Sales Quotations (`DRAFT`, `SENT`, `ACCEPTED`, `EXPIRED`, `CONVERTED`) linked to CRM Customers. | Must Have |
| **FR-SLS-02** | Convert Quotations or create Sales Orders (`DRAFT`, `CONFIRMED`, `PARTIALLY_FULFILLED`, `FULFILLED`, `CANCELLED`). | Must Have |
| **FR-SLS-03** | On Sales Order confirmation, atomically reserve inventory (`quantityReserved += qty`) after verifying sufficient available stock across selected warehouse(s). | Must Have |
| **FR-SLS-04** | On Sales Order fulfillment/dispatch, atomically deduct `quantityOnHand` and `quantityReserved`, create `InventoryMovement` (`SALE_DISPATCH`), and calculate COGS. | Must Have |
| **FR-SLS-05** | Generate Customer Invoices from fulfilled or confirmed Sales Orders and automatically post double-entry AR/Revenue/Tax/COGS journal entries in Finance. | Must Have |
| **FR-SLS-06** | Record customer payments (full or partial) against Invoices, updating invoice status (`UNPAID`, `PARTIAL`, `PAID`, `OVERDUE`) and posting cash/AR journal entries. | Must Have |

---

### Module 4: Purchase Management
| ID | Requirement | Priority |
| :--- | :--- | :--- |
| **FR-PUR-01** | Maintain Supplier profiles (legal name, tax ID, text address, payment terms, lead time days, currency, rating, status). | Must Have |
| **FR-PUR-02** | Create Purchase Requisitions (manual or AI-drafted by Purchase Agent) and convert approved requisitions into Purchase Orders (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `SENT`, `PARTIALLY_RECEIVED`, `RECEIVED`, `CANCELLED`). | Must Have |
| **FR-PUR-03** | Enforce approval thresholds on Purchase Orders based on total amount and user role. | Must Have |
| **FR-PUR-04** | Record Goods Receipt Notes (GRN) against approved POs, atomically incrementing `StockLevel.quantityOnHand` and logging `PURCHASE_RECEIPT` movements. | Must Have |
| **FR-PUR-05** | Record Supplier Bills and perform automated **3-Way Matching** (PO vs. GRN vs. Supplier Bill) before posting Accounts Payable journal entries. | Must Have |

---

### Module 5: Finance Management
| ID | Requirement | Priority |
| :--- | :--- | :--- |
| **FR-FIN-01** | Maintain a hierarchical Chart of Accounts (`ASSET`, `LIABILITY`, `EQUITY`, `REVENUE`, `EXPENSE`) with system-protected control accounts (e.g., AR, AP, Inventory Asset, Cash). | Must Have |
| **FR-FIN-02** | Enforce strict **Double-Entry Accounting**: every `JournalEntry` must contain at least two `JournalLine` items where $\sum \text{debit} = \sum \text{credit}$ and $\sum \text{debit} > 0$. | Must Have |
| **FR-FIN-03** | Posted journal entries (`POSTED`) must be immutable; corrections require a linked reversal entry (`REVERSED` + counter-entry). | Must Have |
| **FR-FIN-04** | Manage operational expenses (text descriptions, category, vendor, amount, tax, approval workflow) with automated GL posting upon approval. **No receipt photo uploads.** | Must Have |
| **FR-FIN-05** | Generate real-time Trial Balance, Profit & Loss (Income Statement), Balance Sheet, and AR/AP Aging schedules for any fiscal period. | Must Have |
| **FR-FIN-06** | Support fiscal period locking (`OPEN`, `CLOSED`) to prevent backdated postings into closed accounting periods. | Should Have |

---

### Module 6: Human Resource Management (HRM)
| ID | Requirement | Priority |
| :--- | :--- | :--- |
| **FR-HR-01** | Manage Departments and Employee records (employee code, full name, work email, job title, hire date, employment type, base salary, manager, status). **No employee photo uploads.** | Must Have |
| **FR-HR-02** | Record text/timestamp-based Attendance logs (check-in/check-out timestamps, work mode, hours worked, status: `PRESENT`, `ABSENT`, `LATE`, `HALF_DAY`). | Must Have |
| **FR-HR-03** | Manage Leave Requests (`ANNUAL`, `SICK`, `UNPAID`, `OTHER`) with automatic leave-balance checks and manager approval workflow. | Must Have |
| **FR-HR-04** | Execute monthly/periodic Payroll Runs: compute gross pay, deductions, net pay, generate structured `Payslip` records, and upon approval post salary expense/payable journal entries to Finance. | Must Have |

---

### Module 7: Customer Relationship Management (CRM)
| ID | Requirement | Priority |
| :--- | :--- | :--- |
| **FR-CRM-01** | Manage Leads (`NEW`, `CONTACTED`, `QUALIFIED`, `DISQUALIFIED`, `CONVERTED`) and convert qualified leads into Customer and Opportunity records. | Must Have |
| **FR-CRM-02** | Manage Sales Pipeline Opportunities with stages (`DISCOVERY`, `PROPOSAL`, `NEGOTIATION`, `WON`, `LOST`), expected value, probability, and close date. | Must Have |
| **FR-CRM-03** | Log text-based customer interactions (calls, emails, meetings notes) linked to Leads, Customers, or Opportunities. | Must Have |
| **FR-CRM-04** | Manage text-based Customer Support Tickets (`OPEN`, `IN_PROGRESS`, `WAITING_CUSTOMER`, `RESOLVED`, `CLOSED`), priority (`LOW`, `MEDIUM`, `HIGH`, `URGENT`), SLA deadlines, and threaded text `TicketMessage` replies. | Must Have |

---

### Module 8: Reports & Analytics
| ID | Requirement | Priority |
| :--- | :--- | :--- |
| **FR-RPT-01** | Provide pre-built parameterized reports across Sales, Inventory, Procurement, Finance, HR, and CRM. | Must Have |
| **FR-RPT-02** | Export reports in **CSV, JSON, or structured plain-text/Markdown** formats; track all report runs in `ReportExecution`. | Must Have |
| **FR-RPT-03** | Support scheduled recurring reports executed asynchronously via BullMQ. | Should Have |
| **FR-RPT-04** | Allow natural-language ad-hoc analytics queries via the **Analytics Agent**, returning structured tables, chart specs, and narrative explanations. | Must Have |

---

### Cross-Cutting: AI Multi-Agent System & Governance
| ID | Requirement | Priority |
| :--- | :--- | :--- |
| **FR-AI-01** | Route user copilot prompts and system events through the LangGraph Orchestrator to one or more of the 8 specialized agents. | Must Have |
| **FR-AI-02** | Enforce RBAC scoping: an AI agent acting on behalf of a user can only read data and propose/execute tools permitted by that user's roles/permissions. | Must Have |
| **FR-AI-03** | High-impact agent actions (creating POs above threshold, posting journal entries, approving payroll, locking user accounts) must enter `ApprovalRequest` (`PENDING`) rather than executing silently. | Must Have |
| **FR-AI-04** | Log every AI session, agent invocation, tool call, latency, token usage, and outcome in `AIAgentExecutionLog` and `AuditLog`. | Must Have |

---

## 2.2 Non-Functional Requirements (NFR)

| Category | ID | Target / Specification |
| :--- | :--- | :--- |
| **Performance** | **NFR-PERF-01** | Standard REST CRUD API endpoints: p95 latency < 250 ms under normal load. |
| **Performance** | **NFR-PERF-02** | Dashboard KPI endpoints (Redis-cached): p95 latency < 150 ms. |
| **Performance** | **NFR-PERF-03** | AI Copilot first-token / initial orchestration response < 3.0 s; multi-agent workflows streamed or handled asynchronously via BullMQ + polling/SSE. |
| **Scalability** | **NFR-SCAL-01** | Stateless Express.js API and FastAPI AI Engine containers capable of horizontal auto-scaling on AWS ECS Fargate. |
| **Availability** | **NFR-AVAIL-01** | 99.9% uptime SLA target in production using Multi-AZ AWS RDS PostgreSQL and Redis ElastiCache replication. |
| **Consistency** | **NFR-CONS-01** | 100% ACID compliance for stock updates, order confirmations, and financial ledger postings. Zero tolerance for negative inventory or unbalanced journals. |
| **Security** | **NFR-SEC-01** | TLS 1.2+ in transit, AES-256 at rest (RDS/ElastiCache/Secrets Manager), Argon2id or bcrypt (cost ≥ 12) password hashing, short-lived JWT access tokens (15m) + rotated refresh tokens (7d). |
| **Auditability** | **NFR-AUD-01** | 100% of state-changing business operations and security events logged in immutable `AuditLog` with correlation/trace IDs, retained ≥ 7 years for financial compliance. |
| **Validation** | **NFR-VAL-01** | Strict schema validation on all inputs (Zod in Express, Pydantic v2 in FastAPI) returning standardized machine-readable error envelopes. |
| **Maintainability** | **NFR-MAINT-01** | Modular domain separation, TypeScript/typed Python conventions, automated test gates ≥ 80% critical path coverage, and schema-first Prisma migrations. |

---

## 2.3 Hard Business Invariants

1. **Non-Negative Stock Invariant:** At all times, `StockLevel.quantityOnHand >= 0`, `StockLevel.quantityReserved >= 0`, and `StockLevel.quantityOnHand >= StockLevel.quantityReserved`.
2. **Double-Entry Accounting Invariant:** Every `JournalEntry` with status `POSTED` must satisfy $\sum_{i} \text{debit}_i = \sum_{i} \text{credit}_i$ with precision to 2 decimal places (`DECIMAL(18,2)`).
3. **Immutable Ledger Invariant:** Posted `JournalEntry` rows and `InventoryMovement` rows are never updated or deleted; corrections use compensating/reversal entries.
4. **Single Mutation Boundary:** AI agents cannot issue raw `INSERT`/`UPDATE`/`DELETE` SQL statements against PostgreSQL; all mutations flow through Express.js transactional domain services.

---

## 2.4 Explicit Restrictions (Out of Scope)

The following capabilities are **explicitly excluded** from SmartERP AI by design:
- **No Photo Upload Features:** No image upload endpoints, S3 media buckets for photos, product galleries, profile pictures, or receipt image OCR.
- **No Video Processing:** No video upload, storage, streaming, or computer vision analysis.
- **No CCTV Monitoring:** No IP camera integrations, live video feeds, or physical surveillance features.
- **Text-Only Data Scope:** All ERP workflows, support threads, audit records, report exports, and AI interactions operate strictly on structured relational data and text.
