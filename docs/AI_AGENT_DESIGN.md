# 6. AI Multi-Agent System Design — SmartERP AI

## 6.1 Orchestration Architecture (LangGraph + FastAPI + Gemini API)

The AI layer of **SmartERP AI** runs as a dedicated Python FastAPI service (`ai-engine`) built around a **LangGraph Supervisor-Worker State Graph** powered by the **Google Gemini API**.

### Core Design Rules
1. **No Direct Database Mutation:** Agents never execute `INSERT`, `UPDATE`, or `DELETE` SQL queries. Every read and write flows through authenticated Core ERP internal tool endpoints (`/internal/v1/tools/*`).
2. **RBAC-Scoped Execution:** Before dispatching any node, the Supervisor attaches `user_permissions`. Tool wrappers reject any tool call if the invoking user lacks the required permission.
3. **Human-in-the-Loop (HITL) Approval Gate:** Any state-changing action with financial, inventory, HR, or security impact (creating POs, adjusting stock, posting journals, suspending accounts) creates an `ApprovalRequest` (`PENDING`) rather than mutating business records directly.
4. **Loop & Cost Guardrails:** `max_iterations = 8` per request, per-tool timeout `8s`, structured JSON schema enforcement via Pydantic v2, and token/latency logging to `ai_agent_execution_logs`.

### LangGraph Topology

```mermaid
flowchart TD
    Entry(["User Prompt / Domain Event"]) --> Guard["Input & RBAC Policy Gate"]
    Guard --> Supervisor{"LangGraph Supervisor\n(Gemini Router)"}

    Supervisor -->|Stock / Warehouse| Inv["Inventory Agent"]
    Supervisor -->|Leads / Quotes / Margins| Sales["Sales Agent"]
    Supervisor -->|Suppliers / PO / 3-Way Match| Pur["Purchase Agent"]
    Supervisor -->|GL / Cashflow / Expenses| Fin["Finance Agent"]
    Supervisor -->|Leave / Attendance / Payroll| HR["HR Agent"]
    Supervisor -->|Tickets / SLA / Replies| Sup["Customer Support Agent"]
    Supervisor -->|KPIs / Cross-Module BI| Ana["Analytics Agent"]
    Supervisor -->|Threats / Audit Anomalies| Sec["Security Agent"]

    Inv & Sales & Pur & Fin & HR & Sup & Ana & Sec -->|Agent Result / Sub-task| Supervisor
    Supervisor -->|State Change Needed?| Approval["Create ApprovalRequest (HITL)"]
    Supervisor -->|Final Synthesized Answer| Output(["Structured Response + Audit Log"])
    Approval --> Output
```

### Shared LangGraph `AgentGraphState`
```python
class AgentGraphState(TypedDict):
    trace_id: str
    organization_id: str
    conversation_id: str
    user_id: str
    user_roles: list[str]
    user_permissions: set[str]
    trigger_type: Literal["COPILOT", "EVENT", "SCHEDULE"]
    messages: Annotated[list[BaseMessage], add_messages]
    next_agent: str
    shared_context: dict[str, Any]      # Cross-agent handoff facts (e.g., low_stock_skus, supplier_quote)
    proposed_approvals: list[dict]      # Pending ApprovalRequest payloads created during run
    insights_emitted: list[dict]        # AIInsight alerts generated
    step_count: int
```

---

## 6.2 Detailed Specifications of the 8 Specialized Agents

---

### 1. Inventory Agent
- **Domain Scope:** Stock levels, multi-warehouse availability, reorder thresholds, movement history, and slow-moving stock.
- **Responsibilities:**
  - Calculate sales velocity (7d / 30d / 90d rolling average) and days-of-stock-remaining per SKU/warehouse.
  - Detect impending stockouts and dead/overstocked SKUs.
  - Recommend inter-warehouse stock transfers before triggering external purchasing.
  - Validate that proposed sales allocations never violate non-negative stock rules.
- **Inputs:**
  - `inventory.stock_low` BullMQ events, natural-language stock queries, `productId`/`warehouseId`, historical `inventory_movements`.
