import { suite, test, assert, assertEqual, summary } from "./harness";
import { mock } from "node:test";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TooltipProvider } from "../../src/components/ui/tooltip";
import { CaptainLegacyCard } from "../../src/components/portmasters/CaptainLegacyCard";
import { uiString } from "../../src/lib/i18n/strings";
import { useAlmanacDiscoveries } from "../../src/lib/useAlmanacDiscoveries";
import { createRng, type Rng } from "../../src/lib/game/rng";
import {
  WORKER_TYPES,
  BOONS,
  CURIOS,
  MODULES,
} from "../../src/lib/game/constants";
import type { Difficulty } from "../../src/lib/game/difficulty";
import {
  createInitialGameState,
  type GameState,
} from "../../src/lib/game/types";
import * as E from "../../src/lib/game/engine";
import {
  DEFAULT_LEGACY_SUMMARY,
  levelForRenownXP,
  parseStatsByDifficulty,
  recordVoyageInStats,
  renownPayout,
  renownProgress,
  renownStartingGoldBonus,
  sealsUnlockedFor,
  xpRequiredForLevel,
  type StatsByDifficulty,
} from "../../src/lib/game/legacy";
import { sealRenownMultiplier } from "../../src/lib/game/seals";
import { renownMultiplierFor } from "../../src/lib/game/difficulty";
import { houseRallyBonusMultiplier } from "../../src/lib/game/houseRally";
import { applyCheckIn, checkInStatus } from "../../src/lib/game/checkin";
import { crownWinner } from "../../src/lib/game/conclusion";
import { qualifyingMerits } from "../../src/lib/game/merits";
import {
  bulkEligibility,
  canModerate,
  type ModerationAction,
  type Role,
} from "../../src/lib/admin/rules";
import {
  ensignRenownMultiplier,
  fleetEnsignsUnlockedFor,
} from "../../src/lib/game/fleet/ensigns";
import {
  applyFleetRejoin,
  settlementBills,
  settlementWages,
} from "../../src/lib/game/fleet/captain";
import { createFleetState, layUpCaptain } from "../../src/lib/game/fleet/state";
import { planFleetSettlement } from "../../src/lib/game/fleet/settlement";
import type { FleetRoleId } from "../../src/lib/game/fleet/names";

const pick = <T>(rng: Rng, xs: readonly T[]) =>
  xs[Math.floor(rng() * xs.length)];
const int = (rng: Rng, lo: number, hi: number) =>
  lo + Math.floor(rng() * (hi - lo + 1));
const TIERS: readonly Difficulty[] = ["fair_winds", "open_waters", "monsoon"];

suite("Renown");

test("every XP total up to level 41 stands at the level the ladder says", () => {
  // Each level asks 100 XP more than the one before it.
  let level = 1;
  let floor = 0;
  for (let xp = 0; xp <= 82000; xp++) {
    if (xp === floor + 100 * level) {
      floor = xp;
      level++;
    }
    const p = renownProgress(xp);
    if (
      levelForRenownXP(xp) !== level ||
      p.level !== level ||
      p.xpIntoLevel !== xp - floor ||
      p.xpForNextLevel !== 100 * level
    )
      throw new Error(`${xp} XP reads as level ${p.level}, not ${level}`);
  }
  assertEqual(level, 41, "the sweep reached level 41");
  assertEqual(xpRequiredForLevel(41), floor, "and agrees with the threshold");
});

test("a malformed XP total cannot hang the Renown meter", () => {
  for (const xp of [Infinity, -Infinity, NaN, -1]) {
    assertEqual(levelForRenownXP(xp), 1, "first level");
    assertEqual(renownProgress(xp).xpIntoLevel, 0, "empty progress");
  }
});

test("one XP crosses every Renown threshold representable by a stored Int", () => {
  let threshold = 0;
  for (let level = 2; level <= 6554; level++) {
    threshold += 100 * (level - 1);
    assertEqual(levelForRenownXP(threshold - 1), level - 1, `before ${level}`);
    assertEqual(levelForRenownXP(threshold), level, `at ${level}`);
    assertEqual(levelForRenownXP(threshold + 1), level, `after ${level}`);
  }
  assertEqual(levelForRenownXP(2_147_483_647), 6554, "last stored level");
});

