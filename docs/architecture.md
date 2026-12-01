# FieldForce architecture

## M1 foundation
FieldForce is an npm-workspaces monorepo with a React 19 + TypeScript + Vite client and a Node.js + Express + TypeScript API. MongoDB persistence is provided through Mongoose.

- `client/`: responsive operations dashboard shell and Vite development server (5174).
- `server/`: versioned Express API (4100).
- `server/src/config/env.ts`: Zod-validated environment.
- `server/src/config/database.ts`: MongoDB connection lifecycle.
- `server/src/routes/health.ts`: process and database health endpoint.
- `server/src/app.ts`: security middleware, CORS, API identity and structured errors.

## Planned domain boundaries
1. Organization identity, tenant isolation, roles and workforce registry.
2. Customer accounts, service sites, territories and skills.
3. Customer requests, scheduling, dispatch and work orders.
4. Technician execution, time/materials, equipment, customer approvals and SLA reporting.

The M1 dashboard contains clearly illustrative sample operational data only. No GPS tracking, customer PII, real dispatch, scheduling or SLA automation is connected.