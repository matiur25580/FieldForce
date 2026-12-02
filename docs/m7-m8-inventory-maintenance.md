# M7/M8 — Parts inventory and equipment maintenance

## M7: Service parts inventory
- Tenant-scoped parts catalog with SKU, unit, opening balance and reorder threshold.
- Controlled stock adjustments require a reason; negative balances and zero movements are rejected.
- Append-only movement records capture receipts, adjustments and work-order issues with actor, quantity delta, resulting balance and timestamp.
- Parts can be issued only to active work orders; technicians may issue only to work orders assigned to their technician identity.
- Low-stock and out-of-stock summaries support replenishment planning.

## M8: Equipment maintenance and asset reliability
- Extend the existing equipment register with category, manufacturer, model, serial number, criticality and maintenance dates.
- Schedule preventive, corrective and inspection work against tenant-owned equipment.
- Enforce scheduled → in_progress → completed, with cancellation paths and substantive completion notes.
- Equipment maintenance summaries expose open, overdue and due-within-30-days counts.
- Evidence is a reference only; no upload, OEM integration or automated maintenance plan is provided.

## Security and boundaries
All reads and writes require an authenticated organization membership and role. Tenant scope is taken from the verified access token, never from request payloads. Technician stock issues are limited to assigned active work orders. Stock balances and immutable movement rows are written separately; a failed second write can require reconciliation. Add replica-set transactions or an outbox/ledger reconciliation worker before relying on this for high-criticality inventory. Counts, maintenance dates and evidence references are operator-entered; this is not procurement, accounting, a statutory inspection record, safety certification or OEM service integration.

## Validation
Run `npm run typecheck`, `npm test` and `npm run build` from the repository root.
