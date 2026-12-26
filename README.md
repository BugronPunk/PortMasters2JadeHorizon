# PortMasters 2: Jade Horizon

Trade goods, manage artisans and equip a ship on the maritime Silk Road. Play a private Horizon Voyage, compete in a shared harbor, or charter a cooperative Fleet Voyage. See the [player guide](docs/NEW_FEATURES_GUIDE.md) for round order, difficulty and multiplayer rules.

## Local setup

Use Node.js 20.19 or later. Before installing, set the following in a local `.env` file or in your shell. Keep existing settings if you already have a database.

```ini
DATABASE_URL=file:./db/custom.db
```

Run from the repository root in a Unix shell.

```sh
npm ci
npm run db:deploy
npm run dev
```

Open [localhost:2232](http://localhost:2232) and register a captain. To play two captains on one machine, use separate browser profiles. Tabs in the same profile share a session.

`npm ci` generates the Prisma client. `db:deploy` applies committed migrations. For an existing development file created by `db:push`, see [database setup and deployment](docs/deployment.md) before running migrations.

## Verification

| Command                   | Coverage                                                                 |
| ------------------------- | ------------------------------------------------------------------------ |
| `npm run verify`          | ESLint, the test suites in `npm test`, TypeScript and a production build |
| `npm run test:effects`    | Individual Boons, Ship Modules and other modifiers                       |
| `npm run test:matrix`     | Seeded combinations, calculated prices, orders and boards                |
| `npm run test:systems`    | Cross system checks including Fleet Settlement                           |
| `npm run test:simulation` | Seeded voyages, save restoration and endings                             |
| `npm run test:ledger`     | Localized messages and shared entries                                    |
| `npm run test:e2e`        | Playwright scenarios with Fleet disabled and enabled                     |

Install Chromium once with `npx playwright install chromium`. Stop the local development server before running the browser suite. It starts isolated instances on ports 2299 and 2300 with temporary SQLite files. Set `E2E_PORT` to change the first port. The second uses the next port.

## Code map

- [Game data](src/lib/game/constants.ts) defines the cards, recipes, names and descriptions. [Difficulty](src/lib/game/difficulty.ts) sets the schedules.
- [Engine](src/lib/game/engine.ts) exports the gameplay functions. [Fleet](src/lib/game/fleet) handles cooperative play. The browser applies personal gameplay decisions and saves the resulting state.
- [Server](server.ts) runs Next.js and Socket.IO together. [Realtime handlers](src/server/realtime) coordinate the harbor, shared payments, phase changes and standings. [API routes](src/app/api) handle accounts, saved games and administration.
- [Interface](src/components/portmasters) renders the game. Update both [languages](src/lib/i18n) when changing a rule. Store ledger entries as a key and typed parameters in the [catalog](src/lib/game/logCatalog.ts) so earlier entries can be read in either language.
- [Prisma](prisma/schema.prisma) defines persistent data. [Tests](scripts/tests) cover the engine, persistence, multiplayer and browser flows.

Joe Zhou and Aaron Zhu started this edition. The [original single player prototype](docs/originalSinglePlayerGame.html) is a separate historical game with its own rules.
