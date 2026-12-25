# Feature Guide

This guide explains every harbor and Horizon system in plain language: what it does, where to find it, and a short set of steps to confirm it works while playing. Most harbor systems need at least two captains in the same harbor. Horizon features, the Bilingual Harbor, and the Colorblind Safe Palette can be tested alone.

Two design documents sit beside this guide: [HARBOR_MANIFEST.md](HARBOR_MANIFEST.md) covers the harbor systems, and [HORIZON_PLAN.md](HORIZON_PLAN.md) covers the Horizon Voyage. Fleet Voyage is documented in [FLEET_PLAN.md](FLEET_PLAN.md). Two manifest entries are not built: Trading Houses was superseded by Captain Origins, and Voyage Chronicle was superseded by the Almanac.

## Where to look

- **Message card.** A small notice that appears and dismisses itself when something happens to you. News in the header keeps every card.
- **Harbor chat and log.** The shared feed visible to every captain, where announcements and system lines appear.
- **Harbor Roster.** The list of captains in the harbor with live Gold and Reputation. Click a captain for their detail popup.
- **Header, Hold, Ship, and Port Purchase board.** Your Gold and Reputation sit in the header. Hold has Cargo, Dues, and Ledger tabs. Ship shows the waters ahead and everything in effect on you. The purchase board shows this round's goods.

On a tall monitor all panels are visible at once. On a low laptop the Ship, Crew, and Chat panels share the right column behind tabs. On a tablet every panel shares one side column behind Hold, Ship, Crew, and Chat tabs. On a phone the play area is its own tab.

---

## Harbor systems

### Harbor Pulse

Every raw good on sale (Hemp, Silk, and Tea on the base board) leans in price toward what the whole harbor bought last round: goods the harbor loaded heavily lean up to 12 percent more expensive, goods nobody touched lean up to 12 percent cheaper. It applies from round 2 onward and has no on screen announcement.

**To confirm:** with two captains, have one buy every Silk lot on round 1 while the other buys every Hemp and Tea lot. On round 2, compare the board: Silk should lean higher and Hemp and Tea lower. Having every captain buy the same single good gives the strongest signal.

### Word on the Docks

The first captain in the harbor to complete 5 trade orders total in a voyage wins 25 Gold. This happens once per voyage.

**To confirm:** with two captains, race to 5 completed orders. The winner sees the ledger card "📣 Word on the Docks: you were first to complete 5 trade orders this voyage! +25 Gold" and gains 25 Gold. Everyone else gets a card naming the winner, with no Gold change. The harbor chat announces the result to all. Finishing more orders later gives no second reward.

### Tidewatch Alerts

When the combined Reputation of every captain in the harbor reaches 500, each captain's Port Purchase board gains one extra cargo lot permanently for that voyage. It fires once per voyage, on top of the normal board count.

**To confirm:** start a two captain voyage and trade until the roster totals 500 or more. Every captain gets the Tidewatch message card, the harbor chat announces it, and the next fresh Port Purchase phase shows one more card than before.

### Convoy Ventures

Any captain can post a Gold target and a deadline round. Anyone, including the poster, can contribute Gold toward it.

- **Filled:** the pooled total reaches the target by the deadline. Every contributor is paid 1.5 times their contribution.
- **Failed:** the deadline passes short of the target. Every contributor gets half their contribution back.
- **Canceled:** another venture in the same voyage filled first. Every contributor gets a full refund. Only one venture can fill per voyage; once one does, other open ventures are canceled and new ones are refused.

No captain can fund more than half of a venture's target alone, so at least one other captain must contribute. A contribution is trimmed to the amount still needed. A deadline must leave at least one full round of the voyage after it, so posting is refused late in the voyage. An open venture at voyage end is treated as a missed deadline.

**Where:** Hold panel, Dues tab, under outstanding loans.

**To confirm:** post a small venture, contribute more than it still needs and confirm only the shortfall is taken, then fill it with a second captain and confirm each contributor gets 1.5 times their share and the chat announces it. To test cancellation, post two ventures, fund one, and confirm the other's backers get full refunds. To test failure, leave a venture short until its deadline passes and confirm half refunds. Confirm a single captain cannot exceed half the target, and confirm a second venture cannot be posted after one has filled.

### Backing

