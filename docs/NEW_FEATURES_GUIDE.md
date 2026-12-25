# Feature Guide: what each system does and how to tell it is working

This document is written for a player sitting down to actually play the game, not for a developer reading code. It explains each harbor system in plain language, tells you exactly where to look on screen, and walks through a specific set of steps you (and a friend, since most of these need two or more captains in the same harbor) can follow to confirm each one is really working while you play.

Sixteen of the eighteen systems in the [Harbor Manifest](HARBOR_MANIFEST.md) exist in the game right now, plus two additions outside that list: direct barter offers and the Harbor Office. The [Horizon Plan](HORIZON_PLAN.md) adds ten more features beside the harbor systems, all built: Solo Voyages, Imperial Assessments and Jade Curios from Wave One; The Sea Chart, Trade Lines, Tidings and Captain Origins from Wave Two; and Jade Seals, The Almanac and the Daily Voyage from Wave Three. Fleet Voyage, the cooperative mode outside both plans, is also built behind the `FLEET_ENABLED` flag; its own section below says where to find it, and [FLEET_PLAN.md](FLEET_PLAN.md) holds its full rules. Two manifest entries are not coming: Trading Houses is superseded by Captain Origins, and Voyage Chronicle is closed because the Almanac now keeps its record. So you will not find either of those two if you go looking; that is expected and not a bug. The status list at the very bottom tells you exactly which is which, so check there first if you are ever unsure whether something should be visible yet.

## Before you start: where to actually look

Every feature below announces itself, or can be confirmed, through one or more of these four places in the game's own screen. It helps to know all four before you start testing, so you are not staring at the wrong corner of the screen waiting for something that already happened somewhere else.

1. **The message card.** When something happens to you or your captain, the game tells you in a small card that goes away on its own, one card at a time. It has a place of its own and never covers anything: beside the play area on a laptop or a tablet, just under it on a phone, and right above the chat while the chat is open. News, in the header, keeps every card, so one you missed is not lost.
2. **The Harbor chat and log panel.** The shared, scrolling feed every captain in the harbor can see, the same place your regular chat messages and the game's own automatic announcements appear. Anything written here is visible to the whole harbor, not just you.
3. **The Harbor Roster (Members panel).** The list of every captain currently in your harbor, each showing their live Gold and Reputation. This is how you check on the whole harbor's numbers, not just your own.
4. **The header, your own two panels and the Port Purchase board.** Your Gold and Reputation are in the header at the top of the screen. The Hold panel has your cargo, your dues and your ledger, behind the tabs Hold, Dues and Ledger. The Ship panel has the waters ahead, everything in effect on you, and your ship. The cards actually available to buy each round are on the board. This is where you check whether a change actually affected your own game, as opposed to just being announced.

Where the panels sit depends on the screen. A tall monitor shows them all at once. On a low laptop the ship, the crew and the chat take turns in the right hand column. On a tablet held sideways every panel but the play area shares one side column, behind the tabs Hold, Ship, Crew and Chat. On a phone, and on a tablet held upright, the play area is a tab of its own as well.

Most of the systems below are loud: they trigger a message card, a chat message, or both, the moment they happen. The Harbor Pulse is deliberately quiet and has no on screen announcement at all, which is explained in its own section, along with the most reliable way to still confirm it is doing something.

You will need at least two people playing in the same harbor to properly test almost all of these. They depend on things multiple captains do together (buying, trading, lending, building Reputation), so testing alone in a harbor by yourself will not reliably trigger them. The two harbor exceptions, the Colorblind Safe Palette and the Harbor Office, say so in their own sections. The Horizon Voyage features at the end of this guide are the one part you can test entirely alone.

---

## Feature 1: The Harbor Pulse

### What it actually does, in plain words

Normally, the price you see for Hemp, Silk, or Tea at a port is random, drawn fresh each round from a fixed price range that never changes no matter what anyone does. The Harbor Pulse changes that slightly: it makes the market pay attention to what your whole harbor actually bought the round before.

If everyone in the harbor bought a lot of one good last round, say, everyone piled into Silk, that good gets a little more expensive this round, because demand for it was clearly high. If a good barely got touched last round, say nobody bought any Tea at all, that good gets a little cheaper this round, because there was no demand for it. The size of this nudge is capped at about twelve percent up or down, so it is a lean in one direction, never a dramatic price swing.

Think of it like a real dock: if you watch what everyone else is loading onto their ships, you can guess where prices are heading before they actually move. That is the whole idea. Nobody announces it, nobody controls it directly, it is simply a consequence of what the harbor did together.

### Why there is nothing to see when it happens

Unlike the next two features, the Harbor Pulse has no message card, no chat message, and no on screen indicator of any kind. This is intentional: it is meant to be read the way a real trader reads a crowded dock, not handed to you as a headline. That also means it is the hardest of the three to visually confirm just by glancing at the screen, so the steps below are more deliberate than the other two.

It only ever affects Round 2 onward. Round 1 always starts from a completely neutral market, since there is no previous round's buying to react to yet.

### Step by step: how to confirm it is working

You will need two captains (call them Captain A and Captain B) in the same harbor, and you will need to coordinate a little before you start, since the whole point is testing what happens when the harbor leans hard into one good and ignores another.

1. Start a voyage with both captains in the harbor.
2. On Round 1's Port Purchase phase, have Captain A buy every Silk card available on the board, as many as they can afford, and skip every Hemp and Tea card entirely. At the same time, have Captain B buy every Hemp and every Tea card available, and skip every Silk card entirely.
3. Finish Round 1 normally: complete the Barter window (skip it if you like), go through Trade Transaction, Settlement, and Shipyard as usual, then let the voyage move into Round 2.
4. When Round 2's Port Purchase phase opens, look closely at the Silk prices on the board compared to what you remember seeing in Round 1. They should read a little higher than a typical Round 1 Silk price. Compare that against Hemp and Tea, which should read a little lower than what you saw in Round 1.
5. The shift is subtle by design (up to about a twelve percent lean, not a doubling or halving of price), so do not expect it to jump out at you on a single card. The most reliable way to actually notice it is to look at several Silk cards across the round and compare the general price level, not just one card in isolation.

If you want a stronger, more obvious signal, repeat the same test but have both captains buy as many cards of one single good as they possibly can (for example, both of you only ever touch Silk, and neither of you ever touches Hemp or Tea at all). That pushes the lean toward its maximum in both directions at once, which makes the Round 2 price difference easier to actually see.

### An honest caveat

Because there is no on screen label confirming this is active, and because base prices are still randomized within a range even with the pulse applied, you are reading a general trend rather than a single guaranteed number. If you genuinely need certainty rather than a visual impression, that is a fair thing to ask a developer to check directly against the numbers the game generated that round, rather than relying on eyeballing the board. A small on screen indicator for this feature (something as simple as a one line note in the Harbor chat saying "the market leans toward Silk this round") is a reasonable future improvement if this stays too hard to notice during ordinary play, worth raising with the team if it bothers you.

---

## Feature 2: Word on the Docks

### What it actually does, in plain words

This is a race between every captain in the harbor. Whoever is the first captain, across the whole harbor, to complete five trade orders total during this voyage (not five in one round, five total, however many rounds it takes to get there) wins twenty five Gold on the spot, and the entire harbor is told immediately who won.

It does not matter which round it happens in. It could happen in Round 1 if someone plays fast, or it might not happen until Round 4 if everyone is slow to complete orders. It also only happens once per voyage: the instant one captain wins it, the race is over for everyone else, forever, until the voyage restarts.

### What you will actually see on screen

There are three different things to watch for, and which ones you personally see depends on whether you won or not.

**If you are the captain who won:**

- A message card appears from your Captain's Ledger, with the line "📣 Word on the Docks: you were first to complete 5 trade orders this voyage! +25 Gold".
- Your own Gold total, in the header, jumps up by exactly 25 immediately, at the same moment the card appears.

**If someone else won instead:**

- You get a message card too, headed "📣 Word on the Docks", with a line telling you who won, for example "Captain Aaron was first to complete 5 trade orders this voyage."

**Everyone in the harbor, winner and everyone else alike, will also see this:**

- A message appears in the shared Harbor chat and log panel, visible to the whole harbor, reading something like "📣 Word on the Docks: Captain Aaron was first to complete 5 trade orders this voyage, and pockets 25 Gold for it!"

So if you are testing this with a friend, the winner sees the ledger card plus the Gold jump, the loser sees a card naming the winner with no Gold change, and both of you should see the same chat message land in the shared log at the same moment.

### Step by step: how to confirm it is working

1. Start a voyage with at least two captains in the harbor.
2. Keep track of your own running total of completed trade orders. Every time you successfully complete an order during Phase 2 (Trade Transaction), that counts toward your voyage total, whether it happens in Round 1, Round 2, or later.
3. Race to be the first captain in the harbor to hit five completed orders total. It is fine if this takes a few rounds; the race has no deadline, it simply ends the moment anyone reaches five.
4. The instant one captain's fifth order is confirmed, watch for the message card on both screens and the chat message in the shared log. Confirm the winner's Gold went up by exactly 25, and confirm the loser's Gold did not change at all from this event.
5. To specifically test that only one person can ever win, try to arrange for two captains to complete their fifth order in the very same round, as close together in time as you can manage. Only one of you should get the winner's card and the Gold; the other should get the card naming the winner instead, never both.
6. To confirm it only fires once per voyage, keep playing after the race is decided and complete more orders as either captain. No further "Word on the Docks" card or chat message should appear again until the host restarts the voyage.

---

## Feature 3: Tidewatch Alerts

### What it actually does, in plain words

This one is not a race, it is a shared reward for the whole harbor doing well together. The moment everyone currently in the harbor's Reputation, all added up together, reaches 500 or more, the game treats that as "a bustling crew has arrived," and from that point on, every single captain's Port Purchase board permanently shows one extra cargo lot to buy from, every round, for the rest of that voyage.

This is deliberately not tied to which difficulty setting the host picked. It never changes how many rounds the voyage lasts, and it never changes which goods are available; it only ever adds exactly one extra card to the board, once triggered, and that extra card stays for good.

### What you will actually see on screen

Unlike Word on the Docks, this is not a race with one winner, it is a shared moment every captain in the harbor experiences at the same time.

- Every captain currently in the harbor gets a message card at the same moment, reading "🌊 Tidewatch Alert: the harbor takes notice of a bustling crew! One more cargo lot joins the Port Purchase board, every round, for the rest of this voyage."
- A matching message appears in the shared Harbor chat and log panel, visible to everyone, reading "🌊 Tidewatch Alert: the harbor takes notice of a bustling crew! One more cargo lot joins every captain's Port Purchase board, for the rest of this voyage."
- Starting with the very next Port Purchase phase after this fires, count the cards on your board. If your board normally shows six cards, for example, it should now show seven, and it should keep showing seven (or whatever your normal count plus one) every round from then on.

### Step by step: how to confirm it is working

1. Start a voyage with at least two captains in the harbor.
2. Open the Harbor Roster (Members panel, behind the Crew tab on anything smaller than a tall monitor) so you can see everyone's live Reputation, not just your own. Add the numbers together in your head as you play, or just watch for the message card, since the game is doing that addition for you automatically every time anyone's status updates.
3. Play normally, focusing on completing profitable trade orders, since Reputation grows from trading, not from simply holding Gold. Keep playing rounds until the combined total across the whole harbor reaches 500 or more.
4. The moment that happens, every captain currently in the harbor should see the card and the chat message at essentially the same time, not just one person.
5. On the very next Port Purchase phase that opens after the alert, count your cards. Compare that count to what you saw in earlier rounds; it should be exactly one higher, and it should stay one higher every round after that for the rest of the voyage.
6. One timing detail worth knowing: if the alert fires in the middle of a round, say, during Trade Transaction or Settlement rather than right at the start of Port Purchase, the board you are already looking at that round will not gain a card retroactively. The extra card only ever shows up starting from the next fresh Port Purchase phase, not the one already in progress when the threshold was crossed.
7. To confirm it only fires once per voyage and never reverses, keep playing afterward. You should not see a second Tidewatch card, and the extra card should not disappear even if Reputation numbers shift around afterward.

---

## Feature 4: Convoy Ventures

### What it actually does, in plain words

This is the one feature that spans many rounds at once, and the one that puts real Gold at risk, not just Gold you might win. Any captain can post a Convoy Venture: a Gold target too large to comfortably fund alone, and a deadline round by which it needs to be reached. From the moment it is posted, any captain in the harbor, including the one who posted it, can chip in Gold toward that target, at any point before the deadline.

If the pooled total reaches the target in time, the venture fills: every single contributor gets back fifty percent more Gold than they put in, in exact proportion to their own share. If the deadline round passes and the venture still has not reached its target, it fails instead: every contributor only gets back half of what they originally put in. The rest is simply lost. That is what makes contributing a real wager on the rest of the harbor coming through, not a free favor with no downside.

Here is the part that matters most: your whole harbor only ever gets to fill one Convoy Venture per voyage, no matter how many captains are in it or how many ventures anyone posts. The instant any single venture fills, that is the harbor's one chance spent for the rest of the voyage. Every other venture still open at that moment is immediately canceled, with every one of its contributors refunded their full stake, not the smaller partial refund a genuine missed deadline gives. Posting a brand new venture after that point is refused outright, and stays refused until the voyage restarts. This is deliberate: without it, two captains could otherwise fund the same small venture between themselves over and over, each time walking away with fifty percent more Gold than they put in, for free, as many times as they cared to repeat it.

