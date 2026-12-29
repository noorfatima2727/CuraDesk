# Clinic SaaS

Multi-tenant clinic appointment management.

## Status

| Stage                                                               | State                                               |
| ------------------------------------------------------------------- | --------------------------------------------------- |
| Phase 0: project setup                                              | Complete                                            |
| Phase 1, Group 1: schema and first migration                        | Complete                                            |
| Phase 1, Group 2A: restricted role, RLS, security tests             | Complete                                            |
| Phase 1, Group 2A.1: audit fixes                                    | In review: pending commit, push and CI verification |
| Phase 1, Group 2B: tenant transaction helper and NestJS integration | Not started                                         |
| Phase 1, Group 2C: two-clinic seed and end-to-end checks            | Not started                                         |

## Prerequisites

- Windows 10/11, Git, VS Code
- Node.js 26 and pnpm 12.31.0
- Docker Desktop with WSL2 (must be running)

## Setup (PowerShell, in the project root)

```powershell
pnpm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

`.env` holds local settings. Never commit it. Set `APP_DB_PASSWORD` (16+ characters) and use
the same value inside `DATABASE_URL`. The sample values are for local use only.

## Database

```powershell
docker compose up -d
docker compose ps
docker compose logs db
docker compose stop
```

`docker compose down -v` deletes the database data. Changing the database user or
password in `.env` has no effect on an existing volume.

Then, with the database running:

```powershell
pnpm --filter @clinic/database migrate:deploy    # apply migrations (owner account)
pnpm --filter @clinic/database db:app-password   # set the clinic_app password
pnpm --filter @clinic/database db:check          # connect as clinic_app
```

Never edit an applied migration; add a new one. Every new table needs `ENABLE` and
`FORCE ROW LEVEL SECURITY`, explicit grants and policies. The API does not use the
database yet.

## Development

```powershell
pnpm dev
```

- Web: http://localhost:5173
- API health: http://localhost:3000/health

If you change `API_PORT`, also update the proxy in `apps/web/vite.config.ts`.

## Checks

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format
pnpm format:check
pnpm --filter @clinic/database test:integration   # needs Docker running
```

## Structure

```
apps/api          NestJS API
apps/web          React + Vite frontend
packages/shared   Zod schemas and types used by both
packages/database Prisma schema, migrations and database security tests
.github/workflows CI
```

CI runs the checks and security tests, and applies the migrations to a fresh PostgreSQL.
