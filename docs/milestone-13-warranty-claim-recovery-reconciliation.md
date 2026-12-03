# M13 — Warranty Claim Decision & Recovery Reconciliation

## Outcome
Complete the internal warranty claim review lifecycle and reconcile approved claim amounts against recorded recovery receipts without initiating payments.

## Acceptance criteria
- Add reviewer decisions: approved, partially approved, rejected, or information-required, each with rationale.
- Validate approved amount is non-negative and no greater than claimed amount; preserve currency and line-level explanation.
- Require reviewer separation from claimant/submitter and conditional state transitions.
- Record recovery receivables and partial receipt metadata linked to an approved claim, with immutable transaction references and actor events.
- Calculate outstanding recovery by claim and currency; never combine different currencies.
- Prevent duplicate external reference values per tenant and guard concurrent receipt updates.
- Add bounded finance workspace, APIs, deterministic amount/reconciliation tests, and tenant/RBAC coverage.

## Boundaries
No insurer integration, payment initiation, legal entitlement determination, accounting posting, or guarantee of reimbursement.