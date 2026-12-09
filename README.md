# RVR Taxi

Multi-tenant taxi dispatch and fleet platform. The repository contains the API, background workers, dispatch dashboard, driver PWA, client PWA, and super-admin app.

## Applications

| Workspace | Purpose | Local URL |
| --- | --- | --- |
| `apps/backend` | Express API, Socket.IO, Prisma | `http://localhost:3000` |
| `apps/frontend` | Dispatch dashboard | `http://localhost:5173` |
| `apps/driver-pwa` | Driver app | `http://localhost:5174` |
| `apps/client-pwa` | Passenger app | `http://localhost:5175` |
| `apps/super-admin` | Platform administration | `http://localhost:5176` |
| backend workers | Outbox, reports, rides, email, SMS | started by Docker Compose |

Shared TypeScript contracts and UI configuration live in `packages/shared` and `packages/config`.

## Start the local stack

Requirements: Node.js 20+, npm 11+, and Docker Compose.

1. Copy `.env.example` to `.env`.
2. Set `POSTGRES_PASSWORD`, `MINIO_ROOT_USER`, and `MINIO_ROOT_PASSWORD`. Generate secrets with `openssl rand -hex 48` for `JWT_SECRET` and `openssl rand -hex 32` for `SENSITIVE_DATA_KEY`.
3. Start the stack:

   ```sh
   docker compose up --build
   ```

The dispatch dashboard is at `http://localhost:8080` and the driver app is at `http://localhost:8081`. The compose stack starts PostgreSQL, Redis, MinIO, the API, workers, and those two web apps.

The production super-admin app is served at `https://rvrtaxi.site/super-admin/`. Build it for that path with `VITE_BASE_PATH=/super-admin/ npm run build --workspace=@taxi/super-admin`.

To run the client PWA or super-admin locally against the API, install dependencies with `npm ci`, then start the desired workspace, for example:

```sh
npm run dev --workspace=@taxi/client-pwa
npm run dev --workspace=@taxi/super-admin
```

Vite proxies `/api` to `http://localhost:3000` by default. Override `VITE_API_URL` in the workspace environment when the API runs elsewhere.

## Database changes

For disposable local databases, `docker compose` currently uses `prisma db push` and then rehashes stored CNP values. This keeps local schema setup simple.

Generate a migration against a development database, then review the SQL before it is committed:

```sh
npm run prisma:migrate:dev --workspace=@taxi/backend -- --name describe_change
```

For deployment, back up the database and apply only committed migrations with:

```sh
npm run prisma:migrate:deploy --workspace=@taxi/backend
```

Migration status can be inspected with `npm run prisma:migrate:status --workspace=@taxi/backend`. Do not use `prisma db push` against production data. The checked-in migration history is incremental and has no initial baseline migration; an existing database must be baselined against its actual schema before adopting `migrate deploy`. Do not mark migrations as applied until the corresponding schema changes have been confirmed in that database.

## Useful commands

```sh
npm run build
npm run typecheck
npm run prisma:generate --workspace=@taxi/backend
npm run prisma:seed --workspace=@taxi/backend
```

The backend configuration and local environment template are in [`apps/backend/.env.example`](apps/backend/.env.example). Keep production secrets in the runtime environment or a secret manager; do not commit them.
