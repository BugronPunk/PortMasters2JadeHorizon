// =====================================================================
// Unit tests for the boon and module draft flows in
// src/lib/game/engine.ts: swapBoonChoices, swapModuleChoices,
// handleModuleSelect and finalizeModuleSwap.
//
// effects.audit.ts already proves what each individual boon and module
// DOES once equipped. What had no coverage at all is the drafting
// machinery around that: the once per round swap limits, the Gold cost on
// the boon side versus the free reroll on the module side, and the two
// branch module select flow (install straight into a free slot, versus
// routing through module_swap when every slot is full).
//
// The pool bookkeeping in that second flow is the subtle part and is
// tested closely below. A direct install drops the picked module from the
// pool immediately because the pick is final, while a pick that still
// needs a slot freed leaves the pool alone until finalizeModuleSwap
// confirms it, so that backing out with "Back to Draft" still shows every
// original choice. Getting those two backwards would either duplicate a
// module or silently lose one from the draft.
//
// The last suite pins the pool reports both draft screens print
// (boonDraftPool, moduleDraftPool) and their wording, so the note that says
// why a pool is short always uses the draft's own numbers.
//
// Run with: npx tsx scripts/tests/unit.drafting.ts
// =====================================================================
import type { LogLine } from "../../src/lib/game/logEntry";
import { suite, test, assert, assertEqual, summary, english } from "./harness";
import {
  createInitialGameState,
  type GameState,
} from "../../src/lib/game/types";
import {
  boonDraftPool,
  swapBoonChoices,
  swapModuleChoices,
  handleModuleSelect,
  finalizeModuleSwap,
  hireWorker,
  moduleDraftPool,
  moduleSwapFreshCount,
  startBoonDrafting,
  startModuleDrafting,
} from "../../src/lib/game/engine";
import { MODULES_TIER0 } from "../../src/lib/game/constants";
import { guideText } from "../../src/lib/game/manual";
import {
  boonPoolLines,
  modulePoolLines,
} from "../../src/lib/i18n/draftPoolText";

const mod = (id: string) => MODULES_TIER0.find((m) => m.id === id)!;

function drafting(): GameState {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  startBoonDrafting(g, logs);
  return g;
}

suite("swapBoonChoices");

test("a swap costs 10 Gold and hands back a fresh set of choices", () => {
  const g = drafting();
  const logs: LogLine[] = [];
  const before = g.money;
  assert(g.boonChoices.length > 0, "setup: drafting should have dealt boons");
  const firstBatch = g.boonChoices.map((b) => b.id);

  swapBoonChoices(g, logs);
  assertEqual(g.money, before - 10, "a boon swap should cost 10 Gold");
  assert(g.boonChoices.length > 0, "a fresh set of boons should be dealt");
  assert(
    g.boonChoices.every((b) => !firstBatch.includes(b.id)),
    "a swapped boon batch must not repeat the batch it replaced",
  );
  assert(g.boonSwapUsed, "the once per round flag should be set");
});

test("only one swap per round, and the second attempt costs nothing", () => {
  const g = drafting();
  const logs: LogLine[] = [];
  swapBoonChoices(g, logs);
  const afterFirst = g.money;

  swapBoonChoices(g, logs);
  assertEqual(
    g.money,
    afterFirst,
    "a second swap in the same round must not charge again",
  );
});

test("a captain who cannot afford the fee keeps their Gold and their choices", () => {
  const g = drafting();
  const logs: LogLine[] = [];
  g.money = 9;
  const choicesBefore = g.boonChoices.map((b) => b.id).join(",");

  swapBoonChoices(g, logs);
  assertEqual(g.money, 9, "an unaffordable swap must not charge");
  assert(!g.boonSwapUsed, "and must not burn the once per round swap");
  assertEqual(
    g.boonChoices.map((b) => b.id).join(","),
    choicesBefore,
    "the original choices must remain on the table",
  );
});

test("the swap allowance resets when a new round's drafting begins", () => {
  const g = drafting();
  const logs: LogLine[] = [];
  swapBoonChoices(g, logs);
  assert(g.boonSwapUsed, "setup: the swap should be spent");

  startBoonDrafting(g, logs);
  assert(
    !g.boonSwapUsed,
    "a new round's drafting should restore the swap allowance",
  );
});

