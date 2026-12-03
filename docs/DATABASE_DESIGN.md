# 4. Database Design — SmartERP AI

## 4.1 Database Architecture & Conventions

**SmartERP AI** uses **PostgreSQL 16** managed via **Prisma ORM** inside the Core ERP Service (`backend/prisma/schema.prisma`).

### Global Schema Conventions
1. **Primary Keys:** UUIDv4 (`UUID` / `@id @default(uuid())`) across all tables to prevent ID enumeration and support distributed trace correlation.
2. **Tenant Isolation Ready:** Every domain table carries `organization_id` (`UUID`, FK to `organizations.id`).
3. **Monetary & Quantity Precision:**
   - Currency amounts: `DECIMAL(18, 2)` (never IEEE-754 `FLOAT`/`DOUBLE`).
   - Quantities & unit rates: `DECIMAL(14, 4)`.
4. **Timestamps & Soft Deletes:** Standard `created_at` and `updated_at` (`TIMESTAMPTZ`). Master entities (`products`, `customers`, `suppliers`, `employees`) support `deleted_at` soft deletes; **ledger tables (`inventory_movements`, `journal_entries`, `journal_lines`, `audit_logs`) are strictly append-only and never deleted.**
5. **Text-Only Media Policy:** Zero binary blob columns, photo URLs, video URLs, or CCTV metadata tables exist in this schema.

---

## 4.2 Entity-Relationship Diagram (Core Cross-Module Relationships)

```mermaid
erDiagram
    ORGANIZATION ||--o{ USER : employs
    USER ||--o{ USER_ROLE : has
    ROLE ||--o{ USER_ROLE : assigned_to
    ROLE ||--o{ ROLE_PERMISSION : grants
    PERMISSION ||--o{ ROLE_PERMISSION : included_in
    USER ||--o{ AUDIT_LOG : generates

    ORGANIZATION ||--o{ WAREHOUSE : owns
    ORGANIZATION ||--o{ PRODUCT : catalogs
    PRODUCT ||--o{ STOCK_LEVEL : tracked_in
    WAREHOUSE ||--o{ STOCK_LEVEL : stores
    STOCK_LEVEL ||--o{ INVENTORY_MOVEMENT : records

    CUSTOMER ||--o{ SALES_ORDER : places
    SALES_ORDER ||--|{ SALES_ORDER_ITEM : contains
    PRODUCT ||--o{ SALES_ORDER_ITEM : ordered_in
    SALES_ORDER ||--o{ INVOICE : billed_by
    INVOICE ||--o{ PAYMENT : settled_by

    SUPPLIER ||--o{ PURCHASE_ORDER : receives
    PURCHASE_ORDER ||--|{ PURCHASE_ORDER_ITEM : contains
    PURCHASE_ORDER ||--o{ GOODS_RECEIPT : fulfilled_by
    PURCHASE_ORDER ||--o{ SUPPLIER_BILL : invoiced_by

    ACCOUNT ||--o{ JOURNAL_LINE : categorized_by
    JOURNAL_ENTRY ||--|{ JOURNAL_LINE : balances
    INVOICE ||--o| JOURNAL_ENTRY : posts
    SUPPLIER_BILL ||--o| JOURNAL_ENTRY : posts
    PAYROLL_RUN ||--o| JOURNAL_ENTRY : posts

    DEPARTMENT ||--o{ EMPLOYEE : contains
    EMPLOYEE ||--o{ LEAVE_REQUEST : submits
    PAYROLL_RUN ||--|{ PAYSLIP : generates
    EMPLOYEE ||--o{ PAYSLIP : receives

    CUSTOMER ||--o{ OPPORTUNITY : associated_with
    CUSTOMER ||--o{ SUPPORT_TICKET : opens
    SUPPORT_TICKET ||--|{ TICKET_MESSAGE : thread

    USER ||--o{ APPROVAL_REQUEST : reviews
    AI_CONVERSATION ||--|{ AI_MESSAGE : contains
```

---

## 4.3 Table Specifications by Domain

### Domain A: Core Organization, Auth, RBAC & Audit