One more limit worth knowing: a venture's deadline can never land on your voyage's actual final round, and it can never be posted at all once the voyage is too close to its own end for any valid deadline to remain. Both exist for the same reason, Gold paid out with no round left afterward to spend it on anything that could raise your final Reputation would not really be much of a reward at all, so the game always guarantees at least one full round remains after the latest possible deadline.

And one more limit beyond that: no single captain can ever fund more than half of any venture's target on their own, no matter how much Gold they personally have. This means a venture can never be filled by one captain alone, not even the one who posted it. It genuinely takes at least one other captain choosing to back it before it can ever complete, which is what makes it a real, cooperative wager on the harbor rather than something one captain could quietly claim for themselves and lock everyone else out of.

### Where to find it and how to use it

Open your Hold panel (behind the Hold tab on a tablet or a phone) and switch to its Dues tab, the same tab that already shows your outstanding loans. Convoy Ventures live directly underneath the loans section.

To post a venture, fill in a Gold target and how many rounds ahead the deadline should be, then press Post. To back an existing venture, type in how much Gold you want to contribute and press Back it. If the venture is already very close to its target, you might ask to contribute more than it actually still needs; the game will only ever take the amount still required to exactly reach the target, and tells you so immediately, it will never take more from you than the venture can actually use.

### What you will actually see on screen

- Every open venture in your harbor shows a small progress bar: current pooled Gold out of the target, along with the round it needs to be filled by.
- If you have personally contributed to a venture, you will see your own contribution total called out underneath its progress bar.
- The moment a venture fills, every contributor gets a message card reading "⚓ Convoy Venture filled!" with their own personal share of the payout, and the shared Harbor chat and log panel announces it for the whole harbor to see, including a note that the harbor's one chance for this voyage has now been used.
- The moment that same fill happens, anyone who had contributed to a different, still open venture instead gets a card reading "⚓ Convoy Venture canceled" along with their own full refund, since they did nothing wrong, they simply lost a race they had no way to see coming.
- If a venture instead genuinely misses its own deadline, without any venture in the harbor ever filling, every one of its contributors gets a card reading "⚓ Convoy Venture missed its deadline" along with their own partial refund, and the shared chat announces that outcome too.
- Once the harbor's one chance has been used, the Dues tab replaces the post form with a short explanation that this voyage's one venture is already spent, rather than silently doing nothing if you try to post again.
- A captain who never contributed to a particular venture will not get a card about it either way, though they will still see the shared chat announcement, since that is visible to the whole harbor regardless of who was involved.
- Once you have personally backed a venture as much as any single captain is allowed to, that venture's contribution field and button disappear from your own view, replaced by a short note explaining that it needs another captain to fund the rest. Other captains who have not yet hit their own limit can still contribute normally.

### Step by step: how to confirm it is working

You will need at least two captains for this, and ideally enough patience to actually watch a venture through to one of its outcomes, since unlike the first three features this one can take several rounds to resolve.

1. Have one captain open the Dues tab and post a venture with a modest Gold target and a short deadline, just a round or two ahead, so you do not have to wait long to see the result.
2. Have a second captain (or the same captain again) contribute Gold toward it. Confirm the progress bar and the pooled total update for everyone in the harbor, not just the person who contributed.
3. To test the successful path, keep contributing, from either captain, until the pooled total reaches the target exactly. Confirm every contributor gets the message card, with an amount that reads as fifty percent more than what they personally put in, and confirm the shared chat announces the venture as filled.
4. To test the overshoot behavior specifically, try contributing more Gold than the venture still needs when it is already close to its target. Confirm the game only actually takes the amount still required, and does not deduct the rest of what you offered.
5. To confirm the one venture per voyage limit specifically, try posting a second venture right after the first one fills. Confirm the Dues tab now shows the explanatory message instead of the post form, and confirm that if you try anyway, the game refuses it.
6. To test the cancellation path, post two ventures before either fills, contribute a little to both, then fully fund only one of them. Confirm the venture you fully funded pays out normally, and confirm every contributor to the other, still unfilled venture gets a card with their full stake back, not the smaller partial refund.
7. To test the genuine failure path on its own, with only one venture open in the harbor for the whole test, contribute less than its full target and then simply keep playing rounds without ever reaching the target or posting a second venture. Once the harbor's round moves past that venture's deadline round, confirm every contributor gets the partial refund card, reading an amount that is exactly half of what they originally put in.
8. If your voyage ends, or the host restarts it, while a venture is still open and short of its target, that venture is treated exactly the same as a missed deadline: every contributor gets their partial refund rather than the venture staying open forever with nobody left to finish funding it. Confirm that after a restart, the Dues tab lets you post a venture again, since a fresh voyage gets its own fresh chance.
9. To confirm the final round limit, wait until your voyage is on its last couple of rounds, then try to post a venture. The "Rounds to fill" field should never let you pick a deadline that lands on the voyage's actual final round, and once you are close enough to the end, the Dues tab should replace the whole post form with a short explanation that it is too late in the voyage to post one at all.
10. To confirm no single captain can fill a venture alone, post one and immediately try to back it yourself with the entire target amount in one contribution. Confirm you are only credited with roughly half of what you offered, confirm the progress bar stops there rather than reaching the top, and confirm your own contribute field disappears in favor of a note saying it needs another captain. Then have a second captain fund the rest, and confirm it fills normally from there.

---

## Feature 5: Backing

### What it actually does, in plain words

Financial Aid already let one captain lend Gold to another who was short on wages or maintenance. Backing adds a third role to that same loan: any other captain in the harbor, not the lender and not the borrower, can now pledge some of their own Gold as a safety net for the lender, on any loan currently outstanding anywhere in the harbor.

The pledge comes out of your own Gold the instant it is accepted, exactly the same moment a barter offer or an aid loan already leaves your hands. From there it just sits in reserve. If the loan is eventually repaid in full, whether the borrower pays it back themselves or it gets settled automatically at the end of the voyage, your whole pledge comes back to you untouched, plus a small Reputation bonus for having genuinely put Gold at risk that paid off. That bonus is smaller than what the lender themselves earns for the same loan, since backing is a supporting role, not the one doing the actual lending.

If instead the borrower comes up short, your pledge is what covers the gap, up to whatever you pledged and not one Gold more. The lender still eats any shortfall bigger than your pledge; backing narrows the lender's risk, it does not erase it. Whatever part of your pledge was not actually needed comes back to you regardless, you are never left worse off than the amount that genuinely had to cover the shortfall.

Only one captain can back any given loan, and you cannot back a loan you are already the lender or the borrower on, since you already have your own stake in how that one turns out.

One ceiling covers both sides of helping. Across a whole voyage, everything you earn from lending Gold and from backing someone else's loan is capped together, and the cap depends on how long the voyage is: 96 Reputation on Fair Winds, 120 on Open Waters, 144 on Monsoon Season. A longer voyage offers more chances to help and holds far more Gold by its midpoint, so one fixed number for all three would have been mean to the long tier and generous to the short one. Each of those is worth five times its own number in Gold lent, so even the shortest tier covers three sizeable bailouts without cutting you off. The ceiling exists because without it two captains could agree in chat to pass one large loan back and forth, banking a fifth of it as Reputation each time.

### Where to find it and how to use it

Every outstanding loan in your harbor, not just the ones you are personally involved in, is now visible on the Settlement screen, in a new "Loans You Could Back" section right underneath "Captains Asking for Help." Type in how much Gold you want to pledge and press the Back button.

### What you will actually see on screen

- Every loan neither lent nor borrowed by you, and not already backed by someone else, appears in the "Loans You Could Back" list, naming the lender, the borrower, and the loan's full amount.
- Once you back a loan, it drops out of everyone else's "Loans You Could Back" list, since only one backer is ever allowed per loan.
- If a loan you backed is repaid in full and never needed your pledge, your own Gold and Reputation totals both go up the moment it settles, no separate action required on your part.
- If a loan you backed genuinely came up short, your own Gold total still goes up by whatever part of your pledge was not called on, even though no Reputation bonus is earned that time.
- The lender on a loan you backed sees their own Gold total rise by the amount you covered, on top of, not instead of, whatever the borrower managed to pay back directly.

### Step by step: how to confirm it is working

You will need at least three captains for this: one to borrow, one to lend, and one to back the loan.

1. Have one captain request Financial Aid on the Settlement screen, and a second captain lend it to them. Confirm the loan now appears in a third captain's "Loans You Could Back" list, not just visible to the two directly involved.
2. Have the third captain pledge some Gold to back it. Confirm that Gold leaves their own total immediately, and confirm the loan disappears from everyone else's "Loans You Could Back" list from that point on.
3. To test the loan being repaid in full, have the borrower repay it before the voyage ends. Confirm the backer's own Gold rises by their full pledge, and confirm their Reputation also rises by a smaller amount than what the lender earned for the same loan.
4. To test a genuine shortfall, leave a backed loan unpaid until the voyage's final round, so it gets settled automatically with the borrower short on Gold. Confirm the backer's pledge only covers up to what they actually pledged, confirm the lender still receives the borrower's own partial payment plus the backer's coverage on top of it, and confirm no Reputation bonus is granted to the backer this time.
5. To confirm the one backer per loan rule, try to have a fourth captain back a loan someone else already backed. Confirm the game refuses it.
6. To confirm you cannot back your own loan, try backing a loan you personally lent, or one you personally borrowed. Confirm both are refused.

---

## Feature 6: Bequest Routing

### What it actually does, in plain words

Backing already made the Settlement screen show every outstanding loan in the harbor, not just the two captains directly involved. Bequest Routing builds on that same visibility from the other end: the moment your own voyage ends in bankruptcy, any loan you had lent out that is still unpaid can be redirected, right there on the Bankruptcy screen, to a different, still active captain in the harbor, so a repayment that comes in after your voyage is already over lands somewhere it can still be spent instead of sitting on an account with no voyage left to use it in.

This only ever changes who receives the Gold when the loan is eventually repaid. It never changes who is owed the debt, how much they owe, or when it is due; the borrower still repays the same amount, at the same time, exactly as they always would have.

### Where to find it and how to use it

The moment your own voyage ends in bankruptcy, look at the Silent Partner section on your own Bankruptcy screen, the same section that already lists every loan still owed to you. Underneath each one, if there is at least one other captain currently in the harbor to redirect it to, you will see a small "Send repayment to" dropdown, defaulting to "myself." Choose another captain's name to redirect that specific loan; choose "myself" again at any time to undo it.

### What you will actually see on screen

- The dropdown is per loan, not harbor wide: you can redirect one outstanding loan to one captain and leave another loan pointed at yourself, if you have more than one still open.
- Redirecting is silent and immediate, no message card, since it is purely a choice you are making about your own account, not something that has happened yet.
- When the loan is actually repaid, the captain you redirected it to sees their own Gold rise by the repaid amount, with the same kind of quiet log entry an ordinary loan repayment already produces for a lender.
- Your own Bankruptcy screen, meanwhile, simply stops listing that loan once it closes: you do not receive the Gold, since you chose to send it elsewhere, but you also are not left staring at a debt that looks unpaid forever after it has actually been settled.

### Step by step: how to confirm it is working

You will need three captains for this: one to eventually go bankrupt after lending Gold out, one to borrow it, and a third to receive the redirected repayment.

1. Have the first captain lend Gold to the second through Financial Aid on the Settlement screen, same as any ordinary loan.
2. Play the first captain (the lender) down to bankruptcy, deliberately if you need to, by letting their Gold run out before wages and maintenance are covered.
3. On the bankrupt captain's own Bankruptcy screen, find the loan in the Silent Partner section and use its "Send repayment to" dropdown to choose the third captain instead of leaving it on "myself."
4. Have the borrower repay the loan, either voluntarily on the Settlement screen or by letting it ride to the forced settlement at the end of the voyage's final round.
5. Confirm the third captain's own Gold rises by the repaid amount, not the bankrupt captain's. Confirm the bankrupt captain's own loan entry disappears from their Silent Partner list once it settles, exactly as it would if they had been repaid directly themselves.
6. To confirm a redirect can be changed before it matters, repeat the test but switch the dropdown back to "myself" before the loan is repaid. Confirm the Gold lands back on the original bankrupt captain's own account in that case, not the third captain's.

---

## Feature 7: Harbor Watch

### What it actually does, in plain words

Before this, the only tool a host had for dealing with one disruptive captain in harbor chat was restarting the entire voyage, resetting everyone's progress, not just the one person causing trouble. Harbor Watch gives the host a much smaller, much more targeted tool instead: silencing one specific captain's harbor chat for the rest of the current voyage, without touching their Gold, cargo, ship, or progress in any way. A muted captain keeps playing normally; they simply cannot post to harbor chat until the voyage ends or the host lifts the mute.

Direct messages are completely unaffected. A mute only ever applies to the shared harbor channel everyone in the harbor reads.

### Where to find it and how to use it

Only the host sees this control. On the Harbor Roster, every captain's row other than your own ends in a small crossed out speaker button. With a mouse it appears as you point at the row; on a touch screen it is always there. Press it to mute that captain; the button turns into a plain speaker, and clicking that unmutes them.

### What you will actually see on screen