suite("swapModuleChoices");

test("rerolling the module pool is free, unlike the boon swap", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  startModuleDrafting(g);
  const before = g.money;
  const firstBatch = (g._draftChoices ?? []).map((m) => m.id);

  swapModuleChoices(g, logs);
  assertEqual(g.money, before, "a module reroll must not cost Gold");
  assert(g.moduleSwapUsed, "the once per round flag should be set");
  assert(
    (g._draftChoices?.length ?? 0) > 0,
    "a fresh pool should have been rolled",
  );
  assert(
    (g._draftChoices ?? []).every((m) => !firstBatch.includes(m.id)),
    "a swapped module batch must not repeat the batch it replaced",
  );
});

test("refuses to reroll before any modules have been drafted", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g._draftChoices = undefined;

  swapModuleChoices(g, logs);
  assert(
    !g.moduleSwapUsed,
    "with nothing drafted yet there is nothing to swap, so the allowance stays",
  );
});

test("only one reroll per round", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  startModuleDrafting(g);
  swapModuleChoices(g, logs);

  const poolAfterFirst = (g._draftChoices ?? []).map((m) => m.id).join(",");
  swapModuleChoices(g, logs);
  assertEqual(
    (g._draftChoices ?? []).map((m) => m.id).join(","),
    poolAfterFirst,
    "a second reroll in the same round must leave the pool alone",
  );
});

suite("handleModuleSelect :: a free slot installs immediately");

test("picking with a slot free equips the module and closes the draft", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g._draftChoices = [mod("smugglers_hold"), mod("bulk_hauler")];

  handleModuleSelect(g, 0, logs);
  assertEqual(g.equippedModules.length, 1, "the module should be installed");
  assertEqual(
    g.equippedModules[0].id,
    "smugglers_hold",
    "and it should be the one that was picked",
  );
  assertEqual(g.phase, 4, "the draft should hand back to the shipyard");
});

test("a finalised pick leaves the pool, so it cannot be taken twice", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 2;
  g._draftChoices = [mod("smugglers_hold"), mod("bulk_hauler")];

  handleModuleSelect(g, 0, logs);
  assert(
    !(g._draftChoices ?? []).some((m) => m.id === "smugglers_hold"),
    "a directly installed module should be removed from the pool",
  );
  assert(
    (g._draftChoices ?? []).some((m) => m.id === "bulk_hauler"),
    "but the choices not taken should remain",
  );
});

test("an index that is not in the pool is ignored rather than throwing", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g._draftChoices = [mod("smugglers_hold")];

  handleModuleSelect(g, 7, logs);
  assertEqual(g.equippedModules.length, 0, "nothing should be installed");
  assertEqual(g.phase, 0, "and the phase should be left alone");
});

test("installing carries the module's own ship penalties with it", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g._draftChoices = [mod("bulk_hauler")];

  handleModuleSelect(g, 0, logs);
  assertEqual(
    g.shipUpgradePenalty,
    15,
    "Bulk Hauler Rigging should add its upgrade penalty on install",
  );
});

suite("handleModuleSelect :: a full ship routes through module_swap");

test("picking with every slot full defers to the swap screen", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g.equippedModules = [mod("tax_evasion")];
  g._draftChoices = [mod("smugglers_hold"), mod("bulk_hauler")];

  handleModuleSelect(g, 0, logs);
  assertEqual(
    g.phase,
    "module_swap",
    "a full ship should route to the slot choosing screen",
  );
  assertEqual(
    g._newModule?.id,
    "smugglers_hold",
    "the pending pick should be remembered",
  );
  assertEqual(
    g.equippedModules.length,
    1,
    "nothing should be installed until a slot is actually chosen",
  );
});

test("a pending pick stays in the pool so backing out loses nothing", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g.equippedModules = [mod("tax_evasion")];
  g._draftChoices = [mod("smugglers_hold"), mod("bulk_hauler")];

  handleModuleSelect(g, 0, logs);
  assert(
    (g._draftChoices ?? []).some((m) => m.id === "smugglers_hold"),
    "an unconfirmed pick must remain on offer, since the captain may back out",
  );
});

