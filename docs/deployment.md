# Running Jade Horizon

Use the [local setup](../README.md#local-setup) for development. One Node.js process serves Next.js, the API and Socket.IO. Keep a single instance because active room coordination uses process memory.

## Production

Set `DATABASE_URL` before installation and at runtime. Use an absolute path on persistent storage, such as `file:/data/prod.db`. The process needs write access to the directory. Back up the database before upgrading.

```sh
npm ci
npm run build
npm start
```

The start script applies pending migrations and launches the custom server. It uses Unix shell syntax. The server reads `PORT` and defaults to 2232. The [Railway configuration](../railway.json) uses `npm install && npm run build` and `npm run start`. Mount the volume at the directory named in `DATABASE_URL` and route traffic to the same service for HTTP and WebSocket requests.

## Optional settings

- Set `FLEET_ENABLED=1` or `FLEET_ENABLED=true` and restart to enable cooperative Fleet Voyages. Hosts charter a shared Horizon harbor with a shared Sea Chart before departure.
- To claim the first Harbor Office administrator, set `ADMIN_KEY` to a private random value, sign in as the intended administrator and enter the key at `/admin`. Only one account can claim the seat. Changing the key does not transfer an existing appointment. The administrator can appoint moderators.

A roster export includes captain names, display names, password hashes and Renown levels. Keep the file private. Preview the import and check for skipped names with conflicting password hashes. To transfer voyages, roles and other server records as well, use a full SQLite backup while the service is stopped.

## Database commands

- `npm run db:deploy` prepares the SQLite path and applies the migrations in `prisma/migrations`. Run it again after pulling schema changes.
- `npm run db:migrate` creates a migration during schema development. Review and commit its SQL. Run `npm run db:generate` to refresh the client.
- `npm run db:push` synchronizes a disposable development file directly with the schema. It does not create migration history. If deployment reports P3005 on such a file, keep it intact and use a fresh file for a local production trial.
- **Destructive commands** include `npm run db:reset` and `npm run db:clean`. Reset rebuilds from migrations. Clean deletes game data. With `npm run db:clean -- --keep-users`, accounts, sessions and account history remain, while rooms, messages and moderation history are removed. Check the target database first.
