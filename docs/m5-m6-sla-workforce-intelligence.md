# M5/M6 — SLA escalation and workforce performance

## M5: SLA escalation management
- `GET /api/v1/operations/sla/escalations` lists organization-scoped escalation cases and supports status filtering.
- `POST /api/v1/operations/work-orders/:id/sla-escalations` creates a reasoned escalation only for an overdue, non-terminal work order. An existing open/acknowledged escalation prevents duplicates.
- Priority determines escalation routing level: urgent → leadership, high → manager, other priorities → supervisor.
- `PATCH /api/v1/operations/sla/escalations/:id` moves open → acknowledged → resolved. Every transition creates an immutable event and audit record.
- `GET /api/v1/operations/sla/escalations/:id/events` returns the escalation history.

## M6: Technician performance intelligence
`GET /api/v1/operations/workforce/performance` returns per-technician assigned/completed work, on-time completions, late/breached work, recorded hours and a deterministic score. Score weights: completion rate 45%, on-time completion rate 35%, and non-breach rate 20%. Technicians with no assigned work are reported as no-data rather than assigned a fabricated score.

Recorded hours are derived from work-order time entries attributed to the technician's linked user account. Metrics do not represent GPS activity, travel time, independent quality certification or contractual SLA guarantees.

## Security
Both endpoints require authenticated roles and derive tenant scope from the active organization membership. Work-order and escalation lookups are organization-scoped. Escalation events are append-only; evidence remains reference metadata only.
