# API security and regression test matrix

This matrix separates automated evidence from checks that still require broader integration fixtures. A route being present is not evidence that every listed scenario is covered.

## Existing automated test coverage

| Area | Existing test file(s) | Assertions represented |
|---|---|---|
| API foundation | `server/src/app.test.ts` | API identity/version, structured 404, unauthenticated workforce denial, registration password validation |
| Credential primitives | `server/src/security.test.ts` | scrypt password verification, access-token signature tampering, opaque refresh-token digest |
| Tenant model/index behavior | `server/src/tenant-models.test.ts` | Tenant model and index invariants |
| Work-order lifecycle | `server/src/operations-domain.test.ts` | Allowed forward transitions, terminal states, prevention of skipped lifecycle stages |
| Operations behavior | `server/src/operations.test.ts` | Operations route/domain behavior |
| Inventory and maintenance | `server/src/inventory-maintenance.test.ts` | Stock and maintenance domain behavior |
| Quality and closeout | `server/src/quality-closeout.test.ts` | Inspection and closeout rules |
| Warranty claims | `server/src/warranty-claims.test.ts` | Claim lifecycle, warranty period, independent review and evidence reference constraints |
| Warranty aging/recovery | `server/src/warranty-claim-aging.test.ts`, `server/src/warranty-recovery.test.ts` | Aging/recovery calculations, minor-unit money handling, line-level approval bounds, receipt caps and currency separation |
| Mock-backed route security | `server/src/security.test.ts`, `server/src/app.test.ts`, `server/src/tenant-isolation.integration.test.ts` | Credential primitives, anonymous-route rejection, token-derived filters, forged tenant input rejection, membership/user revalidation and technician-create role matrix |
| Real database tenant isolation | `server/src/tenant-isolation.database.test.ts` | Two actual organizations and memberships in MongoDB; Workforce technician list/update/create/territory isolation; Operations work-order list/status isolation; Inventory part list/adjustment isolation; Quality inspection list/create isolation; Warranty claim list/adjudication isolation; persisted-state, movement/event and audit-side-effect checks; tenant-scoped unique employee codes |

## Database-backed security evidence

`server/src/tenant-isolation.database.test.ts` connects to a disposable MongoDB database, creates two independent organizations/users/memberships and real tenant-owned records, then exercises the Express HTTP routes with signed access tokens. Coverage includes Workforce, Operations, Inventory, Quality and Warranty representative list/write paths. It verifies persisted data and audit, stock-movement and claim-event side effects rather than asserting only mocked model arguments.

CI provisions an isolated MongoDB service and supplies `MONGODB_TEST_URI`. For local runs, start a disposable MongoDB instance and run:

```bash
MONGODB_TEST_URI=mongodb://127.0.0.1:27017/fieldforce_tenant_isolation_test npm test
```

Do not point this variable at a production or shared database: the suite drops its selected test database before running.

## Remaining security scenarios

| Priority | Scenario | Expected invariant | Status |
|---|---|---|---|
| P0 | Tenant A reads or updates Tenant B records through operations, inventory, quality and warranty routes | Every lookup/update predicate is tenant-bound; no cross-tenant data or side effects | Representative real MongoDB HTTP tests now cover work-order status, inventory adjustment, quality inspection creation and warranty adjudication; full route-by-route matrix and additional resource types remain outstanding |
| P0 | Forged organizationId on all create/update routes | Server derives tenant exclusively from verified membership/token | Workforce create and list query covered; extend across remaining create/update routes |
| P0 | Disabled user, suspended membership or suspended organization | Request denied before protected handler | Mock-backed tests cover disabled user and suspended membership; add real DB revocation matrix |
| P0 | Role outside allow-list mutates each sensitive resource | HTTP 403; no mutation | Mock-backed seven-role matrix covers technician creation; extend DB-backed matrix to sensitive routes |
| P0 | Technician accesses unassigned work order | HTTP 403; no data leakage | Route guard exists; add two-technician integration fixture |
| P1 | Concurrent work-order/claim state transition | One valid transition; stale update rejected | Expand optimistic concurrency integration tests |
| P1 | Duplicate receipt external reference | Unique tenant constraint rejects duplicate | Add duplicate/concurrent write test |
| P1 | Receipt exceeds outstanding amount | Rejected without changing receivable or event history | Domain helper covered; add persistence test |
| P1 | Failed multi-document transaction | No partial event/audit/aggregate writes | Requires replica-set-backed integration test |
| P1 | Malformed IDs, oversized payloads and invalid enums | Structured 4xx; no persistence mutation | Add parameterized request-contract tests |
| P2 | Rate limit across multiple API instances | Shared store enforces global threshold | Requires production-like shared-store test; current limiter is in-process |
| P2 | Refresh-token reuse after rotation/revocation | Rejected and session behavior audited | Expand session lifecycle integration coverage |
| P2 | Evidence reference points outside approved storage scheme | Rejected by domain policy | Extend per-route reference validation tests |

## Cross-router authentication regression

`server/src/app.test.ts` sends unauthenticated requests to workforce, operations, inventory, quality and warranty-claim/recovery route groups. Each must fail with HTTP 401 and `AUTH_REQUIRED` before protected handlers can return data.

## How to run validation

From the repository root:

```bash
npm ci
npm run audit
npm run typecheck
npm test
npm run build
```

CI runs these commands with Node.js 22 and a disposable MongoDB 7 replica set: `npm ci`, `npm audit --audit-level=high`, typecheck, tests and production build. Passing CI is a regression signal, not a security certification or proof of complete integration coverage.

## Test data and safety

Use synthetic organizations, users, technicians, territories, customers, work orders and evidence references. Never place real customer/employee information, production credentials or real evidence URLs in fixtures. The database-backed suite drops only its dedicated test database.


## Supply-chain checks
- `package-lock.json` is the root workspace lockfile and is required for CI installs.
- CI uses `npm ci` and fails on high or critical npm advisories.
- Dependabot proposes weekly npm and GitHub Actions updates.
- GitHub Dependency Review is not enabled because repository dependency graph is disabled; npm audit is the active blocking dependency check.
- CodeQL analyzes the JavaScript/TypeScript codebase on pull requests, main pushes and a weekly schedule.
