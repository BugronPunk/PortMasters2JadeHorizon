# Running and deploying PortMasters 2: Jade Horizon

The app runs as a single process. Next.js, which provides both the website and its API routes, and the Socket.IO realtime layer, which handles presence, chat, and live game status, share the same HTTP server and the same port defined in `server.ts`. There is nothing else to run beside it: no reverse proxy, no second service, and no separate database server.

The database is a single SQLite file that this one process reads and writes directly.

## Running it locally

```bash
npm install
npm run db:push
npm run dev
```

Running `npm install` also generates the Prisma client. `npm run db:push` creates the SQLite schema once; without it, `npm run dev` still starts, but the empty database has no tables and registration fails with "no such table". The app, including the website and the realtime layer, is then available at `http://localhost:2232`.

If you want to share your local instance, for example through ngrok, point it to the same port:

```bash
ngrok http 2232
```

## Deploying to Railway

A `railway.json` file at the repository root already instructs Railway how to build and start the app, so a new project pointed at this repository should work immediately. It runs:

| Phase | Command                        |
| ----- | ------------------------------ |
| Build | `npm install && npm run build` |
| Start | `npm run start`                |

Railway assigns the public `PORT` automatically. `server.ts` reads it from the environment, so you do not need to set one.

### Persisting the database

Railway’s filesystem is cleared on every deploy, so the SQLite file must live on a Railway volume in order to survive redeployments.

1. In the Railway service, add a volume, for example mounted at `/data`.
2. Set `DATABASE_URL=file:/data/prod.db` on the service.
3. Deploy. `npm run start` runs `prisma migrate deploy` before starting the server (see `package.json`), so the tables are created automatically the first time the app boots against that volume, no manual step required.

### Switching Fleet Voyage on

Fleet Voyage ships with the same deployment. Its `FleetVoyage` table arrives through the migrations, so there is no manual schema step. The mode stays hidden until the service has `FLEET_ENABLED=1` (or `true`). Add that variable beside `DATABASE_URL` and redeploy; with it unset, the flag endpoint, the realtime handlers and every Fleet screen stay inert, and every harbor behaves exactly as before. See [FLEET_PLAN.md](FLEET_PLAN.md) for the mode and its checks.

### Opening the Harbor Office

The admin console at `/admin` stays closed until the service has an `ADMIN_KEY` variable. Set it on the Railway service alongside `DATABASE_URL`, using something long and random, then sign in to the deployed game with the account that should run the harbor, open `/admin`, and present the key. That account becomes the one admin, permanently, and can appoint moderators from there. Choose the account with care: the seat is claimed exactly once, and after that the key opens nothing for anyone, the admin included. The key is never written to the database. Before the seat is claimed, rotating it is just changing the variable and redeploying; after the claim it is no longer checked at all, so a rotation only matters once the seat has been released by hand. If the admin account is ever lost, the seat is released only by hand, by clearing that account's `role` column in the database, after which the key works exactly once more.

### Moving captains to a new deployment

Accounts move through the Harbor Office, not by copying the database file. Export the roster from the old server's office, then on the new server sign in, claim the admin seat, and import the file. Every captain arrives with their own password, display name and Renown level; rooms, saved voyages, merits, roles and the moderation log stay behind. If you claimed the new seat under a captain name that is also in the file, that entry is skipped, because a new registration always gets a freshly salted password hash. Claim the seat from a captain name the file does not hold if you want that old account carried across intact.

### Picking up a schema change

Schema changes are committed as migrations under `prisma/migrations/` (`npm run db:migrate` locally to generate one). `prisma migrate deploy` runs automatically on every boot via the `start` script and only applies migrations that have not run yet, so a deploy never replays history. There is nothing extra to run by hand in production.

Postgres is not a drop in substitute. Prisma 7 connects through a driver adapter, and `src/lib/db.ts` builds `@prisma/adapter-better-sqlite3` directly. Moving to Postgres means changing the datasource provider, installing and wiring a Postgres adapter in that file, and regenerating the client; that path is not covered by the test suite. Use the volume above for a supported deployment.
