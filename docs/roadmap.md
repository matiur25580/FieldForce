# Product roadmap

- **M1 — Enterprise foundation (merged):** TypeScript MERN monorepo, validated configuration/database lifecycle, security baseline, CI, containers and field operations dashboard shell.
- **M2 — Identity and workforce registry:** organization registration/login, short-lived access tokens, rotating HttpOnly refresh cookie, tenant membership/RBAC, audit events, technician directory, skills and service territories.
- **M3 — Customer requests and dispatch:** customer/site registry, work orders, scheduling, dispatch board, assignments and SLA clocks.
- **M4 — Field execution and intelligence:** work-order time/material logs, equipment assignment, approval records, evidence references and tenant-scoped operational analytics.
- **M5 — SLA escalation management:** reasoned escalation cases, priority-based routing levels, acknowledgement/resolution and append-only event history.
- **M6 — Technician performance intelligence:** assigned/completed work, on-time delivery, SLA breach rates and recorded time with explainable scores.
- **M7 — Parts inventory operations:** tenant-scoped parts catalog, stock balances, reasoned adjustments, work-order issues, immutable movement history and reorder visibility.
- **M8 — Equipment maintenance intelligence:** asset metadata, preventive/corrective maintenance lifecycle, completion evidence references and due/overdue summaries.
- **M9 — Quality inspection governance:** versioned checklists, work-order inspection results, required checks, findings and evidence references.
- **M10 — Service closeout governance:** completed-job package, passed inspection and recorded customer acceptance prerequisites, warranty metadata and independent closeout review.
- **M11 — Warranty claim governance:** claims linked to approved service closeouts, warranty-window eligibility, secure evidence references, independent review, reasoned decisions, claimant resubmission, append-only event history and audit records.
- **M13 — Warranty claim decision & recovery reconciliation (implementation branch):** line-item full/partial adjudication, currency-preserving recovery receivables, partial receipt records, per-currency outstanding reconciliation and transaction-bound audit history.

M11/M13 implementation is in a stacked feature branch pending the planning dependency and review. External warranty integrations, payment initiation, accounting posting, repair authorization and legal entitlement decisions are not included.
