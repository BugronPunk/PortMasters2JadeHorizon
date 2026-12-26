import type { LogLine } from "../logEntry";
import {
  COMMODITIES,
  CURIOS,
  EDICTS,
  ICONS,
  ITEM_NAMES_ZH,
  PORT_NAMES_ZH,
  PORTS_TIER0,
  PORTS_TIER1,
  PORTS_TIER2,
  RECIPES,
  burdenById,
  countedGood,
  curioById,
  workerType,
  type Edict,
  type EdictId,
} from "../constants";
import { curioUnlockLevel, tidingUnlockLevel } from "../almanac";
import {
  HORIZON_LEGS,
  LEVY_REWARD_SHARE,
  MANDATE_TEMPLATES,
  finalTierFor,
  horizonAssessmentRounds,
  horizonLegFor,
  normalizeDifficulty,
  unlockedTierFor,
  type Difficulty,
} from "../difficulty";
import { contentRenown, unlockedProducts, unlockedResources } from "../pools";
import {
  createRng,
  pick,
  randInt,
  shuffle,
  weightedPick,
  type Rng,
} from "../rng";
import { sealCurioOfferSize, sealDemandMultiplier } from "../seals";
import {
  pendingTiding,
  tidingChoiceCost,
  tidingDoneThisRound,
  tidingOutcomeZh,
  tidingsFor,
} from "../tidings";
import {
  STANDING_TRAITS,
  WANDERING_TRAITS,
  templeTrayFor,
  type Assessment,
  type AssessmentDemand,
  type ChartPort,
  type ChartTrait,
  type GameContext,
  type GameState,
  type OrderCard,
  type Tiding,
  type TidingChoice,
  type TidingDraws,
  type TidingEffect,
  type VoyageChart,
} from "../types";
import {
  canPay,
  fleetClosedPort,
  fleetEdictScale,
  fleetSpreadWide,
  sailsInFleet,
  hasCurio,
  hasOrigin,
} from "./core";

export const UNDER_WATCH_SCALE = 1.25;
export const IMPERIAL_WRIT_SCALE = 0.8;
export const FINAL_ASSESSMENT_REPUTATION = 25;
export const DRAGON_KING_TOLL = 50;
const EMPEROR_DEMAND_SCALE = 1.25;
const CARP_CASKET_GOLD = 12;
const FEAT_ORDERS_BY_LEG: readonly number[] = [3, 4, 5];
const FEAT_HOLD_SHARE = 1.5;

const DEMAND_WEIGHTS: Array<[AssessmentDemand["kind"], number]> = [
  ["tribute", 4],
  ["levy", 3],
  ["feat", 3],
];

function goodValue(type: string): number {
  const recipe = RECIPES[type];
  if (recipe) return recipe.value;
  const c = COMMODITIES[type];
  return c ? (c.basePrice[0] + c.basePrice[1]) / 2 : 0;
}

// Keep the template quantities and prefer distinct goods worth half to twice the original.
function rollLevyGoods(
  rng: Rng,
  template: readonly { type: string; required: number }[],
  raw: readonly string[],
  products: readonly string[],
): { type: string; required: number }[] {
  const taken = new Set<string>();
  return template.map((r) => {
    const sameKind = RECIPES[r.type] ? products : raw;
    const base = goodValue(r.type);
    const near = sameKind.filter((g) => {
      if (taken.has(g)) return false;
      const ratio = base > 0 ? goodValue(g) / base : 1;
      return ratio >= 0.5 && ratio <= 2;
    });
    const fallback = sameKind.filter((g) => !taken.has(g));
    const type =
      near.length > 0
        ? pick(rng, near)
        : !taken.has(r.type)
          ? r.type
          : (fallback[0] ?? r.type);
    taken.add(type);
    return { type, required: r.required };
  });
}

function rollLegDemand(
  rng: Rng,
  kind: AssessmentDemand["kind"],
  leg: number,
  round: number,
  difficulty: Difficulty,
  chart: { seed: string; epoch: number },
): AssessmentDemand {
  const tribute = HORIZON_LEGS[difficulty].tribute[leg - 1] ?? 0;
  const step = Math.min(leg, 3) - 1;
  if (kind === "levy") {
    const t = MANDATE_TEMPLATES[step];
    const voyage = { difficulty, mode: "horizon" as const };
    return {
      kind: "levy",
      port: assessorPortForLeg(chart.seed, chart.epoch, leg),
      resources: rollLevyGoods(
        rng,
        t.resources,
        unlockedResources(voyage, round),
        unlockedProducts(voyage, round),
      ),
      reward: Math.round(t.reward * LEVY_REWARD_SHARE),
    };
  }
  if (kind === "feat") {
    return rng() < 0.5
      ? { kind: "feat", feat: "orders", count: FEAT_ORDERS_BY_LEG[step] }
      : {
          kind: "feat",
          feat: "hold_gold",
          gold: Math.round(tribute * FEAT_HOLD_SHARE),
        };
  }
  return { kind: "tribute", gold: tribute };
}

// Keep the Emperor's alternatives on a separate stream so the first demand never changes.
export function offerTerms(state: GameState, ctx?: GameContext): void {
  const difficulty = normalizeDifficulty(state.difficulty);
  const seedBase = ctx?.seedBase ?? state.seedBase;
  const rng = createRng(`${seedBase}:V${state.voyageEpoch}:terms`);
  state.assessments = state.assessments.map((a) => ({
    ...a,
    terms: {
      other: rollLegDemand(
        rng,
        weightedPick(
          rng,
          DEMAND_WEIGHTS.filter(([kind]) => kind !== a.demand.kind),
        ),
        a.leg,
        a.round,
        difficulty,
        { seed: ctx?.chartSeedBase ?? seedBase, epoch: state.voyageEpoch },
      ),
    },
  }));
}

// A shared chart uses the room seed for its Levy ports, keeping demands personal.
export function rollAssessmentSchedule(
  seedBase: string,
  difficulty: Difficulty,
  voyageEpoch: number = 0,
  chartSeed: string = seedBase,
): Assessment[] {
  const tier = normalizeDifficulty(difficulty);
  const rounds = horizonAssessmentRounds(tier);
  const rng = createRng(`${seedBase}:V${voyageEpoch}:assessment`);
  const edicts = shuffle<EdictId>(
    rng,
    EDICTS.map((e) => e.id),
  );
  return rounds.map((round, i) => {
    const kind = weightedPick(rng, DEMAND_WEIGHTS);
    return {
      leg: i + 1,
      round,
      final: i === rounds.length - 1,
      demand: rollLegDemand(rng, kind, i + 1, round, tier, {
        seed: chartSeed,
        epoch: voyageEpoch,
      }),
      edict: edicts[i % edicts.length],
    };
  });
}