- **Outputs:**
  - Stock health summaries, `AIInsight` alerts (`STOCKOUT_RISK`, `OVERSTOCK_WARNING`), transfer proposals (`ApprovalRequest`), and structured reorder payloads handed off to the **Purchase Agent**.
- **Internal Workflow:**
  1. Fetch current `quantityOnHand`, `quantityReserved`, and `reorderPoint` via `/tools/inventory/stock`.
  2. Query 90-day outbound `SALE_DISPATCH` velocity.
  3. Check sibling warehouses for surplus stock (`available > reorderPoint * 2`).
  4. If surplus exists, propose inter-warehouse transfer; otherwise emit `reorder_signal` to `shared_context` for the **Purchase Agent**.
- **Agent Interactions:**
  - → **Purchase Agent:** Sends SKU, recommended order quantity, and target warehouse when replenishment is needed.
  - ← **Sales Agent:** Answers real-time ATP (Available-to-Promise) checks for large quotes.
  - → **Analytics Agent:** Supplies inventory turnover and valuation metrics.

---

### 2. Sales Agent
- **Domain Scope:** CRM leads, opportunities, quotations, sales orders, customer pricing, and margin protection.
- **Responsibilities:**
  - Score incoming leads (0–100) based on company profile, interaction history, and historical win patterns.
  - Draft sales quotations from natural-language requests, recommending complementary SKUs.
  - Check customer credit limit and overdue invoice status before recommending order confirmation.
  - Flag low-margin discounts below configurable threshold.
- **Inputs:**
  - Lead/Opportunity records, customer order history, product pricing, credit limits, natural-language quote requests.
- **Outputs:**
  - Lead priority scores, draft `Quotation` payloads, margin warnings, and cross-sell recommendations.
- **Internal Workflow:**
  1. Retrieve customer profile, open invoices, and past orders.
  2. Consult **Inventory Agent** (via Supervisor) to verify warehouse stock availability.
  3. Consult **Finance Agent** if customer has overdue AR or approaches `credit_limit`.
  4. Generate structured quotation draft or credit-hold warning.
- **Agent Interactions:**
  - ↔ **Inventory Agent:** Verifies stock availability and lead times before quoting delivery dates.
  - ↔ **Finance Agent:** Checks customer credit exposure and overdue balances.
  - ↔ **Customer Support Agent:** Flags VIP accounts or recent unresolved tickets before upselling.

---

### 3. Purchase Agent
- **Domain Scope:** Suppliers, purchase requisitions, purchase orders, lead times, and 3-way invoice matching.
- **Responsibilities:**
  - Select optimal suppliers using weighted score: unit cost (40%), historical on-time delivery (35%), and lead time (25%).
  - Draft Purchase Orders in response to Inventory Agent reorder signals.
  - Perform intelligent 3-way match discrepancy explanations (PO vs. GRN vs. Supplier Bill).
  - Track overdue POs and alert procurement officers.
- **Inputs:**
  - Reorder signals (`productId`, `qtyNeeded`, `warehouseId`), supplier catalog/ratings, open POs, GRNs, supplier bills.
- **Outputs:**
  - Ranked supplier comparison tables, `ApprovalRequest` (`DRAFT_PURCHASE_ORDER`), and 3-way mismatch audit notes.
- **Internal Workflow:**
  1. Receive reorder demand or user procurement prompt.
  2. Query historical supplier lead times, prices, and ratings.
  3. Request **Finance Agent** budget/cash-runway check for large POs.
  4. Submit `ApprovalRequest` (`CREATE_PURCHASE_ORDER`) with full supplier rationale.
- **Agent Interactions:**
  - ← **Inventory Agent:** Receives replenishment quantities and urgency level.
  - → **Finance Agent:** Verifies budget availability and sends matched bill summaries for AP posting.

---

### 4. Finance Agent
- **Domain Scope:** General Ledger, Chart of Accounts, AR/AP aging, cash flow forecasting, expense categorization, and fiscal compliance.
- **Responsibilities:**
  - Categorize text-based expense descriptions to the appropriate GL `Account` code.
  - Forecast 30/60/90-day cash flow using AR due dates, AP due dates, and upcoming payroll totals.
  - Detect duplicate bills, unusual expense spikes, or unbalanced draft entries.
  - Enforce fiscal period awareness (`OPEN` vs. `CLOSED`) on all financial proposals.
