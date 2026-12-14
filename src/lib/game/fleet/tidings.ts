// =====================================================================
// [FLEET 10] Fleet Tidings 船队见闻 (docs/FLEET_PLAN.md, section 10).
//
// One tiding reaches the fleet on every leg of Open Waters and Monsoon
// Season, drawn when the leg opens from the room seed every captain shares.
// The fleet votes on how to answer while the Sea Chart of the leg's opening
// round is open, and the ballot is counted as the room sets sail. The
// majority wins; a tie goes to the Flagship, then the host, then the
// earliest captain who voted for a tied answer. Some answers ask one ship to
// volunteer: that ship sits out Port Purchase for the round, for a reward to
// the Treasury or to Fleet Honor.
//
// A tiding is a shared decision, so the effects that touch the Treasury, the
// Honor and the Red Sails are applied here, in the server's own copy. The
// volunteer's skipped Port Purchase reaches that captain's save through the
// optional `fleetTidings` hook, guarded by voyage epoch and round like the
// other Fleet hooks.
// =====================================================================
import { createRng, pick, type Rng } from "../rng";
import { fleetLegStartRound } from "./talents";
import type { FleetEvent } from "./events";
import type { GameState } from "../types";
import type { Bilingual } from "./names";
import { lowerRedSails } from "./redsails";
import type { FleetState } from "./state";
import { fleetTier } from "./tiers";

export type FleetTidingId =
  | "merchant_tale"
  | "gathering_storm"
  | "harvest_fleet"
  | "distant_letter"
  | "harbor_fair"
  | "kind_welcome";

export type FleetTidingOptionId = "a" | "b";

// What an answer does to the fleet. Every field is optional, so an answer
// may pay Gold, earn Honor, calm the Red Sails or ask for a volunteer.
export type FleetTidingEffect = {
  treasury?: number;
  honor?: number;
  // Points the Red Sails fall.
  redSails?: number;
};

export type FleetTidingOption = {
  name: Bilingual;
  help: Bilingual;
  // The good outcome, certain unless odds are given.
  effect: FleetTidingEffect;
  // A risky answer: the effect above lands with this chance, and the other
  // effect lands otherwise. The tiding's own roll decides.
  odds?: { chance: number; otherwise: FleetTidingEffect };
  // Whether this answer asks one ship to sit out this round's Port Purchase.
  volunteer?: boolean;
};

export type FleetTidingDef = {
  name: Bilingual;
  story: Bilingual;
  options: Record<FleetTidingOptionId, FleetTidingOption>;
};

export type FleetTiding = {
  leg: number;
  id: FleetTidingId;
  // The roll that decides a risky answer, drawn once with the tiding, so the
  // result is the same on every server and can be tested without a clock.
  roll: number;
  votes: Record<string, FleetTidingOptionId>;
  // The answer the fleet chose, or null until the ballot is counted.
  choice: FleetTidingOptionId | null;
  // The captain who volunteered, or the one named as the fleet sets sail
  // when the winning answer asks for a volunteer and nobody claimed it.
  volunteer: string | null;
};

export const FLEET_TIDING_IDS: readonly FleetTidingId[] = [
  "merchant_tale",
  "gathering_storm",
  "harvest_fleet",
  "distant_letter",
  "harbor_fair",
  "kind_welcome",
];