test("the Renown meter never announces completion one XP early", () => {
  for (const [xp, level, percent] of [
    [299, 2, 99],
    [300, 3, 0],
    [20_999, 20, 99],
    [21_000, 21, 0],
  ]) {
    const legacy = {
      ...DEFAULT_LEGACY_SUMMARY,
      renownLevel: level,
      renownXP: xp,
    };
    const html = renderToStaticMarkup(
      createElement(
        TooltipProvider,
        null,
        createElement(CaptainLegacyCard, { legacy }),
      ),
    );
    assert(
      html.includes(`aria-valuenow="${percent}"`),
      `${xp} XP displays ${percent}%`,
    );
  }
});

test("leaving immediately still posts an Almanac discovery once", () => {
  const game = createInitialGameState();
  game.phase = 5;
  game.boonChoices = [BOONS[0]];
  function Draft() {
    useAlmanacDiscoveries(game, true);
    return null;
  }
  // Run the mount and cleanup back to back, before a timer can fire.
  const effects: React.EffectCallback[] = [];
  const hook = mock.method(React, "useEffect", (effect: React.EffectCallback) =>
    effects.push(effect),
  );
  const sent: RequestInit[] = [];
  const request = mock.method(
    globalThis,
    "fetch",
    async (_url: string, init: RequestInit) => {
      sent.push(init);
      return Response.json({ ok: true });
    },
  );
  try {
    renderToStaticMarkup(createElement(Draft));
    for (const effect of effects) {
      const cleanup = effect();
      if (cleanup) cleanup();
    }
    assertEqual(sent.length, 1, "one discovery before leaving");
    assertEqual(sent[0].keepalive, true, "the request survives a reload");
    assertEqual(
      JSON.parse(String(sent[0].body)).seen.join(),
      `boon:${BOONS[0].id}`,
      "the offer",
    );
  } finally {
    request.mock.restore();
    hook.mock.restore();
  }
});

test("daily level announcements explain both progression caps", () => {
  for (const locale of ["en", "zh"] as const) {
    const text = uiString("level_up", locale);
    assert(
      text.includes("60") && text.includes("20"),
      `${locale}: Gold and Almanac limits`,
    );
  }
});

test("starting Gold rises 3 a level only in Classic and stops at 60", () => {
  for (let level = 1; level <= 60; level++) {
    assertEqual(
      renownStartingGoldBonus(level),
      Math.min(60, 3 * (level - 1)),
      `level ${level}`,
    );
    for (const tier of TIERS)
      for (const mode of ["classic", "horizon"] as const) {
        const bonus = renownStartingGoldBonus(level);
        const game = createInitialGameState(bonus, level, 0, tier, { mode });
        const expected =
          (tier === "monsoon" ? 90 : 100) +
          (mode === "classic" ? Math.min(60, 3 * (level - 1)) : 0);
        assertEqual(game.money, expected, `${mode} ${tier} level ${level}`);
        E.restartGame(game, [], bonus, level, 1, tier, { mode });
        assertEqual(game.money, expected, "restart pays the same purse once");
      }
  }
});

test("every payout multiplier stacks exactly from −20 to 1200 Reputation", () => {
  const waters = { fair_winds: 100, open_waters: 125, monsoon: 160 };
  for (const tier of TIERS)
    for (let seal = 0; seal <= 8; seal++)
      for (let ensign = 0; ensign <= 8; ensign++)
        for (const rally of [false, true])
          for (let rep = -20; rep <= 1200; rep++) {
            const got = renownPayout(
              rep,
              renownMultiplierFor(tier) *
                sealRenownMultiplier(seal) *
                ensignRenownMultiplier(ensign) *
                houseRallyBonusMultiplier("pilgrim", rally ? "pilgrim" : null),
            );
            // Hundredths, tenths, tenths and tenths, rounded to the nearest.
            const whole =
              Math.max(0, rep) *
              waters[tier] *
              (10 + seal) *
              (10 + ensign) *
              (rally ? 11 : 10);
            const want = Math.floor((whole + 50000) / 100000);
            if (got !== want)
              throw new Error(
                `${tier} seal ${seal} ensign ${ensign} rally ${rally} rep ${rep}: ${got}, not ${want}`,
              );
          }
});

