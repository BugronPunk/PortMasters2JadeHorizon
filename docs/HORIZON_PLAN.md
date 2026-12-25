# The Horizon Plan: ten roguelike features for PortMasters 2: Jade Horizon

Status: approved on 29 November 2026. All ten features are built: Wave One (01 Solo Voyages, 03 Imperial Assessments, 04 Jade Curios), Wave Two (02 The Sea Chart, 05 Trade Lines, 06 Tidings, 07 Captain Origins), and Wave Three (08 Jade Seals, 09 The Almanac, 10 Daily Voyage).

This is the design source for the Horizon Voyage, a roguelike way to play Jade Horizon that sits beside the classic voyage. For each of the ten features it records what the player sees, the rules with first numbers, the existing code it builds on, and what its tests must pin. [HARBOR_MANIFEST.md](HARBOR_MANIFEST.md) stays the design source for the harbor systems, and [NEW_FEATURES_GUIDE.md](NEW_FEATURES_GUIDE.md) stays the player guide: a feature from this plan joins the guide only once it is playable. Code written for an entry carries a `[HORIZON nn]` comment tag, the way harbor systems carry `[MANIFEST nn]`.

Every number here is a first draft, there to make the design concrete. Each wave gets a balance pass before it ships.

## Status at a glance

| #   | Feature              | Wave  | Effort                                   | Status |
| --- | -------------------- | ----- | ---------------------------------------- | ------ |
| 01  | Solo Voyages         | One   | moderate                                 | Built  |
| 02  | The Sea Chart        | Two   | substantial                              | Built  |
| 03  | Imperial Assessments | One   | moderate                                 | Built  |
| 04  | Jade Curios          | One   | moderate, mostly content                 | Built  |
| 05  | Trade Lines          | Two   | light to moderate                        | Built  |
| 06  | Tidings              | Two   | moderate, mostly writing                 | Built  |
| 07  | Captain Origins      | Two   | moderate                                 | Built  |
| 08  | Jade Seals           | Three | light to moderate                        | Built  |
| 09  | The Almanac          | Three | moderate                                 | Built  |
| 10  | Daily Voyage         | Three | moderate, substantial with server replay | Built  |

## Why this plan exists

Jade Horizon began as a copy of PortMasters 2 Parallel Release, and apart from the harbor backdrop it still matches that build system for system. Two problems follow. The game has no identity of its own, and a newcomer who arrives alone cannot play at all, because a room needs two captains to set sail.

The Horizon Voyage answers both. It is a roguelike voyage that a captain can start alone in one click, with a route and a build that change from voyage to voyage, a reason to come back every day, and a long road to mastery. It is aimed first at new players.

## The twist: your ledger is your health bar

A Horizon Voyage maps the shape of a roguelike onto the trading game that already exists.

| Roguelike staple    | In a Horizon Voyage                                 |
| ------------------- | --------------------------------------------------- |
| Health              | Gold. Bankruptcy ends the voyage, as it does today. |
| The map             | The Sea Chart (02)                                  |
| Acts                | Legs, each ending at an Assessment                  |
| Bosses              | Imperial Assessments (03)                           |
| Relics              | Jade Curios (04)                                    |
| Synergies           | Trade Lines (05)                                    |
| Events              | Tidings (06)                                        |
| Characters          | Captain Origins (07)                                |
| A difficulty ladder | Jade Seals (08)                                     |
| Meta progression    | The Almanac (09)                                    |
| A daily seed        | Daily Voyage (10)                                   |

The horizon widens as the voyage goes on. The first leg works the home coast (Quanzhou, Guangzhou, Ningbo, Yangzhou, Hangzhou, Xiamen and Wenzhou), the second reaches Fuzhou and Goryeo, and the third reaches Srivijaya, Dashi and Calicut. Those are the port tiers the charter schedule already opens in that order (`PORTS_TIER0` to `PORTS_TIER2` in `src/lib/game/constants.ts`), so the progression needs no new mechanics.

## Ground rules

1. **Beside the classic voyage, never instead of it.** A room is either classic or Horizon. Classic rooms, their balance and the game session screen stay exactly as they are. Where a shared function gains a Horizon branch, the classic path must behave as before, pinned by the existing suites.
2. **Reuse before adding.** Every feature extends a system that already exists. There is no new currency: Renown stays the one account level track.
3. **One source for every number.** New effects land in the functions that already compute both what a screen shows and what settlement charges: `quoteOrder`, `rumorQuote`, `raidChance`, `escortCost`, `explainTransportCost`, `explainExpectedPrice`, `calcIncomeTax` and `payWages`. Each new effect gets a test in `scripts/tests/effects.audit.ts` or `scripts/tests/unit.horizon.ts` proving the quote and the settlement agree.
4. **Seeded, never `Math.random`.** Every new random draw comes from a named stream, built from the same `createRng` seed string the market and trade boards already use with a new stream name on the end (`chart`, `tiding`, `assessment`). A reload must never reroll a chart, a Tiding or an Assessment.
5. **Saves stay compatible.** Every new `GameState` field gets a default in `createInitialGameState` and a normalizer on load, the pattern `normalizeInventory` and `normalizeWorkerRoster` already follow in `src/lib/useGameSession.ts`.
6. **The look stays.** Parchment and jade. New screens slot into the phase panel the way `BoonDraft` and `Shipyard` do, and new widgets wrap their text and scroll internally. No drawn maps, compass roses or sailboats: the Sea Chart is a set of port cards.
7. **The copy rules hold.** No en or em dashes and no hyphens in prose. A voyage is the whole game and a round is one cycle, and the new terms are fixed in the glossary at the end.

## How a Horizon Voyage runs

### Legs

| Tier           | Rounds | Legs    | Assessments on rounds | The horizon                                                                               |
| -------------- | ------ | ------- | --------------------- | ----------------------------------------------------------------------------------------- |
| Fair Winds     | 8      | 4, 4    | 4, 8                  | Leg two reaches Fuzhou, Goryeo and Hakata                                                 |
| Open Waters    | 12     | 4, 4, 4 | 4, 8, 12              | Leg two reaches Fuzhou, Goryeo and Hakata, leg three Srivijaya, Dashi, Calicut and Hormuz |
| Monsoon Season | 16     | 6, 6, 4 | 6, 12, 16             | As on Open Waters                                                                         |