// A reload must keep the original offers, including cards already declined.
export function rollHorizonVoyage(state: GameState, ctx: GameContext): void {
  if (state.mode !== "horizon" || state.assessments.length > 0) return;
  const difficulty = normalizeDifficulty(state.difficulty);
  state.assessments = rollAssessmentSchedule(
    ctx.seedBase,
    difficulty,
    state.voyageEpoch,
    ctx.chartSeedBase ?? ctx.seedBase,
  );
  const deckRng = createRng(`${ctx.seedBase}:V${state.voyageEpoch}:curio`);
  state.curioDeck = shuffle(
    deckRng,
    availableCurios(state).map((c) => c.id),
  );
}

const CHART_TRAIT_CHANCE = 0.3;
const TIDING_CHANCE = 0.45;
const OWED_FAVOR_SCALE = 1.2;
export const MARKET_DAY_EXTRA_LOTS = 2;
export const TEMPLE_SHED_COST: readonly number[] = [25, 45, 70];
export const TEMPLE_CURIO_COST: readonly number[] = [40, 60, 90];

const CHART_TIER_PORTS: readonly (readonly string[])[] = [
  PORTS_TIER0,
  PORTS_TIER1,
  PORTS_TIER2,
];

export function chartPortsForLeg(leg: number): readonly string[] {
  const n = Math.min(Math.max(leg, 1), CHART_TIER_PORTS.length);
  return CHART_TIER_PORTS.slice(0, n).flat();
}

export function chartNewPortsForLeg(leg: number): readonly string[] {
  if (leg < 1 || leg > CHART_TIER_PORTS.length) return [];
  return CHART_TIER_PORTS[leg - 1];
}

// Use the same stream for a Levy and the final stop on the chart.
export function assessorPortForLeg(
  chartSeed: string,
  voyageEpoch: number,
  leg: number,
): string {
  const rng = createRng(`${chartSeed}:V${voyageEpoch}:L${leg}:assessor`);
  return pick(rng, chartPortsForLeg(leg));
}

export function portGoods(state: GameState, port: string): string[] {
  return unlockedResources(state, state.currentRound).filter((g) =>
    COMMODITIES[g]?.ports.includes(port),
  );
}

function weightedSample<T>(
  rng: Rng,
  items: readonly T[],
  n: number,
  weight: (item: T) => number,
): T[] {
  const pool = items.map((item) => [item, weight(item)] as [T, number]);
  const picks: T[] = [];
  while (picks.length < n && pool.length > 0) {
    const chosen = weightedPick(rng, pool);
    picks.push(chosen);
    pool.splice(
      pool.findIndex(([item]) => item === chosen),
      1,
    );
  }
  return picks;
}

function rollChart(
  state: GameState,
  ctx: GameContext,
  leg: number,
): VoyageChart {
  const cfg = HORIZON_LEGS[normalizeDifficulty(state.difficulty)];
  const legRounds =
    cfg.legs[Math.min(Math.max(leg, 1), cfg.legs.length) - 1] ?? cfg.legs[0];
  const firstRound =
    cfg.legs.slice(0, Math.max(leg - 1, 0)).reduce((s, n) => s + n, 0) + 1;
  const rounds = Array.from({ length: legRounds }, (_, i) => firstRound + i);
  const rng = createRng(
    `${ctx.chartSeedBase ?? ctx.seedBase}:V${state.voyageEpoch}:L${leg}:chart`,
  );
  const ports = chartPortsForLeg(leg);
  const opened = new Set(leg > 1 ? chartNewPortsForLeg(leg) : []);
  const assessorPort = assessorPortForLeg(
    ctx.chartSeedBase ?? ctx.seedBase,
    state.voyageEpoch,
    leg,
  );

  const traits: Record<string, ChartTrait> = {};
  for (const port of ports) {
    if (STANDING_TRAITS[port]) traits[port] = STANDING_TRAITS[port];
    else if (rng() < CHART_TRAIT_CHANCE)
      traits[port] = pick(rng, WANDERING_TRAITS);
  }

  // Avoid consecutive stops and include a newly opened port in the first column.
  const columns: ChartPort[][] = [];
  let previous: string[] =
    leg > 1
      ? [
          assessorPortForLeg(
            ctx.chartSeedBase ?? ctx.seedBase,
            state.voyageEpoch,
            leg - 1,
          ),
        ]
      : [];
  for (let i = 0; i < legRounds; i++) {
    if (i === legRounds - 1) {
      columns.push([{ port: assessorPort, leads: [] }]);
      break;
    }
    const beforeAssessor = i === legRounds - 2;
    const allowed = (p: string) => !(beforeAssessor && p === assessorPort);
    let candidates = ports.filter((p) => allowed(p) && !previous.includes(p));
    if (candidates.length < 2) candidates = ports.filter(allowed);
    const size = Math.min(candidates.length, randInt(rng, 2, 3));
    const chosen = weightedSample(rng, candidates, size, (p) =>
      opened.has(p) ? 2 : 1,
    );
    if (i === 0 && opened.size > 0 && !chosen.some((p) => opened.has(p))) {
      const newWaters = candidates.filter((p) => opened.has(p));
      if (newWaters.length > 0)
        chosen[chosen.length - 1] = pick(rng, newWaters);
    }
    columns.push(chosen.map((port) => ({ port, leads: [] })));
    previous = chosen;
  }

  // Cover every destination before filling each card to two routes.
  for (let i = 0; i < columns.length - 1; i++) {
    const prior = columns[i];
    const nextPorts = columns[i + 1].map((c) => c.port);
    for (const card of prior) card.leads.push(pick(rng, nextPorts));
    // At most three destinations and at least two departure cards leave
    // enough room for every missing route after the first draw.
    let missing = 0;
    for (const port of nextPorts) {
      if (!prior.some((card) => card.leads.includes(port)))
        prior[missing++].leads.push(port);
    }
    for (const card of prior) {
      if (card.leads.length === 2) continue;
      const extra = nextPorts.filter((port) => port !== card.leads[0]);
      if (extra.length) card.leads.push(pick(rng, extra));
    }
  }

  // Draw Tidings last so Renown changes the stories but never the routes.
  const shoals = state.fleetShoals;
  const replay =
    shoals?.epoch === state.voyageEpoch && rounds.includes(shoals.round);
  const level = replay ? shoals.renown : contentRenown(state);
  const storyPool = tidingsFor(leg, unlockedTierFor(state, firstRound)).filter(
    (t) => tidingUnlockLevel(t.id) <= level,
  );
  // A port under the Mirage always has one, so those are dealt first, before
  // the other stops could use the leg's stories up.
  const cards = columns.flat();
  const underMirage = (card: ChartPort) => traits[card.port] === "mirage";
  for (const card of [
    ...cards.filter(underMirage),
    ...cards.filter((c) => !underMirage(c)),
  ]) {
    if (!underMirage(card) && rng() >= TIDING_CHANCE) continue;
    if (!storyPool.length) break;
    const index = randInt(rng, 0, storyPool.length - 1);
    card.tiding = storyPool.splice(index, 1)[0].id;
  }

  const chart = { leg, rounds, columns, traits };
  if (replay) replaceChartPort(chart, shoals);
  return chart;
}

