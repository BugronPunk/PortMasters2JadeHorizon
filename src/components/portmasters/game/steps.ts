import type { PictureWord } from "@/lib/game/pictures";
import type { GameState } from "@/lib/game/types";
import type { Locale } from "@/lib/i18n";

// One step of a round: the word for it on a tight line, the name its screen
// goes by, and its painted mark.
type Step = {
  phase: GameState["phase"];
  mark: string | PictureWord;
  short: Record<Locale, string>;
  full: Record<Locale, string>;
};

// The steps in the order the engine takes them.
const STEPS: readonly Step[] = [
  {
    phase: "chart",
    mark: "chart",
    short: { en: "Sea Chart", zh: "海图" },
    full: { en: "The Sea Chart", zh: "海图" },
  },
  {
    phase: 5,
    mark: "🧭",
    short: { en: "Compass", zh: "罗盘" },
    full: { en: "The Navigator's Compass", zh: "福缘罗盘" },
  },
  {
    phase: 1,
    mark: "market",
    short: { en: "Purchase", zh: "采购" },
    full: { en: "The market", zh: "港口采购" },
  },
  {
    phase: "barter",
    mark: "🤝",
    short: { en: "Barter", zh: "易物" },
    full: { en: "The Captain's Exchange", zh: "船长易物" },
  },
  {
    phase: "worker_mgmt",
    mark: "🧷",
    short: { en: "Artisans", zh: "匠人" },
    full: { en: "The workshop", zh: "匠人管理" },
  },
  {
    phase: 2,
    mark: "orders",
    short: { en: "Trade", zh: "交易" },
    full: { en: "Trade", zh: "交易阶段" },
  },
  {
    phase: 3,
    mark: "💰",
    short: { en: "Settlement", zh: "结算" },
    full: { en: "Settlement", zh: "结算" },
  },
  {
    phase: 4,
    mark: "⚓",
    short: { en: "Shipyard", zh: "船坞" },
    full: { en: "The Shipyard", zh: "船坞" },
  },
];

type Round = Pick<
  GameState,
  "mode" | "solo" | "phase" | "currentRound" | "maxRounds"
>;

// A classic voyage has no Sea Chart, and a captain sailing alone has nobody
// to barter with, so those steps are left out where they never happen.
export function stepsOf(game: Pick<GameState, "mode" | "solo">): Step[] {
  return STEPS.filter(
    (s) =>
      (s.phase !== "chart" || game.mode === "horizon") &&
      (s.phase !== "barter" || !game.solo),
  );
}

// Which of its steps the voyage stands at, or -1 before it sails and after it
// ends. The drafts that interrupt a round (a module, a curio) are counted
// with the shipyard that leads to them.
export function stepAt(game: Round): number {
  const phase =
    game.phase === "module_draft" ||
    game.phase === "module_swap" ||
    game.phase === "curio_draft"
      ? 4
      : game.phase;
  return stepsOf(game).findIndex((s) => s.phase === phase);
}

export function stepName(game: Round, locale: Locale): string | null {
  return stepsOf(game)[stepAt(game)]?.short[locale] ?? null;
}

// What the button that moves on leads to, for its second line.
export function whatComesNext(game: Round, locale: Locale): string | null {
  const zh = locale === "zh";
  const steps = stepsOf(game);
  const at = stepAt(game);
  if (at < 0) return null;
  const next = steps[at + 1];
  if (next)
    return zh ? `接下来：${next.full.zh}` : `${next.full.en} comes next`;
  if (game.currentRound >= game.maxRounds)
    return zh ? "航程到此结束" : "The voyage ends here";
  return zh
    ? `第 ${game.currentRound + 1} 回合随后开始`
    : `Round ${game.currentRound + 1} opens at dawn`;
}

// One showing of a step: the phase, and the round it is in.
export const stepKey = (game: Pick<GameState, "phase" | "currentRound">) =>
  `${game.phase}:${game.currentRound}`;