The Assessment rounds are the rounds on which Open Waters and Monsoon Season already schedule the Emperor's commissions (`mandates` in `src/lib/game/difficulty.ts`). The leg table lives in a new `HORIZON_LEGS` record beside `DIFFICULTIES`. In a Horizon Voyage it decides which tier is open, in place of the classic charter schedule: each new tier opens on the first round of its leg, and the market widens then, just as it does when a charter opens. Rounds, starting Gold, maintenance and raid odds still come from the tier.

### A round

1. **Chart** (new, entry 02): choose the port of call. A Tiding (06) at that port resolves here.
2. **Boon draft**, as today.
3. **Purchase**, at the port of call.
4. **Barter**, as today in a room, and skipped in a solo voyage.
5. **Artisan management**, as today.
6. **Orders**, as today. On an Assessment round with a Levy, the levy waits on the trade board.
7. **Settlement**, as today, followed by the **Assessment** on the last round of a leg (03).
8. **Shipyard**, as today.

### How a voyage ends

- **Completed:** the final Assessment is passed. Only a completed voyage can be crowned Sea Master in a room.
- **Bankrupt:** wages or maintenance cannot be paid, as today.
- **Defaulted:** a loan cannot be repaid at the end, as today.
- **Impounded:** an Assessment is failed on Open Waters or Monsoon Season.

Every ending banks Renown from the Reputation earned, as bankruptcy already does. The outcome travels to the server as a new `outcome` field on the `game:status` heartbeat, and the voyage conclusion crowns and grants merits from it. That also closes a known bug in the classic game. A captain who defaults on a loan used to still be crowned, because the defaulted flag never reached the server and the conclusion treated only `phase === "bankruptcy"` as bankrupt. That fix shipped in Wave One: `crownWinner` in `src/lib/game/conclusion.ts` crowns only a completed voyage, and `scripts/tests/unit.horizon.ts` pins it.

## The ten features

### 01. Solo Voyages

_A captain who arrives alone sets sail at once._

Wave One. Effort: moderate.

**The situation today.** The `room:start` handler in `src/server/realtime.ts` refuses a room with fewer than two captains, and the README tells players a solo room is not allowed to sail. A newcomer without a friend's harbor code has nothing to play.

**What the player sees.** A Sail Alone button in the Lobby beside room creation. The captain picks a tier, with Fair Winds preselected for an account that has never finished a voyage, and an origin (07), and the voyage begins at once. There is no ready bar and no waiting. Leaving is safe at any point, and the voyage resumes where it stopped. The first solo voyage on an account is meant to be a guided one: Fair Winds and the Free Trader, with the tutorial rewritten for the Horizon round. That guided run is still to come; today a new captain picks any open tier and origin from the start.

**Rules.**

- A solo voyage is always a Horizon Voyage. The classic voyage keeps its two captain minimum, since synchronized phases are its point.
- A solo room is private, never listed, and refuses joins.
- Systems that need a second captain switch off. The barter phase is skipped, and loans, backing, aid, Convoy Ventures, Word on the Docks and Tidewatch Alerts are hidden. The Harbor Pulse stays and reacts to the captain's own buying.
- There is no Sea Master crown, since a lone captain would always win it. Renown, merits that need no crown, and the Almanac record (09) all count.

**Built on.**

- `Room` gains `mode` (`"classic"` or `"horizon"`) and `solo`, in a new migration. `POST /api/rooms` (`src/app/api/rooms/route.ts`) accepts both, and the join routes refuse a solo room.
- `room:start` skips the two captain check for a solo room, and the client fires it right after creating one.
- The ready protocol already copes with one captain. `maybeAdvance` moves on once every active member is ready, which a roster of one satisfies alone, and the checkpoint already accepts any later phase a client reports, so skipping the barter phase needs no protocol change.
- A solo room must outlive its captain closing the tab. Today `scheduleDeparture` removes a member who stays away for 30 seconds and deletes a room left empty, which would delete the voyage with it. Solo rooms skip that timer and end only when the voyage ends or the captain abandons it. The Lobby's active room lookup (`/api/rooms/active`) offers the way back in.
- `ReadyBar` and the waiting states in `usePhaseSync` stay hidden in a solo room.
- `maybeConcludeVoyage` crowns no one in a solo room and evaluates merits with `crowned: false`.
- Manifest entry 17, Quick Start Match, was written for the same lone captain. It shipped all the same, as the way to find company rather than to sail without it.

**Tests.** A solo room starts with one member, completes a round, skips barter, survives its captain disconnecting, and concludes without a crown. A new end to end scenario sails alone into round two.

### 02. The Sea Chart

_Each round begins with a choice of where to sail._

Wave Two. Effort: substantial.

**The situation today.** Every round opens the same way. Each market card picks its port at random from the open ports (`genResourceCard` in `src/lib/game/engine/market.ts`), and the port matters only because a good sells 1 Gold under its base price at a home port and 1 Gold over it anywhere else.

**What the player sees.** At the start of each round, two or three port cards for the next stop. Each card shows the port, the goods it is known for, its trait, any marker (a Tiding or the Assessment) and the ports it leads to next. The rest of the leg is previewed as a row of upcoming choices, so a captain can plan a route toward the goods their build wants. The cards name where they lead in words rather than drawing lines between them.

**Rules.**

