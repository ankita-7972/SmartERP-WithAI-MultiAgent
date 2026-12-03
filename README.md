# SmartERP AI

**SmartERP AI** is an enterprise-grade, AI-powered Multi-Agent Enterprise Resource Planning (ERP) platform designed for small, medium, and large businesses. It unifies core business operations—Inventory, Sales, Purchasing, Finance, Human Resources, CRM, Dashboarding, and Analytics—around a shared transactional PostgreSQL database and a coordinated LangGraph multi-agent AI engine powered by the Gemini API.

> **Status:** Architecture & Documentation Phase (Pre-Implementation Blueprint)

---

## Key Capabilities

- **Unified Core ERP (8 Modules):** Dashboard, Inventory Management, Sales Management, Purchase Management, Finance Management, Human Resource Management (HRM), Customer Relationship Management (CRM), and Reports & Analytics.
- **8 Specialized AI Agents + Orchestrator:** Built with Python, FastAPI, LangGraph, and Gemini API—covering Inventory, Sales, Purchase, Finance, HR, Customer Support, Analytics, and Security.
- **Strict Transactional Integrity:**
  - Zero negative stock enforced via PostgreSQL `CHECK` constraints, row-level locking (`FOR UPDATE`), and an immutable stock movement ledger.
  - Double-entry general ledger ensuring every posted journal entry balances ($\sum \text{Debits} = \sum \text{Credits}$).
  - Comprehensive immutable `AuditLog` capturing user, system, and AI agent actions.
- **Role-Based Access Control (RBAC) & JWT Auth:** Fine-grained module/resource permissions, refresh token rotation, and AI agent tool-execution guardrails.
- **Text-First Business Intelligence:** Focused exclusively on structured business data, text-based records, and AI analysis (no photo uploads, video processing, or CCTV monitoring).

---

## Technology Stack

| Layer | Technologies | Hosting / Runtime |
| :--- | :--- | :--- |
| **Frontend** | React.js, Tailwind CSS | Vercel |
| **Core ERP API** | Node.js, Express.js, Prisma ORM, Zod | AWS (ECS Fargate / ALB) |
| **Database** | PostgreSQL | AWS RDS (Multi-AZ) |
| **AI Multi-Agent Engine** | Python, FastAPI, LangGraph, Gemini API, Pydantic | AWS (ECS Fargate) |
| **Cache & Async Queues** | Redis, BullMQ | AWS ElastiCache |
| **Security & Auth** | JWT (RS256/HS256), RBAC, Helmet, Rate Limiting | AWS Secrets Manager + App Layer |

---

## Architecture Overview

```mermaid
flowchart LR
    User["Web Client (React + Tailwind on Vercel)"] -->|HTTPS / REST + JWT| ALB["AWS Application Load Balancer"]
    ALB --> API["Core ERP Backend (Node.js + Express + Prisma)"]
    API <-->|ACID Transactions| PG[("PostgreSQL (AWS RDS)")]
    API <-->|Cache & Job Queues| Redis[("Redis + BullMQ (ElastiCache)")]
    API <-->|Authenticated Internal HTTP / Jobs| AI["AI Multi-Agent Engine (FastAPI + LangGraph)"]
    AI -->|LLM Inference & Structured Tool Calls| Gemini["Google Gemini API"]
    AI -->|Read Context / Guarded Tool Execution| API
```

- **Node.js / Express.js** serves as the single transactional **System of Record** via Prisma ORM.
- **Python / FastAPI + LangGraph** orchestrates the 8 specialized AI agents. Agents never bypass business rules to mutate database tables directly; all state changes flow through validated ERP service endpoints or human-in-the-loop approval queues.

---

## Documentation Index

All architectural, functional, security, and operational blueprints live inside the [`docs/`](./docs/) directory:

| # | Document | Description |
| :--- | :--- | :--- |
| 1 | [Project Overview](./docs/PROJECT_OVERVIEW.md) | Vision, target personas, core modules, agent summary, scope boundaries, and architectural principles. |
| 2 | [Requirements](./docs/REQUIREMENTS.md) | Functional requirements (FR) per ERP module, non-functional requirements (NFR), and business invariants. |
| 3 | [System Architecture](./docs/SYSTEM_ARCHITECTURE.md) | High-level & component architecture, inter-service communication, BullMQ workflows, and data flow diagrams. |
| 4 | [Database Design](./docs/DATABASE_DESIGN.md) | PostgreSQL & Prisma ERD, complete table definitions, relationships, constraints, and indexing strategy. |
| 5 | [API Documentation](./docs/API_DOCUMENTATION.md) | REST API conventions, authentication endpoints, core ERP endpoints, AI gateway endpoints, and error schemas. |
| 6 | [AI Agent Design](./docs/AI_AGENT_DESIGN.md) | LangGraph orchestration topology, state schema, and detailed specs for all 8 specialized AI agents. |
| 7 | [User Roles & Permissions](./docs/USER_ROLES_AND_PERMISSIONS.md) | RBAC matrix, system roles, granular permission taxonomy, and AI agent delegation rules. |
| 8 | [Security Design](./docs/SECURITY_DESIGN.md) | Threat model, JWT lifecycle, encryption, input validation, audit logging, and AI prompt/tool security. |
| 9 | [Development Roadmap](./docs/DEVELOPMENT_ROADMAP.md) | Phased implementation plan from foundation to production launch with milestones and dependencies. |
| 10 | [Testing Strategy](./docs/TESTING_STRATEGY.md) | Unit, integration, contract, database invariant, AI evaluation, E2E, and security testing plans. |
| 11 | [Deployment Guide](./docs/DEPLOYMENT_GUIDE.md) | Environment setup, Vercel & AWS infrastructure topology, CI/CD pipelines, monitoring, and DR runbooks. |

---

## Scope & Design Constraints

To keep the platform focused, deterministic, and lightweight:
- **Included:** Structured ERP transactions, text-based records, automated workflows, natural-language AI copilot queries, forecasting, anomaly detection, and text/CSV/JSON reporting.
- **Excluded (Strict Restrictions):** No photo/image upload features, no video processing, and no CCTV monitoring.

---

## Repository Structure (Planned)

```text
SmartERP-AI/
├── docs/                       # Complete architectural & engineering documentation
├── frontend/                   # React.js + Tailwind CSS SPA (Vercel)
├── backend/                    # Node.js + Express.js + Prisma ORM Core ERP API (AWS)
├── ai-engine/                  # Python + FastAPI + LangGraph + Gemini API Agents (AWS)
├── infrastructure/             # Terraform / AWS ECS, RDS, ElastiCache & CI/CD configs
└── README.md
```
