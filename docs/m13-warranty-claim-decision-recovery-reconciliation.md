# M13 — Warranty claim decision & recovery reconciliation

## Scope
Complete internal warranty claim adjudication and reconcile approved claim amounts against recorded recovery receipts. All money is stored as integer minor units and currency is preserved as an ISO 4217 code. Different currencies are never added together.

## Claim intake
- A claim must reference an approved same-tenant service closeout and a reported date inside its warranty window.
- Claim submission includes 1–30 line items. Each line has a description and a positive amount with at most two decimal places.
- The server generates immutable line identifiers and derives the claim total; client-supplied totals and tenant IDs are not trusted.
- Evidence remains secure storage references only; no file bytes are accepted.

## Adjudication
- `POST /api/v1/operations/warranty-claims/:id/adjudication` supports approved, partially_approved, rejected and more_info_required decisions.
- Every claim line receives an approved amount and a rationale. The line amount cannot exceed its claimed amount; aggregate approved amount cannot exceed the claim total.
- Full approval must equal the claimed total; partial approval must be greater than zero and below the total; rejection and information requests approve zero.
- Reviewer must differ from claimant. The request carries the claim event sequence as expectedVersion; conditional update rejects stale decisions.
- Approval and recovery receivable creation are committed in a MongoDB transaction. A transaction-capable replica set is required.
- The legacy decision endpoint refuses direct full approval; approvals must use the M13 adjudication endpoint.

## Recovery reconciliation
- An approved or partially approved claim creates one tenant-scoped receivable in the same currency, with an immutable approved amount.
- `GET /api/v1/operations/warranty-recovery/receivables` lists bounded receivables.
- `GET /api/v1/operations/warranty-recovery/reconciliation` groups approved, received and outstanding totals by currency.
- `GET /api/v1/operations/warranty-recovery/receivables/:id/receipts` lists receipt metadata.
- `POST /api/v1/operations/warranty-recovery/receivables/:id/receipts` records a partial or final receipt with external reference, received date, rationale and expected receivable version.
- Tenant-scoped unique index prevents reuse of an external receipt reference. A MongoDB transaction couples the receipt, balance update, append-only receipt event and audit event. Receipt amount must be positive and cannot exceed outstanding balance.
- Receivable updates use compare-and-set version checks; duplicate references and stale updates return conflict responses.

## Security and audit
All routes authenticate the active membership, derive organization scope from the signed session, enforce owner/admin/workforce_manager/supervisor roles for finance decisions, and bound list pages to 100. Claim adjudication is restricted to independent reviewers. Receipts and decisions are audit recorded; receipt events are append-only.

## Boundaries
No insurer integration, payment initiation, bank reconciliation, accounting posting, legal entitlement determination or guarantee of reimbursement. This is an internal workflow, not an external warranty provider decision.