suite("finalizeModuleSwap");

test("confirming a slot installs the pending module over the old one", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g.equippedModules = [mod("tax_evasion")];
  g._draftChoices = [mod("smugglers_hold")];
  handleModuleSelect(g, 0, logs);

  finalizeModuleSwap(g, 0, logs);
  assertEqual(g.equippedModules.length, 1, "the ship should still hold one");
  assertEqual(
    g.equippedModules[0].id,
    "smugglers_hold",
    "and it should now be the newly chosen module",
  );
  assertEqual(g.phase, 4, "the flow should hand back to the shipyard");
  assertEqual(g._newModule, undefined, "the pending pick should be cleared");
});

test("a confirmed swap finally removes the module from the pool", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g.equippedModules = [mod("tax_evasion")];
  g._draftChoices = [mod("smugglers_hold"), mod("bulk_hauler")];
  handleModuleSelect(g, 0, logs);

  finalizeModuleSwap(g, 0, logs);
  assert(
    !(g._draftChoices ?? []).some((m) => m.id === "smugglers_hold"),
    "once confirmed, the pick should leave the pool",
  );
  assert(
    (g._draftChoices ?? []).some((m) => m.id === "bulk_hauler"),
    "the untaken choice should survive",
  );
});

test("swapping out a module reverses the penalty it was carrying", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g._draftChoices = [mod("bulk_hauler")];
  handleModuleSelect(g, 0, logs);
  assertEqual(g.shipUpgradePenalty, 15, "setup: the penalty is applied");

  g._draftChoices = [mod("smugglers_hold")];
  handleModuleSelect(g, 0, logs);
  finalizeModuleSwap(g, 0, logs);
  assertEqual(
    g.shipUpgradePenalty,
    0,
    "removing Bulk Hauler Rigging should take its penalty away with it",
  );
});

test("finalising with no pending pick changes nothing", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g.equippedModules = [mod("tax_evasion")];
  g._newModule = undefined;

  finalizeModuleSwap(g, 0, logs);
  assertEqual(
    g.equippedModules[0].id,
    "tax_evasion",
    "the equipped module must not be disturbed",
  );
  assertEqual(g.phase, 0, "and the phase should be left alone");
});

suite("module draft: no duplicates, honest swaps on a thin pool");

test("handleModuleSelect ignores a module the captain already has installed", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 2;
  // The captain already has smugglers_hold equipped.
  g.equippedModules = [mod("smugglers_hold")];
  // The draft mistakenly contains it again (simulates the stale pool scenario).
  g._draftChoices = [mod("smugglers_hold"), mod("bulk_hauler")];

  handleModuleSelect(g, 0, logs);
  assertEqual(
    g.equippedModules.length,
    1,
    "installing a module that is already equipped must be silently rejected",
  );
  assertEqual(
    g.equippedModules[0].id,
    "smugglers_hold",
    "the original equipped module must be unchanged",
  );
});

// A Horizon draft at Renown 1 opens five tier 0 modules: the eight in the
// table minus the three the Almanac holds back. That is the thinnest pool a
// captain meets, so it is where a swap runs short of new modules.
const horizonRenownOne = (): GameState =>
  createInitialGameState(0, 1, 0, undefined, { mode: "horizon" });

test("a swap deals every new module before keeping any from the last batch", () => {
  const g = horizonRenownOne();
  const logs: LogLine[] = [];
  g.shipLevel = 2;
  startModuleDrafting(g);
  const first = (g._draftChoices ?? []).map((m) => m.id);
  assertEqual(first.length, 3, "setup: the first draft deals a full batch");
  assertEqual(
    moduleSwapFreshCount(g),
    2,
    "setup: two of the five modules are not on the table",
  );

  swapModuleChoices(g, logs);
  const second = (g._draftChoices ?? []).map((m) => m.id);
  assertEqual(second.length, 3, "the swap still deals a full batch");
  assertEqual(
    second.filter((id) => !first.includes(id)).length,
    2,
    "both modules the captain had not seen must be in the new batch",
  );
  assert(
    g.moduleSwapUsed,
    "a swap that dealt something new spends the allowance",
  );
  assert(
    english(logs).some(
      (l) =>
        l === "🔄 Swapped Module Choices: 2 new, 1 kept from the last batch",
    ),
    "the log must say how much of the batch is new, not call it a fresh batch",
  );
});