- A muted captain's row on the Harbor Roster, visible to every captain in the harbor, not just the host, shows a small red "muted" tag next to their name.
- If you are the muted captain yourself, your own harbor chat's message box is replaced with a short note explaining that the host has muted you for the rest of this voyage, in place of the usual text field and send button. Direct messages still work normally.
- If you try to send a harbor chat message from a stale tab or an old page state while muted, nothing appears in the chat log for anyone; the attempt is silently rejected.
- Unmuting immediately restores the normal message box for that captain, no reload required.

### Step by step: how to confirm it is working

You will need at least two captains, one of whom is the host, and it helps to have a third to confirm what an uninvolved captain sees.

1. As the host, click the crossed out speaker at the end of another captain's row on the Harbor Roster to mute them.
2. Confirm every captain in the harbor, not just the host, sees the "muted" tag appear on that captain's roster row.
3. On the muted captain's own screen, confirm their harbor chat input is replaced with the explanatory note, and confirm they cannot send a harbor chat message.
4. Confirm the muted captain can still send and receive direct messages normally, and confirm they can still read the harbor chat that others post, they simply cannot post to it themselves.
5. As the host, click the plain speaker that replaced it to unmute them. Confirm their message box returns to normal immediately, and confirm the "muted" tag disappears from their roster row for everyone.
6. To confirm this is host only, try to find a mute control on another captain's own view of the roster. There should not be one, on any row, including their own.
7. To confirm a mute does not survive a restart, mute a captain, then have the host restart the voyage. Confirm the newly started voyage shows nobody as muted.

---

## Feature 8: Colorblind Safe Palette

### What it actually does, in plain words

Every good in the game, Hemp, Silk, Tea, and everything crafted from them, is normally shown in a fixed color wherever its name appears: your cargo hold, the trade board, barter offers, and so on. Two of those colors, Silk's crimson red and Tea's forest green, sit close enough together on the color wheel that a red green colorblind captain, the most common form of color vision deficiency by a wide margin, can have real trouble telling them apart at a glance. This feature adds a second, complete color mapping for the same set of goods, built specifically so every good stays distinguishable under the common forms of colorblindness, and lets any player switch to it whenever they like.

This only ever changes how your own client draws colors already being shown to you. It never changes game rules, balance, or what any other captain sees; two captains in the same harbor can even have it toggled differently from each other with no effect on the game itself.

### Where to find it and how to use it

Open Settings, in the header of the Lobby, the voyage and the Harbor Office on every screen size. Under Goods colors, choose Colorblind safe, or Natural to go back. A row of sample goods right below shows the difference as you choose.

### What you will actually see on screen

- Every place a good's name is shown in color, your cargo hold, the Port Purchase board, Barter, Artisan Management, Trade Transaction, and any captain's detail popup, switches to the new palette the instant you choose it, with no page reload.
- Your choice is remembered on your own device: it stays on the next time you open the game, and it applies in every harbor you join, not just the one you were in when you turned it on.
- Nobody else in the harbor sees any difference on their own screen when you change yours; it is entirely personal to your own client.

### Step by step: how to confirm it is working

A single captain can fully confirm this alone; no second player is required.

1. Open your cargo hold (the Hold panel) and note the colors shown for Silk and Tea specifically, the pair this feature exists to fix.
2. Open Settings and choose Colorblind safe under Goods colors. Confirm the sample goods below it change.
3. Look at Silk and Tea again in the same place. Confirm both colors changed, and confirm the two are now clearly different from each other, not just subtly shifted.
4. Check a few other places the same goods are shown in color, the Port Purchase board and a Barter offer are good spots, and confirm the new palette is applied consistently everywhere, not just in the one place you first checked.
5. Choose Natural to go back. Confirm every place you checked returns to the original colors.
6. Reload the page (or leave the harbor and come back) with the colorblind safe palette left on. Confirm it is still on after reloading, since the choice is meant to persist.

---

## Feature 9: The crew at a glance

### What it actually does, in plain words

The Crew panel shows every captain's live round, phase, Gold, and Reputation. It took over from the Fleet Ticker, a slim strip in the header that repeated the same figures. While you wait for others, a row of faces beside the button that moves the voyage on shows who is ready, whichever panel is open.

### Where to find it and how to use it

On a laptop the Crew panel is in the right hand column, behind its own tab when the screen is low. On a tablet or a phone it is the Crew tab. Press any captain in it for their full detail. The faces appear beside the forward button of every phase the harbor finishes together.

### What you will actually see on screen

- One row per captain in the harbor, with their avatar, their name, their round and phase, and their Gold and Reputation.
- A captain who has gone bankrupt is marked "Bankrupt" in their row.
- Beside the forward button, one face per captain, marked once that captain is ready, and a count such as 1/2 ready. A phone held sideways has room for the count alone.
- A solo voyage has neither, since nobody else can ever come aboard.

### Step by step: how to confirm it is working

You will need at least two captains in the harbor.

1. Set sail with two captains. Confirm the Crew panel on each screen has a row for both.
2. Have one captain buy something. Confirm their Gold updates in the other captain's Crew panel, without anyone needing to refresh or click anything.
3. Have one captain finish a phase. Confirm their face is marked ready on both screens while the other captain's is not.
4. Narrow your browser window (or check on an actual phone) and confirm the count stays beside the forward button.
5. Let one captain go bankrupt. Confirm their row says so.

---

## Also new: Direct Barter Offers

This one is not part of the numbered eighteen, it is a small addition to the Barter system the game already had. It is worth knowing about anyway, since it fixes a real, easy to run into problem: the original Barter board is open to the whole harbor, so if you and a friend agree in chat to make a specific trade, there was nothing stopping a third captain from seeing that same offer on the board and accepting it themselves, a moment before your friend got to it.

### What it actually does, in plain words

When you post a barter offer, you can now choose who it is for. Leave it as "Anyone in the harbor" and it behaves exactly as it always has, visible to, and acceptable by, everyone in the harbor. Choose a specific captain's name instead, and the offer becomes theirs alone: nobody else in the harbor will ever see it exists, and nobody else can accept it, not even by clicking quickly.

### Where to find it and how to use it

It lives right in the existing "Post Offer" panel during the Barter window, underneath the usual item and amount fields. A new "With" dropdown defaults to "Anyone in the harbor"; change it to a specific captain's name before posting to make that offer theirs alone.

### What you will actually see on screen

- A direct offer you posted, or one aimed at you, shows a small lock badge reading "Just for [name]" right on the offer itself, so it is easy to tell apart from the ordinary open ones.
- If an offer was not posted for you and was not posted by you, you will simply never see it on your own board at all, it does not appear as grayed out or unavailable, it is not there.

### Step by step: how to confirm it is working

You will need three captains for the most convincing version of this test, though two is enough to confirm the basic behavior.

1. With three captains in the harbor, have one post an offer and choose a second captain's name under "With" instead of leaving it on "Anyone."
2. Confirm the named captain sees the offer on their own board, with the lock badge. Confirm the third, uninvolved captain sees nothing new on their board at all.
3. Have the named captain accept it. Confirm the trade completes normally for both sides, exactly like an ordinary open offer would.
4. Confirm an ordinary offer posted with "Anyone in the harbor" still shows up for every captain in the harbor, unaffected by any of the above.

---

## Also new: the Harbor Office

This one is not a harbor system either. It is the moderation console for the whole game, and it matters to ordinary players for exactly one reason: it is where a ban comes from, so it is worth knowing what one looks like from the receiving end.

### What it actually does, in plain words

There is one admin for the whole game and any number of moderators the admin appoints. A moderator can ban a captain and lift the ban again; the admin can also appoint and dismiss moderators and delete accounts outright, one at a time or several at once. The admin can also export every account to a file and import such a file back, which is how accounts move to a new server. Every action is written to a log with the name of whoever did it.

A ban is immediate. The banned captain is signed out everywhere at once, dropped from whatever harbor they were sailing in, and cannot sign in again until the ban is lifted. Their Renown and merits are untouched; a lifted ban gives back exactly the account they had.

### Where to find it and how to use it

If you are a moderator or the admin, a "Harbor Office" button appears in the Lobby header next to your Renown (just its shield on a smaller screen), and the office itself is at `/admin`. Every other captain who opens `/admin` sees either the form for presenting the admin key, while nobody holds the seat yet, or a closed door once someone does. Presenting the key is a one time thing: the first account to do it is the admin for good, and the key never moves the seat afterwards, so do it from the account you mean to keep.

### What you will actually see on screen

- **If you are banned while playing:** your screen returns to the sign in page within a second, with a note at the top explaining that you were banned and the reason given. Trying to sign in again shows the same reason. Everyone still in your harbor sees a system line in chat saying you were banned and why, and your seat is freed the same way as if you had left.
- **If you are a moderator:** the office lists every account with a search box, a checkbox per captain, and Ban or Lift ban buttons on each row. Selecting several captains brings up a bar to ban or unban them together with one reason; the confirmation dialog says exactly who will be reached and who will be skipped and why (already banned, the admin, another moderator, yourself).
- **If you are the admin:** the same, plus Make moderator, Remove moderator and Delete on each row, Delete in the selection bar, and a Clear log button on the moderation log. Clearing the log leaves one entry behind recording that you cleared it and how many entries went. Export and Import buttons sit above the roster: Export saves every account's captain name, display name, password hash and Renown level to a file, and Import shows exactly which captains a file would create, update or skip before you confirm it. A file with any invalid entry is refused whole, with every problem listed.

### Step by step: how to confirm it is working

A single captain can confirm the claim flow alone on a fresh server; the rest needs at least two accounts.

1. On a server with `ADMIN_KEY` set and no admin yet, sign in, open `/admin`, and present the key. Confirm the office opens, the Lobby header now shows the Harbor Office button, and the log's first entry says you took the seat.
2. Sign in as a second account in another browser and open `/admin`. Confirm it shows the closed door, and confirm that presenting the key from this account is refused.
3. As the admin, make the second account a moderator, then reload their `/admin`. Confirm the office opens for them without the Delete or Make moderator buttons.
4. As the moderator, ban a third account while that account is sitting in a harbor. Confirm the banned captain lands on the sign in page with the reason, confirm the harbor's chat shows the system line, and confirm the roster no longer lists them.
5. Lift the ban and confirm the third account can sign in again with everything intact.
6. As the moderator, try the Delete button on any row. Confirm there is none. As the admin, delete the third account and confirm it can no longer sign in.
7. As the admin, clear the log. Confirm one entry remains, naming you and the number of entries removed.
8. As the admin, press Export and open the file. Confirm it lists every account with its captain name, display name, password hash and Renown level, and that the log records the export.
9. In that file, raise one captain's Renown level, then copy that captain's entry and give the copy a new captain name. Import the file and confirm the preview shows one updated captain and one new captain. Confirm the import, then sign in as the new captain with the copied captain's password.
10. Break one entry in the file (a captain name of two letters will do) and import it. Confirm it is refused with that entry named, and that nothing changed.

---

## Feature 10: Ledger Integrity Pass

### What it actually does, in plain words

Every captain's browser works out its own Gold and Reputation and then posts the result to the server to be saved. Until now the server checked only that the message had the right shape, never that the numbers inside it could have come from a real voyage, so a doctored save was written exactly as sent.

This adds one check at that save endpoint. When a save arrives claiming more Gold or Reputation than the game could possibly have produced by the round the harbor has actually reached, the save is still written, but the row is marked suspect or impossible, depending on the band, and a line is logged on the server.

It deliberately never rejects a save or interrupts a voyage. A captain halfway through a game must never lose it to a mistaken guard, so the ceiling is set from the theoretical maximum rather than from what real play looks like: it allows several times the top merchant rating in a single round. It catches a figure claiming millions. It will not catch one quietly padded by fifty, and it is not meant to.

There are two bands. **Suspect** is a tenth of the way to the ceiling: still far past a genuine high scoring round, so it proves nothing on its own. It is recorded and nothing else happens, and it exists so there is real data to tighten the upper band with later. **Impossible** is over the ceiling itself, or a figure that is broken outright such as a NaN. Only that band has a consequence.

A captain in the red is never flagged. Gold and Reputation can both go negative in ordinary play: the Tax Evasion Ledger's audit takes its 20 Gold whether or not you have it, income tax is still due on a round's profit after pirates have taken the Gold, and a trade order whose transport outruns its reward costs you Reputation. A purse in the red can still take anything that costs nothing, such as a Tiding's free answer, the Pilgrim's free Temple rite or a free swap. That is bad luck or bad judgement, not tampering, and there is nothing to gain by forging a negative anyway.

That consequence lands at the end of the voyage rather than during it. A captain who finishes on an impossible figure still finishes, still appears in the final standings, and keeps whatever happened inside that voyage. What they do not get is anything that outlives it: no Renown XP, no merits, and no Sea Master crown. They are also taken out of the running for the crown entirely rather than crowned and then stripped, so an invented score can never deny the crown to the captain who actually earned it.

This matters more than the save check on its own, because the save endpoint is not how a voyage's numbers become permanent. The conclusion reads the live status every client reports a few times a minute. A client that kept its saves ordinary and only inflated that status would otherwise have banked Renown with nothing in its way.

The reverse also had to be closed. A captain could forge a save early in a voyage, spend the Gold down, and finish reporting perfectly ordinary figures, which a check that only looks at the final total would wave through. So the conclusion consults two things and either one is enough to disqualify: what you finish holding, and whether any save you sent during the voyage was already marked impossible. The mark is never cleared, so the game remembers what was claimed even after the evidence has been spent.