test("the check in calendar pays each day once, keeps its place and starts over", () => {
  const rewards = [20, 30, 40, 50, 60, 80, 150];
  for (let n = 0; n < 200; n++) {
    const rng = createRng(`checkin:${n}`);
    let state = { checkInCount: 0, lastCheckInDate: null as string | null };
    let claimed = 0;
    for (let day = 0; day < 120; day++) {
      const today = new Date(Date.UTC(2026, 0, 1 + day))
        .toISOString()
        .slice(0, 10);
      // Days are skipped and presses are doubled, and neither may matter.
      for (let press = int(rng, 0, 2); press > 0; press--) {
        const status = checkInStatus(state, today);
        const result = applyCheckIn(state, today);
        assertEqual(
          !!result,
          status.canClaimToday,
          "the button tells the truth",
        );
        if (!result) continue;
        assertEqual(result.day, (claimed % 7) + 1, `claim ${claimed}`);
        assertEqual(result.xp, rewards[claimed % 7], `claim ${claimed}`);
        assertEqual(status.currentDay, result.day, "the day shown is paid");
        claimed++;
        state = result.next;
        assertEqual(applyCheckIn(state, today), null, "once a day");
      }
    }
  }
});

function checkLadders(
  stats: StatsByDifficulty,
  tier: Difficulty,
  seal: number,
  ensign: number,
  label: string,
) {
  // VII and VIII both open VIII. Check the actual completion record too.
  const row = stats[`horizon:${tier}`];
  assertEqual(row?.highestSeal ?? 0, seal, `${label}: ${tier} Seal cleared`);
  assertEqual(
    row?.highestFleetEnsign ?? 0,
    ensign,
    `${label}: ${tier} Ensign cleared`,
  );
  assertEqual(
    sealsUnlockedFor(stats, tier),
    Math.min(8, seal + 1),
    `${label}: ${tier} Seal open`,
  );
  assertEqual(
    fleetEnsignsUnlockedFor(stats, tier),
    Math.min(8, ensign + 1),
    `${label}: ${tier} Ensign open`,
  );
}

test("every saved Seal and Ensign pair survives each kind of voyage result", () => {
  const levels = Array.from({ length: 9 }, (_, i) => i);
  let cases = 0;
  for (const oldSeal of levels)
    for (const oldEnsign of levels) {
      // Offset the other tiers so a result written under the wrong key shows.
      // Each tier still starts at all 81 possible pairs of prior records.
      const prior: StatsByDifficulty = {};
      for (const [i, tier] of TIERS.entries()) {
        prior[`horizon:${tier}`] = Object.freeze({
          crowns: 0,
          bestScore: 0,
          highestSeal: (oldSeal + i) % 9,
          highestFleetEnsign: (oldEnsign + i) % 9,
        });
      }
      Object.freeze(prior);
      for (const tier of TIERS) {
        const start = prior[`horizon:${tier}`];
        const check = (
          voyage: Parameters<typeof recordVoyageInStats>[2],
          sealCredit = 0,
          ensignCredit = 0,
        ) => {
          const recorded = recordVoyageInStats(prior, tier, voyage);
          const saved = parseStatsByDifficulty(JSON.stringify(recorded));
          const label = `${tier} from ${start.highestSeal}/${start.highestFleetEnsign} ${JSON.stringify(voyage)}`;
          for (const t of TIERS) {
            const before = prior[`horizon:${t}`];
            checkLadders(
              saved,
              t,
              Math.max(before.highestSeal, t === tier ? sealCredit : 0),
              Math.max(
                before.highestFleetEnsign,
                t === tier ? ensignCredit : 0,
              ),
              label,
            );
          }
          cases++;
        };

        // Guests may sail under a host's higher level. Completing a Fleet
        // without a Triumph earns neither credit, even with both settings on.
        const result = { crowned: false, reputation: 50 };
        for (const completed of [false, true]) {
          check({ ...result, mode: "classic", completed });
          for (const seal of levels) {
            const horizon = { ...result, mode: "horizon", seal, completed };
            check(horizon, completed ? seal : 0);
            for (const fleetEnsign of levels) {
              check({ ...horizon, fleetEnsign, fleetTriumph: false });
              if (completed)
                check(
                  { ...horizon, fleetEnsign, fleetTriumph: true },
                  0,
                  fleetEnsign,
                );
            }
          }
        }
      }
    }
  assertEqual(
    cases,
    63_909,
    "81 prior pairs × 3 tiers × (2 Classic + 18 Horizon + 243 Fleet)",
  );
});