test("with nothing new to deal, the swap is refused and the allowance kept", () => {
  const g = horizonRenownOne();
  const logs: LogLine[] = [];
  g.shipLevel = 2;
  // Two installed leave exactly three draftable modules, all on the table.
  g.equippedModules = [mod("bulk_hauler"), mod("artisans_workshop")];
  startModuleDrafting(g);
  const before = (g._draftChoices ?? []).map((m) => m.id).join(",");
  assertEqual(
    moduleSwapFreshCount(g),
    0,
    "setup: nothing new is left to draft",
  );

  swapModuleChoices(g, logs);
  assertEqual(
    (g._draftChoices ?? []).map((m) => m.id).join(","),
    before,
    "the batch on the table must stay as it was",
  );
  assert(!g.moduleSwapUsed, "a refused swap must not spend the allowance");
  assert(
    english(logs).includes("❌ No other modules are available to swap in yet"),
    "the refusal must say why",
  );
  assert(
    (g._draftChoices ?? []).every(
      (m) => !g.equippedModules.some((eq) => eq.id === m.id),
    ),
    "a draft never offers a module the captain already has installed",
  );
});

test("a classic draft has enough modules that a swap is always entirely new", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 2;
  startModuleDrafting(g);
  const first = (g._draftChoices ?? []).map((m) => m.id);
  swapModuleChoices(g, logs);
  assert(
    (g._draftChoices ?? []).every((m) => !first.includes(m.id)),
    "a classic swap must not repeat the batch it replaced",
  );
  assert(
    english(logs).includes("🔄 Swapped Module Choices for a fresh batch"),
    "an entirely new batch keeps the fresh batch message",
  );
});

// The draft screens print what a draft can deal and why the rest is
// missing, read from these reports. A short pool is the voyage's rule
// (tiers, Renown, installed modules, a boon's own condition), and the note
// has to say so in the same numbers the draft itself uses.
suite("draft pool notes: what a draft can deal and why");

test("a Renown 1 Horizon module draft names the Renown locks and the later legs", () => {
  const g = createInitialGameState(0, 1, 0, "open_waters", {
    mode: "horizon",
  });
  const pool = moduleDraftPool(g);
  assertEqual(pool.total, 17, "every module in the game");
  assertEqual(pool.offerable, 5, "nine founding modules minus four locks");
  assertEqual(
    pool.renownLocked
      .map((r) => `${r.module.id}@${r.level}`)
      .sort()
      .join(","),
    "mulberry_deck@8,salvage_crane@2,smugglers_hold@4,tax_evasion@4",
    "the four founding modules behind Renown",
  );
  assertEqual(
    pool.later.map((t) => `${t.count}@leg${t.leg}`).join(","),
    "4@leg2,4@leg3",
    "the later tiers open with legs two and three",
  );
  const en = modulePoolLines(pool, "en").join(" ");
  assert(
    en.includes("Salvage Crane opens at Renown 2") &&
      en.includes("Smuggler's Hold and Tax Evasion Ledger open at Renown 4"),
    `the English note names each lock: ${en}`,
  );
});

test("an installed module leaves the count and is named in the note", () => {
  const g = createInitialGameState(0, 1, 0, "open_waters", {
    mode: "horizon",
  });
  g.shipLevel = 2;
  g.equippedModules = [mod("bulk_hauler")];
  const pool = moduleDraftPool(g);
  assertEqual(pool.offerable, 4, "one fewer once installed");
  assertEqual(pool.installed[0]?.id, "bulk_hauler", "named as installed");
  // The note's count is the draft's own: a first draft and a swap between
  // them show every module the note counts.
  startModuleDrafting(g);
  const seen = new Set((g._draftChoices ?? []).map((m) => m.id));
  swapModuleChoices(g, []);
  for (const m of g._draftChoices ?? []) seen.add(m.id);
  assertEqual(seen.size, pool.offerable, "draft and swap cover the count");
});