This matters for Ages of the Ledger and Captain's Rival too, because both read account level standings. A forged score used to spoil one voyage. Both of those systems now ignore forged captains entirely: Age of the Lender's banked bonus pays a forged captain nothing, and no rivalry meeting is recorded against an honest captain by a forged finisher.

### What you will actually see on screen

Nothing, in ordinary play. This is the one feature here with no interface at all. A normal voyage never approaches the ceiling, the response to a save is unchanged whether or not it tripped, and a captain who does trip it is told nothing, deliberately, so that a tampering client learns nothing about the guard.

The only visible trace is server side: a `[integrity]` warning in the process log, and `integritySeverity` ("suspect" or "impossible") together with `integrityNote` set on that captain's row in the `GameState` table.

### Step by step: how to confirm it is working

You need a way to send a request directly, since the game itself will never produce a tripping save.

1. Register a captain, create a harbor, and have a second captain join so the voyage can start. Play a round or two normally, then confirm nothing has been flagged: `integritySeverity` on your `GameState` row is still empty, and the server log is quiet.
2. With the same session cookie, `PUT /api/game/state` with that harbor's id and a data object containing `money` set to 9999999. Confirm the response is the ordinary success, identical in shape to a normal save.
3. Confirm the server log now carries one `[integrity]` line naming the field, the claimed value and the ceiling it exceeded.
4. Confirm `integritySeverity` on that row now reads "impossible" and `integrityNote` records what tripped.
5. Save normally again, and confirm the mark stays. It is never cleared automatically, since the point is that the account claimed it at least once.
6. To confirm the guard cannot fire on real play, finish a voyage at the top merchant rating and confirm the column is still empty.
7. To confirm the consequence, have one captain report an impossible Reputation and finish the voyage. Confirm they still appear in the standings, confirm their Renown XP for that voyage is zero, confirm no new merits were granted, and confirm the crown went to the highest scoring honest captain rather than to nobody.
8. To confirm the memory, do the same thing in reverse. Send one impossible save early in a voyage, then play on and finish with entirely ordinary Gold and Reputation. The figures you finish on would pass on their own, so this is the case the stored mark exists for: confirm the voyage still banks no Renown and no merits, and that the server log names an earlier save as the reason rather than the final total.

---

## Horizon Voyage features: sailing alone, Captain Origins, the Sea Chart, Assessments, Jade Curios, Trade Lines, Tidings, Jade Seals, the Almanac, and the Daily Voyage

The [Horizon Plan](HORIZON_PLAN.md) adds a second way to play beside the classic harbor voyage. All ten features work together: a voyage you can start alone, the Captain Origin that shapes how it begins, a charted leg you choose port by port, the Imperial Assessment at the end of each leg, the Jade Curios those Assessments pay out, the Trade Lines your boons, modules, and curios build together, the Tidings that wait at some stops, the Jade Seals that add hardship above a tier, the Almanac that remembers every page and voyage, and the Daily Voyage that gives every captain the same seeded voyage once a day. They are not harbor systems and they need no second captain, so they are the one part of this guide you can test entirely by yourself.

### What it actually does, in plain words

A Horizon Voyage cuts the game into legs. Fair Winds has two legs of four rounds; Open Waters has three legs of four; Monsoon Season has legs of six, six and four. On the last round of each leg the Emperor's assessor checks one demand, right after your wages and maintenance are paid. Pass it and you choose one of three Jade Curios, or two under Seal VII, to keep for the rest of the voyage. Pass the final one and the voyage is complete, with 25 extra Reputation. Fail on Fair Winds and you sail on Under Watch, which raises the next demand by a quarter, except on the final leg, where a failed Assessment still completes the voyage without the 25 Reputation. Fail on Open Waters or Monsoon Season and your ship is impounded, ending the voyage on the spot.

Every round opens on the Sea Chart. The leg is laid out as columns, one per round, and each port card names the ports it leads to next round. Choose one port of call, then Set Sail. Each new leg keeps every port already opened and adds its own, and a port you have just sailed from is not offered again the next round unless the leg has too few ports to avoid it. The port holds that round's market, and if it carries a trait, the trait applies until the round ends. The traits that move from chart to chart are Market Day, Shipyard, Guild Hall, Customs House, Pirate Waters, and Temple. Three more belong to one port each and never leave it: a Tiding always waits under The Mirage at Dengzhou, no pirate raid can reach you under the Divine Wind at Hakata, and at Hormuz, the Dry Island, maintenance costs 5 Gold more and orders pay 10% more. The Temple lets you pay to lift a Burden, buy a Jade Curio from a choice of two, or do both, at prices that rise each leg.

Some chart cards carry a Tiding marker. Choosing that port opens a short story with one real choice. Each answer lists its stakes in plain words, and where an answer can go more than one way, an odds word taken from the actual weights the roll uses: likely, possibly, or rarely. An outcome can pay Gold or cargo, cost you either, hire a skilled artisan, grant a Jade Curio, lay a Burden, or lift one. Set Sail stays closed until the Tiding is answered, and the resolved card stays on the chart for the rest of the round. An answer with a price needs that much Gold in hand, but every Tiding has at least one free answer, and a free answer stays open even to a captain whose purse is below zero. A reload shows the same result rather than rolling again. Six of the thirty stories know one Captain Origin and give that captain an extra answer, marked with the origin's name. No other captain is shown it, and the game refuses it from anyone else.

Trade Lines are the build layer underneath everything else on a Horizon Voyage. Every boon and ship module belongs to one of seven lines: Loom, Kiln, Freight, Broker, Southern Seas, Crew, and Ledger. So do twenty one of the twenty three Jade Curios; the Jade Cicada and the Imperial Writ belong to none. Two pieces of the same line light its first bonus. A third piece lights the capstone on top, though an origin may lower those numbers. Equipped modules and held curios count for the whole voyage. The boon you drafted this round counts too, but only until the round ends. A spent curio still counts, since the line remembers what you sailed with. Each draft leans toward a line you are one piece short of lighting, so a build can be steered rather than waited for. Percentage effects from any source stack one after another, each taking its share of the running total, so a 20% gain followed by a 20% cut leaves 4% less. Classic voyages ignore all of this: no badge counts, and no bonus applies.

Each line has its own pair of rewards. Loom makes Hemp and Silk cost 1 Gold less per unit, then pays 15% more on Brocade and Sachet orders. Kiln does the same for Porcelain Clay and Copper Ore, then Celadon Ware and Bronze Mirror. Freight takes 2 Gold off every order's shipping, never below its minimum and before module discounts, then caps any order's shipping at 10 Gold before any Edict changes it. Broker makes rumors cost 2 Gold less, then pays 15% more on orders backed by a revealed tip. Southern Seas lowers the raid odds by 10%, then pays 15% more on Foreign Balm and Pearl String orders. Crew cuts wages by 10%, then gives every working artisan one extra item. Ledger lowers income tax by 2 points, then halves VAT.

Every Assessment round also brings an Edict, a rule for that round only: doubled freight, doubled VAT, two fewer cargo lots, no escorts, orders carrying Silk, Cotton Clothes, Brocade or Sachet paying 20% less, or no boon at all. The demand itself is one of three kinds. A Tribute asks for Gold. A Levy asks for goods, delivered through a mandatory order on your trade board; the goods change from voyage to voyage, and the Levy waits at the assessor's port, the last stop of the leg's chart. A Feat asks for a deed within the round, such as filling three orders or holding a stated sum of Gold after the bills. Anything that raises or lowers a demand, such as Under Watch, Owed a Favor, the Imperial Writ, the Imperial Clerk or Higher Tribute, works on the whole demand. Gold rounds up to whole Gold. A Levy or a Feat of orders rounds to the nearest whole good or order and always moves by at least one, so no modifier is lost to rounding; only modifiers that nearly cancel each other out are left as they round.

A solo voyage is always a Horizon Voyage. Choose Sail Alone in the Lobby, pick a tier, and the voyage starts at once. It is private, takes no other captains, and skips bartering. Loans, aid, backing, Convoy Ventures, Word on the Docks and Tidewatch Alerts stay out of it, while the Harbor Pulse still reacts to your own buying. Nobody is crowned Sea Master on a solo voyage, but Renown and the merits that do not need a crown still count.

A Captain Origin is who you are before the voyage begins. Each origin is a starting loadout plus one lasting rule.

- The Free Trader takes the standard start, and the first boon swap of every leg is free, unless a Jade Seal sets a price.
- The Silk Heiress starts with a skilled Master Weaver and 6 extra Silk for 30 Gold less, and needs one fewer Loom piece for each line bonus.
- The Shipwright's Daughter starts with Ship level 1 for 25 Gold less, pays 10 Gold less per upgrade before the Shipyard discount, and drafts modules from four choices.
- The Smuggler starts at Ship level 1 with Smuggler's Hold aboard, raids 5 points more often before other raid reductions, and pays 1 Gold for rumors.
- The Imperial Clerk starts 20 Gold lighter and faces Assessments that demand 15 percent less, which always takes at least one good off a Levy and one order off a Feat.
- The Pilgrim starts with a Jade Curio chosen from two and 30 Gold less, reads the exact odds on every Tiding, and sheds Burdens at any Temple for free. The exact odds cover the draws inside an outcome too: which good a haul lands on, which goods in your hold a loss can take, how many Jade Curios a won one is drawn from, and which Burden a rite will lift. A Pilgrim who joins a voyage already under way still makes the opening choice, then rejoins the harbor where it is.
- The Star Reader (Renown 10) starts with 20 extra Gold and may sail to any port in the next column of the Sea Chart, even if no route leads there.
- The Dragon King's Debtor (Renown 12) starts with 100 extra Gold, and the Dragon King collects 50 Gold at every Assessment on top of its demand. Coming up short of the two together fails the Assessment.
- The Wind Keeper (Renown 14) starts 20 Gold lighter, and each boon lasts a second round, so two can blow at once and both count toward Trade Lines. A boon that pays at once pays only once. The ship can never pass level 2.
- The Exiled Minister (Renown 16) starts under all three Burdens. Each Burden carried makes orders pay 10 percent more, and only a Temple or a Tiding can lift one; an Assessment never does.
- The Fallen Prince (Renown 18) starts with four random Jade Curios. Each passed Assessment before the last takes one of the Prince's curios, chosen by the captain, instead of offering a new one.
- The Uncrowned Emperor (Renown 20) starts with 30 extra Gold. Two demands are offered for every Assessment, and one must be chosen on the Sea Chart before the leg's first Set Sail. No Edict binds the Emperor, but both demands are 25 percent higher.

On a Fleet Voyage two of these read differently, since the fleet pays one Tribute together. The Debtor's 50 Gold is added to their share of it, and the Emperor has no demand to choose, so theirs is not raised.

In a Horizon harbor, every captain picks their own origin on the Welcome screen, and two captains may pick the same one. In a solo voyage, pick it in the Sail Alone dialog, where the starting funds line previews the Gold you will actually open with. An origin above your Renown stays visible but locked, with the Renown level it needs named on the card.

### What you will actually see on screen

- A Sea Chart as the first screen of every Horizon round, with a column of port cards, each naming the goods it is known for, its trait, any Tiding marker, and the ports it leads to next. A round with only one card says the course is set instead of asking you to choose.
- A Tiding card after choosing a marked port, listing each answer with its stakes and odds, and a resolved card that stays for the round once answered.
- An entry in the Ship panel, under In effect now, for each Burden that weighs on you, and the Temple's rites to lift one.
- An entry in the Ship panel, under In effect now, for every Jade Curio you carry, marking any that are spent.
- A card in the Hold panel naming the next Assessment, its round, its demand and its Edict, from the first round of the leg onward, plus a line for any Tribute still owed.
- A note on the pirate screen of an Assessment round when an escort would leave you short of the Gold the Assessment needs after wages and maintenance, or when you are short of it either way.
- A curio draft after a passed Assessment on a leg that is not the last, showing three cards to choose from, or two under Seal VII.
- An Assessment report in the round log after maintenance: the demand, whether it passed, and any Under Watch or impounding that follows.
- A small line badge on every boon card and module card, and on every Jade Curio card that belongs to a line, naming its line and, on a Horizon Voyage, showing how many pieces of that line you hold as 0/3 through 3/3.
- A badge turns to its line's color at two pieces and adds a soft glow at three, and the Ship panel lists all seven lines at its foot, with how many are lit out of seven and the exact light and capstone text for any line at two or three pieces.
- The same badges on the modules offered in the Shipyard and on the modules already installed, so a swap can be judged by its line as well as its own effect. The swap button says when no other module is left to draft, and a note says when only part of a swapped batch can be new.
- A note under the boon and module drafts stating what the draft can deal this round and why the rest is missing: the tier and leg schedule, any Renown lock on a module, every installed module, the two boons that wait on the captain's situation, and when the closed tiers arrive. The rules guide carries the same explanation in both languages.
- An origin picker on the Welcome screen of a Horizon harbor, one card per origin, with locked cards naming the Renown they need and a starting funds line that previews the true opening purse.
- The same picker in the Sail Alone dialog, with The Free Trader selected by default.
- An entry in the Ship panel, under In effect now, naming the origin you sailed with and its rule.
- In the lobby, a Sail Alone button beside Chart a Harbor, with its own tier choice.

### Step by step: how to confirm it is working

You can do all of this alone.