// Sound the Shoals moves the card after its story was drawn. Rebuilding
// the leg must make the same substitution, including every incoming route.
export function replaceChartPort(
  chart: VoyageChart,
  { round, from, to }: NonNullable<GameState["fleetShoals"]>,
) {
  const offset = chart.rounds.indexOf(round);
  const column = chart.columns[offset];
  const card = column?.find((c) => c.port === from);
  if (!card || column.length < 2 || column.some((c) => c.port === to)) return;
  card.port = to;
  for (const previous of chart.columns[offset - 1] ?? []) {
    previous.leads = previous.leads.map((port) => (port === from ? to : port));
  }
}

export function ensureChart(
  state: GameState,
  ctx?: GameContext,
): VoyageChart | null {
  if (state.mode !== "horizon") return null;
  const leg = horizonLegFor(state.difficulty, state.currentRound);
  const chart = state.chart;
  if (
    !chart ||
    chart.leg !== leg ||
    chart.rounds.length !== chart.columns.length ||
    chart.rounds[state.currentRound - chart.rounds[0]] !== state.currentRound
  ) {
    state.chart = rollChart(state, ctx ?? { seedBase: state.seedBase }, leg);
  }
  // A saved decision can survive a damaged chart. Use the route, since a
  // late Blockade clears it while leaving a Tiding's record intact.
  if (!state.portOfCall) {
    state.portOfCall =
      state.route.find((r) => r.round === state.currentRound)?.port ?? null;
  }
  return state.chart;
}

// Missing routes in old saves fall back to the whole column.
export function chartOptions(state: GameState): ChartPort[] {
  const chart = state.chart;
  if (!chart) return [];
  const offset = state.currentRound - chart.rounds[0];
  if (offset < 0 || offset >= chart.columns.length) return [];
  // Never let a Blockade hide the only remaining stop.
  const open = (cards: ChartPort[]): ChartPort[] => {
    const closed = fleetClosedPort(state);
    if (!closed) return cards;
    const left = cards.filter((c) => c.port !== closed);
    return left.length ? left : cards;
  };
  const column = chart.columns[offset];
  if (offset === 0 || hasOrigin(state, "star_reader")) return open(column);
  const prev = state.route.find(
    (r) => r.round === state.currentRound - 1,
  )?.port;
  if (!prev) return open(column);
  const prevCard = chart.columns[offset - 1]?.find((c) => c.port === prev);
  if (!prevCard || prevCard.leads.length === 0) return open(column);
  const allowed = column.filter((c) => prevCard.leads.includes(c.port));
  if (!allowed.length) return open(column);
  // Put the extra port last to preserve the default course.
  if (fleetSpreadWide(state)) {
    const extra = column.find((c) => !allowed.includes(c));
    if (extra) return open([...allowed, extra]);
  }
  return open(allowed);
}

export function chartLeads(
  state: GameState,
  card: ChartPort,
  round = state.currentRound,
): string[] {
  const chart = state.chart;
  if (!chart || !hasOrigin(state, "star_reader")) return card.leads;
  const next = chart.columns[round - chart.rounds[0] + 1];
  return next ? next.map((c) => c.port) : card.leads;
}

export function chartPreview(
  state: GameState,
): { round: number; ports: string[] }[] {
  const chart = state.chart;
  if (!chart) return [];
  const offset = state.currentRound - chart.rounds[0];
  const out: { round: number; ports: string[] }[] = [];
  for (let i = offset + 1; i < chart.columns.length; i++) {
    out.push({
      round: chart.rounds[i],
      ports: chart.columns[i].map((c) => c.port),
    });
  }
  return out;
}

export function isAssessmentChartRound(state: GameState): boolean {
  const chart = state.chart;
  if (!chart) return false;
  return state.currentRound === chart.rounds[chart.rounds.length - 1];
}

export function activeChartTrait(state: GameState): ChartTrait | null {
  if (state.mode !== "horizon") return null;
  if (!state.portOfCall || !state.chart) return null;
  return state.chart.traits[state.portOfCall] ?? null;
}

function chartLeg(state: GameState): number {
  return (
    state.chart?.leg ?? horizonLegFor(state.difficulty, state.currentRound)
  );
}

export function templeShedCost(state: GameState): number {
  if (hasOrigin(state, "pilgrim")) return 0;
  return TEMPLE_SHED_COST[Math.min(chartLeg(state), 3) - 1] ?? 0;
}

export function templeCurioCost(state: GameState): number {
  return TEMPLE_CURIO_COST[Math.min(chartLeg(state), 3) - 1] ?? 0;
}

function openTempleOffer(state: GameState, logs: LogLine[]) {
  state.templeCurioChoices = templeTrayFor(state);
  if (state.templeCurioChoices.length > 0) logs.push({ key: "temple.offer" });
}

export function choosePortOfCall(
  state: GameState,
  port: string,
  logs: LogLine[],
) {
  if (state.mode !== "horizon" || state.phase !== "chart") return;
  if (!chartOptions(state).some((c) => c.port === port)) return;
  if (courseLockedThisRound(state)) return;
  if (state.portOfCall === port) return;
  // A delayed Blockade can force the captain to a second Temple. A spent
  // tray stays closed, while an unused tray remains available after a rite.
  const trayAvailable =
    !templeDoneThisRound(state) || state.templeCurioChoices.length > 0;
  state.portOfCall = port;
  state.route = state.route.filter((r) => r.round !== state.currentRound);
  state.route.push({ round: state.currentRound, port });
  state.templeCurioChoices = [];
  logs.push({ key: "chart.portSet", params: { port } });
  const trait = activeChartTrait(state);
  if (trait) {
    logs.push({ key: "chart.trait", params: { trait } });
  }
  if (trait === "temple" && trayAvailable) openTempleOffer(state, logs);
}

export { pendingTiding, tidingDoneThisRound };