test("successive voyages preserve both ladders across reloads and tier changes", () => {
  for (let n = 0; n < 400; n++) {
    const rng = createRng(`ladder:${n}`);
    let stats: StatsByDifficulty = {};
    const seals: Record<string, number> = {};
    const ensigns: Record<string, number> = {};
    for (let v = 0; v < 40; v++) {
      const tier = pick(rng, TIERS);
      const horizon = rng() < 0.8;
      const seal = int(rng, 0, 8);
      const fleet = horizon && rng() < 0.5;
      const ensign = int(rng, 0, 8);
      const triumph = fleet && rng() < 0.5;
      const completed = triumph || rng() < 0.6;
      stats = recordVoyageInStats(stats, tier, {
        crowned: false,
        reputation: int(rng, -50, 500),
        mode: horizon ? "horizon" : "classic",
        seal,
        completed,
        ...(fleet ? { fleetEnsign: ensign, fleetTriumph: triumph } : {}),
      });
      stats = parseStatsByDifficulty(JSON.stringify(stats));
      if (horizon && completed) {
        if (!fleet) seals[tier] = Math.max(seals[tier] ?? 0, seal);
        if (triumph) ensigns[tier] = Math.max(ensigns[tier] ?? 0, ensign);
      }
      for (const t of TIERS)
        checkLadders(
          stats,
          t,
          seals[t] ?? 0,
          ensigns[t] ?? 0,
          `ladder:${n} voyage ${v + 1}`,
        );
    }
  }
});

test("every Captain's Merit is earned exactly when its card says", () => {
  for (const newVoyagesCompleted of [0, 1, 2, 9, 10, 11])
    for (const crowned of [false, true])
      for (const priorSeaMasterCrowns of [0, 1])
        for (const reputation of [-10, 0, 199, 200, 299, 300, 349, 350, 1000])
          for (const newRenownLevel of [1, 20, 21, 40])
            for (const consecutiveSolventVoyages of [0, 2, 3, 4])
              for (const difficulty of TIERS)
                for (const bankrupt of [false, true]) {
                  if (crowned && bankrupt) continue;
                  const got = qualifyingMerits({
                    newVoyagesCompleted,
                    crowned,
                    priorSeaMasterCrowns,
                    reputation,
                    newRenownLevel,
                    consecutiveSolventVoyages,
                    difficulty,
                    bankrupt,
                  });

                  const want: Record<string, boolean> = {
                    first_voyage: newVoyagesCompleted >= 1,
                    first_crown: crowned || priorSeaMasterCrowns > 0,
                    king_of_silk_road: reputation >= 300,
                    renown_legend: newRenownLevel >= 21,
                    iron_hull: consecutiveSolventVoyages >= 3,
                    century_club: newVoyagesCompleted >= 10,
                    open_water_captain:
                      difficulty === "open_waters" && !bankrupt,
                    storm_sovereign: difficulty === "monsoon" && crowned,
                    eye_of_the_storm:
                      difficulty === "monsoon" &&
                      !bankrupt &&
                      reputation >= 200,
                  };
                  const list = Object.keys(want).filter((id) => want[id]);
                  assertEqual(
                    [...got].sort().join(),
                    list.sort().join(),
                    `${newVoyagesCompleted}/${crowned}/${reputation}/${difficulty}/${bankrupt}`,
                  );
                }
});