1. In the lobby, choose Sail Alone, pick Fair Winds, and start. Confirm the voyage begins immediately with no ready bar and no second captain.
2. Confirm the first screen is the Sea Chart, with a column of port cards. Pick a port, confirm it is marked as your Port of Call, and confirm Set Sail opens the Boon draft.
3. On a later round, look for a card marked "A Tiding waits here". Choose that port and confirm the story appears. Confirm each answer lists its stakes and, where there is more than one outcome, an odds word. Confirm Set Sail is disabled until you answer, that the resolved card then stays, and that the Tiding cannot be answered twice.
4. Open the Hold panel and confirm the next Assessment is shown for round 4, with its demand and its Edict.
5. On round 4, take the Edict into account while you play, then finish the round. Confirm the log reports the Assessment after maintenance, and confirm your Gold was charged if the demand was a Tribute. If you passed, confirm the curio offer appears (three, or two under Seal VII) and the one you pick lands on the curio shelf.
6. If you failed on Fair Winds, confirm Under Watch appears in the Ship panel and the next Assessment's demand is higher by a quarter. Confirm no curio offer appears. If the failed demand was a Tribute, confirm the Hold panel and the settlement screen also show the unpaid sum as due, and that the next Assessment takes it along with its own demand.
7. Finish round 8. Confirm a pass ends the voyage as completed with 25 extra Reputation, and confirm no crown is awarded on the solo voyage. A failure on this final leg still completes the voyage, without the 25 Reputation.
8. Start a second solo voyage on Open Waters and fail an Assessment. Confirm the ship is impounded, the voyage ends at once, and no curio is offered.
9. Start a solo Horizon voyage on Fair Winds and open the first boon draft. Confirm each boon card carries a line badge naming its line and reading 0/3.
10. Pick a boon whose line you like. On this round's module draft in the Shipyard, confirm every module badge for that same line now reads 1/3, while the other lines still read 0/3.
11. Over the next few drafts, watch which cards are offered. Cards from a line you already hold one piece of should appear more often than a plain even draw would give, since the draft leans toward a build you have started.
12. Take a second piece of that line, from a second module, a Jade Curio after a passed Assessment, or the next round's boon. Confirm the badge reads 2/3 and changes to the line's color, and confirm the Ship panel counts the line as lit and prints its first bonus.
13. Confirm the first bonus reaches the numbers it names. Loom and Kiln show it in a purchase price breakdown, Freight in an order's shipping breakdown, Broker in the rumor price, Crew in a hire offer or the wage bill, Ledger in the tax line, and Southern Seas in the raid odds on the Settlement screen.
14. Take a third piece of the same line. Confirm the badge reads 3/3 and glows, and confirm the Ship panel prints the capstone under the first bonus. Confirm the capstone changes the same kind of number the first bonus did.
15. Remember that a boon's piece lasts only for its round. Build a line to two pieces with one module and one boon, then let the round end. Confirm the line drops to 1/3 while pieces from modules and curios stay for the whole voyage.
16. Start a classic voyage for contrast. Confirm its cards still name each line but show no count, and confirm no purchase, shipping, wage, tax, rumor, or raid number changes because of any line.
17. In the Sail Alone dialog, confirm the Captain Origin picker names all twelve origins, that The Free Trader starts selected, and that an origin above your Renown is disabled and names the level it needs. Pick The Silk Heiress and confirm the starting funds line drops by 30 Gold before the voyage begins.
18. Start that voyage and open the Ship panel. Confirm In effect now names The Silk Heiress and its rule. Confirm the Hold holds 11 Silk and a Master Weaver is on the roster.
19. Start another solo voyage as The Free Trader, open the first boon draft, and use Swap Boons. Confirm the first swap of the leg costs no Gold.
20. Start a solo voyage on Open Waters as The Imperial Clerk. The log lists every Assessment's demand as the assessor first rolled it. Confirm the Hold panel asks 15 percent less on a Tribute, rounded up to whole Gold, and at least one good fewer on a Levy or one order fewer on a Feat of orders.
21. Start a solo voyage as The Pilgrim and pick a curio. At a Tiding, confirm every answer shows exact percentages, and that an answer which gains goods from a choice of several names each good's share, one which loses goods names the goods in your hold it can take, one which wins a Jade Curio names how many are left to win, and one which lifts a Burden names the Burden.
22. With Renown 14 or more, start a solo voyage as The Wind Keeper. Draft a boon, finish the round, and confirm the Ship panel lists both the new boon and the one still blowing in round 2, and only the newer one in round 3.
23. With Renown 18 or more, start a solo voyage as The Fallen Prince. Confirm the Ship panel lists four curios, and that passing the first Assessment asks which one to hand over.
24. With Renown 20 or more, start a solo voyage as The Uncrowned Emperor. Confirm the Sea Chart shows two demands for the leg, that Set Sail waits until one is chosen, and that the Hold panel then names the chosen one.

---

## Jade Seals: a harder ladder above every tier

### What it actually does, in plain words

A Jade Seal is a difficulty setting above the three waters. Every tier has its own ladder of eight seals. Seal I is open to every captain, and completing a Horizon Voyage on a tier at a seal opens the next seal on that same tier. Only a completed voyage counts: a bankruptcy, a defaulted loan, or an impounded ship leaves the ladder exactly where it was.

Seals stack. Seal III carries Seal I's higher maintenance, Seal II's higher demands, and its own thinner trade board, all at once. Each seal also adds ten percent to the Renown the voyage pays, so Seal VIII pays eighty percent more than an unsealed voyage on the same tier. The hardships are:

| Seal | Name              | What it adds                                                          |
| ---- | ----------------- | --------------------------------------------------------------------- |
| I    | The Emperor's Due | Maintenance costs 3 more Gold every round                             |
| II   | Higher Tribute    | Imperial demands rise by fifteen percent                              |
| III  | The Thin Ledger   | One fewer trade order is dealt each round                             |
| IV   | A Costly Whim     | A boon swap costs 20 Gold                                             |
| V    | Restless Waters   | Pirate raids are five points more likely before other raid reductions |
| VI   | The Lean Purse    | Every voyage starts with 20 Gold less                                 |
| VII  | The Narrow Choice | Curio offers show two choices instead of three                        |
| VIII | Twice Woken       | Pirates may strike twice in the final leg                             |

Seals are a Horizon Voyage setting only. A classic voyage never carries one, and a Daily Voyage never carries one either, since the day itself sets the difficulty.

### Where to find it and how to use it

Open Chart a Harbor and choose Horizon Voyage. A Jade Seal picker appears under the waters, above the Shared Sea Chart switch. The same picker is also part of the Sail Alone dialog. Every seal is shown from the start. A seal above your record on that tier is dimmed, carries a small lock, and cannot be clicked; its hover text names the seal you need to complete first. The detail card under the picker names the chosen seal, its rule, its Renown bonus, and every effect currently in force.

On a harbor card in the Lobby, a Horizon harbor shows its seal as a pill reading Seal I, Seal II, and so on, beside the Horizon pill. A classic harbor shows no seal pill at all.

### What you will actually see on screen

- Nine buttons: None, with the note Plain waters, then I through VIII. Each numbered button shows its effect in a few words under the numeral.
- A detail card reading Seal I: The Emperor's Due, with +10% Renown on the right, the rule underneath, and a line starting with In force: whenever more than one seal applies.
- A sealed voyage's Ship panel names the seal under Your ship. Point at it, or tap it, for every effect in force. The ending screen repeats the same badge.
- In the Sail Alone dialog, the starting funds preview drops by 20 Gold the moment Seal VI is chosen, before the voyage begins.
- The Captain's Legacy card lists every tier with its own ladder line, such as Seal I cleared · Seal II open.

### Step by step: how to confirm it is working

You can do all of this alone.

1. Open Chart a Harbor, choose Horizon Voyage, and find the Jade Seal picker. On a fresh account, confirm None is selected, Seal I is clickable, and Seal II is dim with a lock.
2. Choose Seal I. Confirm the detail card reads Seal I: The Emperor's Due, names the 3 Gold maintenance surcharge, and reads +10% Renown. Create the harbor and confirm its card in the Lobby carries a Seal I pill.
3. Open the voyage and find the seal in the Ship panel, under Your ship. Play a round and confirm the maintenance charge is 3 Gold above the tier's usual figure.
4. Finish a voyage at Seal I with a completed outcome. Open Captain's Legacy and confirm that tier now reads Seal I cleared · Seal II open.
5. Start a Seal II voyage. Confirm the detail card lists both effects in force, and confirm an Imperial Tribute asks for more Gold than the same demand would on an unsealed voyage.
6. Start a Seal II voyage and go bankrupt instead. Return to Captain's Legacy and confirm the tier still reads Seal I cleared · Seal II open, since only a completed voyage advances the ladder.
7. Start a classic voyage for contrast. Confirm there is no seal picker in Chart a Harbor and no seal pill on the harbor card.

---

## The Almanac: the book of everything you have found

### What it actually does, in plain words

The Almanac is the captain's account wide book. It has a page for every Jade Curio, every boon, every ship module, every port, every Tiding, and every Captain Origin in the game, plus a record of your recent voyages. Renown decides which pages are open to you. An open page starts blank, with a hint about how that kind of thing is found. The first time the game offers you that boon, curio, module, port, Tiding, or origin, the page fills in and gains a Seen mark. The first time you actually choose it, the mark becomes Used.

The Almanac is also where the Horizon Voyage spends Renown. A classic voyage still adds a small Gold bonus to your starting purse for each Renown level above the first. A Horizon Voyage adds no Gold at all. Instead, Renown opens Almanac pages and more Captain Origins. The Jade Seals are separate: Seal I is open from the start, and a completed voyage opens the next seal on that tier. Existing captains keep everything their level already opens on the day the book arrives.

The Voyages tab keeps the last fifty voyages on the account, classic and Horizon alike. Each card names the date, the waters, the seal if there was one, the mode, the origin, the route, the final build, how many legs were cleared, the Reputation and Gold you finished with, and how the voyage ended.

### Where to find it and how to use it

The book opens from the Lobby. Open the Captain's Legacy card, the same card that shows your Renown, merits, Broker's Favor, and per tier records, and press Open the Almanac at the bottom. The dialog has tabs for Jade Curios, Boons, Modules, Ports, Tidings, Captain Origins, and Voyages. Its header shows your Renown and a count of pages seen and used, and its foot prints the full Renown schedule under the heading What Renown opens.

### What you will actually see on screen

- A page behind your Renown reads A blank page, shows a lock in place of its icon, and says Unlocks at Renown N.
- An open page you have not met reads A blank page and shows a hint for its kind, such as Pass an Imperial Assessment to be offered a Jade Curio, or Choose a chart stop marked with a Tiding.
- A discovered page shows its icon, its name, and a short summary, with a Seen badge. Once you have chosen that thing, the badge reads Used.
- The header counts your progress, for example Renown 1 · 12 of 86 pages seen · 3 used.
- The Voyages tab is empty until something finishes, reading No voyage has finished yet. The book remembers the ones that do. After a voyage, its card appears with the route and final build spelled out.
- Pages open during play: a boon offered in a draft, a port charted on the Sea Chart, or a curio offered after an Assessment is marked the next time the book is opened from the Lobby.

### Step by step: how to confirm it is working

A single captain can confirm all of this alone.

1. On a fresh account, open Captain's Legacy and press Open the Almanac. Confirm the header reads Renown 1, with zero pages seen and zero used. Confirm every tab is filled with blank pages and hints, and confirm the origin page for The Pilgrim says Unlocks at Renown 8.
2. Sail a Horizon Voyage and reach the first boon draft. Note the three boons offered, pick one, and finish or save the round.
3. Return to the Lobby and reopen the Almanac. Confirm the three offered boons are now Seen and the one you picked is Used.
4. Chart a port and answer a Tiding if one is offered. Reopen the book and confirm the port and the Tiding are marked on their tabs.
5. Finish the voyage. Open the Voyages tab and confirm a card names its date, waters, origin, route, final build, legs cleared, Reputation, Gold, and outcome.
6. Play until Renown rises. Reopen the book and confirm at least one page that named a Renown level now shows its content instead.
7. Start a classic voyage and note that its boons and modules also mark pages, and that its voyage card reads Classic. Confirm a classic voyage still pays its Renown starting Gold bonus, since only a Horizon Voyage spends Renown on the book.

---

## The Daily Voyage: one seeded voyage a day

### What it actually does, in plain words

The Daily Voyage is one voyage a day, the same for every captain. The UTC date chooses the waters, the Captain Origin, the name, and the seed. Open Waters is the usual answer, with Fair Winds and Monsoon Season sharing the rest of the calendar. Because every engine stream folds into that one seed, two captains who sail the same day meet the same Sea Chart, the same markets, the same orders, the same drafts, the same Tidings, and the same Assessments. Each captain still plays their own copy alone, and their choices can take them different ways.

A daily is always a private solo Horizon Voyage. It carries no seal, because the day already sets the difficulty. It is one attempt: you may leave and resume it as often as you like, but you may never restart it. The server refuses a restart, and the game's restart button is disabled for the whole voyage. A new voyage arrives at the next UTC day.

The day's board ranks the captains you have sailed with, read from your voyage records. It orders them by legs cleared first, then Reputation, then Gold. A public board, open to every captain in the game, waits for server replay.

A Horizon harbor may also choose a Shared Sea Chart. That drops the captain from the chart seed, so every captain in the harbor charts the same ports and meets the same Tidings, while their markets, orders, drafts, and Assessments stay personal. It is off by default, and a solo voyage or a Daily Voyage never turns it on.

### Where to find it and how to use it

