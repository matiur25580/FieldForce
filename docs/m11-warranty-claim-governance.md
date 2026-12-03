# M11 — Warranty claim intake and adjudication governance

## Purpose
Record customer-reported warranty claims against completed field-service work and provide a controlled internal review workflow.

## Eligibility and data model
- A claim must reference an approved service closeout in the authenticated organization.
- The reported date must fall inclusively within the warranty start/end dates recorded on that closeout.
- Work order and customer references are snapshotted from the closeout's work order; clients cannot supply organization, customer or work-order IDs.
- Claim title, issue description, reported date and one or more evidence references are required.
- Evidence references accept approved `vault://`, `s3://` or `gs://` pointers only; this workflow does not upload or serve files.

## Lifecycle
`submitted → approved | rejected | more_info_required → submitted`

- Claimant may resubmit additional information only when more information is requested.
- Only an independent owner, admin, workforce manager or supervisor may review; the original claimant cannot decide their own claim.
- Every transition uses conditional sequence checks and appends an immutable event plus an audit record.
- Approved and rejected claims are terminal in this milestone.

## API
- `GET /api/v1/operations/warranty-claims` — bounded, tenant-scoped register and status filter.
- `POST /api/v1/operations/service-closeouts/:id/warranty-claims` — submit against an approved closeout.
- `PATCH /api/v1/operations/warranty-claims/:id/decision` — independent review decision.
- `PATCH /api/v1/operations/warranty-claims/:id/respond` — claimant response to an information request.
- `GET /api/v1/operations/warranty-claims/:id/events` — append-only lifecycle history.

## Boundaries
This is an internal claim intake and adjudication record. Approval is not payment, reimbursement, repair authorization, legal entitlement determination or OEM warranty acceptance. No customer notification, supplier/OEM communication, external warranty-provider integration or payment processing is performed.
