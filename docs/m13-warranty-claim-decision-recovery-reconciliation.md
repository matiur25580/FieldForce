# M13 — Warranty claim decision and recovery reconciliation

## Purpose
Extend the M11 warranty claim register with a reasoned, independent financial decision and an auditable record of approved recovery. This is an internal workflow; it does not submit insurer claims, initiate payments, post accounting journals, authorize repairs or determine legal entitlement.

## Claim intake
- A claim must reference an approved service closeout in the authenticated organization and a reported date inside its recorded warranty period.
- Each claim contains one to 30 described line items, an ISO 4217 currency code and positive decimal amounts with at most two fractional digits.
- Monetary values are converted to integer minor units before persistence. The server derives line IDs and claim totals; clients cannot set organization, customer, work order, claim number or approved amount.
- Evidence is reference metadata only and must use the existing approved vault://, s3:// or gs:// boundary.

## Independent adjudication
- Only owner, admin, workforce manager or supervisor roles can adjudicate.
- The original claim submitter cannot adjudicate their own claim.
- Each line requires exactly one decision, a non-negative amount not exceeding its claimed amount, and a substantive line rationale.
- Full approval must equal the complete claim total; partial approval must be positive and below the total; rejection and information requests approve zero.
- The overall decision requires a reason. An expected event sequence and conditional update reject stale decisions with HTTP 409.
- Approved amounts create one organization-scoped recovery receivable for the claim and currency. Claim status, line decisions, event history, receivable and audit event are committed in one MongoDB transaction.

## Recovery receipt recording
- Finance roles can record a partial or final receipt against an existing tenant-scoped receivable.
- A receipt requires a positive amount, external reference, received date and reasoned note. The server rejects amounts above the remaining approved balance.
- The receivable version and received balance are conditionally updated. Receipt, append-only receipt event and audit event share a MongoDB transaction.
- Organization-scoped external receipt references are unique to prevent duplicate recording. Concurrent updates return HTTP 409.
- Reconciliation groups approved, received and outstanding minor-unit totals by currency. Currencies are never combined.

## API
All routes are mounted under `/api/v1/operations` and require authenticated organization context.

| Method | Path | Purpose |
|---|---|---|
| POST | `/warranty-claims/:id/adjudication` | Independent line-level full/partial/reject/information decision |
| GET | `/warranty-recovery/receivables` | Bounded, paginated receivable register |
| GET | `/warranty-recovery/reconciliation` | Outstanding totals grouped by currency |
| GET | `/warranty-recovery/receivables/:id/receipts` | Receipt history for a tenant-scoped receivable |
| POST | `/warranty-recovery/receivables/:id/receipts` | Record partial/final recovery receipt |

Claim intake remains at `POST /service-closeouts/:id/warranty-claims`; claim list, event history and information-request response remain in the M11 warranty API.

## Integrity and operational boundaries
- Tenant scope is always derived from the authenticated access token.
- Amounts are exact integer minor units; floating point is not used for persisted totals.
- Unique indexes protect claim receivable creation and external receipt references.
- Conditional version/sequence checks protect decisions and receipt balances from stale writes.
- Evidence remains pointer metadata; no upload or public URL fetching is implemented.
- MongoDB transactions require a replica-set or sharded deployment. A standalone MongoDB instance cannot run these multi-document transactional workflows.
- API/database integration, multi-tenant adversarial and multi-user browser tests remain necessary before production use.
