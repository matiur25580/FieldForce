# FieldForce architecture

## Platform
FieldForce is an npm-workspaces monorepo: React 19 + TypeScript + Vite client; Node.js + Express + TypeScript API; MongoDB through Mongoose.

## M1 foundation
- client/: responsive field operations workspace.
- server/: versioned API, validated environment and MongoDB lifecycle.
- Helmet, restricted CORS, bounded JSON parsing, health/readiness endpoints, centralized error handling, CI and container definitions.

## M2 identity and workforce
- Organization, User, Membership: organization ownership and tenant membership with role.
- RefreshSession: hashed opaque refresh credentials, expiration and rotation/revocation.
- Technician, Territory: tenant-scoped registry with compound unique indexes.
- AuditEvent: append-only identity and workforce event records.
- middleware/auth.ts: HMAC access-token verification plus live account, organization and membership status checks.
- routes/auth.ts: registration, login, refresh, logout and current profile.
- routes/workforce.ts: paginated/searchable technician and territory registry endpoints.

## Tenant security contract
The organization identifier used by domain queries is derived only from the verified access-token claim. Client-provided tenant identifiers are ignored. Reads, updates, territory assignments and compound unique indexes include the authenticated tenant scope. Role authorization is checked server-side.

## Planned domain boundaries
1. M1: Enterprise engineering foundation.
2. M2: Organization identity, membership RBAC, technician and service territory registry.
3. M3: Customer accounts, service sites, requests, work orders, scheduling and dispatch.
4. M4: Field execution, time/materials, equipment, customer approvals and SLA reporting.

The workspace dashboard now reads live technician and territory records after authentication. Work order/SLA values from the original M1 preview are not presented as live data. No GPS tracking or customer location history is implemented.
\n\n## M3 dispatch and M4 execution\n- routes/operations.ts exposes organization-scoped customers, service sites, requests, work orders, dispatch board, execution logs, equipment, approvals, evidence references and aggregate analytics.\n- Work orders carry scheduled windows, technician assignments, lifecycle timestamps and SLA due/breach timestamps.\n- Customer evidence is stored as a safe external reference only; this milestone does not implement file upload or customer messaging.\n
## M7/M8 parts and equipment reliability
- routes/inventory-maintenance.ts adds tenant-scoped parts, append-only stock movement history, work-order part issue, equipment maintenance scheduling and lifecycle APIs.
- Part balances are maintained on the part record; each successful stock action writes a separate immutable movement record. This two-write boundary is documented for future transactional/outbox hardening.
- Equipment metadata extends the existing FF_Equipment model; maintenance records reference the asset and maintain an independent scheduled/in-progress/completed/cancelled lifecycle.
- All API tenant predicates derive from authenticated claims. Technician part issues additionally verify the active technician record and work-order assignment.