Any third captain can pledge Gold to back an outstanding loan between two other captains.

- The pledge leaves the backer's Gold immediately.
- If the loan is repaid in full, the backer gets the full pledge back plus a Reputation bonus, smaller than the lender's.
- If the borrower defaults, the pledge covers the shortfall up to the pledged amount; the lender still carries any remainder. Unused pledge Gold is returned with no Reputation bonus.
- Only one backer per loan. Lenders and borrowers cannot back their own loan.
- Lending and backing rewards share a voyage cap of 96 Reputation on Fair Winds, 120 on Open Waters, and 144 on Monsoon Season.

**Where:** Settlement screen, "Loans You Could Back" section.

**To confirm:** with three captains, have one borrow and one lend. Confirm the loan appears for the third captain, who backs it and immediately loses the pledged Gold. Confirm the loan disappears from other "Loans You Could Back" lists. Repay in full and confirm the backer regains the pledge plus a small Reputation gain. Leave another backed loan unpaid to the end and confirm the pledge only covers the shortfall with no Reputation gain.

### Bequest Routing

When a lender goes bankrupt with an unpaid loan still owed to them, they can redirect that repayment to another active captain on the Bankruptcy screen. The borrower's debt and due date do not change.

**Where:** Bankruptcy screen, Silent Partner section, "Send repayment to" dropdown per loan, defaulting to "myself".

**To confirm:** have a captain lend Gold, then go bankrupt. Redirect the loan to a third captain. Repay it and confirm the third captain receives the Gold and the bankrupt lender's list drops the loan. Switching the dropdown back to "myself" restores the original recipient.

### Harbor Watch

The host can mute one captain's harbor chat for the rest of the voyage without touching their Gold, cargo, ship, or progress. Direct messages still work. The mute clears when the voyage restarts.

**Where:** Harbor Roster. The host sees a crossed out speaker on every row except their own; on touch screens it is always visible.

**To confirm:** as host, mute another captain. Every captain sees a "muted" tag on that row, and the muted captain's harbor chat input is replaced by a note. They can still send direct messages. Unmute restores the input immediately.

### Colorblind Safe Palette

An alternate color palette for every good, built so Silk and Tea stay distinguishable with color vision deficiency. It is personal to your client and changes no rules.

**Where:** Settings, Goods colors: Natural or Colorblind safe, with sample goods shown underneath.

**To confirm:** open the Hold panel and note Silk and Tea colors. Switch to Colorblind safe and confirm the colors change everywhere goods are colored, with no reload. Reload and confirm the choice persists. Switch back to Natural.

### Crew panel

The right column panel lists every captain's round, phase, Gold, and Reputation, with a Bankrupt marker. Beside the forward button, one face per captain shows who is ready, with a count such as 1/2 ready. A solo voyage hides it.

**To confirm:** with two captains, confirm each sees the other's live Gold change. Finish a phase and confirm the ready faces update on both screens. Let one captain go bankrupt and confirm their row says so.

### Direct Barter Offers

When posting a barter offer you can choose "Anyone in the harbor" or a specific captain under "With". A direct offer is visible only to its poster and target, and only the target can accept it. Direct offers carry a "Just for [name]" lock badge.

**To confirm:** with three captains, post an offer aimed at one captain. Confirm only that captain and the poster see it, and the third captain sees nothing. Accept it and confirm the trade completes normally.

### Ledger Integrity

Every client saves its own Gold and Reputation to the server. A save claiming more than the theoretical maximum for the harbor's current round is still written, but marked `suspect` or `impossible` in `integritySeverity` and logged with `[integrity]`. A captain who finishes on an impossible figure, or who sent an impossible save earlier in the voyage, appears in the standings but earns no Renown, no merits, and no Sea Master crown, and is excluded from Ages of the Ledger and Captain's Rival. Negative Gold or Reputation is never flagged.

**To confirm:** send `PUT /api/game/state` with `money` set to 9999999 using your session cookie. Confirm the response looks normal, the server logs `[integrity]`, and your `GameState` row shows `impossible`. Save normally again and confirm the mark stays. Finish the voyage and confirm zero Renown and no merits.

### Partial Sight

