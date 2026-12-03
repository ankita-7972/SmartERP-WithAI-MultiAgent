# 1. Project Overview — SmartERP AI

## 1.1 Executive Summary

**SmartERP AI** is an integrated, AI-powered Multi-Agent Enterprise Resource Planning (ERP) system engineered to unify core business operations—Inventory, Sales, Purchasing, Finance, Human Resources, CRM, Executive Dashboards, and Analytics—into a single consistent platform augmented by autonomous and human-assisted AI agents.

Traditional ERP systems act as passive systems of record: users manually enter orders, reconcile ledgers, monitor stock levels, and build reports. **SmartERP AI** elevates the ERP from a passive database into an active operational partner. Built on a strict transactional core (**Node.js + Express.js + PostgreSQL + Prisma ORM**) paired with an orchestrated **LangGraph + Gemini API** multi-agent layer (**Python + FastAPI**), the platform guarantees financial and inventory accuracy while automating forecasting, procurement drafting, anomaly detection, HR assistance, and customer support triage.

---

## 1.2 Problem Statement

Businesses of all sizes suffer from three recurring operational gaps:
1. **Fragmented Data Silos:** Inventory, sales, accounting, and CRM often live in disconnected tools, causing stockouts, overselling, delayed invoicing, and reconciliation errors.
2. **Reactive Decision-Making:** Managers discover low stock, overdue receivables, vendor delays, or budget overruns only after financial impact has occurred.
3. **High Operational Overhead:** Repetitive administrative workflows—drafting purchase orders, categorizing expenses, answering routine employee/customer queries, and compiling cross-module reports—consume skilled staff time.

**SmartERP AI** solves these problems by combining a unified relational data model with specialized, collaborative AI agents that continuously analyze live ERP state and execute guarded or approval-gated workflows.

---

## 1.3 Target Users & Business Tiers

| Segment | Typical Profile | Primary Value Delivered |
| :--- | :--- | :--- |
| **Small Businesses (10–50 staff)** | Growing retail, wholesale, or service firms outgrowing spreadsheets | Turnkey unified inventory/sales/finance tracking without needing dedicated ERP administrators; AI copilot replaces manual reporting. |
| **Medium Businesses (50–250 staff)** | Multi-warehouse distributors, regional manufacturers, B2B agencies | Automated reorder recommendations, multi-step purchase approvals, CRM-to-invoice automation, and role-based department segregation. |
| **Large Businesses (250+ staff)** | Multi-department enterprises with strict compliance and audit needs | Granular RBAC, immutable audit trails, double-entry accounting controls, Security Agent anomaly monitoring, and high-throughput async job processing. |

### Key User Personas
- **Executive / Business Owner:** Monitors real-time cash flow, revenue, inventory valuation, and AI-synthesized strategic alerts via the Dashboard and Analytics Agent.
- **Operations & Warehouse Manager:** Manages stock movements, reorder thresholds, and inbound/outbound fulfillment without risking negative stock.
- **Sales & CRM Representative:** Tracks leads, opportunities, quotes, sales orders, and support tickets with AI-assisted prioritization and order drafting.
- **Procurement Officer:** Manages suppliers, RFQs, purchase orders, and goods receipts guided by Purchase Agent lead-time and price-variance insights.
- **Finance Controller / Accountant:** Oversees the Chart of Accounts, general ledger journal entries, accounts payable/receivable, and compliance audits.
- **HR Manager:** Manages employee profiles, attendance, leave requests, and payroll runs with automated policy checks.
- **System / Security Administrator:** Governs user roles, RBAC policies, session health, and Security Agent alerts.

---

## 1.4 Core ERP Modules

SmartERP AI consists of **eight tightly integrated modules** sharing one PostgreSQL database:

