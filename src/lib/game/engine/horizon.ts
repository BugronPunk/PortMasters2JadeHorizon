// =====================================================================
// [HORIZON 02, 03, 04] The Sea Chart, Imperial Assessments and Jade Curios:
// the systems that make a Horizon Voyage a roguelike voyage (see
// docs/HORIZON_PLAN.md).
//
// Everything a Horizon Voyage decides by chance is decided once, as the
// voyage begins, on named seeded streams (`assessment` for the Assessments,
// `curio` for the order curios are offered in), so a reload never rerolls an
// Assessment or an offer. Nothing here runs on a classic voyage: its
// assessments list is empty, so every reader below finds nothing to do.
//
// Dependencies point one way, like the rest of the engine: this module reads
// core, the content tables and the RNG, and lifecycle sequences it. The
// effects of individual curios and edicts are not here at all; they live in
// the functions that price what they touch (pricing, orders, workers,
// pirates, market), so each quote and its settlement stay one calculation.
// =====================================================================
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
  type EdictId,
} from "../constants";
// [HORIZON 09] The Almanac's curio and Tiding unlock schedule.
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
import { unlockedProducts, unlockedResources } from "../pools";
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
  tidingById,
  tidingChoiceCost,
  tidingOutcomeZh,
  tidingsFor,
} from "../tidings";
import {
  STANDING_TRAITS,
  WANDERING_TRAITS,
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
  fleetSpreadWide,
  hasCurio,
  hasOrigin,
} from "./core";

// First numbers, tuned in the Horizon Plan's balance pass.
export const UNDER_WATCH_SCALE = 1.25;
export const IMPERIAL_WRIT_SCALE = 0.8;
export const FINAL_ASSESSMENT_REPUTATION = 25;
// [HORIZON 07] What the Dragon King collects from his debtor at every
// Assessment, and what choosing the terms costs the Uncrowned Emperor.
export const DRAGON_KING_TOLL = 50;
const EMPEROR_DEMAND_SCALE = 1.25;
// [HORIZON 04] What the Twin Carp Casket holds each time a Tiding is answered.
const CARP_CASKET_GOLD = 12;
// A Feat of orders asks this many completed orders in the round, by leg.
const FEAT_ORDERS_BY_LEG: readonly number[] = [3, 4, 5];
// A Feat of holding asks for this multiple of the leg's Tribute in hand after
// the bills. It is kept, not paid, which is why it asks for more.
const FEAT_HOLD_SHARE = 1.5;

// How often each kind of demand is rolled, as relative weights.
const DEMAND_WEIGHTS: Array<[AssessmentDemand["kind"], number]> = [
  ["tribute", 4],
  ["levy", 3],
  ["feat", 3],
];

// What a good stands for when a Levy swaps it for another: a finished good's
// recipe value, or the middle of a raw good's base price.
function goodValue(type: string): number {
  const recipe = RECIPES[type];
  if (recipe) return recipe.value;
  const c = COMMODITIES[type];
  return c ? (c.basePrice[0] + c.basePrice[1]) / 2 : 0;
}

// [HORIZON 03] A Levy keeps its leg's template shape, the number of goods
// and how many of each, but every good is drawn per voyage from the goods of
// the same kind the leg has opened and worth between half and double the
// template's own good. The Levy changes from voyage to voyage without
// becoming much cheaper or much dearer than the template it stands for.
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