function templeDoneThisRound(state: GameState): boolean {
  return state.templeUsedRound === state.currentRound;
}

export function courseLockedThisRound(state: GameState): boolean {
  // If a late Blockade removed the port, one replacement must be chosen.
  // The original Tiding and Temple records still apply at the new stop.
  return (
    !!state.portOfCall &&
    (tidingDoneThisRound(state) || templeDoneThisRound(state))
  );
}

export function tidingChoicesFor(
  state: GameState,
  story: Tiding,
): TidingChoice[] {
  return story.choices.filter((c) => !c.origin || hasOrigin(state, c.origin));
}

function availableCurios(state: GameState) {
  const tier = finalTierFor(state);
  const level = contentRenown(state);
  return CURIOS.filter(
    (c) =>
      c.tier <= tier &&
      curioUnlockLevel(c.id) <= level &&
      !state.curios.includes(c.id),
  );
}

export function tidingDraws(state: GameState): TidingDraws {
  return {
    gold: state.money,
    casketGold: hasCurio(state, "twin_carp_casket") ? CARP_CASKET_GOLD : 0,
    held: { ...state.inventory },
    burdens: [...state.burdens],
    curios: availableCurios(state).length,
  };
}

function applyTidingEffects(
  state: GameState,
  effects: readonly TidingEffect[],
  rng: Rng,
  logs: LogLine[],
): { en: string; zh: string }[] {
  const parts: { en: string; zh: string }[] = [];
  const itemZh = (good: string) => ITEM_NAMES_ZH[good] ?? good;
  for (const effect of effects) {
    if (effect.kind === "gold") {
      if (effect.amount >= 0) {
        state.money += effect.amount;
        parts.push({
          en: `Gained ${effect.amount} Gold.`,
          zh: `获得 ${effect.amount} 金币。`,
        });
        logs.push({
          key: "tiding.gainedGold",
          params: { gold: effect.amount },
        });
      } else {
        const due = Math.abs(effect.amount);
        const paid = Math.max(0, Math.min(state.money, due));
        if (paid > 0) {
          state.money -= paid;
          state.roundCosts += paid;
          state.otherCosts += paid;
        }
        parts.push(
          paid === due
            ? { en: `Lost ${due} Gold.`, zh: `失去 ${due} 金币。` }
            : paid > 0
              ? {
                  en: `Lost ${paid} Gold, all you carried.`,
                  zh: `失去 ${paid} 金币，身上仅余这些。`,
                }
              : { en: "You had no Gold to lose.", zh: "你身上本无金币可失。" },
        );
        logs.push(
          paid > 0
            ? { key: "tiding.lostGold", params: { gold: paid } }
            : { key: "tiding.noGoldToLose" },
        );
      }
      continue;
    }
    if (effect.kind === "reputation") {
      const before = state.score;
      // A loss never takes Reputation below zero. It never lifts a captain who
      // is already below it either, and a gain always adds what it says.
      state.score =
        effect.amount >= 0
          ? before + effect.amount
          : Math.min(before, Math.max(0, before + effect.amount));
      const delta = state.score - before;
      parts.push(
        delta >= 0
          ? { en: `Gained ${delta} Reputation.`, zh: `获得 ${delta} 声望。` }
          : { en: `Lost ${-delta} Reputation.`, zh: `失去 ${-delta} 声望。` },
      );
      logs.push(
        delta >= 0
          ? { key: "tiding.gainedReputation", params: { reputation: delta } }
          : { key: "tiding.lostReputation", params: { reputation: -delta } },
      );
      continue;
    }
    if (effect.kind === "goods") {
      const good = pick(rng, effect.pool);
      const qty = Math.max(0, Math.round(effect.qty));
      state.inventory[good] = (state.inventory[good] || 0) + qty;
      parts.push({
        en: `Gained ${qty} ${countedGood(good, qty)}.`,
        zh: `获得 ${qty} 件${itemZh(good)}。`,
      });
      logs.push({ key: "tiding.gainedGoods", params: { good, n: qty } });
      continue;
    }
    if (effect.kind === "lose_goods") {
      let left = Math.max(0, Math.round(effect.qty));
      const lost: Record<string, number> = {};
      while (left > 0) {
        const held = effect.pool.filter((g) => (state.inventory[g] || 0) > 0);
        if (held.length === 0) break;
        const good = pick(rng, held);
        state.inventory[good] -= 1;
        lost[good] = (lost[good] || 0) + 1;
        left -= 1;
      }
      const entries = Object.entries(lost);
      if (entries.length === 0) {
        parts.push({
          en: "Nothing in the hold was lost.",
          zh: "舱中并无货物可失。",
        });
      } else {
        const line = entries
          .map(([g, n]) => `${n} ${countedGood(g, n)}`)
          .join(", ");
        const lineZh = entries
          .map(([g, n]) => `${itemZh(g)} ${n} 件`)
          .join("、");
        parts.push({ en: `Lost ${line}.`, zh: `失去 ${lineZh}。` });
        logs.push({
          key: "tiding.lostCargo",
          params: { items: entries.map(([type, n]) => ({ type, n })) },
        });
      }
      continue;
    }
    if (effect.kind === "burden") {
      const burden = burdenById(effect.burden);
      const name = burden?.name ?? effect.burden;
      const nameZh = burden?.nameZh ?? "未知负担";
      if (state.burdens.includes(effect.burden)) {
        parts.push({
          en: `The Burden ${name} already weighs on you.`,
          zh: `负担「${nameZh}」早已压在你身上。`,
        });
      } else {
        state.burdens.push(effect.burden);
        parts.push({
          en: `The Burden ${name} settles on you.`,
          zh: `负担「${nameZh}」落在你身上。`,
        });
        if (burden) logs.push(burdenTaken(state, burden.id));
      }
      continue;
    }
    if (effect.kind === "lift_one_burden") {
      const lifted = state.burdens[0];
      if (!lifted) {
        parts.push({
          en: "No Burden weighed on you.",
          zh: "你身上本无负担。",
        });
      } else {
        state.burdens = state.burdens.filter((b) => b !== lifted);
        const burden = burdenById(lifted);
        parts.push({
          en: `The Burden ${burden?.name ?? lifted} is lifted.`,
          zh: `负担「${burden?.nameZh ?? "未知负担"}」已卸下。`,
        });
        logs.push({ key: "burden.lifted", params: { burden: lifted } });
      }
      continue;
    }
    if (effect.kind === "skilled_worker") {
      const def = workerType(effect.worker);
      const list = state.workers[effect.worker];
      if (!def || !list) {
        parts.push({
          en: "No artisan could take the post.",
          zh: "没有匠人能接下这份活计。",
        });
      } else {
        list.push({
          task: null,
          producedCount: 0,
          isSkilled: true,
        });
        parts.push({
          en: `A skilled ${def.label} joins your crew.`,
          zh: `一位熟练的${def.labelZh ?? def.label}加入了你的船队。`,
        });
        logs.push({ key: "tiding.crewJoins", params: { worker: def.id } });
      }
      continue;
    }
    if (effect.kind === "curio") {
      const open = availableCurios(state);
      if (open.length === 0) {
        parts.push({
          en: "No jade piece remained to be won.",
          zh: "已无玉制珍玩可赢。",
        });
      } else {
        const curio = pick(rng, open);
        state.curios.push(curio.id);
        state.curioDeck = state.curioDeck.filter((id) => id !== curio.id);
        if (state.templeCurioChoices.includes(curio.id)) {
          state.templeCurioChoices = templeTrayFor(state);
        }
        parts.push({
          en: `Won the Jade Curio ${curio.name}.`,
          zh: `赢得了玉制珍玩「${curio.nameZh ?? curio.name}」。`,
        });
        logs.push({ key: "curio.won", params: { curio: curio.id } });
      }
    }
  }
  return parts;
}