- Each leg's chart is rolled when the leg begins, on the `chart` stream: one column of two or three ports per round, each port leading to one or two ports in the next column, and the leg's last column holding the Assessment port alone.
- A leg charts every port the voyage has opened, so the horizon widens rather than moves: the home coast in the first leg, with Fuzhou, Goryeo and Hakata joining in the second and Srivijaya, Dashi, Calicut and Hormuz in the third. The ports a leg opens weigh double, and its first column always shows at least one of them.
- A port is not offered two rounds running unless the pool is too thin to deal two ports without a repeat, and the round before the Assessment never offers the assessor's port. The assessor's port is drawn on its own stream of the chart seed, so a shared chart puts every captain's assessor in the same place.
- A round with a single card says the course is set rather than asking for a choice, and if a captain sails without choosing on a round that had several cards, the log says the first card was taken by default.
- The port of call sets the market. Resource cards are bought at that port, so its own goods carry the home port price, and the draw leans toward them (first number: the port's goods weigh double). Other goods and finished products still appear, so no port is a dead end.
- Order boards are unchanged: buyers still come from every open port.
- Each port may carry one trait, rolled when that leg's chart is rolled. Most ports carry none. Three ports always carry a trait of their own, which no other port can have.

| Trait         | Effect for the round spent at that port                                                                           |
| ------------- | ----------------------------------------------------------------------------------------------------------------- |
| Market Day    | Two extra cargo lots                                                                                              |
| Shipyard      | Ship upgrades cost 25% less, and the module draft offers four choices                                             |
| Guild Hall    | Artisans hired here arrive skilled                                                                                |
| Customs House | Rumors are free, and income tax is 5 points higher                                                                |
| Pirate Waters | Raid odds 10 points higher, and orders pay 20% more                                                               |
| Temple        | Pay to shed one Burden (06), buy a Jade Curio from a choice of two (04), or do both, at prices that rise each leg |
| The Mirage    | Dengzhou only. A Tiding always waits here                                                                         |
| Divine Wind   | Hakata only. No pirate raid can reach the ship                                                                    |
| Dry Island    | Hormuz only. Maintenance costs 5 Gold more, and orders pay 10% more                                               |

- In a Horizon room each captain charts their own course, since every market is already per captain.

**Built on.**

- `COMMODITIES` in `src/lib/game/constants.ts` already maps every good to its ports, and `genResourceCard` already prices by home port. The chart passes the port of call in place of `pick(rng, pools.ports)` and tilts `pools.draw`.
- A new `"chart"` phase in the `Phase` union, added to `CHECKPOINT_PHASE_ORDER` in `src/lib/game/checkpoint.ts` ahead of `"5"`. A classic room never reaches it, so its checkpoints are unchanged.
- A new `phases/SeaChart.tsx` panel, routed by `GamePhasePanel`.
- `GameState` gains the leg's `chart`, the `portOfCall` and the `route` sailed so far, which the Almanac records.
- Trait effects go through `modifierFlags` and the quote functions, the way boons already do.
- The crowded port rule was not built: the pulse tally (`addPulseReport`) still counts goods, not ports.

**Tests.** A chart is identical for the same seed, and every port in it is reachable. Every trait's quote matches its settlement. The market tilt at a port of call is not yet covered by a test.

### 03. Imperial Assessments

_Each leg ends with the Emperor's assessor at the dock._

Wave One. Effort: moderate.

**The situation today.** Emperor's Mandates already arrive on scheduled rounds of Open Waters and Monsoon Season: an extra order with a large reward (`MANDATE_TEMPLATES`, injected in `startPhase2` in `src/lib/game/engine/orders.ts`). They are optional. Nothing in a voyage must be cleared, and bankruptcy is the only way to lose.

**What the player sees.** From the first round of a leg, the coming Assessment sits in the status panel with its round, its demand and its Edict. On the Assessment round the Edict applies, and at the end of settlement the assessor checks the demand. A pass offers a choice of three Jade Curios (04). A fail ends the voyage, except on Fair Winds.

**Rules.**

- There are three kinds of demand:
  - **Tribute:** pay a sum of Gold at the end of settlement.
  - **Levy:** deliver specific goods. The levy waits on the trade board as a mandatory order that pays a token sum and no VAT. The mandate templates set its shape, how many goods and how many of each, and every voyage draws the goods themselves from those its leg has opened, each of the same kind as the template's and worth between half and double it. The Levy waits at the assessor's port, which the leg's chart ends on, so the port it names is the port the captain is in that round.
  - **Feat:** a deed within the round, such as completing three orders, or holding a stated sum of Gold once that round's wages and maintenance are paid, which is checked before the Shipyard.
- Every Assessment brings one **Edict** for its round, rolled per voyage:

| Edict                 | Effect on the Assessment round                                       |
| --------------------- | -------------------------------------------------------------------- |
| The Salt Commissioner | Freight doubles                                                      |
| The Customs Censor    | VAT doubles                                                          |
| The Grain Inspector   | Two fewer cargo lots                                                 |
| The Admiralty Envoy   | No escort can be hired                                               |
| The Silk Censor       | Orders carrying Silk, Cotton Clothes, Brocade or Sachet pay 20% less |
| The Ministry of Rites | No boon this round                                                   |

- Tribute numbers in Gold, tuned in the Wave One balance pass:

| Tier           | Leg one | Leg two | Leg three |
| -------------- | ------- | ------- | --------- |
| Fair Winds     | 45      | 120     | none      |
| Open Waters    | 70      | 160     | 280       |
| Monsoon Season | 90      | 210     | 360       |

- The demand is checked after wages and maintenance, so a captain always knows what they have left to pay with.
- Passing the final Assessment completes the voyage and pays a Reputation bonus (first number: 25) in place of a curio.
- Failing on Open Waters or Monsoon Season impounds the ship and ends the voyage. Failing on Fair Winds puts the captain **Under Watch**, a Burden that raises the next Assessment's demand by 25%. A Tribute left unpaid there is not forgiven: it falls due in full at the next Assessment, on top of that demand, and that Assessment passes only if it is paid as well, so letting a Tribute lapse always costs more than paying it. Failing the final Assessment there still completes the voyage, without the bonus.
- Every modifier to a demand (Under Watch, Owed a Favor, the Imperial Writ, the Imperial Clerk, Higher Tribute) multiplies the whole demand. Gold rounds up to whole Gold. A Levy or a Feat of orders is scaled as one total, rounded to the nearest whole, and moves by at least one good or order whenever the modifiers together move it by a tenth or more, so no modifier is lost to rounding. A Levy's total is shared among its goods in the template's proportions, at least one of each.

**Built on.**

- `MANDATE_TEMPLATES` give the Levy its shape and reward, and the trade board's mandate styling (`isMandate` on `OrderCard`) carries it.
- `HORIZON_LEGS` schedules the Assessments, so the classic `mandates` table is untouched.
- The check runs at the end of `finishSettlement` in `src/lib/game/engine/lifecycle.ts`, before `startPhase4`. The curio choice is a personal step like `module_draft`, not a room checkpoint.
- `GameState` gains the voyage's `assessments`, rolled when the voyage starts on the `assessment` stream, and the `outcome` field.
- `CaptainStatus` in `src/lib/realtimeTypes.ts` gains `outcome`. `maybeConcludeVoyage` in `src/server/realtime/conclusion.ts` crowns only a `"completed"` voyage and counts only `"completed"` as solvent for merits and the Iron Hull streak.

**Tests.** Tribute is taken once, at the right moment. A Levy settles like a mandate. A failed Assessment ends the voyage as impounded on Open Waters and puts the captain Under Watch on Fair Winds. An unpaid Tribute on Fair Winds is collected with the next Assessment. A defaulter is never crowned. Every Edict's quote matches its settlement.

### 04. Jade Curios

_Treasures that stay aboard for the whole voyage._

Wave One. Effort: moderate, mostly content.

**The situation today.** Nothing builds up across a voyage. A boon lasts one round (`endRound` clears `modifierFlags`), and ship level caps modules at three.

**What the player sees.** A curio shelf in the status panel beneath the modules, each curio with its icon, name and a one line effect. Curios come from passing an Assessment (a choice of three), from Temple ports and from some Tidings.

**Rules.**

- Each curio is unique within a voyage. There is no slot limit, and a curio is never swapped out.
- Most curios belong to a Trade Line (05). A few belong to none.
- Offers only draw curios whose goods are open now or will open later in the voyage, so a Fair Winds voyage is never offered a Pearl curio.
- Sixteen at launch: two per Trade Line, plus two that belong to none. The full set is in `CURIOS` in `src/lib/game/constants.ts`. A sample:

| Curio             | Line          | Effect                                                                  |
| ----------------- | ------------- | ----------------------------------------------------------------------- |
| Weaver's Thimble  | Loom          | Every Weaver and Master Weaver you hire arrives skilled                 |
| Dragon Kiln Ember | Kiln          | Celadon Ware and Bronze Mirror orders pay 10% more                      |
| Tide Table        | Freight       | Freight floors at 3 Gold instead of 5 before module discounts           |
| Celadon Lantern   | Broker        | Your first rumor each round is free                                     |
| Monsoon Pennant   | Southern Seas | Escorts cost half                                                       |
| Rice Wine Cask    | Crew          | Wages are 2 Gold lower per artisan                                      |
| Lacquer Ledger    | Ledger        | No income tax in a round where you complete three or more orders        |
| Quanzhou Abacus   | Ledger        | Your first order each round pays 10% more                               |
| Jade Cicada       | none          | The first time you would go bankrupt, you survive with 0 Gold. Once.    |
| Imperial Writ     | none          | Your next Assessment demands 20% less. Spent when that Assessment ends. |

Seven more came later, one at every second Renown level from 7 to 19:

| Curio              | Line          | Effect                                                              |
| ------------------ | ------------- | ------------------------------------------------------------------- |
| Hundred Patch Robe | Loom          | Linen Clothes and Cotton Clothes orders pay 25% more                |
| Empty Gourd        | Ledger        | An order that uses the last of any good in your hold pays 10% more  |
| Twin Carp Casket   | Broker        | Every Tiding you answer also brings 12 Gold                         |
| Cricket Cage       | Southern Seas | 8 Gold for each round without an escort in which no raid comes      |
| Incense Clock      | Crew          | Every boon draft offers four boons                                  |
| Chicken Cup        | Kiln          | Every Celadon Ware or Bronze Mirror order earns 12 extra Reputation |
| Luban's Rule       | Freight       | One module more than the ship's level                               |

**Built on.**

- A `CURIOS` table in `src/lib/game/constants.ts` shaped like `MODULES`, a `curios` list on `GameState`, and `hasCurio` beside `hasModule` in `src/lib/game/engine/core.ts`.
- Effects are read where module effects already are: the quote functions in ground rule 3, plus the wage and maintenance bankruptcy checks in `src/lib/game/engine/workers.ts` for Jade Cicada.
- `src/lib/game/integrity.ts` assumes stacked order bonuses never pass double the base payout (`MODIFIER_STACK_CEILING`). The combined payout of boons, modules, curios and line bonuses must stay under that, or the ceiling is raised on purpose, with a test.
- The shelf sits under the module list in `ShipPanel` without changing the layout.

**Tests.** One audit test per curio proving its quote matches its settlement. Curios stay unique. Offers respect the voyage's tiers.

### 05. Trade Lines

_Families of boons, modules and curios that reward building toward a plan._

Wave Two. Effort: light to moderate. Built.

**The situation then.** The 28 boons and modules of the time stood alone. Choosing a module is a comparison of numbers, and nothing rewards collecting pieces that belong together.

**What the player sees.** Every boon and module card carries a line badge, and so does every curio card that belongs to a line. The status panel shows each line's count, and a line lights up at two pieces and again at three, naming its bonus.

**Rules.**

- There are seven lines, and the existing content already falls into them:

| Line          | Boons                                                                 | Modules                                                                    |
| ------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Loom          | Silk Winds, Hemp Monopoly                                             | Silk Road Monopoly, Mulberry Deck                                          |
| Kiln          | Kiln and Forge Guild, Kiln Transmutation                              | Maritime Bureau Token, Kiln Cellar                                         |
| Freight       | Favorable Tides, Borrowed East Wind                                   | Bulk Hauler Rigging, Overdrive Engine, Salvage Crane, Watertight Bulkheads |
| Broker        | Farsight, Merchants Converge, Moonlit Auction                         | Broker's Network, Ocean Interpreter                                        |
| Southern Seas | Exotic Treasures, Deep Sea Escort Pact, Borrowed Arrows               | Foreign Quarter Pass, Persian Dome Compass, Fleet of Treasures             |
| Crew          | Artisan's Inspiration, Master's Apprentice                            | Artisan's Workshop, Family Quarters                                        |
| Ledger        | Merchant's Charm, Emergency Loan, Tax Shelter, Frontier Tariff Relief | Smuggler's Hold, Tax Evasion Ledger                                        |

- Equipped modules and curios count for the whole voyage. The round's boon counts during its round.
- First bonuses:

| Line          | Two pieces                                                                           | Three pieces                                                   |
| ------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Loom          | Hemp and Silk cost 1 Gold less per unit                                              | Brocade and Sachet orders pay 15% more                         |
| Kiln          | Porcelain Clay and Copper Ore cost 1 Gold less per unit                              | Celadon Ware and Bronze Mirror orders pay 15% more             |
| Freight       | Freight is 2 Gold cheaper per order, never below the minimum before module discounts | No order's freight exceeds 10 Gold before any Edict changes it |
| Broker        | Bought rumors cost 2 Gold less                                                       | Orders you were tipped off about pay 15% more                  |
| Southern Seas | Raid odds 10% lower                                                                  | Foreign Balm and Pearl String orders pay 15% more              |
| Crew          | Wages 10% lower                                                                      | Every working artisan makes one extra item each round          |
| Ledger        | Income tax 2 points lower                                                            | VAT halved                                                     |

- In a Horizon Voyage the boon and module drafts lean toward lines a captain is one piece short of. Classic drafts are unchanged.

**Built on.** A `line` field on `Boon` and `Module` in `src/lib/game/constants.ts`, which classic code ignores, and a `lineCounts` helper in `src/lib/game/engine/core.ts`. `activeBoonId` on `GameState` keeps the round's boon as a piece, and `lineLit` gates every threshold. Bonuses are applied through the quote and settlement functions, so a card badge and its charge can never disagree. The draft weighting extends the per boon weights `draftBoons` already uses in `src/lib/game/engine/boons.ts`, and gives `rollModuleChoices` its first weights; the classic module draw keeps its original uniform path exactly. A shared `TradeLineBadge` marks every boon and module card, along with every curio card that belongs to a line, and the Ship tab lists each line, its count, and the bonuses it is applying.

**Tests.** Counts and thresholds. Every bonus's quote matches its settlement. A classic voyage never applies a line bonus.

### 06. Tidings

_Short stories at sea, each with a choice._

Wave Two. Effort: moderate, mostly writing.

**The situation today.** The pirate encounter in settlement is the one moment where a captain weighs a sure cost (an escort) against a risk (the raid roll). Nothing else in a voyage tells a story.

**What the player sees.** Some chart ports carry a Tiding marker. On arrival a parchment card tells a short story and offers two or three choices, each with its stakes in plain words, such as "Board her: likely 3 Pearls, possibly a trap that costs 15 Gold." The outcome goes to the log.

**Rules.**

- About twenty four at launch, grouped by leg so that later Tidings carry larger stakes, and drawn only from Tidings whose goods are open.
- Outcomes roll on the `tiding` stream, so a reload never rerolls one.
- Odds are described in words (likely, possibly, rarely), never hidden. The Pilgrim origin (07) shows exact numbers, including the draws inside an outcome: which good a haul lands on, which goods aboard a loss can take, how many curios a won one is drawn from, and which Burden a rite lifts.
- Every Tiding has at least one free answer. A priced answer needs that much Gold in hand; a free one is open to any purse, even one an income tax bill has pushed below zero, since Set Sail waits on the answer.
- Some choices grant power with a **Burden** attached: a lasting drawback, listed beside the curios, until it is shed at a Temple port or by a later Tiding.
- A first sample:
  - **A drifting junk with sealed crates.** Board her: likely 3 of Hemp, Silk, or Tea, possibly a trap that costs 15 Gold. Or sail past.
  - **A shipwrecked weaver asks for passage.** Take her aboard: a skilled Weaver joins, with wages from the next round. Or pay her passage home: 10 Gold, for 5 Reputation.
  - **A censor offers to look away.** Accept: 25 Gold, and you carry the Burden Owed a Favor, which raises the next Assessment by 20%. Or refuse: 5 Reputation, with your books clean.
  - **A rival's junk runs aground.** Tow her off: 10 Gold, for 10 Reputation. Or strip her cargo: two of a random coastal good, and the Burden Ill Repute, which makes every order pay 5% less.

**Built on.** The encounter pattern in `src/lib/game/engine/pirates.ts` (`resolvePirateAttack`, `hireEscort`). A `TIDINGS` table in a new `src/lib/game/tidings.ts`, holding each Tiding's id, legs, text, and choices with their effects and odds. A personal story on the Sea Chart screen, resolved after the port of call is chosen and before Set Sail, so the room keeps its existing chart checkpoint and gains no new step. `GameState` gains `burdens` and `tidingHistory`.

**Tests.** Every choice applies exactly its stated effect. Resolution is identical across reloads. Burdens apply and shed.

### 07. Captain Origins

_Choose who you are before the voyage._

Wave Two. Effort: moderate. Built.

**The situation today.** Every captain starts every voyage the same way, apart from Renown's starting Gold. Manifest entry 08, Trading Houses, proposed a faction with small permanent perks. This feature supersedes it: an origin does the same job one voyage at a time, which is far easier to balance.

**What the player sees.** Before the voyage (on the Welcome screen in a room, or in the Sail Alone dialog), a row of origin cards, each with a name, a loadout and one rule. A locked origin shows what unlocks it.

**Rules.** Each origin is a starting loadout plus one lasting rule. A first set:

| Origin                    | Loadout                                                | Rule                                                                                               | Unlocks at |
| ------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | ---------- |
| The Free Trader           | The standard start                                     | The first boon swap each leg is free, unless a Jade Seal sets a price                              | Open       |
| The Silk Heiress          | A skilled Master Weaver and 6 extra Silk, 30 Gold less | Loom line bonuses need one fewer piece                                                             | Open       |
| The Shipwright's Daughter | Ship level 1, 25 Gold less                             | Ship upgrades cost 10 Gold less before the Shipyard discount, and module drafts offer four choices | Renown 2   |
| The Smuggler              | Ship level 1 with Smuggler's Hold installed            | Raid odds 5 points higher before reductions, and rumors cost 1 Gold                                | Renown 4   |
| The Imperial Clerk        | 20 Gold less                                           | Assessments demand 15% less                                                                        | Renown 6   |
| The Pilgrim               | A Jade Curio chosen from two, 30 Gold less             | Tidings show exact odds, and Temples shed Burdens for free                                         | Renown 8   |

A second set, for captains past Renown 8, bends one rule of the voyage each:

| Origin                   | Loadout                 | Rule                                                                                        | Unlocks at |
| ------------------------ | ----------------------- | ------------------------------------------------------------------------------------------- | ---------- |
| The Star Reader          | 20 extra Gold           | Sail to any port in the next column of the Sea Chart, even if no route leads there          | Renown 10  |
| The Dragon King's Debtor | 100 extra Gold          | The Dragon King collects 50 Gold at every Assessment, on top of its demand                  | Renown 12  |
| The Wind Keeper          | 20 Gold less            | Each boon lasts two rounds, so two can blow at once, but the ship can never pass level 2    | Renown 14  |
| The Exiled Minister      | All three Burdens       | Each Burden carried makes orders pay 10% more, and only a Temple or a Tiding can lift one   | Renown 16  |
| The Fallen Prince        | Four random Jade Curios | Each Assessment passed takes one of the captain's curios instead of offering a new one      | Renown 18  |
| The Uncrowned Emperor    | 30 extra Gold           | Choose each Assessment's demand from two, and Edicts never bind, but demands are 25% higher | Renown 20  |

In a Horizon room each captain picks their own origin, and two captains may share one.

**Built on.** `createInitialGameState` already takes starting adjustments from Renown. An `ORIGINS` table in `src/lib/game/constants.ts` and an `applyOrigin` function in `src/lib/game/engine/origins.ts` run once at the start of the voyage from `beginVoyage`, guarded by `originApplied`, so a reconnect never applies the same loadout twice. A solo room carries its origin on the `Room` row and a fresh save is born with it; in a room each captain's `GameState` carries their own. The Smuggler's module goes through `equipModule`, so its side effects apply as they would for a drafted one. The Silk Heiress's Loom threshold lives in `lineThresholds` in `src/lib/game/engine/core.ts`, read by both the charge and the badges. The Pilgrim drafts from two curios on the existing `curio_draft` phase, then sails straight to the chart. A Pilgrim who joins a voyage already under way gets the same choice first, and `originDraftResume` returns them to the room's phase, which was set up before the choice was laid out. `GameState` gains `origin`, and a classic voyage keeps it null.

**The second set, as built.** Every rule asks `hasOrigin` in `src/lib/game/engine/core.ts`, beside the number it changes. The Star Reader's routes live in `chartOptions`. The Debtor's 50 Gold is `dragonKingDue`, charged by `settleAssessment` with the Tribute; what cannot be paid fails the Assessment like any other shortfall. The Wind Keeper's lingering boon is `windBoonId`, carried over by `carryWind` as the round ends. The Emperor's second demand is `terms` on each `Assessment`, rolled on a stream of its own so that no other captain's voyage moves, and chosen with `chooseTerms` before the leg's first port. The Prince's surrender uses the `curio_draft` phase with `curioTribute` set. On a Fleet Voyage the Assessment is the whole fleet's: the Debtor's 50 Gold joins their share of the Fleet Tribute, and the Emperor keeps only the freedom from Edicts, with no raise.

**Balance of the second set.** The first drafts were tuned by simulating whole voyages on every tier beside the first six origins. Four kept their approved numbers. The Star Reader went from 20 Gold less to 20 extra, and the Uncrowned Emperor from the standard start to 30 extra Gold, since both fell well behind the rest on Open Waters and Monsoon Season.

**Tests.** Each origin's loadout and rule, including the Clerk's cut on every Levy and Feat and the Pilgrim's choice when joining late. The origin survives a reload and a restart. A locked origin cannot be chosen. A classic voyage ignores every origin rule.

### 08. Jade Seals

_A ladder of stacking hardships for captains who have won._

Wave Three. Effort: light to moderate. Built.

**The situation today.** There are three fixed tiers. A captain who has mastered Monsoon Season has nothing harder to reach for.

**What the player sees.** Seal I is open on every tier from the start. Completing a Horizon Voyage at a seal unlocks the next seal on that tier, and so on. Room creation and the Sail Alone dialog show a seal picker beside the tier.

**Rules.** Each seal adds its hardship to every seal below it. A first set:

| Seal | Hardship                                               |
| ---- | ------------------------------------------------------ |
| I    | Maintenance 3 Gold higher                              |
| II   | Assessments demand 15% more                            |
| III  | One fewer order card each round                        |
| IV   | The boon swap costs 20 Gold                            |
| V    | Raid odds 5 points higher before other raid reductions |
| VI   | Starting Gold 20 less                                  |
| VII  | Curio offers show two choices instead of three         |
| VIII | Pirates may strike twice in the final leg              |

Each seal also adds 10% to the tier's Renown multiplier.

**Built on.** `DIFFICULTIES` in `src/lib/game/difficulty.ts` is already one data table with a Renown multiplier. A `SEALS` table, read through one getter per effect, hands every reader of the tier table the sealed numbers. `Room` gains `seal`. `statsByDifficulty` on `CaptainLegacy` already stores each tier's crowns and best score. It gains `highestSeal`, under separate Horizon keys so classic records never mix with Horizon ones.

**As built.** `src/lib/game/seals.ts` owns the catalogue and one getter per effect. Maintenance, Assessment demands, the trade board, the boon swap, the raid odds, starting Gold, and the curio offer each ask their own getter, so the stack the picker prints is the stack the engine charges. The Renown bonus lands in the voyage conclusion in `src/server/realtime/conclusion.ts`. `highestSeal` is stored under `horizon:<difficulty>`, so a sealed run never touches a classic record. `POST /api/rooms` refuses a seal above the captain's record on that tier, and a daily voyage never carries one.

**Tests.** Each seal's effect, the stacking, the unlock ladder and the multiplier are pinned in `scripts/tests/unit.horizon.ts`. `scripts/tests/e2e/scenarios/jadeSeals.ts` proves the server's ladder, the classic zero, the solo chart rule, the shared chart, and the picker.

### 09. The Almanac

_The book of everything you have found and every voyage you have sailed._

Wave Three. Effort: moderate. Built.

**The situation today.** Renown adds 3 starting Gold per level above the first, up to 60 (`renownStartingGoldBonus` in `src/lib/game/legacy.ts`), and unlocks one skill, Broker's Favor, at level 5 (`BROKERS_FAVOR_UNLOCK_LEVEL`). A finished voyage leaves only numbers behind. Manifest entry 12, Voyage Chronicle, proposed a recap and was never built.

**What the player sees.** An Almanac button on the Captain's Legacy card in the Lobby. Its pages cover curios, boons and modules, ports, Tidings, origins and voyages. An undiscovered entry is a blank page with a hint. The voyages page lists past voyages with the date, tier and seal, origin, route, final build and how each ended.

**Rules.**

- In a Horizon Voyage, Renown unlocks content instead of starting Gold. Classic voyages keep the Gold bonus.
- A first unlock schedule:

| Renown | Unlocks                                                                                                              |
| ------ | -------------------------------------------------------------------------------------------------------------------- |
| 1      | The Free Trader and the Silk Heiress, eight curios, twelve Tidings, and every boon and module except those held back |
| 2      | The Shipwright's Daughter, and Salvage Crane                                                                         |
| 3      | Four curios and six Tidings                                                                                          |
| 4      | The Smuggler, with Smuggler's Hold and Tax Evasion Ledger                                                            |
| 5      | Broker's Favor, as today, and four curios                                                                            |
| 6      | The Imperial Clerk and six Tidings                                                                                   |
| 7      | The Hundred Patch Robe                                                                                               |
| 8      | The Pilgrim, and the Mulberry Deck                                                                                   |
| 9      | The Empty Gourd                                                                                                      |
| 10     | The Star Reader and three Tidings                                                                                    |
| 11     | The Twin Carp Casket                                                                                                 |
| 12     | The Dragon King's Debtor, and the Family Quarters                                                                    |
| 13     | The Cricket Cage                                                                                                     |
| 14     | The Wind Keeper and the last three Tidings                                                                           |
| 15     | The Incense Clock                                                                                                    |
| 16     | The Exiled Minister, and the Watertight Bulkheads                                                                    |
| 17     | The Chicken Cup                                                                                                      |
| 18     | The Fallen Prince                                                                                                    |
| 19     | Luban's Rule                                                                                                         |
| 20     | The Uncrowned Emperor                                                                                                |

- The first three held back are the founding modules that lean on tax rules or chance: Smuggler's Hold, Tax Evasion Ledger and Salvage Crane. A new captain's first voyages stay readable, and the game grows as they learn it. Above Renown 6 every level opens something, up to the last origin at 20.
- Existing captains keep everything their level grants from the first day.
- An entry counts as discovered the first time it is offered, and as used once chosen.
- The voyages page keeps a captain's last fifty voyages.

**Built on.** `src/lib/game/pools.ts` already gates content by tier and round (`unlockedBoons`, `unlockedModules`), and a Renown filter sits beside it for Horizon Voyages. `CaptainLegacy` gains an `almanac` JSON string, the same pattern as `statsByDifficulty`. A new `VoyageRecord` table is written from `maybeConcludeVoyage`, the checkpoint that already writes Renown and merits. Those records do the job manifest entry 12 proposed, so entry 12 is closed now that the Almanac is built. `CaptainLegacyCard` opens the book.

**As built.** `src/lib/game/almanac.ts` builds the catalogue from the same content tables the engine reads, so a page cannot describe content that no longer exists. The book holds 23 curios, every boon, every module, every port, 30 Tidings, and 12 origins. `CaptainLegacy.almanac` stores the seen and used sets as one JSON column, and `POST /api/almanac` merges a delta and drops unknown keys. `VoyageRecord` is written from `maybeConcludeVoyage` and read back as the last fifty voyages. In a Horizon Voyage the Renown starting Gold bonus is zero, while the classic voyage keeps it. `CaptainLegacyCard` opens the book.

**Tests.** The unlock schedule is pinned. Each discovery is recorded once. Classic starting Gold is unchanged. `scripts/tests/unit.horizon.ts` covers the catalogue and the merge, and `scripts/tests/e2e/scenarios/almanac.ts` drives the endpoint and the dialog. The voyage record write is not yet covered by a test.

### 10. Daily Voyage

_One voyage a day, the same for everyone._

Wave Three. Effort: moderate, and substantial once server replay is added. Built.

**The situation today.** Daily Check In (`src/lib/game/checkin.ts`) gives a captain a reason to open the Lobby every day, but nothing to play there. Every captain's seed is their room and user id plus the voyage epoch.

**What the player sees.** A Daily Voyage card in the Lobby showing today's tier, origin and first Assessment. One attempt a day, sailed solo. At the end, a results card: legs cleared, Reputation, and how the captains they have sailed with did on the same voyage.

**Rules.**

- The seed is the UTC date (`utcDayKey` in `src/lib/game/checkin.ts`) in place of the room and user id, so every captain gets the same chart, markets, orders, drafts, Tidings and Assessments.
- The tier and origin rotate by date, with Open Waters on most days. There are no seals.
- One attempt: the voyage can be resumed but not restarted.
- Results rank by legs cleared, then Reputation, then Gold.
- At launch the board shows the captains a player has sailed with, read from the Almanac's voyage records. A public board waits for server replay.
- **Shared charts:** a Horizon room can also choose a shared chart, where the seed drops the user id, so everyone in the room races along the same route and markets.

**Built on.**

- The seeded streams in `src/lib/game/engine/market.ts` and `src/lib/game/engine/orders.ts`.
- **Seeding is complete.** Every draw now runs on a named stream: the boon and module drafts (`src/lib/game/engine/boons.ts`), the free Farsight rumor (`src/lib/game/engine/market.ts`), bought rumors, the Broker's Favor order, the rumored order rewrite, Salvage Crane, the Tax Evasion audit and broker corruption (`src/lib/game/engine/orders.ts`), and the raid roll (`src/lib/game/engine/pirates.ts`). Classic voyages keep the same odds; their draws are reproducible.
- A `DailyResult` table, one row per captain per day.
- **Later, server replay.** The client submits its list of actions, and the server replays them through the same engine and compares the result; `src/lib/game` is plain TypeScript the server can import. Until then the Ledger Integrity Pass bands apply as they do today, which is why the first board is limited to captains a player knows.

**As built.** `src/lib/game/daily.ts` derives the waters, the origin, the name, and the seed `daily:<dayKey>` from the UTC day key alone. `DailyResult` carries the unique `(userId, dayKey)` pair, inserted in the same transaction as the daily room, so a second start is refused by the database rather than by a check that could race. A daily is a private solo Horizon Voyage, carries no seal, and cannot be restarted through either the server or the command bar. Its board ranks the captains this account has sailed with, read from shared `VoyageRecord` rooms, by legs cleared, then Reputation, then Gold. A Horizon room may also set `sharedChart`, which drops the user id from the chart seed so the room charts the same route while every other board stays personal.

**Tests.** Two captains on the same day see identical boards. A second attempt is refused. Results rank in the stated order. A whole voyage can be resumed from its saved state. Server action replay, which would reproduce it from its seed and its actions, is not built. `scripts/tests/unit.horizon.ts` pins the rotation, the ranking, and the saved state, `scripts/tests/e2e/scenarios/dailyVoyage.ts` drives the card, the resume path, the refused restart, the progress write, and the endgame, and `scripts/tests/e2e/scenarios/jadeSeals.ts` covers the shared chart.

## Order of work

1. **Wave One, a voyage you can start alone:** 01 Solo Voyages, 03 Imperial Assessments and 04 Jade Curios, together with the `outcome` field. The `outcome` field comes first, since Assessments end voyages through it, and curios can be tested by granting them directly before Assessments exist. Done when a new account can sail alone through a Fair Winds Horizon Voyage, clear both Assessments, collect curios and finish, while every existing test and end to end scenario still passes.
2. **Wave Two, every voyage different:** 02 The Sea Chart (built), 05 Trade Lines (built), 06 Tidings (built) and 07 Captain Origins (built). Done when two voyages on the same tier play visibly differently by route, origin and build.
3. **Wave Three, reasons to come back:** 09 The Almanac (built), 08 Jade Seals (built) and 10 Daily Voyage (built). The Almanac came first, since the daily board reads its voyage records. Done when a returning captain has content to unlock, a harder seal to attempt, and a voyage of the day.

Every wave ships with the player guide, the glossary (`src/lib/game/glossary.ts`), the in game guide and the tutorial (`guideText` and `tutorialSteps` in `src/lib/game/manual.ts`) brought up to date, and with a balance pass on its first numbers.

## Risks

- **Scope.** Ten features is a lot for a codebase already called overengineered. Each wave is playable on its own, every feature reuses an existing system, and nothing from a later wave starts before the wave in front of it ships.
- **Balance.** Every number above is a first draft. Curios, line bonuses and origins stack, and the integrity ceiling in `src/lib/game/integrity.ts` assumes order bonuses never pass four times the base payout. Check both in every balance pass.
- **Round length in rooms.** The chart adds a step to every round. If playtests find multiplayer rounds too slow, the chart can share a screen with the boon draft.
- **Trust.** The engine runs on the client, so anything with a public ranking needs server replay first.

## Decisions taken on 29 November 2026

1. The ten features above, as proposed.
2. The Horizon Voyage is a new voyage type beside the classic one, not a replacement.
3. Failing an Assessment ends the voyage on Open Waters and Monsoon Season. On Fair Winds the captain sails on Under Watch.
4. In a Horizon Voyage, Renown unlocks content instead of starting Gold. Classic voyages keep the Gold bonus.
5. Captain Origins supersede Trading Houses (manifest entry 08).
6. Horizon Voyage is the shipped name.
7. The Harbor Pulse stays in a solo voyage and reacts to the captain's own buying.

## Changes on 2 December 2026

A review of the Assessments, the Sea Chart, the swaps and the port names led to these rule changes. The sections above already read the new way.

1. A Tribute left unpaid on Fair Winds is carried as arrears and falls due in full at the next Assessment, on top of that demand, with Under Watch still raising the demand. Letting a Tribute lapse now always costs more than paying it.
2. A Feat of holding names the moment it is checked: after wages and maintenance, before the Shipyard.
3. Each leg charts every port the voyage has opened, its new ports weighted double and shown in its first column. A port is not offered two rounds running unless the pool is too thin.
4. The assessor's port is drawn on its own stream of the chart seed. A Levy waits at that port, and its goods are drawn per voyage within the template's shape and worth.
5. A module swap deals every module the captain has not seen before keeping any from the last batch, and is refused, without spending the allowance, when nothing new is left. Its log says how much of the batch is new.
6. Screens and logs now say when a round has a single port, when the first port was taken by default, why a boon swap costs what it does, what each port is known for, and when an escort would leave the captain short of an Assessment.
7. The boon and module draft screens now print the exact pool for the round: how many of each exist, how many can come up, every Renown lock and installed module that shrinks it, the two boons that wait on the captain's situation, and the rounds the closed tiers open on. Both rules guides gained a section explaining the drafts and both swaps in their own language.
8. A language sweep found and fixed the last English leaks in Chinese mode: the moderation log's one entry clear, the Broker's Whispers port brackets, the freight formula on the status panel, and stray spaces in the origin and seal tooltips. New tests pin the admin note and every ledger line a whole voyage writes.

## Open questions

- **Fair Winds' second leg.** Opening Fuzhou, Goryeo and Hakata there is new for that tier. Playtests should confirm it is not too much for a first voyage.
- **Pooled tribute.** In a Horizon room, should captains be able to put Gold toward each other's Assessments through the Convoy Venture contribution flow?
- **A public daily board.** When is server replay worth building?

Two questions from the original plan are settled. House Rally (manifest entry 09) was reworked around shared Captain Origins and shipped, and so did Quick Start Match (entry 17), which seats captains who want company while Solo Voyages serve those who do not.

## Glossary of new terms

| Term                | Meaning                                                                         |
| ------------------- | ------------------------------------------------------------------------------- |
| Horizon Voyage      | The roguelike voyage type this plan describes                                   |
| Leg                 | A run of rounds ending in an Assessment. A voyage has two or three              |
| Port of call        | The port chosen on the Sea Chart for a round                                    |
| Assessment          | The Emperor's check at the end of each leg                                      |
| Tribute, Levy, Feat | The three kinds of Assessment demand                                            |
| Edict               | The rule an Assessment imposes on its round                                     |
| Impounded           | The outcome of failing an Assessment where that ends the voyage                 |
| Under Watch         | The Burden for failing an Assessment on Fair Winds                              |
| Arrears             | A Tribute left unpaid on Fair Winds, due in full at the next Assessment         |
| Jade Curio          | A treasure kept for the whole voyage                                            |
| Trade Line          | A family of boons, modules and curios that pays a bonus at two and three pieces |
| Tiding              | A short story event with a choice                                               |
| Burden              | A lasting drawback, shed at a Temple                                            |
| Origin              | Who a captain is at the start of a voyage                                       |
| Seal                | A step on the difficulty ladder above a tier                                    |
| The Almanac         | The record of discoveries and past voyages                                      |
| Daily Voyage        | The voyage of the day, the same for everyone                                    |

Existing terms keep their meanings: a voyage is the whole game, a round is one cycle, and Freight is an order's shipping cost.