// All six names are four characters in Chinese, like every other named item.
export const FLEET_TIDINGS: Record<FleetTidingId, FleetTidingDef> = {
  merchant_tale: {
    name: { en: "A Merchant's Tale", zh: "商旅传闻" },
    story: {
      en: "A broker whispers of a prize cargo bound for a distant port, and asks whether the fleet will pass the word along.",
      zh: "一名牙人低声说起一批正运往远方港口的紧俏货，问船队愿不愿意把这消息传出去。",
    },
    options: {
      a: {
        name: { en: "Trade for News", zh: "换取情报" },
        help: {
          en: "Sell the rumor to the broker. The Treasury usually gains 12 Gold, but the news may fetch nothing.",
          zh: "把消息卖给牙人。金库多半得 12 金币，也可能一文不值。",
        },
        effect: { treasury: 12 },
        odds: { chance: 0.75, otherwise: {} },
      },
      b: {
        name: { en: "Spread the Word", zh: "传扬消息" },
        help: {
          en: "Pass the rumor to every ship in port. Fleet Honor rises by 1.",
          zh: "把消息告诉港里的每艘船。船队荣誉加 1 点。",
        },
        effect: { honor: 1 },
      },
    },
  },
  gathering_storm: {
    name: { en: "A Gathering Storm", zh: "海上风浪" },
    story: {
      en: "Grey clouds gather off the bow, and the harbor pilots argue over the safest course.",
      zh: "船头前乌云聚集，港里的引水人争论着哪条航路最稳当。",
    },
    options: {
      a: {
        name: { en: "Shelter the Fleet", zh: "避风停泊" },
        help: {
          en: "Anchor until the storm passes. The Red Sails fall by 1.",
          zh: "等风浪过去再走。赤帆降 1 级。",
        },
        effect: { redSails: 1 },
      },
      b: {
        name: { en: "Send a Ship Ahead", zh: "派船先行" },
        help: {
          en: "One ship volunteers to scout ahead and sits out this round's Port Purchase. The Red Sails fall by 2.",
          zh: "一艘船自愿先行探路，本回合不进港进货。赤帆降 2 级。",
        },
        effect: { redSails: 2 },
        volunteer: true,
      },
    },
  },
  harvest_fleet: {
    name: { en: "The Harvest Fleet", zh: "丰收船队" },
    story: {
      en: "A harvest fleet heavy with grain asks the fleet to see it safely into port.",
      zh: "一支满载谷物的丰收船队，请船队护送它平安进港。",
    },
    options: {
      a: {
        name: { en: "Load the Barges", zh: "满载而归" },
        help: {
          en: "Take on grain cheaply. The Treasury usually gains 15 Gold, or 5 if the barges are lighter than promised.",
          zh: "低价收下谷物。金库多半得 15 金币，若驳船装得少就只有 5 金币。",
        },
        effect: { treasury: 15 },
        odds: { chance: 0.7, otherwise: { treasury: 5 } },
      },
      b: {
        name: { en: "Share the Harvest", zh: "分给各船" },
        help: {
          en: "Every ship takes a share for its crew. Fleet Honor rises by 1.",
          zh: "每艘船都分一份给船员。船队荣誉加 1 点。",
        },
        effect: { honor: 1 },
      },
    },
  },
  distant_letter: {
    name: { en: "A Distant Letter", zh: "远方来信" },
    story: {
      en: "A sealed letter from a distant governor arrives, offering favor for a word in the right ear.",
      zh: "远方一位官员寄来一封火漆信，说只要有人替他美言几句，必有回报。",
    },
    options: {
      a: {
        name: { en: "Answer the Letter", zh: "回信一封" },
        help: {
          en: "The governor remembers the courtesy. Fleet Honor rises by 1.",
          zh: "官员会记得这份情面。船队荣誉加 1 点。",
        },
        effect: { honor: 1 },
      },
      b: {
        name: { en: "Sell the Letter", zh: "变卖信件" },
        help: {
          en: "A collector pays for the seal. The Treasury usually gains 12 Gold, or 3 if the buyer haggles.",
          zh: "有藏家愿为这枚火漆出价。金库多半得 12 金币，若买家压价就只有 3 金币。",
        },
        effect: { treasury: 12 },
        odds: { chance: 0.75, otherwise: { treasury: 3 } },
      },
    },
  },
  harbor_fair: {
    name: { en: "The Harbor Fair", zh: "港口集市" },
    story: {
      en: "The harbor holds its yearly fair, and the guild asks each ship for a hand at the stalls.",
      zh: "港口办起一年一度的集市，行会请每艘船出个人手去摊子上帮忙。",
    },
    options: {
      a: {
        name: { en: "Send a Volunteer", zh: "派船相助" },
        help: {
          en: "One ship volunteers at the fair and sits out this round's Port Purchase. The Treasury gains 12 Gold.",
          zh: "一艘船自愿去集市帮忙，本回合不进港进货。金库得 12 金币。",
        },
        effect: { treasury: 12 },
        volunteer: true,
      },
      b: {
        name: { en: "Keep Every Hold Open", zh: "各守货舱" },
        help: {
          en: "Every ship keeps to its cargo. Fleet Honor rises by 1.",
          zh: "每艘船都守着自己的货舱。船队荣誉加 1 点。",
        },
        effect: { honor: 1 },
      },
    },
  },
  kind_welcome: {
    name: { en: "A Kind Welcome", zh: "他乡好意" },
    story: {
      en: "The harbor elders offer a warm welcome and an escort through the shallows.",
      zh: "港里的长者热情款待，还愿意派引水船送船队穿过浅滩。",
    },
    options: {
      a: {
        name: { en: "Return the Kindness", zh: "派船回礼" },
        help: {
          en: "One ship volunteers to carry gifts ashore and sits out this round's Port Purchase. Fleet Honor rises by 1.",
          zh: "一艘船自愿把回礼送上岸，本回合不进港进货。船队荣誉加 1 点。",
        },
        effect: { honor: 1 },
        volunteer: true,
      },
      b: {
        name: { en: "Accept the Escort", zh: "接受护航" },
        help: {
          en: "The pilots see the fleet through the shallows. The Red Sails fall by 1.",
          zh: "引水船带船队穿过浅滩。赤帆降 1 级。",
        },
        effect: { redSails: 1 },
      },
    },
  },
};