export function resolveTiding(
  state: GameState,
  ctx: GameContext | undefined,
  choiceId: string,
  logs: LogLine[],
): boolean {
  const story = pendingTiding(state);
  if (!story || !state.portOfCall) return false;
  const chosen = tidingChoicesFor(state, story).find((c) => c.id === choiceId);
  if (!chosen || chosen.outcomes.length === 0) return false;
  // Free choices stay available even in debt because a pending Tiding blocks sailing.
  if (!canPay(state, tidingChoiceCost(chosen))) return false;
  const rng = createRng(
    `${ctx?.seedBase ?? state.seedBase}:V${state.voyageEpoch}:tiding:R${state.currentRound}:${story.id}:${chosen.id}`,
  );
  const idx = weightedPick(
    rng,
    chosen.outcomes.map((o, i) => [i, o.weight] as [number, number]),
  );
  const outcome = chosen.outcomes[idx];
  logs.push({ key: "tiding.header", params: { story: story.id } });
  logs.push({ key: "tiding.story", params: { story: story.id } });
  logs.push({
    key: "tiding.result",
    params: { pick: { story: story.id, choice: chosen.id, outcome: idx } },
  });
  // The Twin Carp Casket pays for every story answered with it
  // aboard, so not for the one that brings it.
  const casket = hasCurio(state, "twin_carp_casket");
  const parts = applyTidingEffects(state, outcome.effects, rng, logs);
  const outcomeZh = tidingOutcomeZh(story.id, chosen.id, idx) ?? "见闻已结束。";
  if (casket) {
    state.money += CARP_CASKET_GOLD;
    parts.push({
      en: `The Twin Carp Casket held ${CARP_CASKET_GOLD} Gold.`,
      zh: `双鲤信匣中另有 ${CARP_CASKET_GOLD} 金币。`,
    });
    logs.push({ key: "curio.casket", params: { gold: CARP_CASKET_GOLD } });
  }
  state.tidingHistory.push({
    round: state.currentRound,
    port: state.portOfCall,
    tiding: story.id,
    choice: chosen.id,
    outcome: idx,
    result: [outcome.text, ...parts.map((p) => p.en)].join(" ").slice(0, 400),
    resultZh: [outcomeZh, ...parts.map((p) => p.zh)].join("").slice(0, 400),
  });
  return true;
}

export function takeTempleCurio(state: GameState, id: string, logs: LogLine[]) {
  if (
    state.phase !== "chart" ||
    activeChartTrait(state) !== "temple" ||
    !state.templeCurioChoices.includes(id)
  )
    return;
  const curio = curioById(id);
  if (!curio || state.curios.includes(id)) return;
  const cost = templeCurioCost(state);
  if (!canPay(state, cost)) {
    logs.push({ key: "curio.cantAfford", params: { cost, held: state.money } });
    return;
  }
  state.money -= cost;
  state.roundCosts += cost;
  state.otherCosts += cost;
  state.curios.push(id);
  state.curioDeck = state.curioDeck.filter((x) => x !== id);
  state.templeCurioChoices = [];
  state.templeUsedRound = state.currentRound;
  logs.push({ key: "temple.bought", params: { curio: curio.id, cost } });
}

export function shedBurdenAtTemple(
  state: GameState,
  burdenId: string,
  logs: LogLine[],
) {
  if (state.phase !== "chart" || activeChartTrait(state) !== "temple") return;
  if (state.templeRiteRound === state.currentRound) return;
  if (!state.burdens.includes(burdenId)) return;
  const cost = templeShedCost(state);
  if (!canPay(state, cost)) {
    logs.push({
      key: "temple.cantAffordRite",
      params: { cost, held: state.money },
    });
    return;
  }
  state.money -= cost;
  state.roundCosts += cost;
  state.otherCosts += cost;
  state.burdens = state.burdens.filter((b) => b !== burdenId);
  state.templeUsedRound = state.currentRound;
  state.templeRiteRound = state.currentRound;
  logs.push(
    cost === 0
      ? { key: "temple.freeRite", params: { burden: burdenId } }
      : { key: "temple.rite", params: { burden: burdenId, cost } },
  );
}

export function startCharting(
  state: GameState,
  logs: LogLine[],
  ctx?: GameContext,
) {
  if (state.mode !== "horizon" || state.gameOver) return;
  if (
    state.route.some((r) => r.round === state.currentRound) ||
    tidingDoneThisRound(state) ||
    templeDoneThisRound(state)
  )
    return;
  state.phase = "chart";
  const chart = ensureChart(state, ctx);
  if (!chart) return;
  state.portOfCall = null;
  state.templeCurioChoices = [];
  state.templeUsedRound = null;
  state.templeRiteRound = null;
  logs.push({ key: "chart.header", params: { round: state.currentRound } });
  if (chart.rounds[0] === state.currentRound) {
    const opened = chartNewPortsForLeg(chart.leg);
    logs.push(
      chart.leg === 1 || opened.length === 0
        ? {
            key: "chart.waters",
            params: { leg: chart.leg, ports: [...chartPortsForLeg(chart.leg)] },
          }
        : {
            key: "chart.newWaters",
            params: { leg: chart.leg, ports: [...opened] },
          },
    );
  }
  const options = chartOptions(state);
  if (options.length === 1) {
    logs.push({ key: "chart.courseSet", params: { port: options[0].port } });
  } else if (options.length > 1) {
    logs.push({
      key: "chart.choose",
      params: { ports: options.map((c) => c.port) },
    });
  }
  if (isAssessmentChartRound(state)) {
    const port = chart.columns[chart.columns.length - 1][0]?.port;
    if (port) logs.push({ key: "chart.assessorWaits", params: { port } });
  }
}

