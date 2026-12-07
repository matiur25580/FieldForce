# API security and regression test matrix

This matrix separates existing automated evidence from checks that still require integration fixtures or dedicated tests. A route being present is not evidence that every listed scenario is covered.

## Existing automated test coverage

| Area | Existing test file(s) | Assertions represented |
|---|---|---|
| API foundation | `server/src/app.test.ts` | API identity/version, structured 404, unauthenticated workforce denial, registration password validation |
| Credential primitives | `server/src/security.test.ts` | scrypt password verification, access-token signature tampering, opaque refresh-token digest |
| Tenant model/index behavior | `server/src/tenant-models.test.ts` | Tenant model and index invariants (see test source for exact assertions) |
| Work-order lifecycle | `server/src/operations-domain.test.ts` | Allowed forward transitions, terminal states, prevention of skipped lifecycle stages |
| Operations behavior | `server/src/operations.test.ts` | Operations route/domain behavior (see test source for exact fixtures) |
| Inventory and maintenance | `server/src/inventory-maintenance.test.ts` | Stock and maintenance domain behavior |
| Quality and closeout | `server/src/quality-closeout.test.ts` | Inspection and closeout rules |
| Warranty claims | `server/src/warranty-claims.test.ts` | Claim lifecycle, warranty period, independent review and evidence reference constraints |
| Warranty aging/recovery | `server/src/warranty-claim-aging.test.ts`, `server/src/warranty-recovery.test.ts` | Aging/recovery calculations, minor-unit money handling, line-level approval bounds, receipt caps and currency separation |
| Route security | `server/src/security.test.ts`, `server/src/app.test.ts`, `server/src/tenant-isolation.integration.test.ts` | Credential primitives, anonymous-route rejection, authenticated tenant filter enforcement, forged tenant input rejection, membership/user revalidation and technician-create role matrix |

## Cross-router authentication regression

`server/src/app.test.ts` includes a no-database smoke test that sends unauthenticated requests to workforce, operations, inventory, quality and warranty-claim/recovery route groups. Each must fail with HTTP 401 and `AUTH_REQUIRED` before protected handlers can return data.

## Required security test scenarios for the next hardening pass

| Priority | Scenario | Expected invariant | Status |
|---|---|---|---|
| P0 | Tenant A reads tenant-scoped technician list while forging organizationId in query | Query and count filters must use token organization, not caller input | HTTP route test asserts tenant filter using model doubles; real two-tenant database fixture remains outstanding |
| P0 | Tenant A updates a resource ID belonging to Tenant B | Update predicate includes token organization; no audit/write occurs when no tenant-matched record exists | HTTP route test asserts tenant predicate and 404 using model doubles; real two-tenant database fixture remains outstanding |
| P0 | User submits forged organizationId in body/query | Server derives tenant exclusively from verified membership/token | HTTP tests cover technician create body and list query; extend across remaining create/update routes |
| P0 | Disabled user or suspended membership uses otherwise valid token | Request denied before protected handler | HTTP tests cover disabled user and suspended membership; suspended organization case remains outstanding |
| P0 | Role outside allow-list mutates restricted resource | HTTP 403; no mutation | HTTP table-driven test covers all seven roles for technician creation; extend matrix to other sensitive write routes |
| P0 | Technician accesses unassigned work order | HTTP 403; no data leakage | Route guard exists; add two-technician integration fixture |
| P1 | Concurrent work-order/claim state transition | One valid transition; stale update rejected | Expand optimistic concurrency integration tests |
| P1 | Duplicate receipt external reference | Unique tenant constraint rejects duplicate | Add duplicate/concurrent write test on replica-set CI service |
| P1 | Receipt exceeds outstanding amount | Rejected without changing receivable or event history | Domain helper covered; add persistence transaction test |
| P1 | Failed multi-document transaction | No partial event/audit/aggregate writes | Requires replica-set-backed integration test |
| P1 | Malformed IDs, oversized payloads and invalid enums | Structured 4xx; no persistence mutation | Add parameterized request-contract tests |
| P2 | Rate limit across multiple API instances | Shared store enforces global threshold | Requires production-like shared-store test; current limiter is in-process |
| P2 | Refresh-token reuse after rotation/revocation | Rejected and session behavior audited | Expand session lifecycle integration coverage |
| P2 | Evidence reference points outside approved storage scheme | Rejected by domain policy | Extend per-route reference validation tests |

## How to run validation

From the repository root:

```bash
npm install
npm run typecheck
npm test
npm run build
```

The current CI workflow runs these four commands with Node.js 22. Passing CI is a regression signal, not a security certification or proof of complete integration coverage.

## Test data and safety

Use synthetic organizations, users, technicians, customers, work orders and evidence references. Never place real customer/employee information, production credentials or real evidence URLs in fixtures. Replica-set-dependent transaction tests should run against an isolated disposable MongoDB service.