test("the crown goes to the best solvent, honest captain of a shared voyage", () => {
  for (let n = 0; n < 3000; n++) {
    const rng = createRng(`crown:${n}`);
    const all = Array.from({ length: int(rng, 1, 6) }, (_, i) => ({
      userId: `c${i}`,
      reputation: int(rng, -30, 40),
      outcome: pick(rng, ["completed", "completed", "bankrupt", "impounded"]),
    })) as Parameters<typeof crownWinner>[0];
    const forged = new Set(all.filter(() => rng() < 0.2).map((c) => c.userId));
    const solo = rng() < 0.2;
    const winner = crownWinner(all, { solo, isForged: (u) => forged.has(u) });
    const fair = all.filter(
      (c) => c.outcome === "completed" && !forged.has(c.userId),
    );
    if (solo || !fair.length) assertEqual(winner, null, `case ${n}: no crown`);
    else
      assertEqual(
        fair.find((c) => c.userId === winner)?.reputation,
        Math.max(...fair.map((c) => c.reputation)),
        `case ${n}`,
      );
  }
});

suite("the admin and the moderators");

const ROLES: readonly Role[] = ["player", "moderator", "admin"];
const ACTIONS: readonly ModerationAction[] = [
  "ban",
  "unban",
  "delete",
  "promote",
  "demote",
];
// Who may do what to whom, written out in full.
const ALLOWED = new Set([
  "moderator ban player",
  "moderator unban player",
  "admin ban player",
  "admin unban player",
  "admin delete player",
  "admin promote player",
  "admin ban moderator",
  "admin unban moderator",
  "admin delete moderator",
  "admin demote moderator",
]);

test("every actor, action and target, and no one ever on themselves", () => {
  for (const actor of ROLES)
    for (const action of ACTIONS)
      for (const target of ROLES)
        for (const self of [false, true]) {
          if (self && actor !== target) continue;
          const verdict = canModerate({ id: "a", role: actor }, action, {
            id: self ? "a" : "b",
            role: target,
          });
          assertEqual(
            verdict.ok,
            !self && ALLOWED.has(`${actor} ${action} ${target}`),
            `${actor} ${action} ${self ? "themselves" : target}`,
          );
          if (!verdict.ok) assert(verdict.reason.length > 10, "with a reason");
        }
});

test("a selection reaches exactly the captains each one alone would", () => {
  for (let n = 0; n < 3000; n++) {
    const rng = createRng(`bulk:${n}`);
    const actor = { id: "u0", role: pick(rng, ROLES) };
    const targets = Array.from({ length: int(rng, 0, 12) }, (_, i) => ({
      id: `u${i}`,
      role: i === 0 ? actor.role : pick(rng, ROLES),
      bannedAt: rng() < 0.4 ? "2026-01-01" : null,
    }));
    const action = pick(rng, ["ban", "unban", "delete"] as const);
    const out = bulkEligibility(actor, action, targets);
    const want = targets.filter(
      (t) =>
        t.id !== "u0" &&
        ALLOWED.has(`${actor.role} ${action} ${t.role}`) &&
        (action !== "ban" || !t.bannedAt) &&
        (action !== "unban" || !!t.bannedAt),
    );
    assertEqual(
      out.eligible.map((t) => t.id).join(),
      want.map((t) => t.id).join(),
      `case ${n}`,
    );
    assertEqual(
      out.eligible.length + out.skipped.length,
      targets.length,
      `case ${n}: every captain is accounted for`,
    );
  }
});

suite("the fleet's Settlement");

const LEG_ENDS = {
  fair_winds: [4, 8],
  open_waters: [4, 8, 12],
  monsoon: [6, 12, 16],
};
const TRIBUTE = {
  fair_winds: [45, 120],
  open_waters: [70, 160, 280],
  monsoon: [90, 210, 360],
};
const ROLE_IDS: readonly FleetRoleId[] = [
  "flagship",
  "merchantman",
  "warship",
  "quartermaster",
  "scout",
];

type Ship = { id: string; role: FleetRoleId | null; money: number };
type Seen = Record<string, number>;