export function isFleetTidingId(raw: unknown): raw is FleetTidingId {
  return (
    typeof raw === "string" &&
    (FLEET_TIDING_IDS as readonly string[]).includes(raw)
  );
}

export function isFleetTidingOptionId(
  raw: unknown,
): raw is FleetTidingOptionId {
  return raw === "a" || raw === "b";
}

export function tidingName(id: FleetTidingId): Bilingual {
  return FLEET_TIDINGS[id].name;
}

export function tidingOptionName(
  id: FleetTidingId,
  option: FleetTidingOptionId,
): Bilingual {
  return FLEET_TIDINGS[id].options[option].name;
}

// Whether an answer on this tiding asks for a volunteer.
export function tidingAsksVolunteer(id: FleetTidingId): boolean {
  const options = FLEET_TIDINGS[id].options;
  return options.a.volunteer === true || options.b.volunteer === true;
}

// The tiding for one leg, drawn from the room seed every captain shares. Its
// roll is drawn at the same time, so a risky answer resolves the same way on
// every server and every reload.
export function makeFleetTiding(
  difficulty: unknown,
  leg: number,
  seedBase: string,
  voyageEpoch: number,
): FleetTiding | null {
  if (!fleetTier(difficulty).fleetTidings) return null;
  const rng: Rng = createRng(`${seedBase}:V${voyageEpoch}:tiding:${leg}`);
  const id = pick(rng, FLEET_TIDING_IDS);
  return {
    leg,
    id,
    roll: rng(),
    votes: {},
    choice: null,
    volunteer: null,
  };
}

// Draws the leg's tiding if the fleet does not already have one, and returns
// the event that announces it. A repeated call can never draw twice.
export function startFleetTidings(
  state: {
    difficulty: unknown;
    leg: number;
    outcome: unknown;
    tiding: FleetTiding | null;
  },
  seedBase: string,
  voyageEpoch: number,
): FleetEvent[] {
  if (state.outcome) return [];
  if (state.tiding && state.tiding.leg === state.leg) return [];
  const made = makeFleetTiding(
    state.difficulty,
    state.leg,
    seedBase,
    voyageEpoch,
  );
  if (!made) return [];
  state.tiding = made;
  return [{ kind: "tiding_new", tiding: made.id, leg: made.leg }];
}

type TidingRefusal =
  | "voyage_over"
  | "unknown_captain"
  | "captain_laid_up"
  | "no_tiding"
  | "tiding_closed"
  | "unknown_tiding"
  | "no_volunteer"
  | "volunteer_taken";

export type FleetTidingResult<T> =
  { ok: true; value: T } | { ok: false; reason: TidingRefusal };

// One captain's answer. The server checks the room is on the Sea Chart of
// the leg's opening round; the rules here check the captain, the tiding and
// the answer itself.
export function voteForTiding(
  state: {
    outcome: unknown;
    leg: number;
    captains: readonly { userId: string; status: string }[];
    tiding: FleetTiding | null;
  },
  userId: string,
  option: FleetTidingOptionId,
): FleetTidingResult<FleetTidingOptionId> {
  if (state.outcome) return { ok: false, reason: "voyage_over" };
  const captain = state.captains.find((c) => c.userId === userId);
  if (!captain) return { ok: false, reason: "unknown_captain" };
  if (captain.status !== "sailing")
    return { ok: false, reason: "captain_laid_up" };
  const tiding = state.tiding;
  if (!tiding || tiding.leg !== state.leg)
    return { ok: false, reason: "no_tiding" };
  if (tiding.choice !== null) return { ok: false, reason: "tiding_closed" };
  if (!isFleetTidingOptionId(option))
    return { ok: false, reason: "unknown_tiding" };
  tiding.votes[userId] = option;
  return { ok: true, value: option };
}