| Table | Key Columns | Constraints & Indexes |
| :--- | :--- | :--- |
| **`organizations`** | `id (PK)`, `name`, `code (UNIQUE)`, `base_currency (VARCHAR(3))`, `fiscal_year_start_month`, `is_active` | `UNIQUE(code)` |
| **`users`** | `id (PK)`, `organization_id (FK)`, `email`, `password_hash`, `full_name`, `is_active`, `mfa_enabled`, `mfa_secret_enc`, `failed_login_attempts`, `locked_until`, `last_login_at` | `UNIQUE(organization_id, email)`, `INDEX(email)` |
| **`roles`** | `id (PK)`, `organization_id (FK)`, `name`, `description`, `is_system_role` | `UNIQUE(organization_id, name)` |
| **`permissions`** | `id (PK)`, `code (UNIQUE)`, `module`, `resource`, `action`, `description` | `UNIQUE(code)` e.g., `inventory:product:write` |
| **`role_permissions`** | `role_id (FK)`, `permission_id (FK)` | Composite PK `(role_id, permission_id)` |
| **`user_roles`** | `user_id (FK)`, `role_id (FK)`, `assigned_by`, `assigned_at` | Composite PK `(user_id, role_id)` |
| **`refresh_tokens`** | `id (PK)`, `user_id (FK)`, `token_hash`, `family_id`, `expires_at`, `revoked_at`, `ip_address`, `user_agent` | `UNIQUE(token_hash)`, `INDEX(user_id, family_id)` |
| **`audit_logs`** | `id (PK)`, `organization_id (FK)`, `actor_type (USER \| AI_AGENT \| SYSTEM)`, `actor_user_id (FK NULL)`, `agent_name`, `action`, `entity_type`, `entity_id`, `before_state (JSONB)`, `after_state (JSONB)`, `ip_address`, `trace_id`, `created_at` | Append-only; `INDEX(organization_id, entity_type, entity_id)`, `INDEX(created_at DESC)`, `INDEX(trace_id)` |

---

### Domain B: Inventory Management

| Table | Key Columns | Constraints & Indexes |
| :--- | :--- | :--- |
| **`warehouses`** | `id (PK)`, `organization_id (FK)`, `code`, `name`, `address_text`, `is_active` | `UNIQUE(organization_id, code)` |
| **`products`** | `id (PK)`, `organization_id (FK)`, `sku`, `name`, `description_text`, `category`, `uom`, `cost_price (DECIMAL 18,2)`, `selling_price (DECIMAL 18,2)`, `reorder_point (DECIMAL 14,4)`, `reorder_qty (DECIMAL 14,4)`, `is_active`, `deleted_at` | `UNIQUE(organization_id, sku)`, `CHECK(cost_price >= 0 AND selling_price >= 0)` |
| **`stock_levels`** | `id (PK)`, `organization_id (FK)`, `product_id (FK)`, `warehouse_id (FK)`, `quantity_on_hand (DECIMAL 14,4)`, `quantity_reserved (DECIMAL 14,4)`, `version (INT)` | `UNIQUE(product_id, warehouse_id)`, **`CHECK (quantity_on_hand >= 0 AND quantity_reserved >= 0 AND quantity_on_hand >= quantity_reserved)`** |
| **`inventory_movements`** | `id (PK)`, `organization_id (FK)`, `product_id (FK)`, `warehouse_id (FK)`, `movement_type`, `quantity_delta (DECIMAL 14,4)`, `balance_after (DECIMAL 14,4)`, `unit_cost (DECIMAL 18,2)`, `reference_type`, `reference_id`, `notes`, `created_by`, `created_at` | Append-only; `INDEX(product_id, warehouse_id, created_at DESC)`, `INDEX(reference_type, reference_id)` |

> **Negative Stock Prevention Guarantee:**
> Every mutation on `stock_levels` executes inside `prisma.$transaction` using row-level pessimistic locking (`SELECT id, quantity_on_hand, quantity_reserved FROM stock_levels WHERE product_id = $1 AND warehouse_id = $2 FOR UPDATE`). Even if application logic were bypassed, PostgreSQL's `CHECK` constraint aborts any transaction that attempts negative on-hand stock or over-reservation.

---

### Domain C: CRM (Leads, Customers, Opportunities & Support Tickets)