// One whole voyage of Settlements for a random fleet, followed Gold by Gold.
function sail(n: number, seen: Seen) {
  const rng = createRng(`fleet:${n}`);
  const count = (key: string) => (seen[key] = (seen[key] ?? 0) + 1);
  const tier = pick(rng, TIERS);
  const ensign = int(rng, 0, 8);
  const esteem = rng() < 0.3;
  const wealth = rng() < 0.3;
  const size = int(rng, 2, 4);
  const roles = [...ROLE_IDS].sort(() => rng() - 0.5);
  const ships: Ship[] = Array.from({ length: size }, (_, i) => ({
    id: `c${i}`,
    role: rng() < 0.8 ? roles[i] : null,
    money: 0,
  }));
  const made = createFleetState(
    tier,
    ships.map((c) => ({ userId: c.id, name: c.id })),
    Object.fromEntries(
      ships.flatMap((c) => (c.role ? [[c.id, c.role]] : [])),
    ) as never,
    ensign,
  );
  assert(made.ok, "the fleet forms");
  const fleet = made.value;
  if (esteem) fleet.talents.push("diplomacy_4");
  if (wealth) fleet.talents.push("commerce_4");
  const saves = new Map<string, GameState | null>();
  for (const c of ships) {
    const seedBase = `fleet:${n}:${c.id}`;
    const s = createInitialGameState(0, 1, 0, tier, {
      mode: "horizon",
      seedBase,
    });
    E.beginVoyage(s, { seedBase }, []);
    saves.set(c.id, s);
  }

  // The rules' own books.
  let treasury = 0;
  let honor = 0;
  let owed = 0;
  let watch = false;
  let pardons: number =
    tier === "fair_winds"
      ? ensign >= 3
        ? 2
        : Infinity
      : Math.max(0, (tier === "open_waters" ? 1 : 0) - (ensign >= 3 ? 1 : 0));
  const down = new Set<string>();
  const usedLeg = new Map<string, number>();
  const usedAll = new Map<string, number>();
  // Who left the harbor for good, and in which leg.
  const gone = new Map<string, number>();
  const sailing = (role: FleetRoleId) =>
    ships.some((c) => c.role === role && !down.has(c.id));

  const last = LEG_ENDS[tier].at(-1)!;
  for (let round = 1; round <= last; round++) {
    const leg = LEG_ENDS[tier].findIndex((end) => round <= end);
    const ends = LEG_ENDS[tier][leg] === round;
    const final = ends && round === last;
    const put = rng() < 0.75 ? int(rng, 0, ends ? 900 : 120) : 0;
    fleet.treasury += put;
    treasury += put;
    fleet.redSails = pick(rng, [0, 4, 7, 8, 9, 10]);
    const level = fleet.redSails;
    const ports: Record<string, string> = {};
    for (const c of ships)
      ports[c.id] = pick(rng, ["Quanzhou Port", "Hormuz", "Calicut"]);
    fleet.formation = {
      ...(fleet.formation ?? {}),
      round,
      ports,
      wide: false,
    } as never;

    for (const c of ships) {
      const s = saves.get(c.id)!;
      s.currentRound = round;
      s.phase = 3;
      s.pirateAttackResolved = true;
      s.money = pick(rng, [0, int(rng, 0, 40), int(rng, 0, 600)]);
      s.workers.weaver = Array.from({ length: int(rng, 0, 4) }, () => ({
        task: null,
        producedCount: 0,
        isSkilled: false,
      }));
      s.curios = rng() < 0.05 ? ["jade_cicada"] : [];
      s.curiosSpent = [];
      s.burdens = watch ? ["under_watch"] : [];
    }

    // Now and then a captain leaves the harbor, laid up already or not.
    const quitter = pick(rng, ships).id;
    if (rng() < 0.05 && !gone.has(quitter)) {
      assertEqual(
        JSON.stringify(layUpCaptain(fleet, quitter)[0]),
        JSON.stringify({ kind: "laid_up", userId: quitter, rejoinLeg: null }),
        `case ${n}: a captain who leaves is not expected back`,
      );
      count(down.has(quitter) ? "left while laid up" : "left");
      gone.set(quitter, leg);
      down.add(quitter);
      if (down.size === ships.length) {
        assertEqual(fleet.outcome, "lost_at_sea", `case ${n}: all gone`);
        return;
      }
    }

    const lone = fleet.captains.map((c) => c.status).join();
    const plan = planFleetSettlement(fleet, round, saves, new Map());
    const why = `case ${n} round ${round} ${tier} ensign ${ensign} (${lone})`;

    // Rescues, ship by ship, until the money or the allowance runs out.
    const paid = new Map<string, number>();
    let lost = false;
    for (const c of ships) {
      if (lost || down.has(c.id)) continue;
      const s = saves.get(c.id)!;
      if (s.curios.includes("jade_cicada")) continue;
      const short = settlementBills(s) - s.money;
      if (short <= 0) continue;
      let cost = short;
      if (sailing("quartermaster")) cost -= Math.floor(short / 4);
      if (ensign >= 4) cost = Math.ceil((cost * 6) / 5 - 1e-9);
      const free =
        tier === "fair_winds" ||
        (tier === "open_waters" && !usedLeg.get(c.id)) ||
        (tier === "monsoon" && !usedAll.get(c.id));
      if (free && treasury >= cost) {
        treasury -= cost;
        paid.set(c.id, short);
        usedLeg.set(c.id, 1);
        usedAll.set(c.id, 1);
        count("rescue");
      } else {
        down.add(c.id);
        count("laid up");
        if (down.size === ships.length) lost = true;
      }
    }
    assertEqual(
      JSON.stringify(plan?.verdict.rescues ?? {}),
      JSON.stringify(Object.fromEntries(paid)),
      `${why}: Rescues`,
    );
    if (lost) {
      count("lost at sea");
      assertEqual(fleet.outcome, "lost_at_sea", why);
      return;
    }

    // The Lord takes half of what the richest ship ends the round with.
    const shift = ensign >= 5 ? 1 : 0;
    const taken: { userId: string; amount: number }[] = [];
    if (level + shift >= 9) {
      const purses = ships
        .filter((c) => !down.has(c.id))
        .map((c) => {
          const s = saves.get(c.id)!;
          return {
            id: c.id,
            left: s.money + (paid.get(c.id) ?? 0) - settlementBills(s),
          };
        })
        .filter((p) => p.left > 0)
        .sort((a, b) => b.left - a.left);
      const guard = ships.find((c) => c.role === "warship" && !down.has(c.id));
      for (const p of purses.slice(0, ensign >= 8 ? 2 : 1)) {
        if (guard && ports[guard.id] === ports[p.id]) {
          count("driven off");
          break;
        }
        taken.push({
          userId: p.id,
          amount: Math.max(1, Math.floor(p.left / 2)),
        });
        count("theft");
      }
    }
    assertEqual(
      JSON.stringify(plan?.verdict.thefts ?? []),
      JSON.stringify(taken),
      `${why}: the Lord`,
    );

    if (ends) {
      // Every captain's share, then the fleet's own scales, then the arrears.
      const share = watch
        ? Math.ceil((TRIBUTE[tier][leg] * 5) / 4 - 1e-9)
        : TRIBUTE[tier][leg];
      const owing = ships.filter((c) => (gone.get(c.id) ?? leg) >= leg).length;
      if (owing < size) count("a smaller Tribute");
      let due = share * owing;
      if (ensign >= 2) due = Math.ceil((due * 23) / 20 - 1e-9);
      if (esteem) due = Math.ceil((due * 17) / 20 - 1e-9);
      due += owed;
      const result = plan?.verdict.assessment?.result;
      if (treasury >= due) {
        treasury -= due;
        owed = 0;
        watch = false;
        assertEqual(result, "passed", `${why}: ${due} paid`);
        if (!final) honor += ensign >= 7 ? 1 : 2;
        count(final ? "final Tribute paid" : "Tribute paid");
      } else if (final) {
        assertEqual(result, "failed", `${why}: ${due} short`);
        assertEqual(
          fleet.outcome,
          tier === "fair_winds" ? "completed" : "impounded",
          why,
        );
        count("final Tribute short");
      } else if (pardons > 0) {
        pardons--;
        owed = due;
        watch = true;
        assertEqual(result, "pardoned", `${why}: ${due} short`);
        count("pardon");
      } else {
        assertEqual(result, "failed", `${why}: ${due} short, no Pardon`);
        assertEqual(fleet.outcome, "impounded", why);
        count("impounded");
        return;
      }
      if (final) {
        assertEqual(fleet.treasury, treasury, `${why}: Treasury`);
        return;
      }
      if (ensign < 4) {
        if (sailing("quartermaster")) {
          treasury += Math.floor(treasury / 10);
          count("interest");
        }
        if (wealth) treasury += Math.floor(treasury / 10);
      }
      for (const id of [...down]) {
        const back = !!plan?.events.some(
          (e) => e.kind === "rejoined" && e.userId === id && e.gold === 30,
        );
        assertEqual(back, !gone.has(id), `${why}: ${id} rejoins with 30 Gold`);
        if (!back) continue;
        count("rejoined");
        down.delete(id);
      }
      usedLeg.clear();
    }
    assertEqual(fleet.treasury, treasury, `${why}: Treasury`);
    assertEqual(fleet.honor, honor, `${why}: Fleet Honor`);
    assertEqual(
      fleet.captains
        .filter((c) => c.status === "laid_up")
        .map((c) => c.userId)
        .join(),
      ships
        .filter((c) => down.has(c.id))
        .map((c) => c.id)
        .join(),
      `${why}: ships laid up`,
    );
  }
}