While a voyage is underway, other captains see your cargo as ranges rather than exact counts: 0, 1 to 2, 3 to 5, 6 to 9, 10 to 14, 15 to 24, 25 to 39, 40 to 59, 60+ (Chinese uses 1至2 and so on). Your artisans, modules, and recent log are hidden behind a Partial Sight notice. Gold, Reputation, and Ship Level stay exact. Your own popup and the popups of bankrupt or finished captains remain exact.

**Where:** another captain's detail popup from the Harbor Roster.

**To confirm:** with two captains in an active voyage, open the other captain's popup and confirm the Partial Sight pill and banded cargo. Open your own popup and confirm exact counts. After one captain goes bankrupt or finishes, confirm their popup becomes exact again.

### House Rally

On a multiplayer Horizon Voyage, when strictly more than half of all seated captains share the same Captain Origin, that Origin forms a House Rally. At conclusion, captains whose Origin matches the rally earn 10 percent more Renown. A solo voyage or classic voyage never rallies. Forged captains are excluded from the bonus. At least two captains are required.

**Where:** Ship panel, In effect now, e.g. "2 of 3 captains share <Origin>. They earn 10% more Renown at the end." A "House Rally +10%" badge appears beside qualifying captains on the Endgame screen.

**To confirm:** with two captains, pick the same Origin and confirm the rally entry appears on both screens with 2/2. Change one and confirm it disappears. With four captains, confirm 2 of 4 does not rally and 3 of 4 does. Finish and confirm qualifying captains see the badge.

### Ages of the Ledger

A shared UTC cycle anchored at 5 January 2026 00:00 UTC rotates every 14 days through Age of the Lender, Age of the Trader, and Age of the Broker.

- **Lender:** backing a loan that is repaid in full without a shortfall earns 1 Renown per 10 Gold of refunded pledge, at least 1, at most 15 per voyage.
- **Trader:** each completed barter trade grants both captains 1 extra Reputation, up to 5 bonused trades per captain per voyage.
- **Broker:** the Broker's Favor commission is 25 percent lighter, rounded down.

**Where:** Lobby Daily Voyage card last line with days remaining, and Ship panel under In effect now. Matching hint lines appear in Barter and Broker's Favor while their Age is active.

**To confirm:** compute the Age as floor(days since 5 January 2026 00:00 UTC / 14) mod 3: 0 is Lender, 1 is Trader, 2 is Broker. Confirm the Lobby names it. During Trader, complete a barter trade and confirm both captains gain 1 extra Reputation, and the sixth trade gives none. During Broker, complete a Broker's Favor order and confirm the smaller commission. During Lender, back a repaid loan and confirm the log line and Endgame "Age of the Lender +N" badge.

### Captain's Rival

When two or more honest captains finish a voyage together, the server records a meeting for each pair. Higher final Reputation takes the meeting; equal Reputation is a tie. Forged captains are excluded. The record is visible only between two captains seated in the same harbor.

**Where:** the compact Captain's Legacy card in another captain's detail popup, shown as a rose "Captain's Rival" line when at least one meeting exists, e.g. "3 voyages sailed together: you led 2, they led 1".

**To confirm:** finish a voyage with two captains and reopen the popup; confirm one meeting is recorded for the higher scorer. Finish another with the other ahead and confirm the line reads 1 each. Confirm a fresh pairing shows no line. Requesting `/api/rivals/{userId}?roomId={roomId}` while not both in that harbor returns 403.

### Quick Start Match

An opt in queue in the Lobby. The server first places the captain into an eligible open public harbor: public, not started, not solo, not Daily, with 1 to 3 captains. It prefers the harbor closest to full, then the oldest. If none is open, the captain waits; the Lobby polls every 1.5 seconds. When two captains wait, the longest waiting becomes host of a fresh public Classic Fair Winds harbor named Quick Start Harbor (快速匹配港口 in Chinese) and the other joins. Queue entries expire after 30 seconds without polling; a matched harbor is held for 120 seconds.

**To confirm:** with no eligible public harbor, press Quick Start on two accounts and confirm both enter Quick Start Harbor with the earlier waiter as host. Create a public harbor with one member and confirm Quick Start joins it instead. Confirm started, private, solo, and Daily harbors never receive a queued captain, and Cancel removes you from the queue.

---

## Horizon Voyage

