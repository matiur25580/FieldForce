# FieldForce

**Enterprise Field Workforce & Service Operations Management Platform**

FieldForce coordinates distributed technicians, customer service requests, work orders, scheduling, dispatch, service territories, equipment usage, customer approvals and SLA performance for field-service organizations.

## M1 — Enterprise foundation
- npm workspaces TypeScript monorepo with React 19/Vite client and Express + TypeScript API.
- MongoDB/Mongoose lifecycle and Zod environment validation.
- Helmet, restricted CORS, bounded JSON parsing, generic centralized API errors and versioned health endpoint.
- Responsive operations dashboard preview for work orders, technician coverage, SLA attention and activity, using illustrative sample data.
- Node 22 GitHub Actions CI, Dockerfiles, MongoDB Docker Compose and engineering documentation.

## Local development
Requirements: Node.js 22+, npm and MongoDB 7+.
1. Copy `.env.example` to `.env`.
2. Start MongoDB locally or run `docker compose up -d mongo`.
3. Run `npm install` and `npm run dev`.

Client: http://localhost:5174 · API: http://localhost:4100/api/v1 · Health: http://localhost:4100/api/v1/health

## Validation
`npm run typecheck` · `npm test` · `npm run build`

## Scope boundaries
M1 is a foundation, not a live dispatch platform. Work orders, technician counts, SLA indicators, customer names and territory metrics are illustrative. Authentication, tenant-scoped workforce records, customer/site management, scheduling, dispatch, mobile technician workflows, location tracking, messaging and SLA automation are future milestones. Location and customer privacy controls must be designed before collecting real data. No deployment is included.

See `docs/architecture.md`, `docs/security.md` and `docs/roadmap.md`.
