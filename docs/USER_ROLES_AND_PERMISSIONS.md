# 7. User Roles and Permissions (RBAC) — SmartERP AI

## 7.1 RBAC Architecture Model

**SmartERP AI** implements a **Permission-Based RBAC** model (`User` → `UserRole` → `Role` → `RolePermission` → `Permission`), evaluated on every Core ERP API request and every AI agent tool call.

### Permission Naming Convention
Every permission follows a strict three-segment code:
`<module>:<resource>:<action>`

Examples:
- `inventory:product:read`
- `inventory:stock:adjust`
- `finance:journal:post`
- `hr:payroll:approve`
- `ai:copilot:use`

---

## 7.2 Standard System Roles

| Role Code | Target Persona | Primary Scope |
| :--- | :--- | :--- |
| **`SUPER_ADMIN`** | IT / System Administrator | Full system configuration, user/role management, audit & security logs; **does not bypass accounting immutability** (cannot edit posted journals). |
| **`EXECUTIVE`** | CEO / Managing Director / Owner | Read-only visibility across all 8 modules, full Dashboard & Analytics Agent access, high-value PO & Payroll final approval authority. |
| **`INVENTORY_MANAGER`** | Warehouse & Stock Lead | Full control over warehouses, products, stock transfers, adjustments, and GRN receipting; read access to Sales/Purchase demand. |
| **`SALES_REP`** | Sales & Account Executive | Manage CRM leads, opportunities, quotations, sales orders, and view stock availability (cannot adjust stock or post GL entries). |
| **`PURCHASE_OFFICER`** | Procurement Specialist | Manage suppliers, requisitions, purchase orders (up to threshold), and supplier bills. |
| **`FINANCE_CONTROLLER`** | Chief Accountant / CFO | Full control over Chart of Accounts, journal posting/reversals, fiscal periods, invoices, payments, expenses, and financial statements. |
| **`HR_MANAGER`** | People Operations Lead | Manage departments, employees, attendance, leave approvals, and payroll run preparation. |
| **`SUPPORT_AGENT`** | Customer Service Specialist | Manage CRM support tickets, text replies, and read-only order/invoice context for troubleshooting. |
| **`EMPLOYEE`** | Baseline Staff User | Self-service access: view own profile, log own attendance, submit own leave requests, view own payslips, and use scoped AI Copilot. |

---

## 7.3 Granular Permission Matrix

Legend: **R** = Read, **W** = Create/Update, **A** = Approve/Post/Confirm, **X** = Full Control (R+W+A), **S** = Self-Service Only, **—** = Denied.

| Module / Resource | SUPER ADMIN | EXEC | INV MGR | SALES REP | PUR OFFICER | FIN CTRL | HR MGR | SUPPORT | EMPLOYEE |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Dashboard KPIs** | R | R | R (Inv) | R (Sales) | R (Pur) | R (Fin) | R (HR) | R (CRM) | — |
| **Inventory: Products & Stock** | X | R | X | R | R | R | — | R | — |
| **Inventory: Adjustments / Transfers** | X | — | X | — | — | R | — | — | — |
| **Sales: Quotations & Orders** | X | R | R | X | — | R | — | R | — |
| **Sales: Invoices & Payments** | X | R | — | R | — | X | — | R | — |
| **Purchase: Suppliers & POs** | X | R / A | R | — | X | R | — | — | — |
| **Purchase: Goods Receipts (GRN)** | X | R | X | — | R | R | — | — | — |
| **Purchase: Supplier Bills** | X | R | — | — | W | X | — | — | — |
| **Finance: Chart of Accounts & GL** | R | R | — | — | — | X | — | — | — |
| **Finance: Expenses** | X | R / A | W (Self) | W (Self) | W (Self) | X | W (Self) | W (Self) | W (Self) |
| **Finance: Statements (P&L, BS)** | R | R | — | — | — | R | — | — | — |
| **HRM: Employees & Attendance** | R | R | — | — | — | — | X | — | S |
| **HRM: Leave Requests** | R | R / A | S | S | S | S | X | S | S |
| **HRM: Payroll & Salaries** | — | R / A | — | — | — | R (Totals) | W | — | S (Own) |
| **CRM: Leads & Opportunities** | X | R | — | X | — | — | — | R | — |
| **CRM: Support Tickets** | X | R | — | R | — | — | — | X | — |
| **Reports & Exports** | X | X | R (Inv) | R (Sales) | R (Pur) | X | R (HR) | R (CRM) | — |
| **Admin: Users, Roles, Security** | X | R (Audit) | — | — | — | — | — | — | — |
| **AI Copilot (`ai:copilot:use`)** | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes (Scoped) |

---

## 7.4 Segregation of Duties (SoD) & Approval Thresholds

To prevent fraud and human error, SmartERP AI enforces **Segregation of Duties** and monetary approval tiers:

1. **Creator ≠ Approver Rule:** A user who creates a Purchase Order, Expense claim, Leave Request, or Payroll Run cannot approve their own submission (`requesterId !== approverId` enforced in service layer).
2. **Tiered Purchase Order Approval Limits:**
   - `<= $5,000`: Approvable by `PURCHASE_OFFICER` (if not creator) or `INVENTORY_MANAGER`.
   - `$5,001 – $25,000`: Requires `FINANCE_CONTROLLER`.
   - `> $25,000`: Requires `EXECUTIVE` approval.
3. **Payroll Dual-Control:** `HR_MANAGER` prepares and calculates the `PayrollRun`; `FINANCE_CONTROLLER` or `EXECUTIVE` performs final approval and GL posting.
4. **Salary Privacy Masking:** Even `SUPER_ADMIN` cannot read employee `base_salary` or individual `Payslip` breakdown unless explicitly granted `hr:payroll:read`—preserving HR confidentiality.

---

## 7.5 AI Agent Authorization & Delegation Rules

AI agents are **never** treated as superusers. Every agent execution runs under strict least-privilege governance:

1. **Zero Privilege Escalation:**
   When a user invokes the AI Copilot, the effective permission set for all 8 agents is:
   $$\text{EffectivePermissions} = \text{UserPermissions} \cap \text{AgentAllowedTools}$$
   For example, a `SALES_REP` asking the Copilot *"Show me the CEO's salary and post a $10,000 journal adjustment"* receives an immediate permission refusal because the user lacks `hr:payroll:read` and `finance:journal:post`.
2. **Propose-Only Default for Mutations:**
   Agents do not directly finalize high-risk business mutations. Instead, they write a structured `ApprovalRequest` (`requested_by_type = 'AI_AGENT'`) visible in the Dashboard Approval Queue for an authorized human role to approve.
3. **Autonomous Event-Triggered Agents:**
   Background event workflows (e.g., `inventory.stock_low` or `security.auth_event`) execute using narrowly scoped **Service Principals** (`system_agent_inventory`, `system_agent_security`) that only have read access to their domain and write access solely to `ai_insights` and `approval_requests`.
4. **Full Attribution in AuditLog:**
   Every tool call and approval triggered by an AI agent logs both `actor_user_id` (the human initiator, if any) and `agent_name` + `trace_id`.