A Horizon Voyage is the solo or shared roguelike mode. Solo Voyages, Captain Origins, the Sea Chart, Imperial Assessments, Jade Curios, Trade Lines, Tidings, Jade Seals, the Almanac, and the Daily Voyage all work together, and you can test the solo parts alone.

### Solo Voyages

Choose Sail Alone in the Lobby, pick a tier, and start immediately. A solo voyage is private, always Horizon, and skips Barter. Word on the Docks, Tidewatch Alerts, Convoy Ventures, loans, backing, and aid are absent; Harbor Pulse still reacts to your buying. No Sea Master crown is awarded, but Renown and non crown merits still count.

### Captain Origins

Each captain picks an origin before sailing. It is a starting loadout plus a lasting rule. Origins above your Renown stay visible but locked.

- **The Free Trader:** standard start; the first boon swap of each leg is free.
- **The Silk Heiress:** starts with a Master Weaver and 6 extra Silk for 30 Gold less; needs one fewer Loom piece per line bonus.
- **The Shipwright's Daughter:** starts at Ship level 1 for 25 Gold less; pays 10 Gold less per upgrade before Shipyard discount; drafts modules from four choices.
- **The Smuggler:** starts at Ship level 1 with Smuggler's Hold; raids are 5 points more likely before other reductions; rumors cost 1 Gold.
- **The Imperial Clerk:** starts 20 Gold lighter; Assessments demand 15 percent less, always at least 1 good off a Levy and 1 order off a Feat.
- **The Pilgrim:** starts with a Jade Curio chosen from two and 30 Gold less; reads exact odds on every Tiding, including every draw inside an outcome; sheds Burdens free at any Temple.
- **The Star Reader (Renown 10):** starts with 20 extra Gold; may sail to any port in the next chart column.
- **The Dragon King's Debtor (Renown 12):** starts with 100 extra Gold; the Dragon King takes 50 Gold at every Assessment on top of its demand.
- **The Wind Keeper (Renown 14):** starts 20 Gold lighter; each boon lasts a second round; the ship cannot pass level 2.
- **The Exiled Minister (Renown 16):** starts under all three Burdens; each Burden carried makes orders pay 10 percent more; only a Temple or Tiding lifts one.
- **The Fallen Prince (Renown 18):** starts with four random Jade Curios; each passed Assessment before the last takes one chosen by the captain instead of offering a new one.
- **The Uncrowned Emperor (Renown 20):** starts with 30 extra Gold; two demands are offered each Assessment and one is chosen on the Sea Chart before the leg's first Set Sail; Edicts never bind, but both demands are 25 percent higher.

On a Fleet Voyage the Debtor's 50 Gold is added to their share of the Fleet Tribute, and the Emperor picks no demand, so theirs is not raised.

**Where:** origin cards on the Welcome screen of a Horizon harbor and in the Sail Alone dialog, with locked cards naming the required Renown and the starting funds previewing the true opening purse. The Ship panel lists your origin under In effect now.

### Sea Chart and port traits

Every Horizon round opens on the Sea Chart, with one column per round and port cards showing their goods, trait, Tiding marker, and next round's connections. Pick one port and Set Sail. The port holds that round's market and applies its trait for the round. The same port is not offered two rounds running unless the chart is too small. Each new leg adds ports.

Six traits move between charts: Market Day, Shipyard, Guild Hall, Customs House, Pirate Waters, and Temple. Three belong to fixed ports:

- **The Mirage (Dengzhou Port):** a Tiding always waits.
- **Divine Wind (Hakata Port):** no pirate raid can reach you.
- **Dry Island (Hormuz Port):** maintenance costs 5 Gold more and orders pay 10 percent more.

**The Temple** lets you pay to lift a Burden, buy a Jade Curio from two choices, or both; prices rise each leg.

### Tidings

Some ports carry a Tiding marker. Choosing one opens a short story with one choice. Each answer lists its stakes and, where the outcome is uncertain, an odds word (likely, possibly, rarely). Outcomes can gain or lose Gold or cargo, hire an artisan, grant a Jade Curio, or lay or lift a Burden. Set Sail stays closed until you answer; the resolved card stays for the round; reloading shows the same result. Every Tiding has at least one free answer usable even with negative Gold. Six of the 30 Tidings have an extra answer for a specific origin, marked with its name and refused to other captains.

