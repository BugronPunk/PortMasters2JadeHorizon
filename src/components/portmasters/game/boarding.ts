import { applyOrigin } from "@/lib/game/engine";
import type { GameContext, GameState } from "@/lib/game/types";
import type { Locale } from "@/lib/i18n";

// The Origin picker and dock share the purse after the host's current
// Ensign. Only the formed Fleet charges the real save once the voyage starts.
export function boardingState(
  game: GameState,
  startPenalty: number,
): GameState {
  if (game.phase !== 0 || game.mode !== "horizon" || game.solo || !startPenalty)
    return game;
  return { ...game, money: game.money - startPenalty };
}

// The hold and the purse the voyage will open with, its origin counted in, so
// that nothing an origin costs or brings is a surprise once the ship has
// sailed. The dock shows it while the crew is still coming aboard.
export function asItWillSail(game: GameState, ctx: GameContext): GameState {
  const first = structuredClone(game);
  applyOrigin(first, [], ctx);
  first.phase = 1;
  return first;
}

const COUNTS = [
  "Nobody",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
];

// The mate's word while the ship is still at the quay.
export function mateAwaits(
  aboard: number,
  isHost: boolean,
  locale: Locale,
  solo: boolean,
): string {
  const zh = locale === "zh";
  if (solo)
    return zh ? "正在准备启航，船长。" : "Preparing to set sail, Captain.";
  if (aboard < 2)
    return zh
      ? "船上还只有你一人。把港口代码告诉朋友吧。"
      : "Nobody else aboard yet, Captain. Send a friend the harbor code.";
  const count = COUNTS[aboard] ?? String(aboard);
  if (!isHost)
    return zh
      ? `已有 ${aboard} 位船长登船，只等房主下令。`
      : `${count} aboard, Captain. The host gives the word.`;
  return zh
    ? `已有 ${aboard} 位船长登船。可以启航，也可以再等等朋友。`
    : `${count} aboard, Captain. We can leave now or wait for a friend.`;
}