function rollDemand(
  rng: Rng,
  kind: AssessmentDemand["kind"],
  leg: number,
  tribute: number,
  levy: { port: string; raw: readonly string[]; products: readonly string[] },
): AssessmentDemand {
  const step = Math.min(leg, 3) - 1;
  if (kind === "levy") {
    const t = MANDATE_TEMPLATES[step];
    // [HORIZON 03] The Levy waits where the assessor does, so the port it
    // names is the port the chart ends the leg on.
    return {
      kind: "levy",
      port: levy.port,
      resources: rollLevyGoods(rng, t.resources, levy.raw, levy.products),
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

// A demand of the given kind for one leg: its tier's Tribute, and a Levy of
// goods the leg has opened, due where the chart puts the assessor.
function rollLegDemand(
  rng: Rng,
  kind: AssessmentDemand["kind"],
  leg: number,
  round: number,
  difficulty: Difficulty,
  chart: { seed: string; epoch: number },
): AssessmentDemand {
  const voyage = { difficulty, mode: "horizon" as const };
  return rollDemand(
    rng,
    kind,
    leg,
    HORIZON_LEGS[difficulty].tribute[leg - 1] ?? 0,
    {
      port: assessorPortForLeg(chart.seed, chart.epoch, leg),
      raw: unlockedResources(voyage, round),
      products: unlockedProducts(voyage, round),
    },
  );
}

// [HORIZON 07] The Uncrowned Emperor's second demand on every Assessment,
// always of another kind than the first. It is drawn on a stream of its own,
// so the first demand is the one every other captain would have been given.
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

// The Assessment schedule a seed produces, independent of any saved state.
// Kept separate from rollHorizonVoyage so the Lobby's Daily Voyage card can
// name today's first Assessment before a room exists, using exactly the
// draws the voyage itself will make. chartSeed is the seed the voyage charts
// with (the room's shared seed when the harbor shares a chart), which a Levy
// needs to name the assessor's port; it is the voyage's own seed otherwise.
export function rollAssessmentSchedule(
  seedBase: string,
  difficulty: Difficulty,
  voyageEpoch: number = 0,
  chartSeed: string = seedBase,
): Assessment[] {
  const tier = normalizeDifficulty(difficulty);
  const rounds = horizonAssessmentRounds(tier);
  const rng = createRng(`${seedBase}:V${voyageEpoch}:assessment`);
  // No edict repeats within a voyage.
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

// Rolls the voyage's Assessments and the order its curios will be offered
// in. Idempotent: a voyage that already has its Assessments keeps them, which
// is what lets every entry point (the voyage starting, a captain landing
// mid voyage, a save loading) call this without ever rerolling one.
export function rollHorizonVoyage(state: GameState, ctx: GameContext): void {
  if (state.mode !== "horizon" || state.assessments.length > 0) return;
  const difficulty = normalizeDifficulty(state.difficulty);
  state.assessments = rollAssessmentSchedule(
    ctx.seedBase,
    difficulty,
    state.voyageEpoch,
    ctx.chartSeedBase ?? ctx.seedBase,
  );
  // Only curios whose goods this voyage will ever open, so a Fair Winds
  // voyage is never offered a Pearl curio.
  const deckRng = createRng(`${ctx.seedBase}:V${state.voyageEpoch}:curio`);
  const finalTier = finalTierFor(state);
  // [HORIZON 09] The deck holds only curios this voyage could open and this
  // captain's Renown has revealed, so a page not yet read is never offered.
  state.curioDeck = shuffle(
    deckRng,
    CURIOS.filter(
      (c) => c.tier <= finalTier && curioUnlockLevel(c.id) <= state.renownLevel,
    ).map((c) => c.id),
  );
}

// ========== [HORIZON 02] The Sea Chart ==========
// Each leg is charted once, when its first round opens, on its own `chart`
// stream. Columns line up with the leg's rounds, the final column holds the
// Assessment port alone, and every card names the ports it leads to next.
// Because the seed is the captain's own and carries only the voyage epoch
// and the leg, a reload rebuilds the same leg exactly, and rolling a later
// leg late (a captain who joins mid voyage) still draws what everyone else
// on that voyage would have drawn.
const CHART_TRAIT_CHANCE = 0.3;
// [HORIZON 06] How often a chart stop carries a Tiding marker. It is rolled
// after the columns and leads, on the same chart stream, so a reload cannot
// move a story to another port.
const TIDING_CHANCE = 0.45;
// [HORIZON 06] The burden a censor's favor lays on the next Assessment.
const OWED_FAVOR_SCALE = 1.2;
// [HORIZON 02] Market Day's extra cargo lots.
export const MARKET_DAY_EXTRA_LOTS = 2;
// [HORIZON 02] Temple prices by leg: shedding a Burden, then a curio.
export const TEMPLE_SHED_COST: readonly number[] = [25, 45, 70];
export const TEMPLE_CURIO_COST: readonly number[] = [40, 60, 90];

const CHART_TIER_PORTS: readonly (readonly string[])[] = [
  PORTS_TIER0,
  PORTS_TIER1,
  PORTS_TIER2,
];

// The ports a leg's chart can use: every port the voyage has opened by that
// leg. The first leg sails the home coast; the second adds the outer islands
// and the third the far waters, matching the content tier each leg opens, so
// the horizon widens instead of moving. A leg past the authored
// tiers keeps every port.
export function chartPortsForLeg(leg: number): readonly string[] {
  const n = Math.min(Math.max(leg, 1), CHART_TIER_PORTS.length);
  return CHART_TIER_PORTS.slice(0, n).flat();
}

// The ports a leg adds to the chart, or none past the authored tiers.
export function chartNewPortsForLeg(leg: number): readonly string[] {
  if (leg < 1 || leg > CHART_TIER_PORTS.length) return [];
  return CHART_TIER_PORTS[leg - 1];
}

// Where the Emperor's assessor waits at the end of a leg. It is drawn from
// the leg's chart ports on its own stream of the chart seed, so the chart's
// last column and a Levy rolled when the voyage begins name the same port,
// and a shared chart puts every captain's assessor in the same place.
export function assessorPortForLeg(
  chartSeed: string,
  voyageEpoch: number,
  leg: number,
): string {
  const rng = createRng(`${chartSeed}:V${voyageEpoch}:L${leg}:assessor`);
  return pick(rng, chartPortsForLeg(leg));
}

// [HORIZON 02] The goods a port is known for, among those the voyage has
// opened: the goods its market leans toward and sells below base price. The
// chart card names them, so every port shows what the stop is worth.
export function portGoods(state: GameState, port: string): string[] {
  return unlockedResources(state, state.currentRound).filter((g) =>
    COMMODITIES[g]?.ports.includes(port),
  );
}

// Draws n distinct items, each with its own weight.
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
  // [HORIZON 10] A shared chart uses the room level base so every captain's
  // ports and Tidings match; a personal chart uses the captain's own base.
  const rng = createRng(
    `${ctx.chartSeedBase ?? ctx.seedBase}:V${state.voyageEpoch}:L${leg}:chart`,
  );
  const ports = chartPortsForLeg(leg);
  // The ports this leg opens, which the market banner announces as the
  // horizon widening. The first leg opens everything it sails, so nothing
  // there needs featuring.
  const opened = new Set(leg > 1 ? chartNewPortsForLeg(leg) : []);
  const assessorPort = assessorPortForLeg(
    ctx.chartSeedBase ?? ctx.seedBase,
    state.voyageEpoch,
    leg,
  );

  // Most ports carry no trait at all, and three always carry their own.
  const traits: Record<string, ChartTrait> = {};
  for (const port of ports) {
    if (STANDING_TRAITS[port]) traits[port] = STANDING_TRAITS[port];
    else if (rng() < CHART_TRAIT_CHANCE)
      traits[port] = pick(rng, WANDERING_TRAITS);
  }

  // Two or three ports per round, and the Assessment port alone in the last.
  // A port is not offered two rounds running, so every round's choice is a
  // move to somewhere new, and the round before the Assessment never offers
  // the assessor's own port. Only a pool too thin to deal two ports without
  // a repeat lets one back in. Ports the leg has just opened weigh double,
  // and its first round always shows at least one of them.
  const columns: ChartPort[][] = [];
  // The last leg always ended at its assessor's port, so a new leg's first
  // round counts that port as the one just sailed.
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

  // Every card leads to one or two ports next round, and every port next
  // round is reachable from at least one card, so no drawn chart strands a
  // choice or hides a branch behind an unmade pick.
  for (let i = 0; i < columns.length - 1; i++) {
    const prior = columns[i];
    const nextPorts = columns[i + 1].map((c) => c.port);
    const leadSets = prior.map(() => new Set<string>());
    prior.forEach((_, idx) => {
      leadSets[idx].add(pick(rng, nextPorts));
    });
    for (const port of nextPorts) {
      if (leadSets.some((s) => s.has(port))) continue;
      const room = leadSets.findIndex((s) => s.size < 2);
      if (room >= 0) {
        leadSets[room].add(port);
        continue;
      }
      // Every card already leads to two ports. Free one that another card
      // still leads to, so reachability is kept and no card gains a third.
      const idx = Math.floor(rng() * leadSets.length);
      const removable = [...leadSets[idx]].find((q) =>
        leadSets.some((s, j) => j !== idx && s.has(q)),
      );
      if (removable) leadSets[idx].delete(removable);
      leadSets[idx].add(port);
    }
    // Every card leads to two next ports when two are available, so the
    // captain always faces a real choice rather than a forced one. Cards
    // in the second to last column point at the single Assessment port and
    // stay at one lead by necessity; all others get a second.
    leadSets.forEach((set) => {
      if (set.size < 2) {
        const extra = nextPorts.filter((p) => !set.has(p));
        if (extra.length) set.add(pick(rng, extra));
      }
    });
    prior.forEach((card, idx) => {
      card.leads = [...leadSets[idx]];
    });
  }

  // [HORIZON 06] Some stops carry a Tiding. The draw happens last, so the
  // columns, traits and leads above are exactly what they were before
  // Tidings existed. Each story appears at most once per chart, and only
  // from the leg and tier the voyage has actually opened.
  // [HORIZON 09] Only stories whose Almanac page is open can appear.
  const storyPool = tidingsFor(leg, unlockedTierFor(state, firstRound)).filter(
    (t) => tidingUnlockLevel(t.id) <= state.renownLevel,
  );
  const usedStories = new Set<string>();
  // A port under the Mirage always has one, so those are dealt first, before
  // the other stops could use the leg's stories up.
  const cards = columns.flat();
  const underMirage = (card: ChartPort) => traits[card.port] === "mirage";
  for (const card of [
    ...cards.filter(underMirage),
    ...cards.filter((c) => !underMirage(c)),
  ]) {
    if (!underMirage(card) && rng() >= TIDING_CHANCE) continue;
    const open = storyPool.filter((t) => !usedStories.has(t.id));
    if (open.length === 0) continue;
    const story = pick(rng, open);
    card.tiding = story.id;
    usedStories.add(story.id);
  }

  return { leg, rounds, columns, traits };
}

// Rolls the current leg's chart if the voyage does not already hold it. A
// classic voyage never charters, and gets null.
export function ensureChart(
  state: GameState,
  ctx?: GameContext,
): VoyageChart | null {
  if (state.mode !== "horizon") return null;
  const leg = horizonLegFor(state.difficulty, state.currentRound);
  if (!state.chart || state.chart.leg !== leg) {
    state.chart = rollChart(state, ctx ?? { seedBase: state.seedBase }, leg);
  }
  return state.chart;
}

// The port cards on offer this round: the whole first column of a leg, and
// afterwards only the ports the last sailed port leads to. rollChart gives
// every card at least one lead, all of them in the next column, so a chart
// it drew always leaves a choice here. The fallbacks to the whole column
// cover only a save that lost its route or carries a chart this code did not
// draw, so the captain sees cards rather than an empty screen.
export function chartOptions(state: GameState): ChartPort[] {
  const chart = state.chart;
  if (!chart) return [];
  const offset = state.currentRound - chart.rounds[0];
  if (offset < 0 || offset >= chart.columns.length) return [];
  // [FLEET 07] A Blockade closes one port for the round. Every other card is
  // still offered; if the Blockade somehow leaves none, the whole column
  // stays on offer so a captain is never stranded on the chart.
  const open = (cards: ChartPort[]): ChartPort[] => {
    const closed = fleetClosedPort(state);
    if (!closed) return cards;
    const left = cards.filter((c) => c.port !== closed);
    return left.length ? left : cards;
  };
  const column = chart.columns[offset];
  // [HORIZON 07] The Star Reader needs no route to reach a port.
  if (offset === 0 || hasOrigin(state, "star_reader")) return open(column);
  const prev = state.route.find(
    (r) => r.round === state.currentRound - 1,
  )?.port;
  if (!prev) return open(column);
  const prevCard = chart.columns[offset - 1]?.find((c) => c.port === prev);
  if (!prevCard || prevCard.leads.length === 0) return open(column);
  const allowed = column.filter((c) => prevCard.leads.includes(c.port));
  if (!allowed.length) return open(column);
  // [FLEET 05] A fleet that stood at three or more ports last round sees one
  // extra card: the first in the column its last port does not lead to,
  // placed last so the default course stays the first card. Never outside a
  // Fleet Voyage (see fleetSpreadWide).
  if (fleetSpreadWide(state)) {
    const extra = column.find((c) => !allowed.includes(c));
    if (extra) return open([...allowed, extra]);
  }
  return open(allowed);
}

// The ports a card opens up next round, as the captain could sail to them:
// the routes drawn from it, or the whole next column for the Star Reader.
export function chartLeads(state: GameState, card: ChartPort): string[] {
  if (!hasOrigin(state, "star_reader")) return card.leads;
  const next = chartPreview(state)[0];
  return next ? next.ports : card.leads;
}

// The remaining columns of the current leg, as a preview of the choices to
// come. Purely for the chart screen.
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

// Whether this round's chart column is the leg's lone Assessment port.
export function isAssessmentChartRound(state: GameState): boolean {
  const chart = state.chart;
  if (!chart) return false;
  return state.currentRound === chart.rounds[chart.rounds.length - 1];
}

// The trait in force for the round spent at the chosen port. Read by every
// function that prices what a trait touches, so the quote and the charge
// stay one calculation.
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
  // [HORIZON 07] The Pilgrim walks in with the temple's blessing: a Burden
  // is shed without paying, on every leg.
  if (hasOrigin(state, "pilgrim")) return 0;
  return TEMPLE_SHED_COST[Math.min(chartLeg(state), 3) - 1] ?? 0;
}

export function templeCurioCost(state: GameState): number {
  return TEMPLE_CURIO_COST[Math.min(chartLeg(state), 3) - 1] ?? 0;
}

function openTempleOffer(state: GameState, logs: LogLine[]) {
  state.templeCurioChoices = state.curioDeck
    .filter((id) => !state.curios.includes(id))
    .slice(0, 2);
  if (state.templeCurioChoices.length > 0) logs.push({ key: "temple.offer" });
}

// Sets the round's port of call. Clicking a different card before the room
// sails simply replaces the choice until a Tiding or Temple action commits
// the captain to that stop for the round.
export function choosePortOfCall(
  state: GameState,
  port: string,
  logs: LogLine[],
) {
  if (state.mode !== "horizon" || state.phase !== "chart") return;
  if (!chartOptions(state).some((c) => c.port === port)) return;
  // [HORIZON 06] Once the stop's story is answered or a Temple rite/curio
  // purchase has been used, the course is set for the round so a captain
  // cannot pocket an outcome and switch ports for another trait or tray.
  if (courseLockedThisRound(state)) return;
  if (state.portOfCall === port) return;
  state.portOfCall = port;
  state.route = state.route.filter((r) => r.round !== state.currentRound);
  state.route.push({ round: state.currentRound, port });
  state.templeCurioChoices = [];
  logs.push({ key: "chart.portSet", params: { port } });
  const trait = activeChartTrait(state);
  if (trait) {
    logs.push({ key: "chart.trait", params: { trait } });
  }
  if (trait === "temple") openTempleOffer(state, logs);
}

// [HORIZON 06] The chart card the captain is standing on, if any.
function currentChartCard(state: GameState): ChartPort | undefined {
  const chart = state.chart;
  if (!chart || !state.portOfCall) return undefined;
  const offset = state.currentRound - chart.rounds[0];
  return chart.columns[offset]?.find((c) => c.port === state.portOfCall);
}

// Whether this round's stop has already been answered. One story per round,
// so the chart cannot be farmed by picking and switching.
export function tidingDoneThisRound(state: GameState): boolean {
  return state.tidingHistory.some((r) => r.round === state.currentRound);
}

// Whether a Temple curio purchase or Burden rite was already used this round.
function templeDoneThisRound(state: GameState): boolean {
  return state.templeUsedRound === state.currentRound;
}

// Once a captain commits to a stop's Tiding or Temple service, switching to a
// different port of call on this round's chart is locked.
export function courseLockedThisRound(state: GameState): boolean {
  return tidingDoneThisRound(state) || templeDoneThisRound(state);
}

// The story waiting at the chosen port, if it has not been answered yet.
// Set Sail refuses to leave while one is pending, so a captain always sees
// the card before the Boon draft opens.
export function pendingTiding(state: GameState): Tiding | undefined {
  if (state.mode !== "horizon" || state.phase !== "chart") return undefined;
  if (tidingDoneThisRound(state)) return undefined;
  const card = currentChartCard(state);
  return card?.tiding ? tidingById(card.tiding) : undefined;
}

// [HORIZON 07] The answers this captain can give a story: everyone's, and the
// one written for their own origin if the story has it.
export function tidingChoicesFor(
  state: GameState,
  story: Tiding,
): TidingChoice[] {
  return story.choices.filter((c) => !c.origin || hasOrigin(state, c.origin));
}

// The Jade Curios a Tiding's curio could be drawn from: any this voyage
// could open and this captain's Renown has revealed, not yet held. Each is
// equally likely.
function tidingCurioPool(state: GameState) {
  return CURIOS.filter(
    (c) =>
      c.tier <= finalTierFor(state) &&
      curioUnlockLevel(c.id) <= state.renownLevel &&
      !state.curios.includes(c.id),
  );
}

// [HORIZON 07] What every draw inside a Tiding outcome would read right now,
// so the Pilgrim's card can show the exact odds of those draws too: the
// hold a lost good is taken from, the Burdens a rite lifts in order, and
// how many curios a won one is drawn from.
export function tidingDraws(state: GameState): TidingDraws {
  return {
    held: { ...state.inventory },
    burdens: [...state.burdens],
    curios: tidingCurioPool(state).length,
  };
}

// Applies one outcome's effects in order and returns the plain lines the
// resolved card shows, in both tongues. The same effect list the card
// described, so what a captain read is what the hold, purse, crew and
// burdens actually get. The English line still goes to the shared log;
// the Chinese line rides along in the record so a zh reader sees the
// outcome in Chinese without changing what other captains see.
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
      state.score = Math.max(0, state.score + effect.amount);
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
      const nameZh = burden?.nameZh ?? name;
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
          zh: `负担「${burden?.nameZh ?? burden?.name ?? lifted}」已卸下。`,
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
      const open = tidingCurioPool(state);
      if (open.length === 0) {
        parts.push({
          en: "No jade piece remained to be won.",
          zh: "已无玉制珍玩可赢。",
        });
      } else {
        const curio = pick(rng, open);
        state.curios.push(curio.id);
        state.curioDeck = state.curioDeck.filter((id) => id !== curio.id);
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

// Answers this round's Tiding. The outcome is rolled once on the `tiding`
// stream, keyed by the story and the choice, and the record is kept, so a
// reload shows the same resolved card and can never apply a second outcome.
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
  // A priced choice must be covered in full. The card disables a choice the
  // purse cannot pay, and the engine refuses it here as well, so a stale
  // click can never buy a reward at a discount. A free answer is open to any
  // purse, even one in debt, since Set Sail waits on the story.
  if (!canPay(state, tidingChoiceCost(chosen))) return false;
  const rng = createRng(
    `${ctx?.seedBase ?? "chart"}:V${state.voyageEpoch}:tiding:R${state.currentRound}:${story.id}:${chosen.id}`,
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
  // [HORIZON 04] The Twin Carp Casket pays for every story answered with it
  // aboard, so not for the one that brings it.
  const casket = hasCurio(state, "twin_carp_casket");
  const parts = applyTidingEffects(state, outcome.effects, rng, logs);
  const outcomeZh = tidingOutcomeZh(story.id, chosen.id, idx) ?? outcome.text;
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

// Buys one of the Temple's two curios at the leg's price.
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

// Pays the Temple to shed one Burden.
export function shedBurdenAtTemple(
  state: GameState,
  burdenId: string,
  logs: LogLine[],
) {
  if (state.phase !== "chart" || activeChartTrait(state) !== "temple") return;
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
  logs.push(
    cost === 0
      ? { key: "temple.freeRite", params: { burden: burdenId } }
      : { key: "temple.rite", params: { burden: burdenId, cost } },
  );
}

// Opens the round on the chart. The voyage's first round and every round
// boundary call this on a Horizon Voyage; a captain landing mid voyage
// reaches it through snapToCheckpoint.
export function startCharting(
  state: GameState,
  logs: LogLine[],
  ctx?: GameContext,
) {
  if (state.mode !== "horizon") return;
  state.phase = "chart";
  state.portOfCall = null;
  state.templeCurioChoices = [];
  state.templeUsedRound = null;
  const chart = ensureChart(state, ctx);
  if (!chart) return;
  logs.push({ key: "chart.header", params: { round: state.currentRound } });
  if (chart.rounds[0] === state.currentRound) {
    const opened = chartNewPortsForLeg(chart.leg);
    // The first leg's waters are all new. A later leg keeps every port
    // already sailed and adds its own, so the log names only the additions.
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

// [HORIZON 07] A Burden is lifted by the Assessment it raises, except from
// the Exiled Minister, who sheds one only at a Temple or by a Tiding.
export function liftAssessmentBurdens(state: GameState): void {
  if (hasOrigin(state, "exiled_minister")) return;
  state.burdens = state.burdens.filter(
    (b) => b !== "under_watch" && b !== "owed_favor",
  );
}

// Lays Under Watch on a captain whose failed Assessment did not end the
// voyage. The Minister may be carrying it already.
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

// The Assessment that falls on the current round, if any.
export function currentAssessment(state: GameState): Assessment | undefined {
  if (state.mode !== "horizon") return undefined;
  return state.assessments.find((a) => a.round === state.currentRound);
}

// The next Assessment still to come (or the one under way this round), for
// the status panel. Undefined once every Assessment has been settled. A
// captain who joined mid voyage may carry an earlier, unresulted Assessment
// (they were not there when it fell due), so only this round and later count;
// otherwise the panel would point at a demand that can never be answered.
export function nextAssessment(state: GameState): Assessment | undefined {
  if (state.mode !== "horizon") return undefined;
  return state.assessments.find(
    (a) => !a.result && a.round >= state.currentRound,
  );
}

// [HORIZON 07] The Assessment whose demand the Uncrowned Emperor has still to
// choose, or undefined. The choice is made on the Sea Chart, so once the
// Assessment's own round has left the chart the first demand stands.
export function openTerms(state: GameState): Assessment | undefined {
  const a = nextAssessment(state);
  if (!a?.terms?.other) return undefined;
  return a.round > state.currentRound || state.phase === "chart"
    ? a
    : undefined;
}

// The same choice while it is on screen. Like a Tiding, it holds Set Sail.
export function pendingTerms(state: GameState): Assessment | undefined {
  return state.phase === "chart" ? openTerms(state) : undefined;
}

// The two demands on offer, each as the assessor would check it.
export function termsOffered(
  state: GameState,
  a: Assessment,
): AssessmentDemand[] {
  const both = a.terms?.other ? [a.demand, a.terms.other] : [a.demand];
  return both.map((demand) => scaledDemand(state, { ...a, demand }));
}

// Settles the open choice: 0 keeps the first demand, 1 takes the second.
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

// What the demand is multiplied by right now: Under Watch raises it, the
// Imperial Writ lowers it, Owed a Favor raises it until its Assessment ends,
// and the factors together decide the final figure.
export function demandScale(state: GameState): number {
  let scale = 1;
  if (state.burdens.includes("under_watch")) scale *= UNDER_WATCH_SCALE;
  if (state.burdens.includes("owed_favor")) scale *= OWED_FAVOR_SCALE;
  if (hasCurio(state, "imperial_writ")) scale *= IMPERIAL_WRIT_SCALE;
  // [HORIZON 07] The Imperial Clerk knows which forms to file: every demand
  // is 15% lower, applied with the other multipliers.
  if (hasOrigin(state, "imperial_clerk")) scale *= 0.85;
  // [HORIZON 08] Higher Tribute raises every demand by fifteen percent. It
  // sits with the other multipliers, so the panel's figure, the Levy board,
  // and the check all read the same one.
  scale *= sealDemandMultiplier(state.seal);
  return scale;
}

// Rounds a scaled Gold figure up to whole Gold. The modifiers are multiplied as
// floats, so a product that is exactly a whole number can come out a hair
// above it (5 * 1.2000000000000002 is 6.000000000000001), and a bare ceil
// would then charge one Gold too many. Nine decimals is far finer than any
// real figure, so this only ever clears that float noise.
function ceilGold(value: number): number {
  return Math.ceil(Number(value.toFixed(9)));
}

// A demand counted in goods or orders is only a handful of units, and
// rounding each figure on its own would swallow a modifier whole: 15% off a
// Levy of 2 Brocade and 1 Sachet rounds straight back to 2 and 1. A counted
// demand is therefore scaled as a whole and rounded to the
// nearest unit, and when the modifiers together move it by at least this
// share it always moves by at least one unit. Every single modifier is 15%
// or more, so each one is always felt on its own; a mix that nearly cancels
// out, such as the Clerk under Higher Tribute, rounds where it lands.
const DEMAND_FELT_SHARE = 0.1;

function scaledCount(count: number, k: number, least: number): number {
  let target = Math.round(Number((count * k).toFixed(9)));
  if (k <= 1 - DEMAND_FELT_SHARE) target = Math.min(target, count - 1);
  else if (k >= 1 + DEMAND_FELT_SHARE) target = Math.max(target, count + 1);
  return Math.max(least, target);
}

// Shares a Levy's scaled total among its goods in the template's own
// proportions, as closely as whole goods allow, keeping at least one of
// each. A spare unit goes to the good whose share was cut the most, and a
// unit too many comes off the good whose share was cut the least; a tie
// goes to the good listed first.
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

// The demand as the assessor will actually check it, every adjustment in.
// The status panel, the Levy on the trade board and the check itself all
// read this one function, so the figure a captain plans for is the figure
// they are held to.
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
    if (!(total > 0)) return d;
    return {
      ...d,
      resources: spreadLevy(
        d.resources,
        scaledCount(total, k, d.resources.length),
      ),
    };
  }
  if (d.feat === "orders") return { ...d, count: scaledCount(d.count, k, 1) };
  return { ...d, gold: ceilGold(d.gold * k) };
}

// One plain line for a demand, used in the log and on screen.
export function describeDemand(
  d: AssessmentDemand,
  locale: "en" | "zh" = "en",
): string {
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
    return `Feat: complete ${d.count} trade orders in the round`;
  // Checked at settlement, after wages and maintenance and before the
  // Shipyard, so the text names that moment rather than the end of the round.
  return `Feat: hold ${d.gold} Gold after wages and maintenance`;
}

// The Levy as a trade order, or undefined unless this round's Assessment is
// a Levy. Settles exactly like a mandate: no VAT, freight charged, the token
// reward paid.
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

// Tribute still owed from an earlier Assessment (see tributeArrears in
// ../types). Read through here so a save that predates arrears owes nothing.
export function arrearsDue(state: GameState): number {
  return Math.max(0, state.tributeArrears ?? 0);
}

// [HORIZON 07] What the Dragon King takes at the next Assessment: a fixed
// sum, never scaled by what raises or lowers the demand itself.
export function dragonKingDue(state: GameState): number {
  return hasOrigin(state, "dragon_debtor") && nextAssessment(state)
    ? DRAGON_KING_TOLL
    : 0;
}

// Everything due at the next Assessment besides its own demand.
export function assessmentDues(state: GameState): number {
  return arrearsDue(state) + dragonKingDue(state);
}

// The Gold this round's Assessment needs in hand once wages and maintenance
// are paid: a Tribute or a Feat of holding, plus anything owed. Zero on a
// round without an Assessment still to settle. The Settlement screen reads
// this to warn before an escort would leave the captain short.
export function assessmentGoldNeeded(state: GameState): number {
  const a = currentAssessment(state);
  if (!a || a.result) return 0;
  const d = scaledDemand(state, a);
  const owed = assessmentDues(state);
  if (d.kind === "tribute") return d.gold + owed;
  if (d.kind === "feat" && d.feat === "hold_gold") return d.gold + owed;
  return owed;
}

// The lines shown under a demand, one for each sum due on top of it.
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
  if (toll > 0)
    lines.push(
      zh
        ? `另需缴付：欠龙王的 ${toll} 金币`
        : `Also due: ${toll} Gold for the Dragon King`,
    );
  return lines;
}

// Runs the round's Assessment, if there is one, at the end of settlement:
// after wages and maintenance, so a captain always knows what they have left
// to pay with. Takes a Tribute only when it can be paid in full, records the
// result, spends the Imperial Writ, lifts or lays Under Watch, and pays the
// final commendation. Ending the voyage on an impounding failure and offering
// curios after a pass are left to the caller (finishSettlement in
// ./lifecycle), which owns the phase transitions.
//
// Arrears: a Tribute left unpaid on Fair Winds is not forgiven. It falls due
// in full at the next Assessment, whatever that one demands, and the
// Assessment passes only if it is paid as well. Under Watch still raises the
// new demand, so paying on time is always cheaper than letting it lapse. The
// Dragon King's toll is owed the same way and is carried with them.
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
  // Whether the purse covers what is owed on top of any Gold the demand
  // itself takes or wants to see.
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
  // Whatever happens below, what was owed has now been settled or is carried
  // again; a pass or the end of the voyage clears it.
  state.tributeArrears = 0;

  // The Writ, Under Watch and Owed a Favor each last until this Assessment
  // ends.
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

// Deals the next curio offer: the first few curios left in the voyage's deck
// that are not already aboard, three or two under Seal VII. Those leave the
// deck whichever is chosen, so an offer is never repeated. Returns false when
// the deck has run dry, which the caller treats as no offer at all.
// [HORIZON 07] The Fallen Prince is shown the pieces still working aboard
// instead, and hands one over.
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
  const offer: string[] = [];
  const rest: string[] = [];
  // [HORIZON 08] The Narrow Choice offers two instead of three.
  const offerSize = sealCurioOfferSize(state.seal);
  for (const id of state.curioDeck) {
    if (state.curios.includes(id)) continue;
    if (offer.length < offerSize) offer.push(id);
    else rest.push(id);
  }
  state.curioDeck = rest;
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
  // [HORIZON 07] An Assessment's tray always leads on to the Shipyard. The
  // Pilgrim's opening choice is long over by now, so nothing left of it may
  // turn this choice back toward the Sea Chart.
  state.originCurioDraft = false;
  state.originDraftResume = null;
}

// Settles the choice on screen: takes one curio from the offer, or hands one
// over for the Fallen Prince. Returns false if the choice is not part of the
// tray, so a stale click can never change anything.
export function takeCurio(
  state: GameState,
  id: string,
  logs: LogLine[],
): boolean {
  if (state.phase !== "curio_draft" || !state.curioChoices.includes(id))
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

// [HORIZON 04] The Jade Cicada: the first time a bill would bankrupt the
// captain, whatever they hold goes to it and the voyage sails on at 0 Gold.
// Returns whether it saved them, spending it if so. What it hands over is
// booked as the round's cost, like any bill paid, so the round's ledger adds
// up. The rest of the round's bills are waived, its income tax included (see
// cicadaWaives in ./pricing): the flag lasts until the round closes.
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