### Imperial Assessments, Edicts, and Jade Curios

Each leg ends on its final round with an Assessment, checked after wages and maintenance. Every Assessment round also brings an Edict for that round only: doubled freight, doubled VAT, two fewer cargo lots, no escorts, 20 percent less on orders carrying Silk, Cotton Clothes, Brocade, or Sachet, or no boon. Demands are one of three kinds:

- **Tribute:** Gold.
- **Levy:** goods delivered through a mandatory order; the goods vary by voyage and the Levy sits at the leg's last chart stop.
- **Feat:** a deed within the round, such as filling three orders or holding a stated sum after bills.

Passing the final Assessment completes the voyage with 25 extra Reputation. Passing an earlier Assessment offers a choice of three Jade Curios (two under Seal VII). Failing on Fair Winds leaves you Under Watch, raising the next demand by a quarter; failing the final Assessment still completes the voyage without the 25 Reputation. Failing on Open Waters or Monsoon Season impounds the ship and ends the voyage. Modifiers to a demand apply to the whole demand; Gold rounds up, while goods and order counts always move by at least one.

Fair Winds has two legs of 4 rounds; Open Waters has three legs of 4; Monsoon Season has legs of 6, 6, and 4.

**Where:** next Assessment, demand, and Edict appear in the Hold panel from the leg's first round. The round log reports the Assessment after maintenance. Curio drafts appear after passed non final Assessments, and held curios sit in the Ship panel.

### Trade Lines

Seven lines give every boon and module a build identity: Loom, Kiln, Freight, Broker, Southern Seas, Crew, and Ledger. 21 of the 23 Jade Curios also belong to a line (the Jade Cicada and Imperial Writ belong to none). Equipped modules and held curios count for the whole voyage; the boon drafted this round counts only until the round ends; spent curios still count. Two pieces light the first bonus, three light the capstone (origins may lower these numbers). Drafts lean toward lines you are close to lighting. Classic voyages show no counts and apply no bonuses.

- **Loom:** Hemp and Silk cost 1 Gold less per unit; then Brocade and Sachet orders pay 15 percent more.
- **Kiln:** Porcelain Clay and Copper Ore cost 1 Gold less; then Celadon Ware and Bronze Mirror orders pay 15 percent more.
- **Freight:** 2 Gold off every order's shipping, never below its minimum and before module discounts; then shipping is capped at 10 Gold before Edicts.
- **Broker:** rumors cost 2 Gold less; then orders backed by a revealed tip pay 15 percent more.
- **Southern Seas:** raid odds fall by 10 percent; then Foreign Balm and Pearl String orders pay 15 percent more.
- **Crew:** wages drop by 10 percent; then every working artisan makes one extra item.
- **Ledger:** income tax drops by 2 points; then VAT is halved.

Percentage effects stack one after another on the running total, so a 20 percent gain followed by a 20 percent cut leaves 4 percent less.

**Where:** a line badge on every boon, module, and line curio card, reading 0/3 through 3/3 on a Horizon Voyage, turning the line's color at two pieces and glowing at three. The Ship panel lists all seven lines, how many are lit, and their exact bonuses.

### Jade Seals

A Jade Seal is a difficulty setting above the three tiers. Each tier has a ladder of eight seals. Seal I is open from the start; a completed voyage opens the next seal on that tier. Bankruptcy, default, or impounding does not advance the ladder. Seals stack, and each adds 10 percent to the voyage's Renown.

| Seal | Name              | Effect                                             |
| ---- | ----------------- | -------------------------------------------------- |
| I    | The Emperor's Due | Maintenance costs 3 more Gold each round           |
| II   | Higher Tribute    | Imperial demands rise by 15 percent                |
| III  | The Thin Ledger   | One fewer trade order each round                   |
| IV   | A Costly Whim     | A boon swap costs 20 Gold                          |
| V    | Restless Waters   | Raid odds rise by 5 points before other reductions |
| VI   | The Lean Purse    | Start with 20 Gold less                            |
| VII  | The Narrow Choice | Curio offers show two choices instead of three     |
| VIII | Twice Woken       | Pirates may strike twice in the final leg          |

