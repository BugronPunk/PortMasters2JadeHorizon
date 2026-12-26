const CHECK_IN_XP_REWARDS = [20, 30, 40, 50, 60, 80, 150] as const;
const CHECK_IN_CYCLE_LENGTH = CHECK_IN_XP_REWARDS.length; // 7

// Renown XP granted for a given day of the cycle, counted from 1. Days outside
// 1..7 clamp into range rather than returning undefined, so a corrupt or
// out of range stored count can never hand out an undefined reward.
function checkInRewardForDay(day: number): number {
  const idx = Math.min(CHECK_IN_CYCLE_LENGTH, Math.max(1, Math.floor(day))) - 1;
  return CHECK_IN_XP_REWARDS[idx];
}

export function utcDayKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export type CheckInState = {
  checkInCount: number;
  lastCheckInDate: string | null;
};

// Everything the lobby widget needs to render the seven tiles and the claim
// button, derived from the persisted state plus today's date.
export type CheckInStatus = {
  // The day the captain is currently on, counted from 1: the tile to
  // highlight and the reward the next claim will grant.
  currentDay: number;
  // How many tiles at the start of the cycle are already claimed (0..6).
  claimedThisCycle: number;
  // False once today's claim is spent, until the UTC date rolls over.
  canClaimToday: boolean;
  // The full reward table, so the widget never hardcodes the values.
  rewards: number[];
  lastCheckInDate: string | null;
};

// A defensive read of the stored count: anything out of the 0..6 range
// (missing column, hand edited row, a future cycle length change) folds
// back into a valid cycle position instead of throwing off every tile.
function normalizeCount(count: number): number {
  if (!Number.isFinite(count)) return 0;
  return (
    ((Math.floor(count) % CHECK_IN_CYCLE_LENGTH) + CHECK_IN_CYCLE_LENGTH) %
    CHECK_IN_CYCLE_LENGTH
  );
}

export function checkInStatus(
  state: CheckInState,
  today: string = utcDayKey(),
): CheckInStatus {
  const claimedThisCycle = normalizeCount(state.checkInCount);
  return {
    currentDay: claimedThisCycle + 1,
    claimedThisCycle,
    canClaimToday: !state.lastCheckInDate || state.lastCheckInDate < today,
    rewards: [...CHECK_IN_XP_REWARDS],
    lastCheckInDate: state.lastCheckInDate,
  };
}

// The result of a successful claim: the day that was claimed (1..7), the XP
// it granted, and the state to persist. A delayed request from before
// midnight must never roll the stored UTC date back and reopen today's claim.
type CheckInResult = { day: number; xp: number; next: CheckInState };

export function applyCheckIn(
  state: CheckInState,
  today: string = utcDayKey(),
): CheckInResult | null {
  if (state.lastCheckInDate && state.lastCheckInDate >= today) return null;
  const day = normalizeCount(state.checkInCount) + 1; // 1..7
  const xp = checkInRewardForDay(day);
  // day % 7 wraps Day 7 back to 0, so the next claim starts a fresh cycle
  // at Day 1. Every other day just advances by one.
  const next: CheckInState = {
    checkInCount: day % CHECK_IN_CYCLE_LENGTH,
    lastCheckInDate: today,
  };
  return { day, xp, next };
}