- **Inputs:**
  - Trial balance, journal lines, AR invoices, AP bills, text expense descriptions, payroll estimates.
- **Outputs:**
  - GL account classification suggestions, cash-flow risk `AIInsight`s, AR collection priority lists, and draft `JournalEntry` proposals (`ApprovalRequest`).
- **Internal Workflow:**
  1. Validate user financial permission and target `FiscalPeriod`.
  2. Aggregate open receivables, payables, and cash account balances.
  3. Run deterministic arithmetic verification in Python (never rely on raw LLM math for ledger sums—verify $\sum \text{debit} = \sum \text{credit}$ programmatically).
  4. Return structured financial analysis or draft entry proposal.
- **Agent Interactions:**
  - ← **Sales Agent:** Provides customer credit risk & overdue AR status.
  - ← **Purchase Agent:** Confirms cash availability for planned procurement and validates 3-way matched bills.
  - ← **HR Agent:** Receives upcoming payroll totals for cash-flow projections.
  - → **Security Agent:** Escalates suspected duplicate vendor payments or anomalous manual journal adjustments.

---

### 5. HR Agent
- **Domain Scope:** Employees, departments, attendance logs, leave eligibility, payroll pre-flight checks, and text-based HR policy Q&A.
- **Responsibilities:**
  - Validate leave requests against remaining `leave_balances` and team coverage overlap.
  - Detect attendance anomalies (chronic tardiness, missing check-outs, unexplained absences).
  - Perform pre-flight validation before Payroll Run approval (e.g., flag negative/outlier net pay, unapproved overtime, or missing tax deductions).
  - Answer employee HR policy questions using organization policy text.
- **Inputs:**
  - Employee records (RBAC-filtered), `attendance_records`, `leave_requests`, `leave_balances`, draft `payroll_runs`.
- **Outputs:**
  - Leave eligibility assessments, payroll anomaly checklists, attendance summaries, and HR policy answers.
- **Internal Workflow:**
  1. Verify caller's HR scope (self-service vs. HR Manager).
  2. Query leave balances and overlapping department leaves for the requested dates.
  3. Recommend `APPROVE` or `REJECT` with objective policy reasoning in `ApprovalRequest`.
- **Agent Interactions:**
  - → **Finance Agent:** Shares aggregated approved payroll liability forecast (anonymized unless user has payroll access).
  - → **Security Agent:** Alerts on suspicious off-hours badge/attendance edits or bulk employee exports.

---

### 6. Customer Support Agent
- **Domain Scope:** Text-based CRM Support Tickets, SLA monitoring, ticket triage, and response drafting.
- **Responsibilities:**
  - Auto-classify incoming text tickets by category (`BILLING`, `SHIPPING`, `PRODUCT_DEFECT`, `ACCOUNT`, `GENERAL`) and urgency.
  - Retrieve relevant Sales Order, shipment, and Invoice context to draft accurate, empathetic text replies.
  - Monitor SLA deadlines and escalate at-risk tickets before breach.
- **Inputs:**
  - `support_tickets`, `ticket_messages` (text only), linked `Customer`, `SalesOrder`, and `Invoice` records.
- **Outputs:**
  - Ticket classification tags, suggested `AI_DRAFT` replies (requiring human agent send confirmation or auto-reply for low-risk FAQ), and SLA breach alerts.
- **Internal Workflow:**
  1. Read ticket subject and text thread.
  2. Fetch linked order status and invoice payment status.
  3. If complaint involves delayed shipment, query **Inventory Agent** / Sales fulfillment status.
  4. Draft clear, grounded text reply citing exact order/invoice numbers (never fabricating tracking or refund promises).
- **Agent Interactions:**
  - ↔ **Sales Agent:** Notifies account owners of high-severity tickets on active renewal accounts.
  - ← **Inventory Agent:** Obtains restock ETA for backordered customer items.
  - ← **Finance Agent:** Verifies invoice/payment receipt status for billing disputes.

---