| Table | Key Columns | Constraints & Indexes |
| :--- | :--- | :--- |
| **`customers`** | `id (PK)`, `organization_id (FK)`, `customer_code`, `company_name`, `contact_name`, `email`, `phone`, `billing_address`, `shipping_address`, `credit_limit (DECIMAL 18,2)`, `payment_terms_days`, `is_active`, `deleted_at` | `UNIQUE(organization_id, customer_code)` |
| **`leads`** | `id (PK)`, `organization_id (FK)`, `source`, `company_name`, `contact_name`, `email`, `phone`, `status`, `ai_lead_score (INT)`, `notes_text`, `assigned_to (FK users)`, `converted_customer_id (FK customers NULL)` | `INDEX(organization_id, status)` |
| **`opportunities`** | `id (PK)`, `organization_id (FK)`, `customer_id (FK)`, `title`, `stage`, `expected_value (DECIMAL 18,2)`, `probability (INT)`, `expected_close_date`, `owner_id (FK users)` | `CHECK(probability BETWEEN 0 AND 100)` |
| **`customer_interactions`** | `id (PK)`, `organization_id (FK)`, `customer_id (FK NULL)`, `lead_id (FK NULL)`, `channel (CALL \| EMAIL \| MEETING \| NOTE)`, `summary_text`, `logged_by (FK users)`, `occurred_at` | `INDEX(customer_id, occurred_at DESC)` |
| **`support_tickets`** | `id (PK)`, `organization_id (FK)`, `ticket_number`, `customer_id (FK)`, `related_order_id (FK sales_orders NULL)`, `subject`, `description_text`, `priority`, `status`, `sla_due_at`, `assigned_to (FK users NULL)` | `UNIQUE(organization_id, ticket_number)`, `INDEX(status, priority)` |
| **`ticket_messages`** | `id (PK)`, `ticket_id (FK)`, `sender_type (CUSTOMER \| AGENT \| AI_DRAFT)`, `sender_user_id (FK NULL)`, `body_text`, `is_internal_note`, `created_at` | Text-only messages; `INDEX(ticket_id, created_at ASC)` |

---

### Domain D: Sales Management

| Table | Key Columns | Constraints & Indexes |
| :--- | :--- | :--- |
| **`quotations`** | `id (PK)`, `organization_id (FK)`, `quote_number`, `customer_id (FK)`, `opportunity_id (FK NULL)`, `status`, `valid_until`, `subtotal`, `tax_amount`, `total_amount`, `notes_text`, `created_by` | `UNIQUE(organization_id, quote_number)` |
| **`quotation_items`** | `id (PK)`, `quotation_id (FK)`, `product_id (FK)`, `quantity`, `unit_price`, `discount_pct`, `line_total` | `CHECK(quantity > 0)` |
| **`sales_orders`** | `id (PK)`, `organization_id (FK)`, `order_number`, `customer_id (FK)`, `quotation_id (FK NULL)`, `warehouse_id (FK)`, `status`, `order_date`, `subtotal`, `tax_amount`, `total_amount`, `idempotency_key`, `created_by` | `UNIQUE(organization_id, order_number)`, `UNIQUE(organization_id, idempotency_key)` |
| **`sales_order_items`** | `id (PK)`, `sales_order_id (FK)`, `product_id (FK)`, `quantity_ordered`, `quantity_fulfilled`, `unit_price`, `tax_rate`, `line_total` | `CHECK(quantity_ordered > 0 AND quantity_fulfilled >= 0 AND quantity_fulfilled <= quantity_ordered)` |
| **`invoices`** | `id (PK)`, `organization_id (FK)`, `invoice_number`, `customer_id (FK)`, `sales_order_id (FK NULL)`, `journal_entry_id (FK NULL)`, `issue_date`, `due_date`, `status`, `total_amount`, `amount_paid` | `UNIQUE(organization_id, invoice_number)`, `CHECK(amount_paid >= 0 AND amount_paid <= total_amount)` |
| **`payments`** | `id (PK)`, `organization_id (FK)`, `payment_number`, `invoice_id (FK)`, `journal_entry_id (FK NULL)`, `payment_date`, `amount`, `method`, `reference_text`, `idempotency_key` | `CHECK(amount > 0)`, `UNIQUE(organization_id, idempotency_key)` |

---

### Domain E: Purchase Management