const seen: Seen = {};
test("random fleets settle every round exactly as the rules say", () => {
  for (let n = 0; n < 3000; n++) sail(n, seen);
});
test("and between them meet every turn a Settlement can take", () => {
  for (const key of [
    "rescue",
    "laid up",
    "rejoined",
    "lost at sea",
    "theft",
    "driven off",
    "Tribute paid",
    "pardon",
    "impounded",
    "final Tribute paid",
    "final Tribute short",
    "interest",
    "left",
    "left while laid up",
    "a smaller Tribute",
  ])
    assert((seen[key] ?? 0) >= 20, `${key}: met ${seen[key] ?? 0} times`);
});

test("a ship back from being laid up owes nothing for the round it went down in", () => {
  for (let n = 0; n < 2000; n++) {
    const rng = createRng(`rejoin:${n}`);
    const seedBase = `rejoin:${n}`;
    const s = createInitialGameState(0, 21, 0, "open_waters", {
      mode: "horizon",
      seedBase,
    });
    E.beginVoyage(s, { seedBase }, []);
    const downRound = int(rng, 1, 4);
    s.currentRound = downRound;
    s.shipLevel = 2;
    E.equipModule(s, pick(rng, MODULES), null, []);
    E.applyBoon(s, pick(rng, BOONS), []);
    s.curios = [pick(rng, CURIOS).id].filter((id) => id !== "imperial_writ");
    // It sold well, then lost the purse to pirates and could not pay wages.
    s.roundRevenue = int(rng, 1, 2000);
    s.roundCosts = int(rng, 0, 200);
    s.orderCount = int(rng, 0, 3);
    s.money = 0;
    s.workers[pick(rng, WORKER_TYPES).id].push({
      task: null,
      producedCount: 0,
      isSkilled: true,
    });
    const modules = s.equippedModules.map((m) => m.id).join();
    const curios = s.curios.join();
    const wages = s.roundRevenue;
    applyFleetRejoin(s, 4, 30, [
      {
        round: 4,
        assessment: { leg: 1, final: false, result: "passed" },
        rescues: {},
        laidUp: [],
        outcome: null,
      },
    ]);
    assertEqual(s.money, 30, `case ${n}: back with 30 Gold`);
    assertEqual(s.equippedModules.map((m) => m.id).join(), modules, "modules");
    assertEqual(s.curios.join(), curios, "curios");
    if (downRound === 4) {
      assertEqual(s.roundRevenue, wages, "the same round is still its own");
      continue;
    }
    const taxed = s.incomeTaxPaid;
    E.skipUpgrade(s, [], { seedBase });
    assertEqual(s.incomeTaxPaid, taxed, `case ${n}: no tax on a past round`);
    assertEqual(s.money, 30, `case ${n}: and the 30 Gold are whole`);
    assertEqual(s.currentRound, 5, "on to the next leg");
    assert(settlementWages(s) >= 0, "wages still read");
  }
});

process.exit(summary() ? 0 : 1);