### 7. Analytics Agent
- **Domain Scope:** Cross-module Business Intelligence, executive summaries, KPI correlation, and ad-hoc text-to-insight querying.
- **Responsibilities:**
  - Translate natural-language executive questions into **whitelisted, parameterized read-only analytical queries** against PostgreSQL reporting views.
  - Synthesize multi-module trends (e.g., *"Why did gross margin drop in November while sales rose?"* → correlating Sales discounts, Purchase cost increases, and Inventory write-offs).
  - Generate structured chart configurations (bar, line, table) and executive narrative summaries.
- **Inputs:**
  - Natural-language BI questions, date ranges, scheduled report triggers.
- **Outputs:**
  - Structured JSON data tables, chart specs for React UI, and plain-text/Markdown executive briefs.
- **Internal Workflow:**
  1. Identify required modules and validate user has `reports:read` + module read permissions.
  2. Select pre-approved analytical query templates or build AST-validated read-only `SELECT` query against safe reporting views (strictly rejecting DML/DDL).
  3. Execute query via `/tools/analytics/safe-query` with row limit (`<= 1000`) and timeout (`5s`).
  4. Summarize findings grounded strictly in returned numbers.
- **Agent Interactions:**
  - Pulls insights from **Inventory, Sales, Purchase, Finance, HR, and Support** data views to answer cross-functional questions.

---

### 8. Security Agent
- **Domain Scope:** Authentication monitoring, RBAC enforcement audits, fraud/anomaly detection, and AI tool-use governance.
- **Responsibilities:**
  - Monitor `audit_logs` and auth events for brute-force logins, impossible-travel/IP spikes, privilege escalation attempts, and unusual bulk data exports.
  - Detect suspicious operational patterns (e.g., rapid sequential manual stock write-offs, self-approved expenses, off-hours high-value journal reversals).
  - Inspect AI agent execution traces for prompt injection attempts or anomalous tool-call sequences.
- **Inputs:**
  - `audit_logs`, `ai_agent_execution_logs`, BullMQ `security.auth_event` stream, high-value transaction events.
- **Outputs:**
  - `CRITICAL`/`WARNING` `AIInsight` security alerts, incident investigation timelines, and `ApprovalRequest` proposals to revoke tokens or lock compromised accounts (or immediate auto-block on confirmed credential stuffing per policy).
- **Internal Workflow:**
  1. Ingest event or periodic 15-minute audit sweep via AI Async Worker.
  2. Correlate user ID, IP address, time-of-day baseline, and entity amounts.
  3. Score anomaly severity; if critical, emit `AIInsight` to `SUPER_ADMIN` / `SECURITY_ADMIN` and propose session revocation.
- **Agent Interactions:**
  - ← **All 7 Domain Agents:** Receives escalation signals (e.g., Finance duplicate-payment anomaly, HR unauthorized payroll query).
  - → **Dashboard:** Surfaces critical security alerts immediately to administrators.

---

## 6.3 Multi-Agent Collaboration Example: Stockout-to-Procurement Flow

```mermaid
sequenceDiagram
    participant Inv as Inventory Agent
    participant Sup as LangGraph Supervisor
    participant Pur as Purchase Agent
    participant Fin as Finance Agent
    participant Core as Core ERP API (Approval Queue)

    Inv->>Sup: SKU-205 below reorder point (5 left, velocity 4/day) -> Recommend 100 units
    Sup->>Pur: Find best supplier for 100 x SKU-205
    Pur->>Sup: Best supplier: Apex Supply ($18.50/unit, total $1,850, 4-day lead time)
    Sup->>Fin: Check cash & AP budget impact for $1,850 PO
    Fin-->>Sup: Cash balance sufficient; AP budget within limit
    Sup->>Core: POST /internal/v1/tools/approvals (Draft PO for $1,850)
    Core-->>Sup: ApprovalRequest #APR-902 created (PENDING Purchase Officer sign-off)
```

---

## 6.4 Groundedness & Anti-Hallucination Controls

- **Zero Fabricated Metrics:** System prompts enforce that every number, SKU, invoice ID, or financial figure in an agent response must come directly from a tool output in the current graph state.
- **Deterministic Math in Python:** Totals, taxes, variances, and ledger balances are computed in typed Python/Node code—never estimated by the LLM.
- **Structured Output Validation:** All agent decisions and tool inputs pass strict Pydantic v2 validation before touching Core ERP endpoints.
