# FieldForce

**Enterprise Field Workforce & Service Operations Management Platform**

FieldForce is designed to coordinate field technicians, service territories, customer requests, work orders, scheduling, dispatch and service performance for distributed service organizations.

## Delivered milestones

### M1 — Enterprise foundation
- npm workspaces TypeScript monorepo with React 19/Vite client and Express + TypeScript API.
- MongoDB/Mongoose lifecycle and Zod environment validation.
- Helmet, restricted CORS, bounded JSON parsing, generic centralized errors and versioned health endpoint.
- Responsive field operations workspace, CI and Docker Compose.

### M2 — Identity and workforce registry
- Organization registration and login with scrypt password hashing.
- 15-minute HMAC-SHA256 access tokens and rotating 30-day refresh sessions stored as hashed digests in HttpOnly cookies.
- Organization memberships and server-side RBAC: owner, admin, dispatcher, workforce_manager, supervisor, technician and viewer.
- Per-request validation of active user, organization and membership.
- Tenant-scoped technician and service-territory registries, search, pagination, lifecycle status, skill metadata and territory assignment.
- Compound tenant-scoped unique indexes and append-only identity/workforce audit events.
- Authenticated React workspace for creating and reviewing technicians and territories.

### M5 — SLA escalation management
- Detect overdue, non-terminal work orders and create reasoned escalation records.
- Priority-derived escalation levels (supervisor/manager/leadership), acknowledgement and resolution lifecycle.
- Append-only escalation events and audit records, tenant-scoped queries and duplicate-active-escalation prevention.

### M7 — Parts inventory operations
- Tenant-scoped parts catalog, stock balances, reasoned adjustments, immutable movement history, reorder visibility and work-order part issue.

### M8 — Equipment maintenance intelligence
- Equipment asset metadata, preventive/corrective/inspection scheduling, constrained maintenance lifecycle, completion notes and due/overdue summaries.

### M6 — Technician performance intelligence
- Technician-level assigned/completed work, on-time completion, SLA breach rate and recorded execution hours.
- Explainable deterministic performance score with component rates and no-data handling.
- Metrics are calculated from recorded work-order assignments and time entries; no GPS or live telemetry is collected.

### M9 — Quality inspection governance
- Organization-scoped versioned checklist templates and immutable inspection snapshots.
- Required checks, pass/fail results, substantive findings on failure and assigned-technician access control.

### M10 — Service closeout governance
- Requires completed work, passed inspection for the same job and existing approved customer acceptance.
- Records acceptance reference, warranty dates and completion summary; submitter cannot approve their own closeout.
- Tenant-scoped decisions and audit events preserve review accountability.

## Local development
Requirements: Node.js 22+, npm and MongoDB 7+.
1. Copy .env.example to .env.
2. Set AUTH_TOKEN_SECRET to a unique random secret of at least 32 characters before production.
3. Start MongoDB locally or run docker compose up -d mongo.
4. Run npm install and npm run dev.

Client: http://localhost:5174 · API: http://localhost:4100/api/v1 · Health: http://localhost:4100/api/v1/health

## Validation
npm run typecheck · npm test · npm run build

## Scope and limitations
The authenticated workforce and territory screens read actual records from the connected MongoDB organization. No GPS tracking, technician live telemetry, customer PII, dispatch engine, work-order workflow or automated SLA calculation is implemented in M2. The project is not certified or claimed production-ready; see docs/security.md for remaining hardening. No deployment is performed by this workflow.
\n\n## M3/M4 operations API\nThe authenticated `/api/v1/operations` API supports customer/site management, service request intake and triage, work-order scheduling and dispatch, technician assignment, SLA tracking, time/material logs, equipment assignment, approval records, evidence references and operational analytics. Tenant scope is derived from the access token. Evidence uploads and external messaging are intentionally out of scope.\n

See `docs/m9-m10-quality-closeout.md` and `docs/m7-m8-inventory-maintenance.md` for workflows, API boundaries and hardening notes.


- **M11 — Warranty claim governance:** capture claims against approved service closeouts, validate the recorded warranty period, retain secure evidence pointers and manage independent, auditable claim decisions. Internal workflow only; no payment, reimbursement or OEM integration.

---

## Product brief and intended users
FieldForce supports field service organizations, dispatchers, workforce managers, supervisors, technicians, service coordinators, inventory teams and operations leaders. It coordinates the service lifecycle from request intake and dispatch through execution, parts, maintenance, inspection, escalation and approved close-out.

## Enterprise capability map
- Refresh-token-backed identity, organization membership and role-scoped workforce access.
- Technician skills, service territories and tenant-scoped customer/site records.
- Service request triage, work-order scheduling, technician dispatch and SLA tracking.
- Time/material records, equipment assignment and parts inventory issue.
- SLA escalation, equipment maintenance and technician performance intelligence.
- Versioned quality inspections and independent service close-out governance.

## Architecture and quality
React/TypeScript/Vite, Express/TypeScript and MongoDB/Mongoose with Zod validation, hashed refresh-session digests and tenant-aware authorization. Preserve server-derived tenant scope, guarded workflow transitions, independent approvals and append-only audit events. Run typecheck, tests and build; verify CI independently.

- [Versioned API route reference](docs/api-reference.md) — implemented v1 routes, access roles, request conventions and integration boundaries.
- [Security and regression test matrix](docs/security-test-matrix.md) — current automated test evidence and prioritized coverage gaps.

## Privacy and operational boundaries
No GPS tracking or live technician telemetry is collected unless a separately documented integration is implemented. Performance metrics are calculated from recorded assignments/time entries, not objective employee rankings. Evidence references are not file uploads; external messaging and customer acceptance integrations are not implied. Apply least privilege, secure cookies, TLS, managed secrets, backups and independent security review before production.

## Illustrative dashboard gallery
These 12 vertically arranged panels are **illustrative mockups** with fictional technicians, jobs and metrics. They are not captured production screens or live dispatch telemetry.

![FieldForce twelve illustrative dashboard screens](docs/assets/dashboard-gallery.svg)

1. **Field operations command center** — Workload, open jobs, escalations and field readiness.
2. **Technician and skill registry** — Technician profiles, skills, status and assignment eligibility.
3. **Service territory management** — Territory ownership, coverage metadata and workload context.
4. **Customer request intake** — Customer/site service requests and triage lifecycle.
5. **Dispatch and work-order board** — Scheduling, assignment, execution status and dispatch coordination.
6. **SLA escalation management** — Priority-derived escalation, acknowledgement and resolution.
7. **Parts inventory and issue** — Part catalogue, balances, adjustments and work-order issue.
8. **Equipment maintenance planner** — Preventive/corrective maintenance plans and due-state.
9. **Technician performance intelligence** — Recorded assignments, completion, SLA and execution-hour measures.
10. **Quality inspection workspace** — Versioned checklists, immutable results and failure findings.
11. **Service closeout approval** — Inspection/customer acceptance prerequisites and independent decision.
12. **Operational analytics and audit** — Service trends, tenant-scoped measures and audit events.

## Roadmap and production readiness
The milestone sections above remain the source of truth for delivered functionality. Future candidates include route optimization, secure customer notifications, offline technician workflows, verified location integrations, observability, disaster recovery and accessibility/security validation. These are not claimed as implemented.