test("a classic draft has no Renown locks and opens later tiers by round", () => {
  const g = createInitialGameState(0, 1, 0, "open_waters");
  const pool = moduleDraftPool(g);
  assertEqual(pool.offerable, 9, "all nine founding modules");
  assertEqual(pool.renownLocked.length, 0, "Renown gates only Horizon");
  assertEqual(
    pool.later.map((t) => `${t.count}@r${t.round}:${t.leg}`).join(","),
    "4@r4:null,4@r8:null",
    "classic tiers open on their charter rounds",
  );
  const fair = moduleDraftPool(createInitialGameState(0, 1, 0, "fair_winds"));
  assertEqual(
    fair.later.every((t) => t.round === null),
    true,
    "a classic Fair Winds voyage never opens a later tier",
  );
  assert(
    modulePoolLines(fair, "en").includes(
      "8 more never come up in this voyage.",
    ),
    "the note says so",
  );
});

test("the boon note counts what the draft can deal and names the waiting boons", () => {
  const g = createInitialGameState(0, 1, 0, "open_waters", {
    mode: "horizon",
  });
  g.money = 100;
  let pool = boonDraftPool(g);
  assertEqual(pool.total, 18, "every boon in the game");
  assertEqual(pool.offerable, 9, "ten founding boons minus one waiting");
  assertEqual(
    pool.waitsForArtisan?.id,
    "artisan_inspiration",
    "waits for an artisan",
  );
  assertEqual(pool.rareLoan?.id, "emergency_loan", "rare with a full purse");
  hireWorker(g, "weaver", []);
  g.money = 20;
  pool = boonDraftPool(g);
  assertEqual(pool.offerable, 10, "an artisan aboard opens the tenth");
  assertEqual(pool.waitsForArtisan, null, "no longer waiting");
  assertEqual(pool.rareLoan, null, "a thin purse makes the loan common");
});

test("every note reads in one language only", () => {
  const states = [
    createInitialGameState(0, 1, 0, "open_waters", { mode: "horizon" }),
    createInitialGameState(0, 1, 0, "fair_winds"),
    createInitialGameState(0, 1, 0, "monsoon", { mode: "horizon" }),
  ];
  states[0].equippedModules = [mod("bulk_hauler"), mod("silk_monopoly")];
  for (const g of states) {
    const zh = [
      ...boonPoolLines(boonDraftPool(g), "zh", true),
      ...modulePoolLines(moduleDraftPool(g), "zh"),
    ].join("");
    const en = [
      ...boonPoolLines(boonDraftPool(g), "en", true),
      ...modulePoolLines(moduleDraftPool(g), "en"),
    ].join(" ");
    assert(!/[A-Za-z]{3,}/.test(zh), `Chinese note keeps English: ${zh}`);
    assert(!/[\u3400-\u9fff]/.test(en), `English note holds Chinese: ${en}`);
  }
});

test("the rules guide explains drafts and swaps in both languages", () => {
  const horizon = guideText("open_waters", "horizon");
  assert(horizon.includes("Boon Draft"), "boons have their own section");
  assert(
    horizon.includes("the later tiers open on rounds 5 and 9"),
    "the guide names when the later tiers arrive",
  );
  assert(
    horizon.includes("Installed modules never return to a draft"),
    "installed modules are explained",
  );
  assert(
    horizon.includes("A swap costs 10 Gold"),
    "the boon swap price is explained",
  );
  const classic = guideText("fair_winds");
  assert(
    classic.includes("no later tier ever opens in these waters"),
    "a Fair Winds voyage says the later tiers never open",
  );
  const zh = guideText("open_waters", "horizon", false, "zh");
  assert(zh.includes("福缘抽取"), "the Chinese guide has the boon section");
  assert(
    zh.includes("后续档位在第 5、9 回合开放"),
    "the Chinese guide names the tier rounds",
  );
  assert(
    zh.includes("已装备的船只模块不会再出现"),
    "the Chinese guide explains installed modules",
  );
});

const ok = summary();
process.exit(ok ? 0 : 1);
