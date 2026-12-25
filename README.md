# PortMasters 2: Jade Horizon

A browser based trading game set on the maritime Silk Road, played either with a shared harbor or alone on a Horizon Voyage. In a shared harbor the host sets sail once the harbor is ready, and everyone plays the same voyage in lockstep: draft a boon, buy at port, barter with the other captains, put artisans to work, fill trade orders, settle wages and pirates, refit at the shipyard. A solo Horizon Voyage runs the same engine with the barter window closed and an Imperial Assessment waiting at the end of each leg. In a shared harbor whoever completes the voyage with the highest Reputation is crowned Sea Master. Progression carries across voyages, three difficulty tiers change how hard the sea pushes back, and a small moderation console keeps the harbor civil.

## Quick start

```bash
# Install dependencies, and generate the Prisma client
npm install

# Create the SQLite tables
npm run db:push

# Serve everything at http://localhost:2232
npm run dev
```

Register a captain and look around. To try the multiplayer side, open a second browser or a private window rather than a second tab, since tabs in the same browser share one cookie jar and one session.

Two things surprise people first: the port is 2232, not 3000, and there is no separate backend to start. `server.ts` is the whole app.

## What this project is, and what it is not

Three separate codebases carry the PortMasters 2 name. This is the third, and it is not a fork of either of the others.

