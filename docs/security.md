# Security controls and operational boundaries

## Identity and sessions
- Passwords are hashed with Node.js scrypt using a per-password random salt; plaintext passwords are never persisted.
- Access tokens are HMAC-SHA256 signed, expire after 15 minutes and are verified on every protected request.
- Refresh tokens are cryptographically random, stored only as SHA-256 digests, rotated atomically and delivered in an HttpOnly, SameSite=Lax cookie scoped to the auth API. Logout revokes the active refresh session.
- Authentication endpoints are limited to 20 attempts per 15 minutes per IP. Authenticated workforce, operations, inventory, maintenance, quality and warranty API routers apply a 180-request-per-minute per-IP limit. The current express-rate-limit store is in-process; production must use a shared store across multiple API instances.
- Set a unique AUTH_TOKEN_SECRET (at least 32 characters) in every non-development environment. Startup rejects the development placeholder in production.
- The first organization creator receives the owner role. Login currently selects the first active organization membership; organization switching/invitations are future work.

## Tenant isolation and authorization
- Tenant context comes exclusively from a signed access-token claim; request body, query and route organization IDs are never trusted.
- Every authenticated request revalidates active user, organization and membership records.
- Technician and territory queries, updates and unique indexes are scoped by organizationId. Workforce free-text search uses validated literal equality filters rather than compiling user input into database regular expressions.
- Owner, admin and workforce_manager can create/update workforce and territory records. Other authenticated roles have read access only to these registries.
- Audit events are append-only at the API boundary for identity and workforce mutations.

## Data handling
- Helmet, explicit CORS origin, 1 MB JSON body limit, schema validation and generic centralized error responses are enabled.
- No GPS tracking, location history, customer PII or technician live telemetry is collected in M2. Postal codes are manually configured territory metadata.
- Do not place real personal or customer data into demo/test environments without appropriate notices, retention rules, access controls and data processing review.

## Remaining production hardening
M2 is a portfolio-grade implementation baseline, not a certification or claim of production readiness. Before real deployment: use a managed secrets vault and key rotation, HTTPS, secure cookie domain/SameSite review, distributed rate limiting, monitoring and redacted logs, account recovery/email verification, invitations and multi-org selection, MFA/SSO, refresh-token reuse detection/session management, transaction-capable MongoDB deployment for registration consistency, backup/restore drills, security review and incident response. Consider CSRF protections if cookie-authenticated state-changing endpoints are added.


## M3/M4 operational controls
- Customer, site, service request, work order and equipment reads/writes are scoped to the authenticated organization claim.
- Customer/site pairs and assigned technicians are validated against the same tenant before work order creation or dispatch.
- Work-order status transitions are allow-listed; execution logs, approvals and evidence references are audit recorded.
- Evidence is reference metadata only. No file upload, GPS tracking, live telemetry, external customer messaging, or automated SLA commitments are included.

## M7/M8 inventory and maintenance controls
- All parts, movements, equipment and maintenance queries include the authenticated organization scope. Request bodies cannot select a tenant.
- Stock decreases use a conditional atomic update that requires sufficient on-hand quantity; negative balances are rejected. Technician issues require an active technician record assigned to the active work order.
- Movement and maintenance history records carry immutable tenant, actor, resource, timestamp and transition/quantity fields.
- Maintenance transitions are constrained; completion requires a substantive note. Evidence is reference metadata only.
- Part creation, stock adjustments and work-order part issuance transactionally couple stock balances, immutable movement records and audit events; a failed operation cannot leave a partial stock history.
- Maintenance scheduling and status transitions transactionally couple maintenance records, equipment status/dates and audit events. Completion requires a substantive note, and stale concurrent transitions are rejected.


## M13 warranty adjudication and recovery controls
- Claim totals are derived server-side from validated line amounts; monetary values use integer minor units and ISO currency. Client-supplied tenant IDs and aggregate totals are not trusted.
- Every claim line requires an independent reasoned decision; full/partial approval is bounded by line and claim amounts. Claim submitter cannot adjudicate their own claim.
- Approval creates one tenant-scoped recovery receivable in the claim currency. Receipts require a unique tenant-scoped external reference, positive amount, outstanding-balance cap and expected version.
- Adjudication/receivable creation and receipt/balance/event/audit writes use MongoDB transactions. A transaction-capable replica set is required; standalone MongoDB is insufficient for these M13 write paths.
- Currency totals are grouped and never combined. No payment initiation, insurer integration, accounting posting or legal entitlement determination is included.
## M13 warranty decision and recovery controls
- Claim line amounts and recovery receipts are normalized to integer minor units; currency is stored per claim and receivable, and reconciliation never aggregates across currencies.
- Claim adjudication is restricted to designated finance/operations leadership roles; the original submitter cannot review their own claim. Every line requires a reasoned amount decision.
- Receivable balances use optimistic version checks and conditional updates; receipts cannot exceed outstanding approved amounts. Organization-scoped unique references prevent duplicate receipt capture.
- Claim decision, claim event, receivable and audit event are transactionally committed. Receipt balance, receipt, receipt event and audit event are transactionally committed. MongoDB must run as a replica set or sharded cluster for these workflows.
- Recovery receipts are accounting evidence records only; there is no payment processing, ledger posting, external insurer integration or binary evidence upload.


## Dependency and build integrity
- The npm workspaces repository commits one root `package-lock.json`; workspace dependencies are resolved and pinned together.
- CI uses `npm ci` rather than mutating dependency resolution with `npm install`.
- CI enforces `npm audit --audit-level=high`; high and critical advisories block validation.
- Dependabot checks npm workspace dependencies and GitHub Actions updates weekly.
- CodeQL analyzes JavaScript/TypeScript on pull requests, main pushes and a weekly schedule. GitHub's Dependency Review action is not enabled because this repository's dependency graph is currently disabled; npm audit remains the active blocking dependency gate.
- Keep dependency upgrades reviewable and test the complete workspace after major-version changes. An audit pass is a point-in-time signal, not a substitute for ongoing patching or security review.