The Daily Voyage card sits in the Lobby, under the ways to set out. It names the date, the waters, the origin and its rule, and the first Assessment with its Edict. The words "one attempt" follow the date. Its button reads Sail Today's Voyage before you start, Resume today's voyage while the attempt is open, and Review the ending once it is done. A Board button beside it opens The Daily Board dialog.

Shared Sea Chart is a harbor setting. Open Chart a Harbor, choose Horizon Voyage, and turn on the Shared Sea Chart switch under the seal picker. The harbor card then shows a Shared Sea Chart pill beside its Horizon and seal pills.

### What you will actually see on screen

- The Lobby card gives the first Assessment two short lines, for example Round 4 Assessment: pay 45 Gold, and under it Edict: The Ministry of Rites, so the day's first demand and Edict are known before you commit.
- After the day's attempt is spent, the card has no start button. It either offers Resume today's voyage, or Review the ending, or says Today's voyage has been sailed. A new one comes at the next UTC day.
- The Daily Board dialog ranks the captains you have sailed with, with medals for the top three, each row showing legs cleared and the Reputation · Gold pair.
- The ending screen shows a Daily Voyage panel in place of the usual restart controls. It names the day, its waters, and its origin, reports your legs, Reputation, Gold, and rank among the captains you have sailed with, and repeats One attempt a day. A new voyage comes at the next UTC day.
- The Restart button, in Settings under This voyage, is disabled on a daily, with a note explaining that a Daily Voyage is one attempt and cannot be restarted. Pressing Ctrl+R raises the same explanation as a message card instead of restarting.
- A harbor with a shared chart shows the Shared Sea Chart pill on its card, and every captain in it sees the same port cards and the same Tiding markers each round.

### Step by step: how to confirm it is working

A single captain can confirm all of this alone. For the shared chart, you need a second captain in a Horizon harbor.

1. Open the Lobby with no voyage under way. Confirm the Daily Voyage card names today's date, waters, origin, and first Assessment, and confirm the words "one attempt" after the date.
2. Press Board. Confirm The Daily Board opens and, on a day when none of your past crew has sailed, reads No captains you have sailed with have posted a result today.
3. Press Sail Today's Voyage. Confirm the voyage opens on the Sea Chart, is private and solo, and carries no seal.
4. Leave the harbor and return to the Lobby. Confirm the card now reads Resume today's voyage, and confirm pressing it returns you to the same harbor and the same round.
5. Look for a way to start the day a second time. There is no start button left, and a direct request to start again is refused with a message that the voyage is already under way.
6. Finish the voyage. Confirm the ending screen shows the Daily Voyage panel and the day's board, and confirm there is no Restart Voyage button. Confirm Restart in the header is disabled, and that Ctrl+R answers with the one attempt message.
7. Return to the Lobby. Confirm the card now reads Review the ending, and confirm it still opens the finished voyage.
8. Create a Horizon harbor with Shared Sea Chart on. Confirm the harbor card shows a Shared Sea Chart pill, and confirm two captains in it see the same port cards and the same Tiding markers while their markets and trade boards differ.

## The Bilingual Harbor: play in English or Chinese

### What it actually does, in plain words

Every word in the game can be read in English or in Simplified Chinese: the sign in screen and Lobby, the Harbor Office, the tutorial and both help guides, every phase panel, dialog, tooltip, notification, glossary entry, error message, and every content table (waters, goods, artisans, boons, ship modules, Jade Curios, Edicts, Burdens, origins, seals, ports, port traits, and Tidings). The choice is personal. It does not change the rules, the seed, the market, or anything another captain sees, and switching mid voyage never touches your Gold, cargo, ship, or progress.

### Where to find it and how to use it

On the sign in screen, look for the language button beside its two tabs. It shows the other language's short name: 中文 while you are reading English, and EN while you are reading Chinese. Everywhere else, open Settings in the header and choose under Language. Change it at any time. The choice is remembered on your own device, so the game opens in the same tongue next time.

### What you will actually see on screen

The whole interface changes at once, with no reload and no lost progress. Chinese text uses the same jade and celadon styling as English, and the game's own vocabulary stays consistent throughout: 声望 for Reputation, 名望 for Renown, 朝廷考核 for Imperial Assessment, 航段 for Leg, 敕令 for Edict, 见闻 for Tiding, 船只模块 for Module, and 玉制珍玩 for Jade Curio. Tooltips, the Almanac, and the resolved card of a Tiding all follow the switch as well.

### Step by step: how to confirm it is working

A single captain can confirm this alone. For the per captain claim, sit a second captain in the same harbor on the other language.

1. On the sign in screen, press the language button. Confirm every label, placeholder, button, and error message switches between English and Chinese.
2. Sign in and open the Lobby. Confirm the harbor list, Daily Voyage card, dialogs, and Captain's Legacy card follow the switch.
3. Start or resume a voyage and press the language button mid round. Confirm the current screen changes at once, your Gold, cargo, and phase are untouched, and the other captain's screen stays in their own language.
4. Hover any term with a dotted line under it, or the name of a good, an artisan or a port, and confirm the glossary tooltip is in the same language as the screen.
5. Open Navigation Guide and Trade Strategy Advice, then the Almanac. Each guide is a book with one page per section, chosen from its contents list. Confirm every section of both guides and every Almanac page, including the boon and module draft sections, Tidings, and voyage records, are fully translated with no stray English (or stray Chinese after switching back).
6. Answer a Tiding and confirm the resolved card and its result line are in the current language.

---

## Feature 11: Partial Sight

### What it actually does, in plain words

While a voyage is still underway, another captain in the same harbor can open your detail popup, but they can no longer read your exact cargo counts. Instead of exact numbers, each good is shown as a rounded band: 0, 1 to 2, 3 to 5, 6 to 9, 10 to 14, 15 to 24, 25 to 39, 40 to 59, or 60+ (in Chinese, 1至2 and so on). Every positive band spans at least two counts, so a positive cargo figure is never narrowed down to one exact number, and the top band is open ended. Zero still shows as 0.

The same popup also hides your artisans, your equipped ship modules, and your recent log while the voyage is ongoing. It shows a short Partial Sight notice in their place. Once you go bankrupt or reach the endgame screen, the popup becomes an exact spectator view again, the same way it already worked for those two cases. Your own popup always shows your own exact numbers.

This is purely a display rule applied on the viewing captain's own screen. Nothing is sent to the server, there is no setting to turn it on or off, and the other captain sees the same banded view of you whichever phase you are in.

### Where to find it and how to use it

There is nothing to turn on. During a voyage, open the Harbor Roster and click another captain's row to open their detail popup. If that captain's voyage is still underway, the popup shows the Partial Sight pill near their name, banded cargo in place of exact counts, and the Partial Sight notice in place of artisans, modules, and log.

If you are viewing your own popup, or another captain who has gone bankrupt or reached the endgame screen, you see the full exact view as before.

### What you will actually see on screen

- A Partial Sight pill beside the captain's name in the popup header, and a small "Banded estimates" label above the cargo list.
- Each raw material and finished good shown as a range such as "3 to 5" rather than a single number, with the same color coding as normal.
- The artisan list, the equipped modules panel, and the recent log replaced by a teal Partial Sight notice explaining that those details stay private until the voyage ends or the captain goes bankrupt.
- Gold, Reputation, and Ship Level still shown exactly at the top of the popup, since those headline numbers were never private.
- The Captain's Legacy card in the popup still shown as normal, alongside the compact Captain's Rival line if the two of you have shared a finished voyage before.
- As soon as the other captain is bankrupt or on the endgame screen, the Partial Sight pill disappears and the exact cargo counts, artisans, modules, and log all return.

### Step by step: how to confirm it is working

You need at least two captains in the same harbor during an active voyage.

1. Start a voyage with two or more captains and let it reach a playable phase. Have one captain click the other in the Harbor Roster. Confirm the popup shows the Partial Sight pill, "Banded estimates", and a range for each cargo good rather than an exact count.
2. Look at a good that captain holds zero of, and another they hold a small positive amount of. Confirm zero reads "0" and the positive amount reads its band, such as "1 to 2" or "3 to 5".
3. Confirm the artisan list, equipped modules, and recent log are not shown, replaced by the Partial Sight notice.
4. Open your own popup from the same roster and confirm it still shows your own exact cargo, artisans, modules, and log with no Partial Sight pill.
5. Have one captain go bankrupt or finish the voyage. Confirm the other captain's popup for them drops the Partial Sight pill and shows exact cargo and the full detail panels again.
6. If you want to check the band boundaries, hold 2, 3, 5, 6, 9, 10 and so on across a test voyage and confirm the labels match the listed bands, with 60 and above all reading "60+".

---

## Feature 12: House Rally

### What it actually does, in plain words

On a multiplayer Horizon Voyage, every captain picks a Captain Origin before setting sail. When a strict majority of the captains seated in the harbor share the same Origin, the harbor forms a House Rally for that Origin. A strict majority means more than half of every captain seated: with three captains, two matching is enough; with four captains, two matching is not enough and three is. At least two captains are required, so a solo voyage never rallies. Unknown or invalid Origins still count toward the total number of captains, so a rally can never form on a smaller base than everyone seated.

While a rally is active, the harbor earns nothing extra during the voyage itself. At voyage conclusion, every captain whose final saved Origin matches the rally Origin earns 10 percent more Renown for that voyage. Captains who picked a different Origin earn no rally bonus. Forged captains are excluded from the rally bonus entirely. Classic voyages and solo voyages never form a rally.

The rally is live rather than frozen when the host starts the voyage: as captains choose their Origins, it appears in or disappears from the list of what is in effect, and your own pick updates immediately.

### Where to find it and how to use it

Pick the same Captain Origin as your friends before you set sail. There is no button to press. When a strict majority shares an Origin, a House Rally entry appears in the Ship panel under In effect now, just above the Age, and it stays there through the voyage.

At the end of the voyage, each qualifying captain sees a "House Rally +10%" badge on the Endgame screen next to their standing, confirming the bonus was included in their Renown.

### What you will actually see on screen

- A House Rally entry in the Ship panel with the count, for example 2/3, and the whole sentence under it: "2 of 3 captains share <Origin>. They earn 10% more Renown at the end."
- The entry changes live when a captain picks an Origin that creates or breaks the majority, and disappears if the shared Origin loses its strict majority.
- No entry at all in a solo voyage, a Classic voyage, or a Horizon harbor with no strict majority.
- On the Endgame screen, a small amber "House Rally +10%" badge beside your standing when your Origin matched the rally.
- In the voyage logs and Renown total at conclusion, the extra Renown appears as part of the multiplied total rather than as a separate line item, with the Endgame badge confirming it applied.

### Step by step: how to confirm it is working

You need at least two captains in a multiplayer Horizon harbor.

1. Create a Horizon harbor with at least two captains, not solo. Have one captain pick an Origin. Confirm no House Rally entry appears yet, since one captain is not a strict majority of two.
2. Have the second captain pick the same Origin. Confirm the House Rally entry appears in the Ship panel on both screens, naming that Origin and 2/2.
3. Change one captain to a different Origin. Confirm the entry disappears.
4. Add a third captain and have two of the three pick the same Origin. Confirm the rally appears with 2/3. Now change one of the two to a third Origin so the split is 1, 1, 1. Confirm the entry disappears.
5. To test the strict majority with four captains, have two pick one Origin and two pick others. Confirm no entry, since 2 of 4 is not more than half. Move a third captain to the first Origin so it becomes 3 of 4 and confirm the entry appears.
6. Finish the voyage. Confirm each captain whose Origin matched the rally sees the "House Rally +10%" badge on the Endgame screen, and confirm their Renown is higher than the same score would earn without the rally. Confirm a captain with a different Origin does not see the badge.
7. Start a solo Horizon voyage or a multiplayer Classic voyage and pick any Origins. Confirm no House Rally entry ever appears.

---

## Feature 13: Ages of the Ledger

### What it actually does, in plain words

The harbor's peer economy tools take turns in the spotlight. A repeating two week cycle runs through three Ages in a fixed order: Age of the Lender, then Age of the Trader, then Age of the Broker, then back to Age of the Lender. The cycle runs on shared UTC time anchored at 5 January 2026 at 00:00 UTC, and every 14 days it advances to the next Age. Everyone sees the same Age at the same moment, and no server schedule or background job is involved.

Each Age changes one small thing:

- **Age of the Lender:** when you back another captain's loan and the loan is repaid in full without any part of your pledge being called on, you earn bonus Renown for that voyage. The bonus is 1 Renown per 10 Gold of your refunded pledge, at least 1, and at most 15 Renown per voyage in total. If the borrower falls short and any part of your pledge is called on, that backing pays no Age bonus.
- **Age of the Trader:** each completed barter trade, whether through a direct offer or a harbor barter settlement, grants both captains 1 extra Reputation, up to 5 bonused trades per captain per voyage.
- **Age of the Broker:** the Broker's Favor commission is 25 percent lighter, rounded down, when you quote and complete orders with it.

These effects only apply while their own Age is active. During the other Ages the tools behave exactly as they always have, and existing voyages that never touch these tools are completely unchanged. A forged captain receives no Age of the Lender bonus.

### Where to find it and how to use it

The current Age is the last line of the Lobby's Daily Voyage card, with the number of days remaining. Point at its name, or tap it, for a one line summary of its effect. In a voyage it is in the Ship panel, under In effect now, with the summary written out. On a tablet or a phone the Lobby keeps the card behind the Today tab.