**Where:** picker in Chart a Harbor (Horizon Voyage) and in the Sail Alone dialog, under the waters. Locked seals name the seal needed first. A Seal pill appears on the harbor card. Classic voyages and Daily Voyages carry no seal.

### The Almanac

The Almanac is an account wide book with a page for every Jade Curio, boon, module, port, Tiding, and Captain Origin (115 pages total), plus the last 50 voyages. Renown decides which pages are open. An open page starts blank with a hint; the first time the item is offered the page becomes Seen, and the first time it is chosen it becomes Used. A classic voyage still adds starting Gold per Renown level; a Horizon Voyage spends Renown on Almanac pages and origins instead. Voyage cards record date, waters, seal, mode, origin, route, final build, legs cleared, final Reputation and Gold, and outcome.

**Where:** Lobby, Captain's Legacy card, Open the Almanac. Tabs: Jade Curios, Boons, Modules, Ports, Tidings, Captain Origins, Voyages.

### The Daily Voyage and Shared Sea Chart

The Daily Voyage is one seeded solo Horizon Voyage per UTC day, identical for every captain in its tier, origin, and seed. Renown cannot change the day's content: drafts and Tidings draw only from pages open to all captains. It carries no seal and is one attempt: you can leave and resume, but never restart it. The Daily Board ranks captains you have sailed with by legs cleared, then Reputation, then Gold. A game wide public board is not built.

Shared Sea Chart is a Horizon harbor setting that drops the captain from the chart seed, so everyone charts the same ports; captains of equal Renown also meet the same Tidings. Markets, orders, drafts, and Assessments stay personal.

**Where:** Daily Voyage card in the Lobby, showing the date, waters, origin, first Assessment, and Edict, with Sail Today's Voyage, Resume today's voyage, Review the ending, and a Board button. Shared Sea Chart is a switch in Chart a Harbor under the seal picker. Restart is disabled on a daily, and Ctrl+R shows an explanation instead.

### Bilingual Harbor

The whole interface and every content table can be read in English or Simplified Chinese. The choice is personal, takes effect immediately without reload, and is remembered on the device. The vocabulary is consistent throughout: 声望 (Reputation), 名望 (Renown), 朝廷考核 (Imperial Assessment), 航段 (Leg), 敕令 (Edict), 见闻 (Tiding), 船只模块 (Module), and 玉制珍玩 (Jade Curio).

**Where:** a language button on the sign in screen (中文 or EN), and Language in Settings everywhere else, including mid voyage.

---

## Fleet Voyage

Fleet Voyage is a cooperative Horizon Voyage for two to four captains who sail as one fleet. Each captain keeps their own ship, purse, cargo, boons, modules, curios, and origin. The fleet shares a Fleet Treasury, one Imperial Assessment, the Red Sails threat, and Fleet Talents. It must be enabled on the server with `FLEET_ENABLED=1`, and chartered by the host of a Horizon harbor that has Shared Sea Chart on; it cannot be used with Sail Alone, Daily Voyage, or Quick Start. The full rules are in [FLEET_PLAN.md](FLEET_PLAN.md).

**Where:** a Fleet dock on the second line of the harbor header. The host presses "Charter as a Fleet", then "Set up the Fleet" to assign roles, which are unique per captain, and the host picks the Fleet Ensign (Ensign I is open first; Fleet Triumphs open the next). During the voyage the dock shows the Fleet Treasury, this leg's Fleet Tribute, your role, this round's Formation, and the Fleet button. The Fleet window has Orders (role order, Red Sails hunts, bounties), Trade (Grand Commissions, Monsoon final leg Imperial Audience), Council (Fleet Tiding ballot, Talents), and Log. Red dots mark pages with something waiting.

**To confirm:** open `/api/fleet` and confirm `{"enabled":true}`. Chart a Horizon harbor with Shared Sea Chart on and confirm the host sees "Charter as a Fleet". Copy the code to a second captain and confirm their dock says the host can charter. Charter, set roles and Ensign I, start, and confirm the Fleet Treasury updates for both when one deposits. Confirm a harbor without Shared Sea Chart says it needs it, and a fifth captain blocks starting until they leave.

---

## Harbor Office

