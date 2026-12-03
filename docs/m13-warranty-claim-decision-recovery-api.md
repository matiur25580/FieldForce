# M13 warranty decision & recovery API

All endpoints are under `/api/v1/operations`, require bearer authentication and use tenant scope from the active signed membership.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/service-closeouts/:id/warranty-claims` | Submit claim with ISO currency, line descriptions and decimal amounts |
| POST | `/warranty-claims/:id/adjudication` | Independent full/partial/reject/information decision |
| GET | `/warranty-recovery/receivables?page=1&limit=25&status=open` | Bounded receivable register |
| GET | `/warranty-recovery/reconciliation` | Totals grouped by currency |
| GET | `/warranty-recovery/receivables/:id/receipts` | Receipt metadata history |
| POST | `/warranty-recovery/receivables/:id/receipts` | Record a partial or final recovery receipt |

## Adjudication body
`decision`: `approved`, `partially_approved`, `rejected`, or `more_info_required`; `note` (12–1200 chars); `expectedVersion` (claim event sequence); `lineDecisions`: one item per claim line with `lineId`, decimal `approvedAmount` and a 5–500 character rationale.

Full approval must equal the entire claim amount. Partial approval must be between zero and the full claim amount. Rejection and information request must approve zero.

## Receipt body
`amount` (positive decimal, max two fractional digits), `externalReference` (3–120 chars, unique within tenant), `receivedAt` (ISO date), `note` (8–1000 chars), `expectedVersion` (receivable version). Duplicate references, stale versions and amounts exceeding the outstanding balance are rejected.

All monetary values are persisted as integer minor units. Currency totals are never combined. Receipt creation and receivable balance changes require a transaction-capable MongoDB replica set.