While the matching Age is active, the affected screens show a small hint: the Barter phase shows an Age of the Trader line, and the Broker's Favor panel in the Orders phase shows an Age of the Broker line once Broker's Favor is unlocked. Age of the Lender is described wherever the Age is named and confirmed in the log entry when a backed loan pays off.

### What you will actually see on screen

- The Age's icon, its name, and a days remaining count such as "还剩 5 天" or "5 days left", in the Lobby and in the Ship panel.
- A hint line in the Barter phase during Age of the Trader explaining the +1 Reputation and the 5 trade cap.
- A hint line in the Broker's Favor panel during Age of the Broker explaining the 25 percent lighter commission.
- A log line in the resolution log when Age of the Lender awards bonus Renown: "Age of the Lender: +N bonus Renown for backing a loan that paid off."
- A log line for each bonused barter trade during Age of the Trader: "Age of the Trader: +1 Reputation for a completed barter trade."
- A log line when completing a Broker's Favor order during Age of the Broker noting that the Broker's cut is 25 percent lighter.
- On the Endgame screen, an "Age of the Lender +N" badge beside your standing when you banked bonus Renown that voyage.
- The line recalculates from the UTC clock whenever it renders, so it shows the new Age after the UTC rollover with nothing to switch on.

### Step by step: how to confirm it is working

Check the Lobby first to see which Age is active today. You can calculate it yourself: count the number of full 14 day blocks since 5 January 2026 at 00:00 UTC, take that number modulo 3, and 0 is Lender, 1 is Trader, 2 is Broker.

1. Confirm the Lobby names the Age matching that calculation, gives its summary when pointed at, and shows a days remaining number between 1 and 14. Wait a day or compare on a different date and confirm the remaining count decreases.
2. During Age of the Trader, complete a barter trade with another captain. Confirm both captains gain 1 extra Reputation beyond the normal outcome, confirm the log line appears, and confirm the Barter phase shows the Trader hint. Repeat to the sixth trade and confirm the sixth trade grants no extra Reputation, since the cap is 5 per voyage.
3. During Age of the Broker, unlock Broker's Favor and complete an order with it. Confirm the Orders panel shows the Broker hint, the log notes the lighter cut, and the commission charged is 25 percent lower than the normal price, rounded down.
4. During Age of the Lender, have a captain borrow from a lender and have a third captain back the loan with a pledge. Have the borrower repay in full, and confirm the backer gets their full pledge back plus bonus Renown equal to at least 1 and at most 15 for that voyage, with the log line appearing. Then test a second backed loan where the borrower falls short and part of the pledge is called: confirm the backer gets no Age bonus for that one.
5. Finish a voyage in which you earned Age of the Lender bonus Renown. Confirm the Endgame screen shows the "Age of the Lender +N" badge and that the N is included in your Renown gained.
6. During any other Age, confirm the tools work exactly as before and no Age hint or log line appears for the inactive tool.

---

## Feature 14: Captain's Rival

### What it actually does, in plain words

Whenever two or more honest captains finish the same voyage together, the server records one meeting for every pair of them. For each pair, whichever captain finished with the higher final Reputation takes that meeting; if they finished with the same Reputation, the meeting is recorded as a tie and neither captain is credited with a win. Ties still count toward the total number of voyages sailed together, and are computed when you read the record rather than stored separately.

Forged captains are left out of rivalry records completely, so a doctored save can never write a permanent head to head result against an honest captain. Every pair of user ids is stored in one canonical sorted order, so each pair has exactly one record no matter who looks it up.

The record is only shown between two captains currently seated in the same harbor. Opening another captain's detail popup from the Harbor Roster shows your head to head line on their compact Captain's Legacy card, but only when both of you are in that harbor and you have at least one recorded meeting. There is no global lookup and no leaderboard of strangers.

### Where to find it and how to use it

In a harbor, click another captain's row in the Harbor Roster to open their detail popup. Look at the compact Captain's Legacy card. If the two of you have finished at least one voyage together, a rose colored Captain's Rival line appears above the merit badges.

The line reads from your own perspective, for example "3 voyages sailed together: you led 2, they led 1" or "3 voyages sailed together: you led 1, they led 1, tied 1". If you have never finished a voyage together, the line is simply absent. If you are not both seated in the same harbor, the record is not available at all.

### What you will actually see on screen

- A compact rose line on the Captain's Legacy card in another captain's detail popup, marked with a crossed swords icon and the heading "Captain's Rival".
- The total voyages you have finished together, how many of those you finished ahead, how many they finished ahead, and how many were ties when any exist.
- No line at all if you have never finished a voyage together, or if only one of you is seated in the harbor.
- The line updates after a voyage concludes, so you may need to close and reopen the popup after the Endgame screen appears to see the newest meeting.

### Step by step: how to confirm it is working

You need at least two honest captains who can finish a voyage together.

1. Start and finish a voyage with two captains. Note which captain finished with the higher final Reputation. After conclusion, have either captain reopen the other's detail popup from the Harbor Roster. Confirm the Captain's Rival line shows 1 voyage sailed together, with 1 win for the higher scoring captain and 0 for the other.
2. Finish a second voyage together with the other captain ahead this time. Confirm the line now shows 2 voyages, with 1 win each and no ties.
3. For a tie, arrange for both captains to finish with the same final Reputation. Confirm the line shows one more voyage and a tied count of 1, with neither win count increasing.
4. Confirm the line is hidden when you open the detail popup of a captain you have never finished a voyage with, or a captain in a different harbor you are not both seated in.
5. Confirm the line reads correctly from both sides: the same record should show you led 2 on your screen and the other captain led 1 on theirs, with the numbers reversed as expected.
6. To confirm the harbor scope directly, request `/api/rivals/{userId}?roomId={roomId}` while you are not both members of that harbor and confirm the server refuses with a 403 rather than returning the record.
7. Finish a voyage alongside a captain marked forged by the integrity guard and confirm no new meeting against them appears in anyone's rivalry line.

---

## Feature 15: Quick Start Match

### What it actually does, in plain words

Quick Start Match is an opt in queue in the Lobby for a captain who wants to play now without a friend's harbor code. Pressing Quick Start asks the server for a place to sail. The server first looks for an open public harbor that still has seats to fill: it must be public, not yet started, not a solo voyage, not a Daily Voyage, and hold at least one and fewer than four captains. Among eligible harbors it prefers the one closest to full so seated captains sail sooner, and breaks ties by the oldest harbor.

If an eligible harbor exists, the queued captain joins it immediately through the ordinary join flow and enters it. If none exists, the captain waits in the queue and the Lobby checks back every 1.5 seconds. When a second solo captain also waits, the longest waiting captain becomes host of a fresh public Classic Fair Winds harbor named Quick Start Harbor (localized as 快速匹配港口 in Chinese), and the newer captain joins through the same ordinary join flow. Both are matched and enter automatically. A captain who cancels, leaves the Lobby, or stops polling for 30 seconds is dropped from the queue. A matched harbor is remembered for 120 seconds so a slow tab still catches it.

Nothing about harbors joined by code, private harbors, solo voyages, Daily Voyages, or any existing harbor flow changes. Quick Start sits beside the public harbor list rather than replacing it, and matched captains enter through the same Lobby flow as everyone else.

### Where to find it and how to use it

Open the Lobby. Quick Start is the first of the four ways to set out, before Chart a Harbor, Join with a code and Sail Alone, with the hint "Seat yourself in the next open public harbor with room, or pair with another waiting captain." It is on the first screen of the Lobby at every size. Press it once and wait.

While searching, the button gives way to "Searching for an open harbor or another waiting captain…" and a Cancel button. If a harbor has room, or another captain queues with you, you are taken into the harbor automatically. Pressing Cancel before that removes you from the queue.

### What you will actually see on screen

- A Quick Start button, first among the ways to set out in the Lobby.
- After pressing it, the searching message and a Cancel button take its place.
- If you are matched immediately with an existing harbor, the Lobby navigates into that harbor just as if you had clicked into it from the list.
- If you and another waiting captain are paired, both screens enter a fresh public Classic Fair Winds harbor named Quick Start Harbor, with the earlier waiter as host and the other as a member.
- Your queue entry disappears when you press Cancel, leave the Lobby, or close the tab; the next time you return the button is back.
- Nothing about the existing public harbor list, shared code entry, or harbor creation is removed or hidden.

### Step by step: how to confirm it is working

You need two accounts, and for some checks at least one existing public harbor you control.

1. With no open public harbor holding room, sign in as the first captain, open the Lobby and press Quick Start. Confirm the searching message and a Cancel button take the place of the normal button.
2. In a second browser or device, sign in as the second captain and press Quick Start. Confirm both captains are taken into a new public harbor named Quick Start Harbor (or 快速匹配港口 in Chinese) with both seated, the first captain as host.
3. To test joining an existing harbor, create a public, not started, non solo harbor with one member and sign in as another captain. Press Quick Start. Confirm that captain joins the existing harbor rather than a new one being created, and is taken straight into it.
4. To test the four captain cap, fill a public harbor to four members, then have a fifth captain press Quick Start. Confirm that full harbor is skipped and the captain either joins another eligible harbor or waits.
5. To test that a started harbor, a private harbor, a solo voyage, and a Daily Voyage are never joined, make each one available and press Quick Start from another account. Confirm none of them receives the queued captain, and the Lobby keeps searching.
6. Press Cancel while searching and confirm you are removed: with another account waiting, confirm no harbor is created for you after you cancel. Leaving the Lobby while searching should do the same.
7. Confirm normal entry paths are unchanged: creating a harbor, joining by code, and clicking a public harbor in the list all still work exactly as before.

---

## Fleet Voyage: sail together as one fleet

### What it actually does, in plain words

Fleet Voyage is a cooperative way to sail a Horizon Voyage. Two to four captains sail as one fleet against the voyage instead of against each other. Each captain still runs their own ship, purse, cargo, boons, modules, curios and origin. What the fleet shares is a Fleet Treasury of Gold, one Imperial Assessment for the whole fleet, the Red Sails pirate threat, and a set of Fleet Talents. The fleet wins or loses together.

It is not a separate choice in the Lobby. It is a charter the host of a Horizon harbor makes before the voyage begins, and it exists only on a server that has switched it on. The full rules are in [FLEET_PLAN.md](FLEET_PLAN.md).

### Where to find it and how to use it