The moderation console for the whole game, at `/admin`. One admin holds the seat; moderators can ban and lift bans; the admin can also appoint or remove moderators, delete accounts, export and import accounts, and clear the moderation log. All actions are logged with the actor's name. A ban signs the captain out everywhere, removes them from their harbor with a system line in chat, and blocks sign in until lifted; Renown and merits are untouched.

**Where:** `/admin`, and a Harbor Office button in the Lobby header for moderators and the admin. The first account to present `ADMIN_KEY` becomes the admin permanently.

**To confirm:** on a fresh server with `ADMIN_KEY` set, present the key and confirm the seat is claimed. Open `/admin` as a second account and confirm the closed door and that presenting the key is refused. Make the second account a moderator and confirm it can ban and lift bans but has no Delete or moderator buttons. Ban a captain currently in a harbor and confirm their screen returns to sign in with the reason, the harbor chat logs the ban, and the roster drops them. Lift the ban and confirm they return intact. As admin, export accounts, modify a file entry, and confirm import previews updates and new accounts before writing; confirm an invalid file is refused whole with every problem listed.

---

## Quick reference

| Feature                 | Where it shows                         | Rule to remember                                            |
| ----------------------- | -------------------------------------- | ----------------------------------------------------------- |
| Harbor Pulse            | Board prices only, no announcement     | Round 2 onward, capped at 12 percent                        |
| Word on the Docks       | Message card, harbor chat              | First to 5 orders wins 25 Gold, once per voyage             |
| Tidewatch Alerts        | Message card, chat, extra board lot    | Fires at 500 total Reputation, once per voyage              |
| Convoy Ventures         | Hold, Dues tab                         | One fill per voyage, max half per captain, 1.5 times payout |
| Backing                 | Settlement, Loans You Could Back       | One backer per loan; shared cap 96, 120, or 144             |
| Bequest Routing         | Bankruptcy Silent Partner              | Redirect per loan, repayments only                          |
| Harbor Watch            | Roster mute icon and tag               | Host only, chat only, clears on restart                     |
| Colorblind Safe Palette | Settings, Goods colors                 | Personal, stored on device                                  |
| Crew panel              | Right column, ready faces              | Live Gold, Reputation, and phase per captain                |
| Direct Barter Offers    | Barter, "With" dropdown                | Visible only to poster and target                           |
| Ledger Integrity        | Server log and GameState row           | Flags and disqualifies from rewards, never rejects          |
| Partial Sight           | Detail popup of an active captain      | Banded cargo, hidden artisans, modules, and log             |
| House Rally             | Ship panel, Endgame badge              | Strict majority in multiplayer Horizon, +10 percent Renown  |
| Ages of the Ledger      | Lobby card, Ship panel                 | 14 day UTC cycle: Lender, Trader, Broker                    |
| Captain's Rival         | Captain's Legacy card in popup         | Honest finished pairs in the same harbor only               |
| Quick Start Match       | Lobby first button                     | Fills public harbors below 4 or pairs two waiters           |
| Sail Alone              | Lobby button                           | Private Horizon voyage, no barter                           |
| Sea Chart               | First screen each Horizon round        | Pick one port, port trait applies that round                |
| Tiding                  | Chart card on marked ports             | One choice, odds shown, stays resolved for the round        |
| Imperial Assessment     | Hold panel, round log, curio draft     | End of each leg, after maintenance                          |
| Trade Line              | Badges, Ship panel                     | 2 pieces first bonus, 3 pieces capstone                     |
| Captain Origin          | Welcome screen, Sail Alone dialog      | Starting loadout plus lasting rule                          |
| Jade Seal               | Chart a Harbor, Sail Alone, Ship panel | Stacking hardship, +10 percent Renown per seal              |
| The Almanac             | Captain's Legacy card                  | 115 pages and last 50 voyages                               |
| Daily Voyage            | Lobby card, Daily Board                | Seeded for all, one attempt per UTC day                     |
| Shared Sea Chart        | Chart a Harbor switch, harbor pill     | Same ports for all, Tidings by Renown                       |
| Bilingual Harbor        | Sign in button, Settings Language      | Instant personal switch, stored on device                   |
| Fleet Voyage            | Harbor header Fleet dock               | 2 to 4 captains, needs Shared Sea Chart and server flag     |
| Harbor Office           | `/admin`, Lobby button                 | Admin seat claim, bans, moderators, accounts, log           |