export function liftAssessmentBurdens(state: GameState): void {
  if (hasOrigin(state, "exiled_minister")) return;
  state.burdens = state.burdens.filter(
    (b) => b !== "under_watch" && b !== "owed_favor",
  );
}

export function layUnderWatch(state: GameState): void {
  if (!state.burdens.includes("under_watch")) state.burdens.push("under_watch");
}

export function underWatchLine(state: GameState): LogLine {
  return hasOrigin(state, "exiled_minister")
    ? { key: "assessment.underWatchStays" }
    : { key: "assessment.underWatch" };
}

function burdenTaken(state: GameState, burden: string): LogLine {
  return hasOrigin(state, "exiled_minister")
    ? { key: "burden.takenToStay", params: { burden } }
    : { key: "burden.taken", params: { burden } };
}

export function currentAssessment(state: GameState): Assessment | undefined {
  if (state.mode !== "horizon") return undefined;
  return state.assessments.find((a) => a.round === state.currentRound);
}

export function nextAssessment(state: GameState): Assessment | undefined {
  if (state.mode !== "horizon" || state.gameOver) return undefined;
  // Joining during Shipyard skips this round's settlement. A Pilgrim may
  // still have their opening tray over the phase they joined.
  const phase = state.originDraftResume ?? state.phase;
  const settled =
    phase === 4 || phase === "module_draft" || phase === "module_swap";
  return state.assessments.find(
    (a) => !a.result && a.round >= state.currentRound + (settled ? 1 : 0),
  );
}

// Leaving the chart in the Assessment round commits the first demand.
export function openTerms(state: GameState): Assessment | undefined {
  const a = nextAssessment(state);
  if (!a?.terms?.other) return undefined;
  return a.round > state.currentRound || state.phase === "chart"
    ? a
    : undefined;
}

export function pendingTerms(state: GameState): Assessment | undefined {
  return state.phase === "chart" ? openTerms(state) : undefined;
}

export function termsOffered(
  state: GameState,
  a: Assessment,
): AssessmentDemand[] {
  const both = a.terms?.other ? [a.demand, a.terms.other] : [a.demand];
  return both.map((demand) => scaledDemand(state, { ...a, demand }));
}

// A Prince can start with an Imperial Writ. It expires at the first
// Assessment, while the Minister's initial Burdens last until shed.
export function openingAssessmentLine(
  state: GameState,
  a: Assessment,
): LogLine {
  const atLeg =
    a.leg > 1 && state.curios.includes("imperial_writ")
      ? { ...state, curios: state.curios.filter((c) => c !== "imperial_writ") }
      : state;
  const [first, second] = termsOffered(atLeg, a);
  return second
    ? {
        key: "assessments.termsLine",
        params: { round: a.round, final: a.final, first, second },
      }
    : {
        key: "assessments.line",
        params: { round: a.round, final: a.final, demand: first },
      };
}

export function chooseTerms(
  state: GameState,
  choice: 0 | 1,
  logs: LogLine[],
): boolean {
  const a = pendingTerms(state);
  if (!a?.terms?.other) return false;
  const demand = choice === 1 ? a.terms.other : a.demand;
  const chosen = { ...a, demand, terms: { other: null } };
  state.assessments = state.assessments.map((x) => (x === a ? chosen : x));
  logs.push({
    key: "assessments.termsSet",
    params: { round: a.round, demand: scaledDemand(state, chosen) },
  });
  return true;
}

export function impoundsOnFail(state: GameState): boolean {
  return HORIZON_LEGS[normalizeDifficulty(state.difficulty)].impoundOnFail;
}

export function demandScale(state: GameState): number {
  let scale = 1;
  if (state.burdens.includes("under_watch")) scale *= UNDER_WATCH_SCALE;
  if (state.burdens.includes("owed_favor")) scale *= OWED_FAVOR_SCALE;
  if (hasCurio(state, "imperial_writ")) scale *= IMPERIAL_WRIT_SCALE;
  if (hasOrigin(state, "imperial_clerk")) scale *= 0.85;
  scale *= sealDemandMultiplier(state.seal);
  return scale;
}

// Discard floating point noise before rounding up (5 × 1.2000000000000002 owes 6).
function ceilGold(value: number): number {
  return Math.ceil(Number(value.toFixed(9)));
}

// Scale counts together. A change of at least 10% moves even a small demand by one unit.
const DEMAND_FELT_SHARE = 0.1;

function scaledCount(count: number, k: number, least: number): number {
  let target = Math.round(Number((count * k).toFixed(9)));
  if (k <= 1 - DEMAND_FELT_SHARE) target = Math.min(target, count - 1);
  else if (k >= 1 + DEMAND_FELT_SHARE) target = Math.max(target, count + 1);
  return Math.max(least, target);
}

// Allocate by largest remainder with one of each good. Break ties in template order.
function spreadLevy(
  resources: readonly { type: string; required: number }[],
  total: number,
): { type: string; required: number }[] {
  const base = resources.reduce((s, r) => s + r.required, 0);
  const ideal = resources.map((r) => (r.required * total) / base);
  const counts = ideal.map((x) => Math.max(1, Math.floor(x + 1e-9)));
  const short = (i: number) => ideal[i] - counts[i];
  let sum = counts.reduce((s, n) => s + n, 0);
  while (sum < total) {
    let at = 0;
    for (let i = 1; i < counts.length; i++)
      if (short(i) > short(at) + 1e-9) at = i;
    counts[at] += 1;
    sum += 1;
  }
  while (sum > total) {
    let at = -1;
    for (let i = 0; i < counts.length; i++)
      if (counts[i] > 1 && (at < 0 || short(i) < short(at) - 1e-9)) at = i;
    if (at < 0) break;
    counts[at] -= 1;
    sum -= 1;
  }
  return resources.map((r, i) => ({ ...r, required: counts[i] }));
}

export function scaledDemand(
  state: GameState,
  a: Assessment,
): AssessmentDemand {
  const k = demandScale(state) * (a.terms ? EMPEROR_DEMAND_SCALE : 1);
  const d = a.demand;
  if (Math.abs(k - 1) < 1e-9) return d;
  if (d.kind === "tribute") return { ...d, gold: ceilGold(d.gold * k) };
  if (d.kind === "levy") {
    const total = d.resources.reduce((s, r) => s + r.required, 0);
    if (total <= 0 || !Number.isSafeInteger(total)) return d;
    const target = scaledCount(total, k, d.resources.length);
    if (!Number.isSafeInteger(target)) return d;
    return {
      ...d,
      resources: spreadLevy(d.resources, target),
    };
  }
  if (d.feat === "orders") return { ...d, count: scaledCount(d.count, k, 1) };
  return { ...d, gold: ceilGold(d.gold * k) };
}

