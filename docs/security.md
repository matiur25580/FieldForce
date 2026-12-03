# Security controls and operational boundaries

## Identity and sessions
- Passwords are hashed with Node.js scrypt using a per-password random salt; plaintext passwords are never persisted.
- Access tokens are HMAC-SHA256 signed, expire after 15 minutes and are verified on every protected request.
- Refresh tokens are cryptographically random, stored only as SHA-256 digests, rotated atomically and delivered in an HttpOnly, SameSite=Lax cookie scoped to the auth API. Logout revokes the active refresh session.
- Authentication endpoints have an in-process rate limit. Production must use a shared rate-limit store across multiple API instances.
- Set a unique AUTH_TOKEN_SECRET (at least 32 characters) in every non-development environment. Startup rejects the development placeholder in production.
- The first organization creator receives the owner role. Login currently selects the first active organization membership; organization switching/invitations are future work.

## Tenant isolation and authorization
- Tenant context comes exclusively from a signed access-token claim; request body, query and route organization IDs are never trusted.
- Every authenticated request revalidates active user, organization and membership records.
- Technician and territory queries, updates and unique indexes are scoped by organizationId.
- Owner, admin and workforce_manager can create/update workforce and territory records. Other authenticated roles have read access only to these registries.
- Audit events are append-only at the API boundary for identity and workforce mutations.

## Data handling
- Helmet, explicit CORS origin, 1 MB JSON body limit, schema validation and generic centralized error responses are enabled.
- No GPS tracking, location history, customer PII or technician live telemetry is collected in M2. Postal codes are manually configured territory metadata.
- Do not place real personal or customer data into demo/test environments without appropriate notices, retention rules, access controls and data processing review.

## Remaining production hardening
M2 is a portfolio-grade implementation baseline, not a certification or claim of production readiness. Before real deployment: use a managed secrets vault and key rotation, HTTPS, secure cookie domain/SameSite review, distributed rate limiting, monitoring and redacted logs, account recovery/email verification, invitations and multi-org selection, MFA/SSO, refresh-token reuse detection/session management, transaction-capable MongoDB deployment for registration consistency, backup/restore drills, security review and incident response. Consider CSRF protections if cookie-authenticated state-changing endpoints are added.
\n\n## M3/M4 operational controls\n- Customer, site, service request, work order and equipment reads/writes are scoped to the authenticated organization claim.\n- Customer/site pairs and assigned technicians are validated against the same tenant before work order creation or dispatch.\n- Work-order status transitions are allow-listed; execution logs, approvals and evidence references are audit recorded.\n- Evidence is reference metadata only. No file upload, GPS tracking, live telemetry, external customer messaging, or automated SLA commitments are included.\n
## M7/M8 inventory and maintenance controls
- All parts, movements, equipment and maintenance queries include the authenticated organization scope. Request bodies cannot select a tenant.
- Stock decreases use a conditional atomic update that requires sufficient on-hand quantity; negative balances are rejected. Technician issues require an active technician record assigned to the active work order.
- Movement and maintenance history records carry immutable tenant, actor, resource, timestamp and transition/quantity fields.
- Maintenance transitions are constrained; completion requires a substantive note. Evidence is reference metadata only.
- Balance and movement writes are not transactionally coupled in this iteration. Reconciliation/transactional outbox hardening is required before critical production inventory use.


## M13 warranty adjudication and recovery controls
- Claim totals are derived server-side from validated line amounts; monetary values use integer minor units and ISO currency. Client-supplied tenant IDs and aggregate totals are not trusted.
- Every claim line requires an independent reasoned decision; full/partial approval is bounded by line and claim amounts. Claim submitter cannot adjudicate their own claim.
- Approval creates one tenant-scoped recovery receivable in the claim currency. Receipts require a unique tenant-scoped external reference, positive amount, outstanding-balance cap and expected version.
- Adjudication/receivable creation and receipt/balance/event/audit writes use MongoDB transactions. A transaction-capable replica set is required; standalone MongoDB is insufficient for these M13 write paths.
- Currency totals are grouped and never combined. No payment initiation, insurer integration, accounting posting or legal entitlement determination is included.