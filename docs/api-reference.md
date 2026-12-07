# FieldForce API reference

This reference is derived from the Express routers mounted by `server/src/app.ts`. It documents the implemented v1 surface; it is not a claim that every workflow is production-integrated. The source-level Zod schemas and route handlers remain authoritative for exact request validation.

## Conventions

- **Base URL:** `/api/v1`
- **JSON:** Send `Content-Type: application/json` for JSON request bodies.
- **Access token:** Protected routes require `Authorization: Bearer <access-token>`.
- **Tenant scope:** The organization is resolved from the verified access-token claim and active membership. Do not send an organization ID to select a tenant.
- **Identifiers:** Resource IDs are MongoDB ObjectId strings.
- **Validation:** Invalid payloads/IDs return structured errors; resource lookup is tenant-scoped.
- **List limits:** Most operational list endpoints currently cap results at 100–200 records. Workforce and territory registries expose page/limit metadata.
- **Errors:** Error responses use the centralized `{ "error": { "code": "...", "message": "..." } }` envelope. A not-found route returns `ROUTE_NOT_FOUND`.

## Authentication and session routes

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/v1` | Public | API identity and version |
| GET | `/api/v1/health` | Public | Health/readiness surface |
| POST | `/api/v1/auth/register` | Public, rate limited | Create user and organization |
| POST | `/api/v1/auth/login` | Public, rate limited | Authenticate and issue access/refresh session |
| POST | `/api/v1/auth/refresh` | Refresh cookie, rate limited | Rotate refresh session |
| POST | `/api/v1/auth/logout` | Refresh cookie | Revoke refresh session and clear cookie |
| GET | `/api/v1/auth/me` | Access token | Current user, organization and membership |

Refresh credentials are delivered in an HttpOnly cookie; they are not intended to be copied into application JavaScript or local storage.

## Workforce registry

All routes below require an access token. Read routes are available to active members; create/update operations are restricted to the roles stated.

| Method | Path | Write roles | Purpose |
|---|---|---|---|
| GET | `/api/v1/workforce/technicians` | — | Search/filter/paginate technician registry |
| POST | `/api/v1/workforce/technicians` | owner, admin, workforce_manager | Create technician |
| PATCH | `/api/v1/workforce/technicians/{id}` | owner, admin, workforce_manager | Update technician/status |
| GET | `/api/v1/workforce/territories` | — | Search/filter/paginate territories |
| POST | `/api/v1/workforce/territories` | owner, admin, workforce_manager | Create service territory |
| PATCH | `/api/v1/workforce/territories/{id}` | owner, admin, workforce_manager | Update territory/status |

Technician and territory query parameters include page, limit, search and status where supported. Page size is bounded by the server schema.

## Customers, sites, requests and work orders

All routes below are under `/api/v1/operations` and require an access token.

| Method | Path | Write roles / access | Purpose |
|---|---|---|---|
| GET | `/customers` | Authenticated | List tenant customers |
| POST | `/customers` | owner, admin, dispatcher, workforce_manager | Create customer |
| GET | `/sites` | Authenticated | List sites; optional customerId filter |
| POST | `/sites` | owner, admin, dispatcher, workforce_manager | Create site for an active tenant customer |
| GET | `/requests` | Authenticated | List service requests; optional status filter |
| POST | `/requests` | owner, admin, dispatcher, workforce_manager | Intake request for a tenant-matched customer/site |
| PATCH | `/requests/{id}/triage` | owner, admin, dispatcher, workforce_manager | Move a new request to triaged or rejected |
| POST | `/requests/{id}/convert` | owner, admin, dispatcher, workforce_manager | Convert a triaged request to a work order |
| GET | `/work-orders` | Authenticated | List work orders; optional status/technicianId filters |
| POST | `/work-orders` | owner, admin, dispatcher, workforce_manager | Create work order and optional schedule/technician assignment |
| PATCH | `/work-orders/{id}/dispatch` | owner, admin, dispatcher, workforce_manager | Assign active technicians and schedule dispatch |
| PATCH | `/work-orders/{id}/status` | owner, admin, dispatcher, workforce_manager, supervisor, technician | Apply an allowed lifecycle transition |
| GET | `/dispatch-board` | owner, admin, dispatcher, workforce_manager, supervisor | View scheduled dispatch window |
| POST | `/work-orders/{id}/time` | owner, admin, dispatcher, workforce_manager, supervisor, technician | Record execution time |
| POST | `/work-orders/{id}/materials` | owner, admin, dispatcher, workforce_manager, supervisor, technician | Record material usage |
| GET | `/equipment` | owner, admin, dispatcher, workforce_manager, supervisor, technician | List tenant equipment |
| POST | `/equipment` | owner, admin, workforce_manager | Register equipment |
| PATCH | `/work-orders/{id}/equipment` | owner, admin, workforce_manager, supervisor, technician | Assign equipment to work order |
| POST | `/work-orders/{id}/approval` | owner, admin, dispatcher, workforce_manager, supervisor | Record work-order approval decision |
| POST | `/work-orders/{id}/evidence` | owner, admin, dispatcher, workforce_manager, supervisor, technician | Attach evidence reference metadata |
| GET | `/analytics` | owner, admin, dispatcher, workforce_manager, supervisor | Tenant-scoped operational aggregates |
| GET | `/sla/escalations` | owner, admin, dispatcher, workforce_manager, supervisor | List/filter SLA escalations |
| POST | `/work-orders/{id}/sla-escalations` | owner, admin, dispatcher, workforce_manager, supervisor | Create a reasoned escalation |
| PATCH | `/sla/escalations/{id}` | owner, admin, dispatcher, workforce_manager, supervisor | Acknowledge or resolve escalation |
| GET | `/sla/escalations/{id}/events` | owner, admin, dispatcher, workforce_manager, supervisor | Read escalation event history |
| GET | `/workforce/performance` | owner, admin, dispatcher, workforce_manager, supervisor | Explainable technician performance summary |

Work-order transitions are allow-listed by the domain lifecycle. A completed or cancelled work order cannot be reopened through the status endpoint. Technician access is further restricted to assigned work orders where the route enforces assignment checks.

## Inventory and equipment maintenance

All routes are under `/api/v1/operations` and require an access token.

| Method | Path | Write roles / access | Purpose |
|---|---|---|---|
| GET | `/inventory/parts` | owner, admin, dispatcher, workforce_manager, supervisor, technician | Search/list parts |
| POST | `/inventory/parts` | owner, admin, workforce_manager | Create part with opening balance |
| POST | `/inventory/parts/{id}/adjustments` | owner, admin, workforce_manager, supervisor | Reasoned stock adjustment |
| GET | `/inventory/movements` | owner, admin, dispatcher, workforce_manager, supervisor | Read stock movement history |
| POST | `/work-orders/{id}/parts` | owner, admin, dispatcher, workforce_manager, supervisor, technician | Issue part to work order |
| GET | `/inventory/summary` | owner, admin, dispatcher, workforce_manager, supervisor | Inventory and low-stock summary |
| GET | `/equipment/maintenance` | owner, admin, dispatcher, workforce_manager, supervisor | List maintenance work |
| POST | `/equipment/{id}/maintenance` | owner, admin, workforce_manager, supervisor | Schedule maintenance |
| PATCH | `/equipment/maintenance/{id}/status` | owner, admin, workforce_manager, supervisor | Apply maintenance transition |
| GET | `/equipment/maintenance/summary` | owner, admin, dispatcher, workforce_manager, supervisor | Due/overdue maintenance summary |

Stock issue validates tenant ownership, work-order assignment and available quantity. Movement records provide a history trail. Balance and movement writes are not transactionally coupled in the current implementation; review `docs/security.md` before using this workflow for critical production inventory.

## Quality inspections and service closeout

All routes are under `/api/v1/operations` and require an access token.

| Method | Path | Write roles / access | Purpose |
|---|---|---|---|
| GET | `/quality/templates` | owner, admin, dispatcher, workforce_manager, supervisor, technician | List active versioned templates |
| POST | `/quality/templates` | owner, admin, workforce_manager | Create a checklist template version |
| GET | `/quality/inspections` | owner, admin, dispatcher, workforce_manager, supervisor, technician | List tenant inspections |
| POST | `/work-orders/{id}/quality-inspections` | owner, admin, dispatcher, workforce_manager, supervisor, technician | Record inspection against a template snapshot |
| GET | `/service-closeouts` | owner, admin, dispatcher, workforce_manager, supervisor | List closeout records |
| POST | `/work-orders/{id}/service-closeout` | owner, admin, dispatcher, workforce_manager, supervisor | Submit closeout with inspection and acceptance reference |
| PATCH | `/service-closeouts/{id}/decision` | owner, admin, workforce_manager, supervisor | Independently approve/reject closeout |

Closeout prerequisites include completed work, a passing inspection for the same work order and recorded customer acceptance. The submitter cannot approve their own closeout.

## Warranty claim governance and recovery

All routes are under `/api/v1/operations` and require an access token.

| Method | Path | Write roles / access | Purpose |
|---|---|---|---|
| GET | `/warranty-claims` | owner, admin, dispatcher, workforce_manager, supervisor | List warranty claims |
| GET | `/warranty-claims/aging` | owner, admin, dispatcher, workforce_manager, supervisor | Aging summary |
| GET | `/warranty-claims/{id}/events` | owner, admin, dispatcher, workforce_manager, supervisor | Claim event history |
| POST | `/service-closeouts/{id}/warranty-claims` | owner, admin, dispatcher, workforce_manager, supervisor | Submit claim against approved closeout |
| PATCH | `/warranty-claims/{id}/respond` | owner, admin, dispatcher, workforce_manager, supervisor | Respond to an information request |
| PATCH | `/warranty-claims/{id}/decision` | owner, admin, workforce_manager, supervisor | Record claim review decision |
| POST | `/warranty-claims/{id}/adjudication` | owner, admin, workforce_manager, supervisor | Record line-level adjudication |
| GET | `/warranty-recovery/receivables` | owner, admin, workforce_manager, supervisor | List approved recovery receivables |
| GET | `/warranty-recovery/reconciliation` | owner, admin, workforce_manager, supervisor | Reconcile outstanding balances by currency |
| GET | `/warranty-recovery/receivables/{id}/receipts` | owner, admin, workforce_manager, supervisor | List receipts for a receivable |
| POST | `/warranty-recovery/receivables/{id}/receipts` | owner, admin, workforce_manager, supervisor | Record an externally received recovery receipt |

Money is represented as integer minor units in persistence/reconciliation. Currency totals are never combined. Adjudication and receipt workflows use MongoDB transactions and therefore require a transaction-capable replica set or sharded cluster. These APIs record recovery evidence; they do not initiate payments or post to an accounting ledger.

## Common response patterns

- Collection: `{ "items": [...] }`, sometimes with `page`, `limit`, `total` and `pages`.
- Single resource: `{ "item": {...} }`.
- Creation: HTTP `201` with the created resource envelope.
- No-content logout: HTTP `204`.
- Validation/authorization/not-found/conflict errors: centralized structured error envelope.

## Operational and integration boundaries

- No binary file upload is implemented by evidence-reference endpoints.
- No live GPS tracking, employee telemetry, payment initiation, accounting posting or external insurer integration is implied.
- The exact accepted fields, bounds, enums and transition preconditions are defined in the route Zod schemas and domain helpers.
- For security assumptions and known hardening gaps, see [Security controls](security.md) and [Architecture](architecture.md).