| Project                                                                        | What it is                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [PortMasters2](https://github.com/LostInHustle/PortMasters2)                   | The original successor. A Python WebSocket server with an HTML and JavaScript client, accounts stored in JSON. Two captains per game.                                                                                            |
| [PortMasters2-ReactApp](https://github.com/LostInHustle/PortMasters2-ReactApp) | A full TypeScript rebuild of that game as an npm workspaces monorepo: a Node WebSocket backend with a React 19 and Vite frontend. Same rules, new engine. Two captains per game.                                                 |
| **This repo**                                                                  | A separate attempt at taking the original single player game online, started by Joe Zhou and Aaron Zhu. One Next.js process serves the site, the API and the realtime layer. A harbor holds as many captains as want to sail it. |

All three descend from the same single player prototype. That prototype also ships here as a playable standalone build at [docs/originalSinglePlayerGame.html](docs/originalSinglePlayerGame.html), maintained separately from the Next.js game so the single player rules stay available for comparison. From that shared ancestor this project goes its own way: its own server architecture, realtime layer, database schema, difficulty tiers and progression systems. Treat it as its own thing rather than a fork that has to stay in sync with the other two.

<details>
<summary>Why some internal names still say "portmasters"</summary>

The source folder `src/components/portmasters` and a few `localStorage` keys such as `portmasters_tutorial_seen` kept their original names on purpose. Renaming the folder means rewriting every import path that touches it for no benefit, since nobody outside the codebase sees a folder name, and renaming the storage keys would pop the tutorial open again for everyone who had already dismissed it. Everywhere the name is actually visible (page title, in game banner, log messages, docs, package metadata) it reads PortMasters 2, with Jade Horizon as the edition name, and the page title reads PortMasters 2: Lords of the Silk Road (Jade Horizon). The deliberate exception is `docs/originalSinglePlayerGame.html`, which keeps its original file name and internal identifiers so it stays easy to compare with the prototype it came from.

</details>

## The game

### The shape of a round

Every round runs the same seven steps, and every captain in the harbor moves through them together. Nobody advances until everyone still active has readied up.

| Step                       | What happens                                                                                                            |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Boon Draft                 | Draw from a pool of boons that bend the rules for the coming round; the screen names the exact pool and every condition |
| Phase 1: Port Purchase     | Buy raw materials from the port market                                                                                  |
| Barter                     | Trade goods and Gold directly with the other captains                                                                   |
| Artisan Management         | Hire artisans and assign what each of them crafts                                                                       |
| Phase 2: Trade Transaction | Fill trade orders for Gold and Reputation                                                                               |
| Phase 3: Settlement        | Production lands, wages and maintenance come due, pirates may find you                                                  |
| Phase 4: Shipyard          | Upgrade the ship, draft and rig modules; the screen names the exact pool and every lock                                 |

A solo voyage has no second captain to barter with, so it skips the Barter step and moves straight from Phase 1 to Artisan Management, and it advances without a ready gate. A Horizon Voyage opens the round one step earlier, on the Sea Chart, where the port of call is chosen before the boon draft; a Tiding on that card is answered before the helm is free.

Both drafts can only deal what the voyage has opened. A classic voyage opens its later content tiers by round, and Fair Winds never opens one at all; a Horizon Voyage opens one with each leg, and Renown also fences some modules off until its pages open. Installed modules never return to a draft. A boon swap costs 10 Gold, free for the Free Trader's first swap each leg and 20 Gold under Jade Seal IV, and deals boons you were not just shown; a module swap is free and deals unseen modules first, keeping an old option only when the unseen pool runs out. The draft screens state the exact pool, every lock, and when the rest arrives, and the rules guide explains the same in both languages.

### Difficulty tiers

The host picks a tier when creating the harbor. It sets the length of the voyage, how much of the content opens up, and how hard the sea pushes back.

| Tier              | Rounds | Charters (classic) | Raid odds         | Renown | The pitch                                                                                                                          |
| ----------------- | ------ | ------------------ | ----------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| 🌤️ Fair Winds     | 8      | none               | 20%               | 1.0x   | Eight rounds on the founding trade. Room to learn the rhythm before the money runs tight.                                          |
| 🌊 Open Waters    | 12     | rounds 4 and 8     | 22% rising to 30% | 1.25x  | The charter opens twice and the market swells from six cards to ten, with pirates that bite past the midpoint.                     |
| ⛈️ Monsoon Season | 16     | rounds 6 and 11    | 28% rising to 38% | 1.6x   | Back loaded and unforgiving. The largest Emperor's Mandates fall late, and a corrupt broker may leak your position to the pirates. |

A charter opens the next tier of goods, ports and artisans mid voyage: porcelain clay and copper ore with their potters and coppersmiths first, then spices and pearls with their perfumers and jewelers. On a classic voyage Fair Winds never leaves the founding trade, which is what keeps the entry tier exactly the game it has always been. On a Horizon Voyage each new leg opens the next content tier instead: Fair Winds opens its one charter in round 5, Open Waters in rounds 5 and 9, and Monsoon Season in rounds 7 and 13. The full design rationale lives in [docs/DIFFICULTY_TIERS.md](docs/DIFFICULTY_TIERS.md).

On a Horizon Voyage the tier also sets the legs and the Assessments. Fair Winds runs 4 then 4 rounds, with Assessments on rounds 4 and 8. Open Waters runs 4, 4, 4 with Assessments on rounds 4, 8 and 12. Monsoon Season runs 6, 6, 4 with Assessments on rounds 6, 12 and 16. Tribute demands start at 45, 70 and 90 Gold and rise with each leg.

### Horizon Voyage

A Horizon Voyage is the roguelike mode that sits beside the classic voyage. It cuts the voyage into legs, and each leg ends with an Imperial Assessment checked at the end of settlement, right after wages and maintenance. A voyage can be started alone from the Lobby with Sail Alone, or set as the mode when charting a shared harbor.

- **The demand.** An Assessment is one of three things: a Tribute in Gold, a Levy of goods delivered through a mandatory order, or a Feat such as completing a set number of trade orders in the round.
- **The Edict.** Every Assessment brings a rule for its round: doubled freight, doubled VAT, a smaller market, no escorts, thinner Silk payouts, or no boon at all.
- **The reward.** Passing an Assessment on any leg but the last offers a choice of three Jade Curios, or two under Seal VII, which stay aboard for the rest of the voyage. Passing the final Assessment completes the voyage and adds 25 Reputation.
- **The risk.** On Open Waters and Monsoon Season a failed Assessment impounds the ship and ends the voyage. On Fair Winds a failed Assessment leaves the captain Under Watch, which raises the next demand by 25% until an Assessment ends. The final Assessment is the exception: on Fair Winds a failed final Assessment still completes the voyage, but forgoes the 25 Reputation commendation.
- **The ending.** A voyage reports one of four outcomes: completed, bankrupt, defaulted or impounded. Only a completed voyage can be crowned Sea Master, and only a completed voyage counts as solvent for merits and the Iron Hull streak.

A solo voyage is always a Horizon Voyage. It is private, never listed, and takes no other captains. The barter window, loans, aid, backing, Convoy Ventures, Word on the Docks and Tidewatch Alerts switch off, while the Harbor Pulse still reacts to the captain's own buying. A solo voyage crowns no one, since a lone captain would always win, but Renown and the merits that need no crown still count.

Eight systems shape the mode around that core:

- **The Sea Chart.** Every Horizon round opens on a chart that lays the leg out in columns. Pick a port of call, and its market and any trait apply for the round. Each leg adds new ports to those already open, and a port is not offered two rounds running, unless too few ports are open for the leg to avoid a repeat. Traits include Market Day, Shipyard, Guild Hall, Customs House, Pirate Waters, and Temple. Three ports always carry a trait of their own: a Tiding always waits under The Mirage at Dengzhou, the Divine Wind keeps every raid out of Hakata, and Hormuz, the Dry Island, pays more and costs more. Each card names the goods its market leans toward and previews the ports it leads to next round.
- **Trade Lines.** Every boon and ship module belongs to one of seven lines: Loom, Kiln, Freight, Broker, Southern Seas, Crew, or Ledger. So do twenty one of the twenty three Jade Curios; the Jade Cicada and the Imperial Writ belong to none. Two pieces light a line's first bonus and a third lights its capstone, unless an origin says otherwise, and Horizon drafts lean toward lines that are one piece short. Percentage bonuses and cuts from any source stack one after another, each taking its share of the running total.
- **Tidings.** Some chart cards hold a short story with one real choice. Each answer states its stakes, the outcome is rolled once, and a reload shows the same result rather than rolling again. Six of the thirty stories keep an extra answer for one Captain Origin.
- **Captain Origins.** Each captain begins with one of twelve origins: a starting loadout plus one rule that holds for the whole voyage. Two are open from the start, and the rest unlock as Renown grows, the last at Renown 20.
- **Jade Seals.** A harder ladder above each tier. Seal I is open from the start, completing a voyage at a seal opens the next, every lower seal stays in force, and each seal adds ten percent to the Renown the voyage pays.
- **The Almanac.** An account wide book of every curio, boon, module, port, Tiding, and origin met and used, plus the last fifty voyages. Renown opens its pages.
- **The Daily Voyage.** One seeded attempt a day, the same for every captain: solo, no seal, resumable, and never restartable. Its board ranks the captains you have sailed with by legs cleared, then Reputation, then Gold.
- **Fleet Voyage.** A cooperative way to sail a Horizon Voyage: two to four captains share a Treasury, one Assessment, the Red Sails and a set of Fleet Talents, and win or lose together. It is off unless the server sets `FLEET_ENABLED`. To sail one, chart a Horizon harbor with Shared Sea Chart on, then the host presses Charter as a Fleet in the Fleet dock beside the captain strip before starting.

### Harbor systems

These are the systems that make a harbor different from several people playing solo next to each other. Each one is documented in detail, with steps for confirming it actually works, in [docs/NEW_FEATURES_GUIDE.md](docs/NEW_FEATURES_GUIDE.md).

- **The Harbor Pulse** leans port prices toward whatever the whole harbor bought last round, capped at roughly twelve percent either way. Nobody announces it and nobody controls it; it is simply a consequence of what the harbor did together.
- **Word on the Docks** is a race. The first captain in the harbor to complete five trade orders in a voyage takes 25 Gold on the spot, and the whole harbor is told who won. It fires once per voyage.
- **Tidewatch Alerts** are the cooperative counterpart. Once the combined Reputation of everyone in the harbor reaches 500, every captain's purchase board gains a permanent extra cargo lot for the rest of the voyage.
- **Convoy Ventures** pool Gold toward a target by a deadline round. Fill it and every contributor gets back fifty percent more than they put in; miss the deadline and they get back half. A harbor fills exactly one venture per voyage, which cancels the rest with full refunds, and no captain may fund more than half of any target alone, so a venture cannot complete without someone else choosing to back it.
- **Backing** adds a third role to an aid loan: a captain who is neither lender nor borrower pledges Gold as a safety net. If the loan is repaid the pledge comes back whole, plus a Reputation bonus smaller than the lender's. If the borrower falls short, the pledge covers the gap up to its own size and no further, so it narrows the lender's risk without erasing it.
- **Bequest Routing** lets a bankrupt captain redirect a still outstanding loan they lent to a different, still active captain in the harbor, right from the Bankruptcy screen, so a repayment that lands after their own voyage is over goes somewhere it can still be spent.
- **Partial Sight** shows another captain's cargo as rounded bands while their voyage is still underway, and hides their artisans, modules, and recent log until they go bankrupt or reach the endgame screen. Your own detail and completed or bankrupt captains stay exact.
- **House Rally** forms on a multiplayer Horizon voyage when a strict majority of seated captains share one Captain Origin. The Ship panel names the shared Origin, and those captains earn 10 percent bonus Renown at voyage conclusion. Solo and Classic voyages never rally.
- **Ages of the Ledger** rotates one of three peer economy emphases every 14 days on a shared UTC schedule: Age of the Lender pays bonus Renown for backing a loan that pays off, Age of the Trader grants bonus Reputation for completed barter trades, and Age of the Broker lightens the Broker's Favor commission by 25 percent. The Lobby's Daily Voyage card and the Ship panel show the current Age and days remaining.
- **Captain's Rival** keeps a head to head record between pairs of honest captains who finish voyages together, counting meetings, wins, losses, and ties. The line appears on the compact Captain's Legacy card only while both captains are seated in the same harbor.
- **Quick Start Match** is an opt in Lobby queue that seats a captain in the next open public harbor with room, or pairs two waiting captains in a fresh public harbor, without touching shared code or private harbors.
- **Harbor Watch** gives the host a way to mute one captain's harbor chat for the rest of the voyage without touching their Gold, cargo, ship, or progress, a much smaller tool than restarting the whole harbor.
- **Colorblind Safe Palette** swaps every good's color for a second mapping built around distinguishability under the common forms of color vision deficiency, switched per captain in Settings and remembered on that device.
- **Bilingual Harbor** lets each captain switch every word on screen between English and Simplified Chinese from the sign in screen, or in Settings in the Lobby, the voyage, and the Harbor Office, with the choice remembered on that device.
- **Crew at a glance** shows every captain's round, phase, Gold, and Reputation in the Crew panel, which stays open beside the voyage on a laptop and is one tab away on a tablet or a phone. Beside the button that moves the voyage on, a face for each captain shows who is ready.
- **Direct barter offers** can be addressed to one named captain instead of the whole harbor. Nobody else sees the offer or can accept it.

### What carries across voyages

A voyage resets everything inside it. Four things survive:

- **Renown.** Reputation earned on a voyage converts to Renown XP, scaled by the tier's multiplier. Levels run from Deckhand to Silk Road Sovereign. On a classic voyage Renown buys a small starting Gold bonus of 3 per level above the first, capped at +60 against a starting stake of 90 to 100, so an experienced captain begins a little ahead without trivializing the early rounds. A Horizon Voyage never adds starting Gold; Renown opens its Almanac pages and Captain Origins instead, while the Jade Seals open on their own ladder as each is cleared.
- **Merits.** Fourteen one time badges for firsts and milestones, nine from Classic and Horizon play and five from Fleet Voyages, with three of the classic badges reachable only on the rougher tiers. They carry bragging rights and nothing else, so the list can grow without touching the voyage economy.
- **The Almanac.** An account wide book that fills in every curio, boon, module, port, Tiding, and origin the first time each is offered, marks the ones chosen as used, and keeps your last fifty voyages.
- **Daily check in.** A seven day cycle of Renown XP rewards (20, 30, 40, 50, 60, 80, then 150) tied to the account rather than any harbor.

## The Harbor Office

Moderation lives at `/admin`, behind the same sign in as the game. There are three roles.

| Role      | How you get it                                                                  | What you can do                                                                                                                    |
| --------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Captain   | Register                                                                        | Play                                                                                                                               |
| Moderator | Appointed by the admin from the console                                         | Open the office, search the roster, ban and unban captains, read the moderation log                                                |
| Admin     | Be the first to present the `ADMIN_KEY` from the server environment at `/admin` | Everything a moderator can, plus appoint and dismiss moderators, delete accounts outright, and export or import the captain roster |

There is exactly one admin, and the seat is claimed exactly once. The first account to present the key becomes the admin for good; from then on the key opens nothing, not for another account and not a second time for the admin themselves, so present it from the account you mean to keep. The claim is a single atomic database statement, so two accounts presenting the key in the same instant still produce one admin. Wrong guesses at the key are throttled per account, five within fifteen minutes, so a signed in captain cannot sit there trying keys.

The one way the seat ever moves is by hand, outside the game, by whoever operates the server. If the admin account is lost, clear its role in the database (`npx prisma studio`, or `UPDATE User SET role = 'player' WHERE role = 'admin'` against the SQLite file) and the key works exactly once more. Nothing in the app or its API can do this.

A ban is immediate and complete. The reason is required and the banned captain sees it the next time they try to sign in. Every one of their sessions is revoked, their seat in any harbor is given up (handing the host crown on if they held it), and the realtime layer drops their sockets with a notice, so a captain sitting in a voyage is back at the sign in screen within a second, told why, and the rest of the harbor sees who left and why. Banning a moderator also removes their badge. Lifting a ban restores everything except that badge.

Deleting an account is the one thing here that cannot be undone. The account leaves every harbor first, the same way a voluntary departure does, so a harbor they were hosting is handed to the next captain rather than cascading away with them, and only then is the row removed along with their sessions, saved voyages, chat, Renown and merits.

Every row you are allowed to act on has a checkbox, so a sweep is one selection and one confirmation: ban them all with a single reason, lift their bans, or (admin only) delete them together. The batch is never all or nothing. Each captain in it is judged on their own, the dialog shows beforehand exactly who will be reached and who will be skipped and why (already banned, not banned, a fellow moderator, yourself), and the server answers with the same report after the fact. A batch tops out at 100 captains.

The admin can also take the whole captain roster out as one file and bring a file back in, to move accounts to a new server, keep a copy, or correct names and Renown in bulk. The Export and Import buttons sit above the roster.

- **Export** downloads every account's captain name, display name, password hash and Renown level as a JSON file named for the day. Passwords are only ever stored as salted scrypt hashes, so the file carries the hash, never the password, and the hash still signs the captain in wherever it is imported. Keep the file private all the same: whoever holds it can try to guess passwords against it offline.
- **Import** checks the file the moment it is chosen and again on the server. If any entry breaks a rule, nothing is imported and every problem is listed by entry and captain name. The rules are the ones registration uses: captain names of 3 to 20 letters, numbers or underscores, each used once; display names of 1 to 24 characters; the hash exactly as the game writes it; Renown levels from 1 to 999; and no fields beyond those four. A file holds up to 5,000 captains.
- **A preview comes first.** A captain name new to this server becomes an ordinary new account. A captain name already here has its display name and Renown level updated only when the file carries the same password hash, which proves it is the same account; otherwise it is skipped and left exactly as it is, so a file from another server can never take over an account here. Every hash carries its own random salt, so a captain who registered again on this server, even with the same password, is skipped rather than merged. Nothing is written until the admin confirms, and then the whole file lands in one transaction or not at all.
- **An import never touches** roles, bans or sessions. An imported Renown level is stored with Renown XP that maps to it, since every voyage conclusion and check in works the level out from XP.

Both actions are written to the moderation log.

Nobody can act on their own account, moderators cannot touch each other or the admin, and every action is written to a log that outlives the accounts it mentions, with the actor's name, the target's name, and the reason. The admin can clear that log, and the clear writes one last entry recording who did it and how many entries went, so the log can never be wiped without trace. The rules themselves are one pure function, `canModerate` in [src/lib/admin/rules.ts](src/lib/admin/rules.ts), with `bulkEligibility` beside it for selections, both tested in `npm run test:admin`; the console only ever shows a button the server would also allow.

If the server has no `ADMIN_KEY`, the office is closed: the claim page says so, and the claim form answers 503. Once the seat is taken, an ordinary captain visiting `/admin` sees a closed door instead of the key form. Nothing else about the game changes.

## How the pieces fit together

**One process, one port.** [server.ts](server.ts) creates a single HTTP server, hands it to Next.js for the site and the API routes, and attaches Socket.IO to that same server for presence, chat and turn synchronization. There is no separate backend service and no separate realtime server. Port 2232 was chosen so the whole app fits through a single ngrok tunnel.

**One SQLite file**, read and written directly by that same process. No database server to install, no pool to configure.

**The server does not run the game rules.** Every client runs the same deterministic simulation in [src/lib/game/engine.ts](src/lib/game/engine.ts). It is seeded per captain from the room id, user id, voyage epoch, and round, so a captain's market, orders, and rumors are reproducible on reload and personal to them, while the phase flow stays identical for the whole room. The server computes none of it. [src/server/realtime.ts](src/server/realtime.ts) does something much narrower: it tracks who has readied up for the round and phase the room is sitting at, and tells everyone to advance once the active players have all readied. It also owns the host only transitions that are not part of that vote (starting and restarting a voyage) and the harbor systems above, which are genuinely shared state and therefore genuinely the server's business.

The API routes and the socket server never call each other, with one deliberate exception. A ban or a deletion has to reach a captain who is connected right now, so the socket server registers a tiny hook on `globalThis` when it attaches ([src/lib/admin/bridge.ts](src/lib/admin/bridge.ts)) and the admin actions call it after the database is already correct. It has to be `globalThis` because Next compiles the routes into their own module graph while `server.ts` loads the socket server through `tsx`: same process, two copies of every module, so an ordinary module level variable set on one side is invisible to the other. The same reason [src/lib/db.ts](src/lib/db.ts) keeps its Prisma client there.

That split is the single most useful thing to know before changing anything: ask which side owns the behavior before you touch it.

### What that costs, and where the line is

Letting each client own its own numbers means a captain can edit them. Open the developer tools, set your Gold to 5,000, and nothing disagrees with you, because nothing else independently knows what your Gold should be. This is a deliberate trade, not an oversight, and it is not going to be reversed: making the server authoritative means running the engine there instead, which is rebuilding the game rather than patching it, and the threat model does not justify it. This is a handful of people in a shared harbor, not an economy with real value attached.

The line is drawn somewhere specific, though, and it is worth stating so nobody has to rediscover it. **Anything that stays inside one voyage is not defended.** A captain who inflates their own Gold mostly ruins their own afternoon. **Anything that escapes into the permanent account record is.** Renown, merits and the Sea Master crown all outlive the voyage that produced them, and a forged one is everybody's problem, not just the forger's.

That is what the Ledger Integrity Pass guards (see `src/lib/game/integrity.ts`). It checks reported Gold and Reputation against a ceiling derived from the live game data and keyed to the room's own round, which is the one number a client cannot forge. A figure past that ceiling still finishes its voyage and still appears in the standings; it simply banks no Renown, earns no merits, and is taken out of the running for the crown. Nothing is ever rejected mid voyage, because a false positive that costs an honest captain their game would be worse than the cheating it prevents.

Two consequences of the same trade are worth knowing. Gold moved between captains through aid, barter or backing cannot be verified either, which is why Reputation earned from helping is capped per voyage (see `helperReputationCapFor`). And any future leaderboard needs to read from something the server can vouch for, not from what a client last reported.

## Tech stack

- Next.js 16 (App Router), React 19, TypeScript
- Tailwind CSS v4 on Radix primitives, with the UI primitives under `src/components/ui` rebuilt for this game's own look rather than left as generated shadcn code, plus framer-motion for phase transitions, lucide-react for icons, sonner for toasts and next-themes for dark mode
- Prisma 7 backed by SQLite through the `@prisma/adapter-better-sqlite3` driver adapter (Prisma 7's default client engine ships no query engine binary, see [Database and Prisma](#database-and-prisma))
- Socket.IO, wired into a custom server rather than the default Next.js one
- Zod for request validation on the API routes
- tsx to run the TypeScript server directly in both development and production, with no separate compile step for the server

Tailwind v4 is configured entirely in CSS. The theme lives in the `@theme` block in [src/app/globals.css](src/app/globals.css), and the game's own component classes sit beside it under [src/app/styles](src/app/styles/): `surfaces.css` for pieces every screen shares, then `screens.css`, `game.css`, `voyage.css` and `dialogs.css` for the sign in and lobby, the voyage frame, what stands inside its panels, and the windows over them. There is no `tailwind.config.ts`. Sizes are fluid: one line in `globals.css` sets the root size from the width and the height of the window, everything else is given in rem, in shares of its own panel, or by the grid, and touch targets come from the `--control-h` tokens. A new widget should do the same rather than bring a pixel size of its own.

## Project layout

| Path                                     | What lives there                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `server.ts`                              | The entry point. Everything starts here.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/app`                                | App Router tree. The game is `page.tsx`, the Harbor Office is `admin/page.tsx`, and REST endpoints are under `src/app/api` (auth, rooms, game state, legacy, check in, direct messages, almanac, daily, fleet, quickstart, rivals, admin). `globals.css` holds the theme, `styles/` the game's own component classes, `layout.tsx` the fonts and providers, and `not-found.tsx`, `error.tsx` and `global-error.tsx` the fallback screens.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `src/components/portmasters`             | The game's own UI: the harbor scene, sign in, lobby, game room shell, header figures, chat, direct messages and member panels, and under `admin/` the Harbor Office and under `fleet/` the Fleet dock and dialog.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `src/components/portmasters/game`        | The voyage's chrome and panels: the header (`VoyageHud`), the round track (`VoyageTrack`), the captain's own panels (`HoldPanel`, `ShipPanel`), the ready bar, the log, modals, price tooltips, and `roundDues.ts` for what the round will charge.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `src/components/portmasters/game/phases` | One module per phase screen, from `Welcome` through `Endgame`, dispatched by `GamePhasePanel`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/components/ui`                      | The UI primitives on Radix (dialog, tabs, tooltip, select, segmented, button, field, progress, sonner). They began as shadcn/ui and are now restyled for this game, so edit them like any other component.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `src/lib`                                | `auth.ts` and `apiAuth.ts` for passwords and sessions, `db.ts` for the Prisma client, `publicUser.ts` for what other captains may see of an account, `rooms.ts` for joining, leaving and summarizing rooms, `api.ts` for the typed fetch wrapper, `realtime.ts` and `realtimeTypes.ts` for the client Socket.IO singleton and shared wire payloads, the `use*.ts` hooks (phase sync, game session and autosave, barter, aid, backing, convoy, notifications, room roster, with `useHarborTrade.ts` joining the trading ones to the voyage, `useAlmanacDiscoveries.ts` filling in the Almanac, `useVoyageResult.ts` reporting what a finished voyage earned, and small ones for the Lobby's ways to set out, direct messages and keyboard shortcuts), `useLayoutMode.ts` for the responsive frame and `hudHeight.ts`, which measures the header and the gap between its name and its tools so a notice can tuck into it, `notice.tsx` for the voyage's message card, and `admin/` for the moderation rules, actions, route guards and the captain roster file. |
| `src/lib/game`                           | The simulation and its rules: `engine.ts` (the public barrel over the focused modules in `engine/`), `constants.ts`, `types.ts`, `rng.ts` for seeded randomness, `difficulty.ts` and `pools.ts` for tiers and what they unlock, `glossary.ts`, `manual.ts` for the tutorial, the rules guide and the trading tips, `checkpoint.ts`, one module per persistent or harbor system (`legacy.ts`, `merits.ts`, `checkin.ts`, `harborPulse.ts`, `convoy.ts`, `backing.ts`, `ages.ts`, `rivalry.ts`, `partialSight.ts`, `houseRally.ts`, `quickStart.ts`), one per Horizon system (`seals.ts`, `almanac.ts`, `daily.ts`, `tidings.ts`, `conclusion.ts`), the Fleet Voyage rules under `fleet/`, and `integrity.ts` for the ledger ceiling.                                                                                                                                                                                                                                                                                                                           |
| `src/server/realtime.ts`                 | Server side Socket.IO coordinator (`attachRealtime`): signing in, presence, joining and leaving, starting and restarting. Each feature keeps its state and events in its own file under `src/server/realtime/`: `phases.ts` for ready checks, `barter.ts`, `aid.ts`, `loans.ts`, `ventures.ts`, `chat.ts`, `fleet.ts` and `conclusion.ts`, over the shared helpers in `context.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `prisma/schema.prisma`                   | The data model: users (with role and ban state), sessions, rooms, membership, per player game state, captain legacy and merits, voyage records and daily results, convoy ventures, loans, fleet voyages, captain rivalries, messages, and the moderation log. `prisma/migrations` holds the history.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `prisma.config.ts`                       | Where the Prisma CLI reads its connection string. Prisma 7 moved this out of the schema file.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `generated/prisma`                       | Generated client output. Gitignored, rebuilt by `prisma generate`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `scripts/tests`                          | The test suite, plain `tsx` scripts with no runner, plus the Playwright scenarios under `e2e/`, among them `layout.ts`, which opens every screen on a laptop, a tablet and a phone in landscape and checks that nothing overlaps, is covered or runs off the screen, and `slips.ts`, which presses twice, turns the phone and drops the line.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `scripts/drawings`                       | The harbor, the mark of the game and the icons as TypeScript. `npm run art:harbor` carves the land, paints it by day and by night into `public/art`, and strikes the mark in `src/app/icon.png`; it works in the Chromium that Playwright installs. `npm run art:icons` builds the icon font in `src/app/fonts` and needs nothing but Node.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `docs/`                                  | The Harbor Manifest (the design source for all eighteen harbor systems), the Horizon Plan (the approved roadmap for the roguelike Horizon Voyage, all ten features built), the Fleet Plan (the cooperative Fleet Voyage design and as built reference), the feature guide (every harbor and Horizon system in plain language, with steps to confirm each one works), the Ledger Plan (how ledger lines are recorded and worded in both languages), the deployment guide, the difficulty tier design record, and the standalone single player build.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

## Development

You need Node 20.19 or newer (`package.json` sets that as the floor; this was built against Node 22) and npm. Stick with npm: there is one `package-lock.json` checked in and no other lockfile.

`npm install` runs `prisma generate` through the `postinstall` script. If that gets skipped, nothing touching the database will work.

Then run `npm run db:push` once. It is tempting to skip and assume the database will sort itself out, and it half will: SQLite creates an empty file the moment something opens it, but that file has no tables. The app will start, the homepage will load, and registering an account will fail with "no such table: main.User".

### Scripts

| Script                | What it does                                                                                                                                                          |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`         | `tsx watch server.ts`. Site, API and realtime in one process, restarting on server side changes.                                                                      |
| `npm run build`       | `prisma generate` then `next build`.                                                                                                                                  |
| `npm run start`       | Applies pending migrations with `prisma migrate deploy`, then serves the production build. Does not build for you.                                                    |
| `npm run lint`        | ESLint through the flat config in `eslint.config.mjs`.                                                                                                                |
| `npm run typecheck`   | `tsc --noEmit`. The compiler alone, with no lint or tests.                                                                                                            |
| `npm run check`       | Lint, the whole test suite, and the type check, in sequence.                                                                                                          |
| `npm run verify`      | `check` followed by a production build.                                                                                                                               |
| `npm test`            | The whole suite, twenty four files in sequence.                                                                                                                       |
| `npm run test:e2e`    | The Playwright scenarios against an isolated instance of the app. Slower, and not part of `npm test`.                                                                 |
| `npm run db:push`     | Syncs the schema straight to the database without recording a migration. Fastest way to a working local database.                                                     |
| `npm run db:migrate`  | `prisma migrate dev`. The right tool once you have actually changed `schema.prisma` and want the change recorded. Prompts for a name.                                 |
| `npm run db:generate` | Regenerates the client into `generated/prisma` without touching the database.                                                                                         |
| `npm run db:reset`    | `prisma migrate reset`. Genuinely destructive: drops the database and rebuilds from migrations.                                                                       |
| `npm run db:clean`    | Wipes rooms, memberships, saved states, messages and the moderation log, leaving an empty Lobby. Takes `--keep-users` to spare accounts, sessions, Renown and merits. |

### Tests

```bash
npm test
```

That runs all twenty four suites in sequence. Each also runs on its own, as `npm run <suite>`:

| Suite                      | What it covers                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test:unit`                | The pure game rules                                                                                                                               |
| `test:session`             | The game session reducer behind autosave and the ledger                                                                                           |
| `test:persistence`         | Loading a saved voyage back, including saves written by older versions                                                                            |
| `test:barter`              | Posting, accepting and canceling offers                                                                                                           |
| `test:workers`             | Firing artisans and paying wages                                                                                                                  |
| `test:drafting`            | Boon and module drafting                                                                                                                          |
| `test:effects`             | Every boon and every ship module, audited against the live data rather than a hand copied assumption of what they do                              |
| `test:matrix`              | Every Boon, Module, Curio, Trade Line, Origin, Seal, Edict and Fleet effect, stacked in millions of figures against a second reading of the rules |
| `test:systems`             | Renown, merits, the check in calendar, staff permissions and whole Fleet Settlements, followed Gold by Gold against the rules                     |
| `test:horizon`             | Seeded Assessments, every Jade Curio, every Edict, and the outcome and crown rules                                                                |
| `test:integration`         | A full classic voyage, end to end                                                                                                                 |
| `test:horizon-integration` | A solo Horizon Voyage, scripted and bot played, end to end                                                                                        |
| `test:harbor`              | Harbor Pulse, Word on the Docks, Tidewatch Alerts                                                                                                 |
| `test:convoy`              | Convoy venture math and its exploit guards                                                                                                        |
| `test:backing`             | Backing resolution, escrow and payout                                                                                                             |
| `test:admin`               | The moderation permission matrix, selection eligibility, ban reasons, the admin key throttle, and the roster file checks                          |
| `test:fleet`               | Fleet Voyage rules: tiers, Treasury, Tribute, Pardons, Rescue, Roles, Orders, Talents, Tidings, Ensigns, names and isolation                      |
| `test:manifest`            | Quick Start eligibility, Partial Sight bands, House Rally, Ages of the Ledger, and Captain's Rival records                                        |
| `test:icons`               | Every pictograph the game can show is drawn in its own icon font, and no two named things share one                                               |
| `test:isolation`           | A generated sweep of Classic and Horizon voyages staying deterministic, honest, free of Fleet hooks, with every ledger line in Chinese            |
| `test:ledger`              | Thousands of erratic voyages: every ledger line reads in Chinese, with no missing values or wrong plurals                                         |
| `test:soak`                | Seeded random play across Classic, Horizon and Fleet: every rule holds, every line reads in both languages, trades conserve Gold                  |
| `test:records`             | Hundreds of random harbors concluded by the real server code against a throwaway database: Renown, crowns and merits paid once, staff powers held |
| `test:preferences`         | Settings marked on the page before its first paint, the ledger kept for a reload, good colors against the paper, and the step names               |

They are plain `tsx` scripts sharing a small harness, with no test runner and no live server, and only `test:records` opens a database, a temporary one it builds from the migrations and deletes. The engine under test imports neither Prisma nor React, which is exactly why the Gold math for convoy and backing was pulled out of the socket closures and into their own modules: a regression there now shows up in a fast deterministic test instead of only in a live room.

`npm run test:e2e` is the slower, heavier layer: it starts an isolated instance of the app on its own SQLite file and port, drives it with a real Chromium through Playwright, and covers what pure logic cannot, such as the ready gate holding across two browsers, a captain whose connection dropped as the voyage began still sailing once they return, a reload mid voyage, bartering and chat over live sockets, the setup windows and the News window, captains never promising Gold or goods they do not have, the whole admin console from claiming the seat to deleting an account and exporting and importing the roster, every icon on screen coming from the game's own icon font, and every screen fitting a laptop, a tablet and a phone in landscape. Playwright does not download its browser during `npm install`, so run `npx playwright install chromium` once before the first E2E run.

### Running the production build locally

```bash
npm run build
npm run start
```

`start` does not build for you. Run the two together, or you will serve whatever build happens to be sitting on disk from last time.

On Windows, `start` sets `NODE_ENV=production` inline, which is a Unix shell convention. It works in bash, zsh and on Railway, but fails in plain `cmd.exe` or PowerShell. Use WSL or Git Bash, or set the variable separately.

## Environment variables

Create a local `.env` file before the first run. It is gitignored, because it can hold your own `ADMIN_KEY`, and every developer keeps their own:

```ini
DATABASE_URL=file:./db/custom.db
PORT=2232

# Optional. Leave it empty to keep the Harbor Office closed.
ADMIN_KEY=

# Optional. Set to 1 to switch Fleet Voyage on.
FLEET_ENABLED=0
```

`DATABASE_URL` is the only required variable. The path is worth understanding. Under Prisma 6 and earlier, a relative `file:` path resolved against `prisma/schema.prisma`'s own directory, so `file:./dev.db` landed in `prisma/`. Prisma 7 moved the connection string to `prisma.config.ts` at the repository root, and relative paths now resolve against that file's directory instead. Hence `db/custom.db` above lands in the repository's gitignored `db/` directory. Both the local database and the generated Prisma client stay on disk and out of Git.

`PORT` is optional and only matters for deployment. `server.ts` falls back to 2232. Railway sets it automatically.

`ADMIN_KEY` opens the Harbor Office (see [The Harbor Office](#the-harbor-office)). Never commit it: set it in the server environment when you deploy, or in your local `.env` before `npm run dev` to try the console locally. Pick something long and random; it is compared in constant time and never stored. Without it the office simply stays closed.

`FLEET_ENABLED=1` (or `true`) switches Fleet Voyage on, the cooperative mode for a shared Horizon harbor. It is off unless set. The `FleetVoyage` table ships with the migrations, so enabling it needs only the variable and a restart; see [docs/FLEET_PLAN.md](docs/FLEET_PLAN.md) for the mode itself.

## Database and Prisma

`db:push` and `db:migrate` are not interchangeable. Use `db:push` to get a local database working; use `db:migrate` once you have changed the schema and want that change recorded under `prisma/migrations`. Reach for `db:reset` only when you actually want a clean slate, since it deletes everything in your local database file.

Prisma 7 does not ship a query engine binary for `prisma-client-js` the way Prisma 6 did. The client talks to SQLite through a driver adapter, which is why [src/lib/db.ts](src/lib/db.ts) builds a `PrismaBetterSqlite3` adapter and passes it to `new PrismaClient({ adapter })` rather than calling the constructor bare. If you upgrade Prisma, move `prisma` and `@prisma/client` together, and remember that `datasource.url` belongs in `prisma.config.ts` now; Prisma 7 refuses to start if it is still in `schema.prisma`.

## Deploying

Railway has what it needs through `railway.json`: `npm install && npm run build` to build, `npm run start` to run. Point a new Railway project at this repository and it should work.

The one manual step is storage. Railway wipes the filesystem on every deploy, so the SQLite file has to live on a volume. Add a volume to the service and set `DATABASE_URL` to a path on it, for example `file:/data/prod.db`. Schema changes roll out on their own after that, since `npm run start` runs `prisma migrate deploy` before booting.

Postgres is not a drop in substitute. Prisma 7 connects through a driver adapter, and `src/lib/db.ts` builds `@prisma/adapter-better-sqlite3` directly, so a different database also means installing and wiring a different adapter there. The supported deployment keeps the SQLite file on a volume; the fuller walkthrough is in [docs/deployment.md](docs/deployment.md).

## Troubleshooting

**"No such table" right after setup.** The database file exists but the schema was never applied. Run `npm run db:push`.

**`npm run start` stops with P3005, "The database schema is not empty".** `start` applies migrations, and a database created with `npm run db:push` carries no migration history for it to build on. For a local production run, point `DATABASE_URL` at a fresh file, which `start` will migrate from scratch, or rebuild your local database from the migrations with `npm run db:reset`, which deletes what is in it.

**Imports from `generated/prisma` fail to resolve.** That folder is generated and gitignored, and it is easy to lose by deleting `node_modules` or reinstalling with lifecycle scripts skipped. `npm run db:generate` rebuilds it.

**`PrismaClientConstructorValidationError` about engine type "client" needing an adapter.** `prisma` and `@prisma/client` have drifted onto different majors, or the generator moved to Prisma 7's client engine without the rest following. See [Database and Prisma](#database-and-prisma).

**The build fails on `globals.css` with "Cannot find module '../lightningcss.linux-x64-gnu.node'".** Sneaky, because it builds fine locally and only fails in CI. Tailwind v4's CSS engine ships a separate native binary per platform, and `package-lock.json` needs a resolved entry for every platform's variant for that to work anywhere other than where the lockfile was generated. Regenerate from a truly clean state, since `npm install` on top of an existing `node_modules` will report "up to date" and change nothing:

```bash
rm -rf node_modules package-lock.json && npm install

# Expect 11, one per supported platform, not 1
grep -c '"node_modules/lightningcss-' package-lock.json
```

**`EADDRINUSE` on 2232.** Usually a previous `npm run dev` that never shut down. `lsof -i :2232` will find it.

**A Turbopack panic such as "Next.js package not found" or "Failed to write app endpoint".** The `.next` cache stores absolute paths and has gone stale relative to where the project now lives, which happens whenever the folder is copied, moved or synced. Stop the dev server, delete `.next`, start again.

**Running `next dev` or `next start` directly.** You get a working website with silently broken multiplayer: Socket.IO is attached inside `server.ts`, which the Next.js CLI never runs, so presence, chat and room synchronization quietly do nothing. Always go through the npm scripts.

**Two accounts, wrong one logged in.** The session cookie is scoped to the origin and shared across every tab in a browser, so the second login overwrites the first. Use two browsers, or one normal and one private window.

**The Harbor Office says no admin key is configured.** `ADMIN_KEY` was not in the environment when the server started. Set it and restart; there is nothing to run in the database.

**"Start the Voyage" does nothing.** A shared harbor needs at least two captains, since synchronized phases are the entire point. A solo voyage is the exception: it begins as soon as it is created and never shows a ready bar.

**A captain who refreshed seems to linger.** Closing a tab does not free the seat immediately. There is a thirty second grace period so a refresh or a flaky connection does not cost someone their spot. A refresh also puts that captain straight back into their own harbor rather than the Lobby: the active harbor is read back from durable membership on load (`GET /api/rooms/active`), because the seat surviving is only half of what is needed. The realtime layer builds each checkpoint's required roster from that same membership, so a captain stranded in the Lobby was still being counted and still owed a ready vote they had no way to cast, which froze every other captain in the harbor until they found and rejoined their harbor by hand.

**Restarting feels like a big hammer.** It is, deliberately. Only the host can do it, it asks for confirmation, and it resets every captain in the harbor back to round one with Gold, cargo, artisans and upgrades wiped. It also reopens the harbor so captains who could not join mid voyage can join again. That reopening is the real point: `Room.started` is what the join routes check, and for a while nothing in the codebase ever set it back to false, so a restarted harbor rejected every new captain forever.

**Tunneling through something other than ngrok.** `allowedDevOrigins` in `next.config.ts` covers ngrok's four domains plus `192.*.*.*`, so a tunnel through anything else, or a LAN address outside that range, needs adding to the list or the dev server will refuse cross origin requests for its own `/_next` assets. That `192.*.*.*` entry is also why you can open the dev server from a phone on the same wifi without a tunnel at all.

## Working on this codebase

The restart bug above is the best case study this codebase has, and the pattern matters more than the fix.

**Find out which side owns the behavior before you touch anything.** Every captain runs an identical engine, so a gameplay bug looks like it must live in `engine.ts` and a multiplayer bug in `realtime.ts`. The restart bug lived in neither: no code anywhere ever called the thing that would have fixed it. Before changing a function, ask what is supposed to call it and whether anything actually does.

**Look for state that only ever moves one way.** One `db.room.update` set `Room.started` to true and nothing ever set it back. Whenever a report sounds like "X used to work and now it is stuck", grep for every place a flag is written, not just read, and check the writers cover every transition the product needs, including the ones that undo an earlier one.

**Do not trust that a button does what its label says.** The old restart button meant a full reset in single player and did nothing at all in multiplayer. The join routes were already correct; the fix was giving the button the server side counterpart its label had always implied.

**Gate new server actions the way the existing ones are gated.** The restart handler is deliberately shaped almost identically to `room:start` right above it: same auth check, same host only check, same guard against double firing, same broadcast then checkpoint shape. That consistency is what lets the next person read one handler and understand the rest.

**Keep real money math out of socket closures.** Anything deciding Gold or Reputation belongs in a pure module under `src/lib/game` with a test, the way `convoy.ts`, `backing.ts` and `harborPulse.ts` were pulled out of the socket handlers. Logic nested inside a socket handler cannot be imported, cannot be tested, and can only be exercised against a live server and a live database.

**Verify multiplayer fixes with more than one client.** A bug like the restart one is invisible with a single tab open. Two browser profiles work, but scripting the REST and Socket.IO calls against the running dev server is faster than choreographing windows by hand every time.

**"It builds on my machine" proves nothing, and this codebase has already proven that once.** The lightningcss lockfile issue passed every local check because everything local ran on the one platform whose binaries made it into `node_modules`. When a change touches dependencies, the lockfile, or anything platform specific, build for the deploy target before trusting it:

```bash
docker run --rm --platform linux/amd64 -v "$(pwd):/work" -v /work/node_modules -v /work/.next -w /work node:22-slim bash -c "npm ci && npm run build"
```

The two bare `-v` flags matter. They shadow `node_modules` and `.next` with container only volumes, so the Linux binaries `npm ci` installs stay inside the container instead of overwriting your own. Without them the command bind mounts your working tree, `npm ci` wipes and refills `node_modules` in place, and your next `npm run dev` fails on the very native modules this check exists to test.