| # | Module | Core Responsibilities | Primary Data Entities |
| :--- | :--- | :--- | :--- |
| 1 | **Dashboard** | Executive KPI aggregation, real-time operational widgets, pending approvals, and AI insight feed. | Aggregated views across all modules, `AIInsight`, `ApprovalRequest` |
| 2 | **Inventory Management** | SKU catalog, multi-warehouse stock tracking, stock reservations, immutable stock movement ledger, reorder alerts. | `Product`, `Warehouse`, `StockLevel`, `InventoryMovement` |
| 3 | **Sales Management** | Quotations, sales orders, stock reservation on confirmation, fulfillment/shipment tracking, customer invoicing. | `SalesOrder`, `SalesOrderItem`, `Invoice`, `Payment` |
| 4 | **Purchase Management** | Supplier directory, purchase requisitions, purchase orders (PO), goods receipt notes (GRN), vendor bills. | `Supplier`, `PurchaseOrder`, `PurchaseOrderItem`, `GoodsReceipt` |
| 5 | **Finance Management** | Chart of Accounts, double-entry journal entries, AP/AR sub-ledgers, expense tracking, financial statements (P&L, Balance Sheet, Trial Balance). | `Account`, `JournalEntry`, `JournalLine`, `Expense` |
| 6 | **Human Resource Management (HRM)** | Employee directory, department structure, attendance logs, leave management, payroll calculation & disbursement records. | `Department`, `Employee`, `AttendanceRecord`, `LeaveRequest`, `PayrollRun`, `Payslip` |
| 7 | **Customer Relationship Management (CRM)** | Leads, customer accounts, sales pipeline opportunities, interaction logs, text-based support tickets & SLA tracking. | `Customer`, `Lead`, `Opportunity`, `SupportTicket`, `TicketMessage` |
| 8 | **Reports & Analytics** | Cross-module operational/financial reporting, scheduled report exports (CSV/JSON/text), cohort/trend analysis, natural-language BI queries. | `ReportDefinition`, `ReportExecution`, materialized/analytical queries |

---

## 1.5 AI Multi-Agent System Overview

SmartERP AI embeds **eight specialized AI agents** orchestrated via a **LangGraph Supervisor Graph** running on Python/FastAPI with the Gemini API:

1. **Inventory Agent:** Monitors stock velocity, detects stockout risks, prevents overselling anomalies, and triggers reorder proposals.
2. **Sales Agent:** Scores pipeline leads, drafts quotations, recommends cross-sell/upsell bundles based on order history, and flags margin risks.
3. **Purchase Agent:** Evaluates supplier reliability/pricing, generates draft POs from inventory reorder signals, and checks invoice-to-PO/GRN discrepancies (3-way match).
4. **Finance Agent:** Validates journal entries, flags cash-flow bottlenecks, categorizes text-based expenses, and reconciles AR/AP aging.
5. **HR Agent:** Automates leave-balance eligibility checks, detects attendance anomalies, assists with payroll pre-flight validation, and answers HR policy queries.
6. **Customer Support Agent:** Triages text-based support tickets, drafts context-aware responses using CRM/Sales/Inventory data, and routes escalations.
7. **Analytics Agent:** Translates natural-language executive questions into safe read-only analytical queries, correlates cross-module KPIs, and produces narrative summaries.
8. **Security Agent:** Continuously inspects audit logs, RBAC anomalies, brute-force patterns, and abnormal high-value transactions or agent tool calls.

---

## 1.6 Architectural Principles & Scope Boundaries

### Core Architectural Principles
1. **Single Transactional Source of Truth:** Node.js/Express with Prisma ORM owns all database mutations. AI agents never write directly to PostgreSQL business tables; they act through validated internal APIs or human-in-the-loop approval workflows.
2. **ACID & Financial/Inventory Invariants:** Negative stock is impossible at both application and database layers; every financial posting enforces balanced double-entry accounting.
3. **Asynchronous Resilience:** Long-running agent workflows, report generation, and cross-module triggers run asynchronously via Redis + BullMQ with idempotency keys and dead-letter handling.
4. **Auditability by Design:** Every human mutation and every AI agent recommendation/action is recorded in an immutable `AuditLog` with trace IDs.
5. **Modular Extensibility:** Clean domain boundaries allow modules or new AI agents to be extended without coupling UI or LLM logic to database internals.

### Explicit Scope Restrictions
To maintain strict focus, compliance, and simplicity in v1:
- **No Photo Upload Features:** No product photos, user avatars, or scanned receipt image uploads.
- **No Video Processing:** No video storage, transcoding, or streaming analytics.
- **No CCTV Monitoring:** No camera feeds, computer vision, or physical surveillance integrations.
- **Text & Structured Data Only:** All workflows, attachments/exports (e.g., CSV, JSON, structured text), and AI analyses operate exclusively on structured relational records and text data.