// One captain claims the volunteer's place while the ballot is open. The
// first claim wins; the ballot may still choose the other answer, in which
// case the volunteer is not called on.
export function volunteerForTiding(
  state: {
    outcome: unknown;
    leg: number;
    captains: readonly { userId: string; status: string }[];
    tiding: FleetTiding | null;
  },
  userId: string,
): FleetTidingResult<string> {
  if (state.outcome) return { ok: false, reason: "voyage_over" };
  const captain = state.captains.find((c) => c.userId === userId);
  if (!captain) return { ok: false, reason: "unknown_captain" };
  if (captain.status !== "sailing")
    return { ok: false, reason: "captain_laid_up" };
  const tiding = state.tiding;
  if (!tiding || tiding.leg !== state.leg)
    return { ok: false, reason: "no_tiding" };
  if (tiding.choice !== null) return { ok: false, reason: "tiding_closed" };
  if (!tidingAsksVolunteer(tiding.id))
    return { ok: false, reason: "no_volunteer" };
  if (tiding.volunteer && tiding.volunteer !== userId)
    return { ok: false, reason: "volunteer_taken" };
  tiding.volunteer = userId;
  return { ok: true, value: userId };
}

// The answer the fleet chose: the most votes wins, and a tie goes to the
// Flagship's vote, then the host's, then the earliest captain in the roster
// who voted for one of the tied answers. Null when nobody voted.
export function tidingWinner(
  votes: Readonly<Record<string, FleetTidingOptionId>>,
  captains: readonly { userId: string; role: string | null }[],
  hostId: string | null,
): FleetTidingOptionId | null {
  const tally = new Map<FleetTidingOptionId, number>();
  for (const [userId, option] of Object.entries(votes)) {
    if (!captains.some((c) => c.userId === userId)) continue;
    if (!isFleetTidingOptionId(option)) continue;
    tally.set(option, (tally.get(option) ?? 0) + 1);
  }
  if (tally.size === 0) return null;
  const best = Math.max(...tally.values());
  const tied = [...tally.entries()]
    .filter(([, votes]) => votes === best)
    .map(([option]) => option);
  if (tied.length === 1) return tied[0];
  const tiedVoteOf = (userId: string | undefined | null) => {
    if (!userId) return null;
    const vote = votes[userId];
    return vote && tied.includes(vote) ? vote : null;
  };
  const flagship = captains.find((c) => c.role === "flagship")?.userId;
  const flagshipVote = tiedVoteOf(flagship);
  if (flagshipVote) return flagshipVote;
  const hostVote = tiedVoteOf(hostId);
  if (hostVote) return hostVote;
  for (const captain of captains) {
    const vote = tiedVoteOf(captain.userId);
    if (vote) return vote;
  }
  return tied[0];
}

export type FleetTidingOutcome = {
  option: FleetTidingOption;
  effect: FleetTidingEffect;
  // null for a certain answer, otherwise whether the gamble paid.
  succeeded: boolean | null;
};

// What the chosen answer does, with the tiding's own roll deciding a risky
// one. Null while no answer has been chosen.
export function tidingOutcome(tiding: FleetTiding): FleetTidingOutcome | null {
  if (tiding.choice === null) return null;
  const option = FLEET_TIDINGS[tiding.id]?.options[tiding.choice];
  if (!option) return null;
  if (!option.odds) return { option, effect: option.effect, succeeded: null };
  const succeeded = tiding.roll < option.odds.chance;
  return {
    option,
    effect: succeeded ? option.effect : option.odds.otherwise,
    succeeded,
  };
}

// Counts the ballot as the room leaves the Sea Chart and applies the chosen
// answer. The volunteer, if the answer asks for one, is the captain who
// claimed it, or else the Flagship, the host or the earliest sailing
// captain. Clears the ballot so a stale vote can never count twice.
export function resolveFleetTiding(
  state: FleetState,
  hostId: string | null,
): FleetEvent[] {
  const tiding = state.tiding;
  if (!tiding || tiding.leg !== state.leg) return [];
  if (tiding.choice !== null) return [];
  if (state.outcome) {
    tiding.votes = {};
    return [];
  }
  const winner = tidingWinner(tiding.votes, state.captains, hostId);
  tiding.votes = {};
  if (!winner) return [];
  tiding.choice = winner;
  const outcome = tidingOutcome(tiding);
  if (!outcome) return [];
  const events: FleetEvent[] = [];
  let volunteer: string | undefined;
  if (outcome.option.volunteer) {
    const sailing = state.captains.filter((c) => c.status === "sailing");
    const claimed = sailing.find((c) => c.userId === tiding.volunteer);
    const flagship = sailing.find((c) => c.role === "flagship");
    const host = sailing.find((c) => c.userId === hostId);
    const who = claimed ?? flagship ?? host ?? sailing[0];
    if (who) {
      tiding.volunteer = who.userId;
      volunteer = who.userId;
    } else {
      tiding.volunteer = null;
    }
  } else {
    tiding.volunteer = null;
  }
  const effect = outcome.effect;
  if (effect.treasury) state.treasury += effect.treasury;
  if (effect.honor) state.honor += effect.honor;
  let cut = 0;
  if (effect.redSails) {
    const falls = lowerRedSails(state, effect.redSails, "tiding");
    cut = falls[0]?.kind === "red_sails_fall" ? falls[0].amount : 0;
    events.push(...falls);
  }
  events.unshift({
    kind: "tiding_chosen",
    tiding: tiding.id,
    option: winner,
    succeeded: outcome.succeeded,
    ...(volunteer ? { volunteer } : {}),
    ...(effect.treasury ? { gold: effect.treasury } : {}),
    ...(effect.honor ? { honor: effect.honor } : {}),
    ...(cut > 0 ? { redSails: cut } : {}),
  });
  return events;
}

