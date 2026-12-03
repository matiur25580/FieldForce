# M12 — Warranty claim ageing intelligence

## Purpose
Provide a deterministic, read-only view of warranty-claim age so authorized operations teams can prioritize internal follow-up using recorded claim creation dates and lifecycle states.

## Age bands
- **Fresh:** 0–7 whole days open
- **Aging:** 8–14 whole days open
- **Stale:** 15–30 whole days open
- **Long open:** more than 30 whole days open
- **Closed:** approved or rejected claims, excluded from open-age buckets

Claims in `submitted` and `more_info_required` remain open. Age is calculated from the persisted `createdAt` timestamp; no due dates, response-time commitments or historical deadlines are invented.

## API
- `GET /api/v1/operations/warranty-claims/aging` — tenant-scoped summary and bounded claim register.
- Optional `status` filter accepts the existing claim lifecycle states.
- Optional `from` and `to` ISO date filters constrain claim creation time; when both are supplied the interval cannot exceed 366 days.
- A request matching more than 1,000 records returns `422` and asks the caller to narrow the filter.

## Controls and boundaries
- Organization scope is derived exclusively from the authenticated session.
- Access is limited to owner, admin, dispatcher, workforce manager and supervisor roles.
- Read-only reporting; it does not change claim state, assign reviewers, send reminders, contact customers, or initiate repair/payment.
- Age bands describe elapsed age only. They are not an SLA, regulatory deadline, warranty entitlement decision or supplier/OEM performance score.