export function describeDemand(
  d: AssessmentDemand,
  locale: "en" | "zh" = "en",
  state?: GameState,
): string {
  if (d.kind === "tribute" && state && sailsInFleet(state))
    return locale === "zh"
      ? `金库支付你的贡金份额 ${d.gold} 金币`
      : `The Treasury pays your ${d.gold} Gold share of the Tribute`;
  if (locale === "zh") {
    if (d.kind === "tribute") return `贡金：缴纳 ${d.gold} 金币`;
    if (d.kind === "levy") {
      const goods = d.resources
        .map(
          (r) =>
            `${ICONS[r.type] ?? ""}${ITEM_NAMES_ZH[r.type] ?? r.type}×${r.required}`,
        )
        .join("、");
      return `征课：将 ${goods} 送到 ${PORT_NAMES_ZH[d.port] ?? d.port}`;
    }
    if (d.feat === "orders") return `功业：本回合完成 ${d.count} 笔交易订单`;
    return `功业：支付工钱和维护费后仍持有 ${d.gold} 金币`;
  }
  if (d.kind === "tribute") return `Tribute: pay ${d.gold} Gold`;
  if (d.kind === "levy") {
    const goods = d.resources
      .map((r) => `${ICONS[r.type] ?? ""}${r.type}×${r.required}`)
      .join(" + ");
    return `Levy: deliver ${goods} to ${d.port}`;
  }
  if (d.feat === "orders")
    return `Feat: complete ${d.count} trade ${d.count === 1 ? "order" : "orders"} in the round`;
  return `Feat: hold ${d.gold} Gold after wages and maintenance`;
}

// The printed Edict is the full rule. Friends Everywhere halves four of
// them, while the bans on escorts and Boons still apply in full.
export function describeEdict(
  state: GameState,
  edict: Edict,
  locale: "en" | "zh",
): string {
  return edictDescription(edict, locale, fleetEdictScale(state) === 0.5);
}

export function edictDescription(
  edict: Edict,
  locale: "en" | "zh",
  halved: boolean,
): string {
  const zh = locale === "zh";
  if (halved) {
    switch (edict.id) {
      case "salt_commissioner":
        return zh
          ? "左右逢源使运费仅增加 50%。"
          : "With Friends Everywhere, freight rises by 50%.";
      case "customs_censor":
        return zh
          ? "左右逢源使增值税仅增加 50%。"
          : "With Friends Everywhere, VAT rises by 50%.";
      case "grain_inspector":
        return zh
          ? "左右逢源使港口市场只少一批货物。"
          : "With Friends Everywhere, the market has one fewer cargo lot.";
      case "silk_censor":
        return zh
          ? "有左右逢源，载有丝绸、布衣、绫罗绸缎或香囊的订单只少付 10%。"
          : "With Friends Everywhere, orders carrying Silk, Cotton Clothes, Brocade or Sachet pay 10% less.";
    }
  }
  return zh ? (edict.descZh ?? edict.desc) : edict.desc;
}

export function levyOrderFor(
  state: GameState,
): Omit<OrderCard, "id"> | undefined {
  const a = currentAssessment(state);
  if (!a || a.demand.kind !== "levy") return undefined;
  const d = scaledDemand(state, a);
  if (d.kind !== "levy") return undefined;
  return {
    demandPort: d.port,
    resources: d.resources.map((r) => ({ type: r.type, required: r.required })),
    reward: d.reward,
    totalItems: d.resources.reduce((s, r) => s + r.required, 0),
    isProductOrder: false,
    isMandate: true,
    isLevy: true,
  };
}

type AssessmentVerdict = "none" | "passed" | "failed";

function arrearsDue(state: GameState): number {
  return Math.max(0, state.tributeArrears ?? 0);
}

export function dragonKingDue(state: GameState): number {
  return hasOrigin(state, "dragon_debtor") && nextAssessment(state)
    ? DRAGON_KING_TOLL
    : 0;
}

export function assessmentDues(state: GameState): number {
  return arrearsDue(state) + dragonKingDue(state);
}

export function assessmentGoldNeeded(state: GameState): number {
  // A fleet's Treasury settles the entire Tribute, including any toll.
  // The captain's own purse still has to cover wages and maintenance.
  if (sailsInFleet(state)) return 0;
  const a = currentAssessment(state);
  if (!a || a.result) return 0;
  const d = scaledDemand(state, a);
  const owed = assessmentDues(state);
  if (d.kind === "tribute") return d.gold + owed;
  if (d.kind === "feat" && d.feat === "hold_gold") return d.gold + owed;
  return owed;
}

export function describeDues(
  state: GameState,
  locale: "en" | "zh" = "en",
): string[] {
  const zh = locale === "zh";
  const arrears = arrearsDue(state);
  const toll = dragonKingDue(state);
  const lines: string[] = [];
  if (arrears > 0)
    lines.push(
      zh
        ? `另需补缴：此前考核未缴的 ${arrears} 金币`
        : `Also due: ${arrears} Gold left unpaid at an earlier Assessment`,
    );
  if (toll > 0) {
    if (sailsInFleet(state))
      lines.push(
        zh
          ? `金库另付龙王 ${toll} 金币`
          : `The Treasury also owes ${toll} Gold to the Dragon King`,
      );
    else
      lines.push(
        zh
          ? `另需缴付：欠龙王的 ${toll} 金币`
          : `Also due: ${toll} Gold for the Dragon King`,
      );
  }
  return lines;
}

// Simulate the actual charge on a copy. A Fleet verdict depends on the other captains.
export function assessmentPreview(state: GameState, bills: number) {
  const cicada = state.money < bills && hasCurio(state, "jade_cicada");
  const balanceAfterBills = cicada ? 0 : state.money - bills;
  if (balanceAfterBills < 0 || sailsInFleet(state) || !currentAssessment(state))
    return { cicada, balanceAfterBills, verdict: "none" as const, charge: 0 };
  const copy = structuredClone(state);
  copy.money = balanceAfterBills;
  const verdict = settleAssessment(copy, []);
  return {
    cicada,
    balanceAfterBills,
    verdict,
    charge: balanceAfterBills - copy.money,
  };
}