| Table | Key Columns | Constraints & Indexes |
| :--- | :--- | :--- |
| **`suppliers`** | `id (PK)`, `organization_id (FK)`, `supplier_code`, `name`, `tax_id`, `email`, `phone`, `address_text`, `payment_terms_days`, `lead_time_days`, `rating (DECIMAL 3,2)`, `is_active`, `deleted_at` | `UNIQUE(organization_id, supplier_code)` |
| **`purchase_requisitions`** | `id (PK)`, `organization_id (FK)`, `req_number`, `requested_by (FK users NULL)`, `ai_generated (BOOLEAN)`, `status`, `justification_text`, `needed_by_date` | `UNIQUE(organization_id, req_number)` |
| **`purchase_orders`** | `id (PK)`, `organization_id (FK)`, `po_number`, `supplier_id (FK)`, `warehouse_id (FK)`, `requisition_id (FK NULL)`, `status`, `order_date`, `expected_delivery_date`, `subtotal`, `tax_amount`, `total_amount`, `approved_by (FK NULL)`, `approved_at` | `UNIQUE(organization_id, po_number)` |
| **`purchase_order_items`** | `id (PK)`, `purchase_order_id (FK)`, `product_id (FK)`, `quantity_ordered`, `quantity_received`, `unit_cost`, `line_total` | `CHECK(quantity_ordered > 0 AND quantity_received >= 0 AND quantity_received <= quantity_ordered)` |
| **`goods_receipts`** | `id (PK)`, `organization_id (FK)`, `grn_number`, `purchase_order_id (FK)`, `warehouse_id (FK)`, `received_by (FK users)`, `received_at`, `notes_text` | `UNIQUE(organization_id, grn_number)` |
| **`goods_receipt_items`** | `id (PK)`, `goods_receipt_id (FK)`, `po_item_id (FK)`, `product_id (FK)`, `quantity_received` | `CHECK(quantity_received > 0)` |
| **`supplier_bills`** | `id (PK)`, `organization_id (FK)`, `bill_number`, `supplier_id (FK)`, `purchase_order_id (FK)`, `journal_entry_id (FK NULL)`, `three_way_match_status (MATCHED \| DISCREPANCY \| PENDING)`, `bill_date`, `due_date`, `total_amount`, `amount_paid`, `status` | `UNIQUE(organization_id, supplier_id, bill_number)` |

---

### Domain F: Finance & General Ledger

| Table | Key Columns | Constraints & Indexes |
| :--- | :--- | :--- |
| **`accounts`** | `id (PK)`, `organization_id (FK)`, `account_code`, `name`, `account_type (ASSET \| LIABILITY \| EQUITY \| REVENUE \| EXPENSE)`, `parent_id (FK accounts NULL)`, `is_system_account`, `is_active` | `UNIQUE(organization_id, account_code)` |
| **`fiscal_periods`** | `id (PK)`, `organization_id (FK)`, `period_name`, `start_date`, `end_date`, `status (OPEN \| CLOSED)` | `CHECK(end_date >= start_date)` |
| **`journal_entries`** | `id (PK)`, `organization_id (FK)`, `entry_number`, `fiscal_period_id (FK)`, `entry_date`, `source_module`, `source_id`, `description_text`, `status (DRAFT \| POSTED \| REVERSED)`, `reversed_by_entry_id (FK NULL)`, `idempotency_key`, `posted_by (FK NULL)`, `posted_at` | Append-only once `POSTED`; `UNIQUE(organization_id, entry_number)` |
| **`journal_lines`** | `id (PK)`, `journal_entry_id (FK)`, `account_id (FK)`, `debit (DECIMAL 18,2)`, `credit (DECIMAL 18,2)`, `description_text` | `CHECK((debit >= 0 AND credit = 0) OR (credit >= 0 AND debit = 0))`, `CHECK(debit + credit > 0)` |
| **`expenses`** | `id (PK)`, `organization_id (FK)`, `expense_number`, `account_id (FK)`, `submitted_by (FK users)`, `vendor_name`, `expense_date`, `amount`, `tax_amount`, `description_text`, `status (PENDING \| APPROVED \| REJECTED \| POSTED)`, `journal_entry_id (FK NULL)` | Text-only description (no receipt images); `CHECK(amount > 0)` |

> **Double-Entry PostgreSQL Integrity:**
> In addition to application-level checks inside `prisma.$transaction`, a PostgreSQL `CONSTRAINT TRIGGER` (`DEFERRABLE INITIALLY DEFERRED`) on `journal_entries` verifies on `COMMIT` when `status = 'POSTED'` that `SUM(debit) = SUM(credit)` and `COUNT(lines) >= 2`.

---

### Domain G: Human Resource Management (HRM)

