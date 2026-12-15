# Ledger Messages: Plan

Status: stages 0 to 2 built. Stage 3 waits for one release after stage 2 ships.

## The problem

The engine used to write each ledger line as an English sentence, which `src/lib/game/logText.ts` turned into Chinese at display time by matching it against 226 patterns. Reword a line, or add one without a pattern, and a Chinese player silently got English. Negative Gold balances did exactly this.

The fix was to record what happened (a message key plus its values) and write the sentence at display time. Fleet already works this way: `fleet/events.ts` and `fleet/text.ts`.

## Saves

**No save holds a ledger line, so this needs no migration.** The ledger lives only in the running page, capped at 500 lines. Loading a voyage starts it empty (`useGameSession.ts`), `GameState` has never had a field for it in any committed version, and no database table stores it.

Two things still need care.

**1. Tiding records are saved text.** `TidingRecord.result` and `resultZh` are finished sentences inside the save. They are built in `applyTidingEffects`, not from ledger lines. Leave both fields exactly as they are.

**2. Captains can run different versions at once.** Opening another captain's details asks that captain's browser for its last 30 ledger lines. After a deploy, one tab may be old and the other new.

| Sender | Receiver | What must happen                                                         |
| ------ | -------- | ------------------------------------------------------------------------ |
| New    | Old      | `logs` still arrives as English strings for the old tab's own translator |
| Old    | New      | No `entries`, so the new tab translates `logs` the old way               |
| New    | New      | The receiver reads `entries`, and uses `logs[i]` for any it cannot read  |

So `logs: string[]` stays on the wire and `entries` is added beside it. An old tab given objects in `logs` would crash. Entries come from another player's browser, so an unknown key or a bad value must fall back to the English string, never throw.

## Design

The engine records a line as a key and its values:

```ts
logs.push({
  key: "convoy.needGold",
  params: { need: amount, have: state.money },
});
```

One catalog (`logCatalog.ts`) holds every message: the kind of each value and a writer for each language.

```ts
"convoy.needGold": msg(
  { need: num, have: num },
  (p) => `❌ Need ${p.need} Gold to back that Convoy Venture, have ${p.have}`,
  (p) => `❌ 资助这项同舟投资需要 ${p.need} 金币，你只有 ${p.have}`,
),
```

The kinds (`logKinds.ts`) do two jobs. They type each key's values, so a wrong or missing value is a type error, and they check the values on a line that arrives from another captain. Goods, ports, artisans and other game names are passed as identifiers and named from the game's content tables, so nothing in the catalog depends on the old translator. Captain names are passed as plain text and never translated.

## Stages

Each stage leaves the game working and can be the last one for a while.

### Stage 0: safety net (built)

`scripts/tests/integration.ledger.ts`, part of `npm test`. It plays 3000 erratic voyages from fixed seeds, adds direct cases for the lines random play misses, and fails on English left in Chinese, Chinese in English, missing values and wrong plurals. When it was built it reached all 232 places that wrote a line, and 225 of the 226 patterns. The other pattern is for losing Reputation in a Tiding, which no Tiding does today.

It keeps no recorded fixture, so a balance change never breaks it. To prove a change leaves the wording alone, record every line in both languages before and after, then compare the two files:

```bash
npm run test:ledger -- --record before.txt
```

Each file is about 60 MB, so keep them outside the repository.

### Stage 1: plumbing, no line converted (built)

- `logEntry.ts` holds `LogLine` and the readers: `renderLog` for your own ledger, `renderShared` for another captain's. `logCatalog.ts` is empty.
- Every ledger array is typed `LogLine[]`.
- The captain detail reply sends `logs` and `entries`.
- The notification filter and Fleet's Shipyard header check read the rendered English. Compare the header by key once `lifecycle.ts` is converted.
- Tests read words through `english(logs)`, and cover an old reply, an unknown key and a bad value.

A transcript recorded before this stage matched one recorded after it, byte for byte.

TypeScript accepts a `string[]` where a `LogLine[]` is expected, so declare new ledger arrays as `LogLine[]`.

### Stage 2: convert the lines (built)

All 14 files now write keys. Transcripts were compared after each file and matched, apart from the three `announce` lines in `workers.ts`. That switch was always off in the game, so only tests could produce those lines, and it is gone.

The ledger suite now also checks that:

- every message, given every good, port, boon and so on, is worded completely: no missing values, no Chinese in its English and no English in its Chinese;
- every message in the catalog is written by some voyage or direct case, except `tiding.lostReputation`, since no Tiding takes Reputation today;
- no line is still written as a sentence.

While converting, each message's Chinese was also checked against what the old translator made of its English.

To add a line, add its message to `logCatalog.ts` and write its key. Leave `logText.ts` as it is. Its patterns read what older builds wrote, and a tab on an older build translates with its own copy, so no change here reaches it. That tab shows a new or reworded line in English until it reloads.

### Stage 3: remove the old translator, one release later

- Delete `logText.ts`, the tests that call it, and the string form of `LogLine`.
- Chat notification bubbles share the ledger's line type and are plain text, so `NotificationItem.lines` must still allow a string.
- A tab left open since before stage 2 sends only sentences, so a Chinese reader on the new build would see that captain's details in English until the old tab reloads.

## Done when

1. `npm run verify` and `npm run test:e2e` pass.
2. A transcript recorded before each stage still matches, in both languages.
3. Every catalog key that current content can produce is produced by the ledger sweep.
4. Tests cover an old reply, an unknown key and a bad value in the captain detail popup.

## Not included

Saved Tiding records, Fleet's event log, and screen text outside the ledger.