// On Fair Winds, unpaid Tribute and tolls carry to the next Assessment.
// Only the new demand is scaled by Under Watch.
export function settleAssessment(
  state: GameState,
  logs: LogLine[],
): AssessmentVerdict {
  const a = currentAssessment(state);
  if (!a || a.result) return "none";
  const d = scaledDemand(state, a);
  const arrears = arrearsDue(state);
  const toll = dragonKingDue(state);
  const owed = arrears + toll;
  logs.push({ key: "assessment.header", params: { leg: a.leg } });
  if (arrears > 0) {
    logs.push({ key: "assessment.collectsArrears", params: { gold: arrears } });
  }
  if (toll > 0) {
    logs.push({ key: "assessment.dragonAsks", params: { gold: toll } });
  }
  const covers = (gold: number) => state.money >= gold + owed;
  let passed: boolean;
  if (d.kind === "tribute") {
    passed = covers(d.gold);
    logs.push(
      passed
        ? { key: "assessment.tributePaid", params: { gold: d.gold } }
        : owed > 0
          ? {
              key: "assessment.tributeAndArrears",
              params: { gold: d.gold, owed, held: state.money },
            }
          : {
              key: "assessment.tributeShort",
              params: { gold: d.gold, held: state.money },
            },
    );
    if (passed) state.money -= d.gold;
  } else if (d.kind === "levy") {
    const delivered = state.customerCards.some(
      (o) => o.isLevy && state.completedOrders.includes(o.id),
    );
    logs.push({
      key: delivered ? "assessment.levyDelivered" : "assessment.levyMissing",
    });
    passed = delivered && covers(0);
  } else if (d.feat === "orders") {
    logs.push({
      key: "assessment.orderCount",
      params: { done: state.orderCount, asked: d.count },
    });
    passed = state.orderCount >= d.count && covers(0);
  } else {
    passed = covers(d.gold);
    logs.push(
      owed > 0
        ? {
            key: "assessment.holdAfterArrears",
            params: { gold: d.gold, owed, held: state.money },
          }
        : {
            key: "assessment.hold",
            params: { gold: d.gold, held: state.money },
          },
    );
  }
  // A Levy or an orders Feat can be met while what is owed is not.
  if (
    owed > 0 &&
    !passed &&
    !covers(0) &&
    (d.kind === "levy" || (d.kind === "feat" && d.feat === "orders"))
  ) {
    logs.push({
      key: "assessment.stillOwe",
      params: { owed, held: state.money },
    });
  }
  if (passed && owed > 0) {
    state.money -= owed;
    if (arrears > 0)
      logs.push({ key: "assessment.arrearsPaid", params: { gold: arrears } });
    if (toll > 0)
      logs.push({ key: "assessment.dragonPaid", params: { gold: toll } });
  }
  a.result = passed ? "passed" : "failed";
  state.tributeArrears = 0;

  if (hasCurio(state, "imperial_writ")) {
    state.curiosSpent.push("imperial_writ");
    logs.push({ key: "writ.spent" });
  }
  liftAssessmentBurdens(state);

  if (passed) {
    logs.push({ key: "assessment.passed" });
    if (a.final) {
      state.score += FINAL_ASSESSMENT_REPUTATION;
      logs.push({ key: "assessment.commends" });
    }
    return "passed";
  }
  logs.push({ key: "assessment.failed" });
  if (!impoundsOnFail(state)) {
    if (a.final) {
      logs.push({ key: "assessment.completes" });
    } else {
      layUnderWatch(state);
      logs.push(underWatchLine(state));
      // An unpaid Tribute, and anything already owed, falls due at the next
      // Assessment. A failed Levy or Feat adds nothing of its own.
      const carried = owed + (d.kind === "tribute" ? d.gold : 0);
      if (carried > 0) {
        state.tributeArrears = carried;
        logs.push({ key: "assessment.carried", params: { gold: carried } });
      }
    }
  }
  return "failed";
}

// All offered pieces leave the deck, even those the captain declines.
export function drawCurios(state: GameState, count: number): string[] {
  state.curioDeck = state.curioDeck.filter(
    (id) => !state.curios.includes(id) && !state.curiosSpent.includes(id),
  );
  return state.curioDeck.splice(0, count);
}

export function dealCurioOffer(state: GameState, logs: LogLine[]): boolean {
  if (hasOrigin(state, "fallen_prince")) {
    const held = state.curios.filter((id) => hasCurio(state, id));
    if (held.length === 0) {
      logs.push({ key: "assessment.noCurioToTake" });
      return false;
    }
    openCurioTray(state, held, true);
    logs.push({ key: "assessment.curioDemanded" });
    return true;
  }
  const offer = drawCurios(state, sealCurioOfferSize(state.seal));
  if (offer.length === 0) return false;
  openCurioTray(state, offer, false);
  logs.push({ key: "assessment.curioOffer" });
  return true;
}

function openCurioTray(
  state: GameState,
  choices: string[],
  tribute: boolean,
): void {
  state.curioChoices = choices;
  state.curioTribute = tribute;
  state.phase = "curio_draft";
  // An Assessment leads to the Shipyard, never back to the Pilgrim's opening chart.
  state.originCurioDraft = false;
  state.originDraftResume = null;
}

export function takeCurio(
  state: GameState,
  id: string,
  logs: LogLine[],
): boolean {
  if (
    state.phase !== "curio_draft" ||
    !state.curioChoices.includes(id) ||
    state.curiosSpent.includes(id)
  )
    return false;
  const curio = curioById(id);
  if (!curio || state.curios.includes(id) !== state.curioTribute) return false;
  if (state.curioTribute) {
    state.curios = state.curios.filter((x) => x !== id);
    state.curioTribute = false;
    logs.push({ key: "curio.surrendered", params: { curio: curio.id } });
  } else {
    state.curios.push(id);
    logs.push({ key: "curio.won", params: { curio: curio.id } });
  }
  state.curioChoices = [];
  return true;
}

// Book what was paid and waive remaining bills, including income tax, until round end.
export function spendJadeCicada(
  state: GameState,
  bill: "wages" | "maintenance",
  logs: LogLine[],
): boolean {
  if (!hasCurio(state, "jade_cicada")) return false;
  state.curiosSpent.push("jade_cicada");
  const taken = Math.max(0, state.money);
  state.roundCosts += taken;
  if (bill === "wages") state.workerWages += taken;
  else state.maintenanceCosts += taken;
  state.money = 0;
  // A new object, never a write into the old one: modifierFlags can be the
  // active boon's own modifiers from the catalogue.
  state.modifierFlags = { ...state.modifierFlags, bills_waived: 1 };
  logs.push({ key: "curio.cicada" });
  return true;
}