// What one captain's save needs from the tiding for a round: the volunteer
// sits out Port Purchase on the leg's opening round. Null for every other
// captain, every other round, and outside a Fleet Voyage.
export type FleetTidingEffects = {
  round: number;
  skipPurchase: boolean;
};

export function fleetTidingEffects(
  state: {
    difficulty: unknown;
    leg: number;
    captains: readonly { userId: string }[];
    tiding: FleetTiding | null;
  },
  userId: string,
  round: number,
): FleetTidingEffects | null {
  if (!state.captains.some((c) => c.userId === userId)) return null;
  const tiding = state.tiding;
  if (!tiding || tiding.leg !== state.leg) return null;
  if (tiding.choice === null || tiding.volunteer !== userId) return null;
  const option = FLEET_TIDINGS[tiding.id]?.options[tiding.choice];
  if (!option?.volunteer) return null;
  if (round !== fleetLegStartRound(state.difficulty, tiding.leg)) return null;
  return { round, skipPurchase: true };
}

// Whether the save's hook still lacks this round's tiding, without changing
// anything, so a screen can ask before it writes.
export function fleetTidingNeeded(
  state: GameState,
  effects: FleetTidingEffects,
): boolean {
  if (state.mode !== "horizon") return false;
  const h = state.fleetTidings;
  return (
    !h ||
    h.epoch !== state.voyageEpoch ||
    h.round !== effects.round ||
    h.skipPurchase !== effects.skipPurchase
  );
}

// Writes the round's tiding onto the save. Keeping the same hook object when
// nothing changed lets a caller apply this on every render without writing.
export function applyFleetTidingEffects(
  state: GameState,
  effects: FleetTidingEffects,
): void {
  if (state.mode !== "horizon") return;
  const before = state.fleetTidings;
  const same =
    !!before &&
    before.epoch === state.voyageEpoch &&
    before.round === effects.round &&
    before.skipPurchase === effects.skipPurchase;
  if (same) return;
  state.fleetTidings = {
    epoch: state.voyageEpoch,
    round: effects.round,
    skipPurchase: effects.skipPurchase,
  };
}

// Reads a stored tiding defensively. A malformed tiding is dropped, and a
// ballot keeps only members and the tiding's own answers, so a damaged row
// can never decide anything the rules could not.
export function normalizeFleetTiding(
  raw: unknown,
  legs: number,
  captains: readonly { userId: string }[],
): FleetTiding | null {
  if (!raw || typeof raw !== "object") return null;
  const x = raw as Record<string, unknown>;
  const leg =
    typeof x.leg === "number" &&
    Number.isInteger(x.leg) &&
    x.leg >= 1 &&
    x.leg <= legs
      ? x.leg
      : null;
  if (leg === null) return null;
  if (!isFleetTidingId(x.id)) return null;
  const roll =
    typeof x.roll === "number" &&
    Number.isFinite(x.roll) &&
    x.roll >= 0 &&
    x.roll < 1
      ? x.roll
      : null;
  if (roll === null) return null;
  const members = new Set(captains.map((c) => c.userId));
  const votes: Record<string, FleetTidingOptionId> = {};
  if (x.votes && typeof x.votes === "object" && !Array.isArray(x.votes)) {
    for (const [userId, option] of Object.entries(
      x.votes as Record<string, unknown>,
    )) {
      if (!members.has(userId)) continue;
      if (!isFleetTidingOptionId(option)) continue;
      votes[userId] = option;
    }
  }
  const choice = isFleetTidingOptionId(x.choice) ? x.choice : null;
  const volunteer =
    typeof x.volunteer === "string" && members.has(x.volunteer)
      ? x.volunteer
      : null;
  return { leg, id: x.id, roll, votes, choice, volunteer };
}