1. **The server must have it switched on.** Whoever runs the server sets `FLEET_ENABLED=1` (the local `.env`, or the service's variables in production) and restarts it. With the switch off, no Fleet screen appears anywhere.
2. **Open Chart a Harbor in the Lobby.** Sail Alone, the Daily Voyage and Quick Start Match harbors can never sail as a fleet.
3. **Choose Horizon Voyage and turn on Shared Sea Chart.** The switch sits under the seal picker and is off by default. It cannot be changed once the harbor exists, so a harbor charted without it must be charted again.
4. **Bring two to four captains into the harbor.** A harbor has no seat limit of its own, but a chartered fleet with five or more captains cannot set sail until the extra captains leave.
5. **As host, charter the fleet before starting.** The Fleet dock sits in the header, at the right end of the line that lists the captains. Press **Charter as a Fleet** there.
6. **Set up the fleet.** **Set up the Fleet** opens the roles and Ensign dialog. Each captain may claim one Fleet Role, and no two captains hold the same one. The host picks the Fleet Ensign: only Ensign I is open at first, and each Fleet Triumph under an Ensign opens the next one on that tier.
7. **Start the voyage as usual.** The fleet forms from the captains in the harbor as the voyage begins.

### What you will actually see on screen

- Everything Fleet shows sits in one slim dock in the header, on the same line as the captains, so a fleet voyage keeps the same play area as any other harbor. Where that line runs short the dock gives up its words and keeps its icons and numbers.
- Before the charter, the host's dock shows Fleet Voyage, a **Charter as a Fleet** button and a book icon for the **How a fleet sails** guide, with a short pitch on wide screens. The guide opens as the same book as the Navigation Guide, one page per rule, picked from its contents list. Every other captain's dock reads "The host can charter", with no charter button; hovering it shows the full sentence.
- In a Horizon harbor charted without the Shared Sea Chart, the host's dock reads "Needs the Shared Sea Chart"; hovering it explains how to chart a harbor that can sail as a fleet. The other captains see nothing.
- When the harbor has fewer than two or more than four captains, the host's dock adds an amber "Two to four captains" chip.
- After the charter, every captain's dock shows the chosen Ensign, the roles taken, **Set up the Fleet** and the guide icon.
- During the voyage, the dock shows the Fleet Treasury and this leg's Fleet Tribute (as icons and numbers on a narrow screen), your role on a wide screen, a chip for this round's Formation, a Laid Up or ending chip when one applies, and a **Fleet** button. Tapping a chip opens the Fleet window.
- The **Fleet** button opens the Fleet window. On a laptop, a tablet or a phone held sideways its left side always shows how the fleet stands: this round's Formation and any laid up notice, the voyage's legs, the Fleet Treasury against this leg's Fleet Tribute with the Deposit field, Pardons left, Rescues, the Red Sails, Fleet Honor, the Ensign and the captains. On an upright phone that is the first page, **Fleet**.
- Beside it is one page for each kind of fleet business. **Orders** holds your role, its Fleet Order, and hunting the Red Sails or posting a bounty. **Trade** holds the Grand Commissions and, on Monsoon Season's final leg, the Imperial Audience. **Council** holds the Fleet Tiding ballot and the Fleet Talents. **Log** holds the Fleet log, newest first.
- A red dot marks a page where something waits for you now, and the **Fleet** button carries the same dot. The window opens on that page.
- A refusal that arrives while no Fleet window is open appears as a message card, like the rest of the harbor's notices.
- In Chinese the mode is 同舟航程, the charter button is 组建船队, and the fleet is 船队.

### Step by step: how to confirm it is working

You need two to four accounts, for example a second browser or a private window.

1. Open `/api/fleet` on the server. Confirm it reports `{"enabled":true}`.
2. As the first captain, chart a Horizon Voyage harbor with Shared Sea Chart on. Confirm the Fleet dock with a **Charter as a Fleet** button appears at the right end of the line that lists the captains.
3. As a second captain, join by code. Confirm your dock says the host can charter, with no charter button.
4. As host, press **Charter as a Fleet**. Confirm both captains' docks change to show the Ensign, the roles taken and **Set up the Fleet**. Open **Set up the Fleet**, claim a different role as each captain, and pick Ensign I as host. Confirm both captains see the same roles and Ensign.
5. Start the voyage. Confirm both captains see the dock's Fleet Treasury and Fleet Tribute while the Sea Chart keeps its full height, and that the **Fleet** button opens the Fleet window with its Orders, Trade, Council and Log pages.
6. Open the Fleet dialog and deposit some Gold. Confirm your purse falls by that amount and the Fleet Treasury rises by it on both screens.
7. Reload a page mid voyage. Confirm the Fleet dock and the Fleet log come back as they were.
8. Chart a Horizon harbor with Shared Sea Chart off. Confirm the host's dock says it needs the Shared Sea Chart and offers no charter.
9. Bring a fifth captain into a chartered harbor and press **Start the Voyage**. Confirm the voyage does not start and the message asks the extra captains to leave.
10. With the switch off, confirm no Fleet screen appears in any harbor and every harbor behaves exactly as before.

---

## Quick reference: what to watch for, side by side

| Feature                 | Who sees it                                                                                                               | Where it shows up                                                                                                                                                                                                                                              | How often it can happen                                                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The Harbor Pulse        | Everyone, but silently                                                                                                    | Only visible as a subtle price shift on the Port Purchase board, no message card or chat message at all                                                                                                                                                        | Every round from Round 2 onward, recalculated fresh each time                                                                                                |
| Word on the Docks       | Everyone, but the winner sees something different from everyone else                                                      | A message card for every captain (a ledger card and Gold plus 25 for the winner, one naming the winner for everyone else), plus one shared chat message for the whole harbor                                                                                   | Once per voyage, whoever gets there first                                                                                                                    |
| Tidewatch Alerts        | Everyone, identically                                                                                                     | A message card for every captain in the harbor, plus one shared chat message, plus one extra card on the Port Purchase board from then on                                                                                                                      | Once per voyage, the moment the harbor's combined Reputation crosses 500                                                                                     |
| Convoy Ventures         | Only contributors get a message card, but everyone sees the shared chat message either way                                | A progress bar per open venture in the Dues tab of the Hold panel, a message card on fill, failure, or cancellation for contributors, a shared chat message for the whole harbor, and a locked out post form once the voyage's one venture is spent            | Only one venture can ever fill per voyage, harbor wide; once that happens every other open venture is canceled and posting is disabled until a fresh voyage  |
| Backing                 | Every captain sees every outstanding loan, not just the two directly involved                                             | A "Loans You Could Back" section on the Settlement screen, and each backer's own Gold and Reputation totals updating silently the moment a backed loan settles                                                                                                 | Any time a loan is outstanding, until it is repaid or backed by someone; one backer per loan, and it clears automatically at the end of every voyage         |
| Bequest Routing         | Only the bankrupt lender chooses it; only the redirect target sees the eventual Gold                                      | A "Send repayment to" dropdown per loan on the Bankruptcy screen's Silent Partner section                                                                                                                                                                      | Any time you are bankrupt with an outstanding loan still owed to you; changeable at any point before that loan is actually repaid                            |
| Harbor Watch            | Everyone sees the "muted" tag; only the muted captain sees the disabled chat input                                        | A speaker icon on the Harbor Roster (host only), a "muted" tag on the roster row, and a disabled chat input for the muted captain                                                                                                                              | Toggled by the host at any time; clears automatically when the host restarts the voyage                                                                      |
| Colorblind Safe Palette | Entirely personal; nobody else in the harbor sees your choice                                                             | Goods colors in Settings, and every place a good's name is shown in color everywhere else                                                                                                                                                                      | Toggled at any time, remembered on your own device across harbors and sessions                                                                               |
| The crew at a glance    | Everyone in the harbor, identically                                                                                       | A row per captain in the Crew panel, and a face per captain beside the forward button; a solo voyage has neither                                                                                                                                               | Continuously, from the moment you enter the harbor                                                                                                           |
| Sail Alone              | Only the captain who starts it; nobody else can join                                                                      | A Sail Alone button beside Chart a Harbor in the Lobby, and a solo voyage that begins at once with no ready bar and no Barter step                                                                                                                             | Any time you want a private voyage; a solo voyage is always Horizon and has its own tier choice                                                              |
| The Sea Chart           | Everyone in the voyage charts their own leg, though the harbor sails together                                             | The first screen of every Horizon round, with port cards, traits, Tiding markers, and the waters ahead preview; Set Sail files the harbor's ready vote                                                                                                         | Every round of a Horizon Voyage, before the Boon draft                                                                                                       |
| Tiding                  | Only the captain who answers it, since each captain has their own chart                                                   | A card on the Sea Chart after choosing a marked port, a resolved line that stays for the round, and entries in the round log                                                                                                                                   | At most once per round, on some rounds; each chart marks a story at most once                                                                                |
| Burden                  | Only the captain who carries it                                                                                           | An entry in the Ship panel, and the Temple's rites to lift one                                                                                                                                                                                                 | Whenever a Fair Winds Assessment fails, or a Tiding lays one; lifted by an Assessment end, a Temple rite, or a Tiding                                        |
| Imperial Assessment     | Every captain in the voyage, which on a solo voyage means just you                                                        | The next Assessment's card in the Hold panel, the Assessment report in the round log after maintenance, and the curio draft when you pass a leg that is not the last                                                                                           | On the final round of every leg: rounds 4 and 8 on Fair Winds, 4, 8 and 12 on Open Waters, 6, 12 and 16 on Monsoon Season                                    |
| Jade Curio              | Only the captain who keeps it                                                                                             | An entry in the Ship panel, and a three card draft, or two under Seal VII, after passing an Assessment on a leg that is not the last                                                                                                                           | One draft for each leg you pass before the final one; twenty three curios exist, and each draft offers three from whatever is left, or two under Seal VII    |
| Trade Line              | Only the captain who builds one                                                                                           | A line badge on every boon and module card, and on every Jade Curio card that belongs to a line, in the draft and the Shipyard, and a Trade Lines section in the Ship panel listing all seven lines, how many are lit out of seven, and each lit line's reward | Counted continuously for the whole voyage; two pieces light the first bonus, three light the capstone, and a boon's piece lasts only for its round           |
| Captain Origin          | Only the captain who picks it, though every captain in the harbor has their own picker                                    | A row of origin cards on the Welcome screen of a Horizon harbor or in the Sail Alone dialog, locked cards naming the Renown they need, the starting funds preview, and an Origin row in the Ship panel                                                         | Once before each voyage; each captain picks their own, and two may pick the same one                                                                         |
| Jade Seal               | Every captain in the voyage; one setting for the whole harbor                                                             | A picker in Chart a Harbor and the Sail Alone dialog, a detail card listing the stack and its Renown bonus, a Seal pill on the harbor card, and a line in the Ship panel and the ending                                                                        | Chosen once per voyage; each seal stacks on every lower one, and a completed voyage opens the next seal on that tier                                         |
| The Almanac             | Only the captain whose book it is                                                                                         | Open the Almanac on the Captain's Legacy card: seven tabs of pages, Seen and Used marks, the Renown schedule, and the last fifty voyages                                                                                                                       | Always available; pages open as Renown rises, and marks arrive as content is offered and chosen                                                              |
| Daily Voyage            | Every captain, with a board limited to the captains they have sailed with                                                 | A Lobby card with the day's waters, origin, first Assessment, and one attempt note; The Daily Board dialog; and the ending panel in place of a restart                                                                                                         | One attempt per UTC day; resumable but never restartable, with a new voyage at each UTC day                                                                  |
| Shared Sea Chart        | Every captain in a Horizon harbor that turns it on                                                                        | A Shared Sea Chart switch in Chart a Harbor, a Shared Sea Chart pill on the harbor card, and the same port cards and Tiding markers for the whole harbor                                                                                                       | Chosen when the harbor is created; markets, orders, drafts, and Assessments stay personal to each captain                                                    |
| Partial Sight           | Every captain in the same ongoing harbor sees each other's banded cargo; own and finished or bankrupt captains stay exact | The Partial Sight pill and banded cargo ranges in another captain's detail popup, and the Partial Sight notice replacing artisans, modules, and log                                                                                                            | Whenever you open an ongoing captain's detail popup in your harbor; exact again once they are bankrupt or at the endgame screen                              |
| House Rally             | Everyone in a multiplayer Horizon harbor sees the entry; qualifying captains see the Endgame badge                        | A House Rally entry in the Ship panel whenever a strict majority share one Captain Origin, and a "House Rally +10%" badge on the Endgame screen for captains whose Origin matched                                                                              | Live while origins are chosen and through the voyage; the 10 percent Renown bonus applies once at voyage conclusion, and only in multiplayer Horizon voyages |
| Ages of the Ledger      | Everyone, identically, on the shared UTC clock                                                                            | A line in the Lobby's Daily Voyage card and an entry in the Ship panel, matching hint lines in Barter and Broker's Favor, log lines when an Age bonus fires, and an "Age of the Lender +N" Endgame badge when bonus Renown was banked                          | Continuously; the active Age changes every 14 days on a fixed UTC schedule cycling Lender, Trader, and Broker, with per voyage caps on Lender and Trader     |
| Captain's Rival         | Only the two captains comparing each other while seated in the same harbor                                                | A compact Captain's Rival line on the Captain's Legacy card inside another captain's detail popup, shown only when the pair has finished at least one voyage together                                                                                          | One meeting recorded for every pair of honest captains at each voyage conclusion; ties count as meetings only, and forged finishers are excluded entirely    |
| Quick Start Match       | Only the captain who presses the button; the harbor they join sees them arrive normally                                   | An opt in Quick Start button, first among the ways to set out in the Lobby, giving way to a searching message and a Cancel button while queued                                                                                                                 | Any time in the Lobby; fills into an open public harbor with room below four members, or pairs two waiting captains into a fresh Quick Start Harbor          |
| Fleet Voyage            | Two to four captains in a chartered Horizon harbor, identically                                                           | A Fleet dock in the harbor's header, at the end of the line that lists the captains, before and during the voyage, and the Fleet window it opens                                                                                                               | Chartered once before each voyage by the host, on a server with `FLEET_ENABLED` switched on                                                                  |
| Bilingual Harbor        | Entirely personal; each captain picks their own language                                                                  | A language button on the sign in screen, and Language in Settings everywhere else, with every screen, dialog, tooltip, notification, and content table following it                                                                                            | Switched at any time, even mid round; remembered on your own device across harbors and sessions                                                              |

---

## Status: what exists in the game right now versus what is not coming

This document covers the sixteen manifest systems that exist in the game as of this writing, plus direct barter offers and the Harbor Office, which sit outside the manifest, the ten Horizon Plan features described above, and Fleet Voyage, which is built outside both plans. Two manifest entries are not coming, so please do not go looking for those two. Everything else described here is built, so if you cannot find it, treat that as a bug worth reporting. The one exception is Fleet Voyage, which stays hidden on a server that has not switched it on.

The design source for all eighteen, with what each one does and why, now lives in [HARBOR_MANIFEST.md](HARBOR_MANIFEST.md) alongside this file. Where the two disagree, that file is right about intent and this one is right about what is actually playable.

**Built and playable right now:**

1. The Harbor Pulse
2. Word on the Docks
3. Tidewatch Alerts
4. Convoy Ventures
5. Backing
6. Partial Sight
7. Bequest Routing
8. House Rally
9. Ages of the Ledger
10. Captain's Rival
11. Harbor Watch
12. Colorblind Safe Palette
13. Quick Start Match
14. The crew at a glance (it replaced the Fleet Ticker)
15. Ledger Integrity Pass
16. Bilingual Harbor

**Built from the Horizon Plan (outside the harbor manifest):**

- Solo Voyages
- The Sea Chart
- Imperial Assessments
- Jade Curios
- Trade Lines
- Tidings
- Captain Origins
- Jade Seals
- The Almanac
- Daily Voyage

**Built outside both plans:**

- Fleet Voyage, the cooperative two to four captain mode switched on by the `FLEET_ENABLED` flag (see [FLEET_PLAN.md](FLEET_PLAN.md))

**Not coming, not pending:**

- **Trading Houses** (manifest entry 08) is superseded by Captain Origins, which does the same job one voyage at a time.
- **Voyage Chronicle** (manifest entry 12) is closed, because the Almanac now keeps the voyage record it proposed.

Every manifest entry is now resolved: sixteen shipped and two are not coming, and Fleet Voyage is built outside both plans. The open design questions recorded in the manifest are settled there too, alongside the as built notes for every feature described here.
