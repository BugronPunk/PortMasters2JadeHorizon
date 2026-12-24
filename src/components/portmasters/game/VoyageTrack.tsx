"use client";

import { Check } from "lucide-react";
import type { GameState } from "@/lib/game/types";
import { useLocale } from "@/lib/i18n";

// The steps of one round in the order the engine takes them. A classic
// voyage has no Sea Chart, and a captain sailing alone has nobody to barter
// with, so those steps are left out where they never happen.
const STEPS = [
  { phase: "chart", en: "Sea Chart", zh: "海图" },
  { phase: 5, en: "Boon Draft", zh: "福缘抽取" },
  { phase: 1, en: "Port Purchase", zh: "港口采购" },
  { phase: "barter", en: "Barter", zh: "易物" },
  { phase: "worker_mgmt", en: "Artisan Management", zh: "匠人管理" },
  { phase: 2, en: "Trade Transaction", zh: "交易阶段" },
  { phase: 3, en: "Settlement", zh: "结算" },
  { phase: 4, en: "Shipyard", zh: "船坞" },
] as const;

export function stepsOf(game: Pick<GameState, "mode" | "solo">) {
  return STEPS.filter(
    (s) =>
      (s.phase !== "chart" || game.mode === "horizon") &&
      (s.phase !== "barter" || !game.solo),
  );
}

/**
 * Where in the round the captain is: every step by name with the ones behind
 * them ticked off, and on a phone the same line of steps with only the
 * current one named. The drafts that interrupt a round (a module, a curio)
 * are counted with the shipyard that leads to them.
 */
export function VoyageTrack({ game }: { game: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const steps = stepsOf(game);
  const phase =
    game.phase === "module_draft" ||
    game.phase === "module_swap" ||
    game.phase === "curio_draft"
      ? 4
      : game.phase;
  const at = steps.findIndex((s) => s.phase === phase);
  if (at < 0) return null;
  return (
    <ol
      className="pm-track"
      aria-label={zh ? "本回合的步骤" : "Steps this round"}
      data-count={
        zh ? `${at + 1}/${steps.length}` : `${at + 1} of ${steps.length}`
      }
    >
      {steps.map((s, i) => (
        <li
          key={String(s.phase)}
          data-state={i < at ? "done" : i === at ? "now" : "next"}
          aria-current={i === at ? "step" : undefined}
        >
          <span className="pm-track-name">
            {i < at && <Check aria-hidden />}
            {zh ? s.zh : s.en}
            {i < at && (
              <span className="sr-only">{zh ? "，已完成" : ", done"}</span>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}
