// =====================================================================
// [HORIZON 10] The Daily Voyage: one seeded voyage a day, the same for
// everyone, sailed once.
//
// Everything in this module is pure so the Lobby card, the API route, and
// the tests all read one definition. The seed is the UTC day key (see
// utcDayKey in ./checkin), never the room or the captain, which is what
// makes the chart, markets, orders, drafts, Tidings and Assessments match
// between two captains who sail the same day.
//
// The day also chooses the waters and the origin. Open Waters is the usual
// answer; Fair Winds and Monsoon Season take the remaining days, and the
// origin walks the ORIGINS table evenly. There are no seals on a daily: the
// day is the difficulty, and every captain gets the same one.
// =====================================================================
import { ORIGINS, originById, type OriginId } from "./constants";
import type { Difficulty } from "./difficulty";
import { utcDayKey } from "./checkin";

// A small stable string hash (FNV 1a, 32 bit). Only used to turn a day key
// into repeatable choices; it never feeds the engine's own seeded streams.
function dayHash(dayKey: string, salt: string): number {
  const text = `${dayKey}:${salt}`;
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export type DailyVoyage = {
  dayKey: string;
  difficulty: Difficulty;
  origin: OriginId;
  // The base every engine stream folds into, in place of room and captain.
  seedBase: string;
  // A stable, readable name for the room the day creates.
  name: string;
};

// Open Waters on seven days in ten, Fair Winds on two, Monsoon Season on
// one. The hash spreads evenly over calendar time without needing a stored
// schedule, and a captain who checks the card every morning sees it move.
export function dailyDifficultyFor(dayKey: string): Difficulty {
  const roll = dayHash(dayKey, "waters") % 10;
  if (roll < 7) return "open_waters";
  if (roll < 9) return "fair_winds";
  return "monsoon";
}

export function dailyOriginFor(dayKey: string): OriginId {
  const index = dayHash(dayKey, "origin") % ORIGINS.length;
  return ORIGINS[index].id;
}

export function dailyVoyageFor(dayKey: string = utcDayKey()): DailyVoyage {
  return {
    dayKey,
    difficulty: dailyDifficultyFor(dayKey),
    origin: dailyOriginFor(dayKey),
    seedBase: `daily:${dayKey}`,
    name: `Daily Voyage ${dayKey}`,
  };
}

// "29 November 2026": the card's heading. Parsed as UTC so the label names
// the same day the seed does, wherever the reader sits.
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function dailyDateLabel(
  dayKey: string,
  locale: "en" | "zh" = "en",
): string {
  const [year, month, day] = dayKey.split("-").map((part) => Number(part));
  if (!year || !month || !day) return dayKey;
  if (locale === "zh") return `${year}年${month}月${day}日`;
  const name = MONTHS[month - 1] ?? "";
  return `${day} ${name} ${year}`.trim();
}

export function dailyVoyageLabel(dayKey: string): string {
  return `${dailyDateLabel(dayKey)} · ${originById(dailyOriginFor(dayKey)).name}`;
}

// ========== The day's board ==========
// Ranked by legs cleared, then Reputation, then Gold, exactly as the plan
// states. The captain id is the final tie break so two equal runs always
// print in the same order, which keeps the board stable between reads.
export type DailyRankFields = {
  legsCleared: number;
  reputation: number;
  gold: number;
  userId?: string;
};

export function compareDailyResults(
  a: DailyRankFields,
  b: DailyRankFields,
): number {
  if (a.legsCleared !== b.legsCleared) return b.legsCleared - a.legsCleared;
  if (a.reputation !== b.reputation) return b.reputation - a.reputation;
  if (a.gold !== b.gold) return b.gold - a.gold;
  return (a.userId ?? "").localeCompare(b.userId ?? "");
}

export function rankDailyResults<T extends DailyRankFields>(rows: T[]): T[] {
  return [...rows].sort(compareDailyResults);
}

// Reads the progress a save carries, for the live board while a daily is
// still under way. The payload is a client written JSON blob, so every field
// is treated as untrusted and a malformed one reads as zero.
export type DailyProgress = {
  legsCleared: number;
  reputation: number;
  gold: number;
};

export function dailyProgressFromSave(data: unknown): DailyProgress {
  if (!data || typeof data !== "object" || Array.isArray(data))
    return { legsCleared: 0, reputation: 0, gold: 0 };
  const game = data as Record<string, unknown>;
  const assessments = Array.isArray(game.assessments)
    ? (game.assessments as Array<{ result?: unknown }>)
    : [];
  const legsCleared = assessments.filter((a) => a?.result === "passed").length;
  return {
    legsCleared,
    reputation:
      typeof game.score === "number" && Number.isFinite(game.score)
        ? game.score
        : 0,
    gold:
      typeof game.money === "number" && Number.isFinite(game.money)
        ? game.money
        : 0,
  };
}
