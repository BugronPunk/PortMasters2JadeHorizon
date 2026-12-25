# Ledger Messages

Status: built.

## The problem

The engine originally wrote each ledger line as an English sentence, and a separate translator turned it into Chinese at display time by matching 226 patterns. Rewording a line, or adding one without a matching pattern, silently left Chinese players with English. Negative Gold balances did exactly this.

The fix records what happened as a message key plus its values, then writes the sentence at display time.

## Design

The engine pushes a key and its values:

```ts
logs.push({
  key: "convoy.needGold",
  params: { need: amount, have: state.money },
});
```

`src/lib/game/logCatalog.ts` holds every message, the kind of each value, and a writer for English and Chinese:

```ts
"convoy.needGold": msg(
  { need: num, have: num },
  (p) => `❌ Need ${p.need} Gold to back that Convoy Venture, have ${p.have}`,
  (p) => `❌ 资助这项同舟投资需要 ${p.need} 金币，你只有 ${p.have}`,
),
```

The kinds in `logKinds.ts` type every key's values so a missing or wrong value is a type error, and validate values on a line that arrives from another captain. Goods, ports, artisans, and other game names are passed as identifiers and named from the content tables, so the catalog does not depend on copied display text. Captain names are plain text.

`logEntry.ts` renders lines: `renderLog` for your own ledger, `renderShared` for another captain's.

## Across clients

Opening another captain's details asks their browser for its last 30 ledger lines. A tab on an older build may not match the current catalog, so the reply carries both forms:

| Sender | Receiver | Result                                                                      |
| ------ | -------- | --------------------------------------------------------------------------- |
| New    | Old      | `logs` carries English strings for the old tab                              |
| Old    | New      | No `entries`; the new tab shows the English `logs`                          |
| New    | New      | The receiver reads `entries` and uses `logs[i]` for any line it cannot read |

Line and value checks on received entries keep an unknown key or a bad value from throwing; it falls back to the English line.

## Saves and related text

- **No save holds the ledger.** It lives in the running page, capped at 500 lines, and starts empty when a voyage loads.
- **Tiding records are saved sentences.** `TidingRecord.result` and `resultZh` in `src/lib/game/types.ts` are finished sentences built by the Tiding code, not ledger lines, and are stored in the save as before.
- **Fleet's event log and screen text** are separate from the ledger catalog.

## Adding a line

Add the message to `logCatalog.ts`, recording the kind of each value and both language writers, then push its key from the engine. A tab on an older build shows a new or reworded line in English until it reloads.

## Verification

`npm run test:ledger` (`scripts/tests/integration.ledger.ts`) plays 3000 erratic seeded voyages and runs direct cases for the lines random play misses. It checks that:

- every catalog message, given every good, port, boon, and other named entity, is complete: no missing values, no Chinese in its English, no English in its Chinese, and correct plurals;
- every message in the catalog is written by some voyage or direct case, except `tiding.lostReputation`, which exists for a future Reputation penalty Tiding that no current content produces;
- no ledger line is still written as a plain sentence.

It keeps no recorded fixture, so balance changes do not break it. To prove a wording change leaves existing output alone, record a transcript before and after with `npm run test:ledger -- --record before.txt` and compare the files. Each is about 60 MB, so keep them outside the repository.
