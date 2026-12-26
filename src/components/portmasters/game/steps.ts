import type { PictureWord } from "@/lib/game/pictures";
import type { GameState } from "@/lib/game/types";
import type { Locale } from "@/lib/i18n";

type Step = {
  phase: GameState["phase"];
  mark: string | PictureWord;
  short: Record<Locale, string>;
  full: Record<Locale, string>;
};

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
  | "mode"
  | "solo"
  | "phase"
  | "currentRound"
  | "maxRounds"
  | "originCurioDraft"
  | "originDraftResume"
>;

export function stepsOf(game: Pick<GameState, "mode" | "solo">): Step[] {
  return STEPS.filter(
    (s) =>
      (s.phase !== "chart" || game.mode === "horizon") &&
      (s.phase !== "barter" || !game.solo),
  );
}

// Which of its steps the voyage stands at, or -1 before it sails and after it
// ends. A Curio belongs to the step it opens. The Pilgrim's first choice
// precedes the chart, or the checkpoint a late arrival is about to resume.
export function stepAt(game: Round): number {
  let phase = game.phase;
  if (phase === "curio_draft")
    phase = game.originCurioDraft ? (game.originDraftResume ?? "chart") : 4;
  if (phase === "module_draft" || phase === "module_swap") phase = 4;
  return stepsOf(game).findIndex((s) => s.phase === phase);
}

export function stepName(game: Round, locale: Locale): string | null {
  if (game.phase === "curio_draft")
    return locale === "zh" ? "珍玩抽选" : "Curio Draft";
  return stepsOf(game)[stepAt(game)]?.short[locale] ?? null;
}

export function whatComesNext(game: Round, locale: Locale): string | null {
  const zh = locale === "zh";
  const steps = stepsOf(game);
  const at = stepAt(game);
  if (at < 0) return null;
  const next = steps[game.phase === "curio_draft" ? at : at + 1];
  if (next)
    return zh ? `接下来：${next.full.zh}` : `${next.full.en} comes next`;
  if (game.currentRound >= game.maxRounds)
    return zh ? "航程到此结束" : "The voyage ends here";
  return zh
    ? `第 ${game.currentRound + 1} 回合随后开始`
    : `Round ${game.currentRound + 1} opens at dawn`;
}

export const stepKey = (game: Pick<GameState, "phase" | "currentRound">) =>
  `${game.phase}:${game.currentRound}`;
