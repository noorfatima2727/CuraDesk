# Clinic SaaS

Multi-tenant clinic appointment management. Current stage: Phase 0 (project setup).

## Prerequisites

- Windows 10/11, Git, VS Code
- Node.js 26 and pnpm 12.31.0
- Docker Desktop with WSL2 (must be running)

## Setup (PowerShell, in the project root)

```powershell
pnpm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

`.env` holds local settings. Never commit it. The sample password is for local use only.

## Database

```powershell
docker compose up -d
docker compose ps
docker compose logs db
docker compose stop
```

`docker compose down -v` deletes the database data. Changing the database user or
password in `.env` has no effect on an existing volume.

The application does not connect to the database until Phase 1.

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
```

## Structure

```
apps/api          NestJS API
apps/web          React + Vite frontend
packages/shared   Zod schemas and types used by both
.github/workflows CI
```

CI needs `pnpm-lock.yaml`, so commit it after the first install.