| Table | Key Columns | Constraints & Indexes |
| :--- | :--- | :--- |
| **`departments`** | `id (PK)`, `organization_id (FK)`, `code`, `name`, `manager_employee_id (FK NULL)` | `UNIQUE(organization_id, code)` |
| **`employees`** | `id (PK)`, `organization_id (FK)`, `user_id (FK NULL)`, `department_id (FK)`, `employee_code`, `full_name`, `work_email`, `job_title`, `employment_type`, `hire_date`, `base_salary (DECIMAL 18,2)`, `status (ACTIVE \| ON_LEAVE \| TERMINATED)`, `deleted_at` | `UNIQUE(organization_id, employee_code)`, `UNIQUE(organization_id, work_email)` |
| **`attendance_records`** | `id (PK)`, `organization_id (FK)`, `employee_id (FK)`, `work_date`, `check_in_at`, `check_out_at`, `hours_worked (DECIMAL 5,2)`, `status (PRESENT \| ABSENT \| LATE \| HALF_DAY)` | `UNIQUE(employee_id, work_date)` |
| **`leave_balances`** | `id (PK)`, `employee_id (FK)`, `leave_type`, `year`, `entitled_days`, `used_days` | `UNIQUE(employee_id, leave_type, year)`, `CHECK(used_days <= entitled_days)` |
| **`leave_requests`** | `id (PK)`, `organization_id (FK)`, `employee_id (FK)`, `leave_type`, `start_date`, `end_date`, `total_days`, `reason_text`, `status (PENDING \| APPROVED \| REJECTED \| CANCELLED)`, `reviewed_by (FK NULL)` | `CHECK(end_date >= start_date AND total_days > 0)` |
| **`payroll_runs`** | `id (PK)`, `organization_id (FK)`, `run_code`, `period_start`, `period_end`, `status (DRAFT \| APPROVED \| POSTED)`, `total_gross`, `total_deductions`, `total_net`, `journal_entry_id (FK NULL)` | `UNIQUE(organization_id, run_code)` |
| **`payslips`** | `id (PK)`, `payroll_run_id (FK)`, `employee_id (FK)`, `gross_pay`, `tax_deduction`, `other_deductions`, `net_pay`, `breakdown_json (JSONB)` | `UNIQUE(payroll_run_id, employee_id)` |

---

### Domain H: Reports & AI Multi-Agent Governance

| Table | Key Columns | Constraints & Indexes |
| :--- | :--- | :--- |
| **`report_definitions`** | `id (PK)`, `organization_id (FK)`, `code`, `name`, `module`, `query_template_key`, `schedule_cron`, `output_format (CSV \| JSON \| TEXT)` | `UNIQUE(organization_id, code)` |
| **`report_executions`** | `id (PK)`, `report_definition_id (FK NULL)`, `requested_by (FK users)`, `parameters_json (JSONB)`, `status`, `output_format`, `result_summary_text`, `row_count`, `executed_at` | `INDEX(requested_by, executed_at DESC)` |
| **`ai_conversations`** | `id (PK)`, `organization_id (FK)`, `user_id (FK)`, `title`, `active_module`, `created_at` | `INDEX(user_id, created_at DESC)` |
| **`ai_messages`** | `id (PK)`, `conversation_id (FK)`, `role (USER \| ASSISTANT \| TOOL)`, `agent_name`, `content_text`, `structured_payload (JSONB)`, `trace_id`, `created_at` | `INDEX(conversation_id, created_at ASC)` |
| **`ai_agent_execution_logs`** | `id (PK)`, `organization_id (FK)`, `trace_id`, `trigger_type (COPILOT \| EVENT \| SCHEDULE)`, `agent_name`, `user_id (FK NULL)`, `input_summary`, `tools_invoked (JSONB)`, `token_usage (JSONB)`, `latency_ms`, `status`, `created_at` | `INDEX(trace_id)`, `INDEX(agent_name, created_at DESC)` |
| **`ai_insights`** | `id (PK)`, `organization_id (FK)`, `agent_name`, `module`, `severity (INFO \| WARNING \| CRITICAL)`, `title`, `summary_text`, `related_entity_type`, `related_entity_id`, `status (OPEN \| ACKNOWLEDGED \| RESOLVED)`, `created_at` | `INDEX(organization_id, status, severity)` |
| **`approval_requests`** | `id (PK)`, `organization_id (FK)`, `requested_by_type (USER \| AI_AGENT)`, `agent_name`, `requester_user_id (FK NULL)`, `action_type`, `target_module`, `payload_json (JSONB)`, `rationale_text`, `status (PENDING \| APPROVED \| REJECTED \| EXPIRED)`, `reviewed_by (FK NULL)`, `decision_notes`, `reviewed_at`, `expires_at` | `INDEX(organization_id, status, target_module)` |
