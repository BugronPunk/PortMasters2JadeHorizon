"use client";

import { Check } from "lucide-react";
import type { GameState } from "@/lib/game/types";
import { useLocale } from "@/lib/i18n";
import { Picto } from "../Picto";
import { stepAt, stepsOf } from "./steps";

/**
 * Where in the round the captain is. Every step has its painted mark, the ones
 * behind are ticked off and the one at hand is named in gold. Where there is
 * no width for eight pictures the step at hand keeps its own, and the round
 * becomes a line of segments beside it (styles/frame.css).
 */
export function VoyageTrack({ game }: { game: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const steps = stepsOf(game);
  // While the crew comes aboard the first step is already the one to come.
  const at = game.phase === 0 ? 0 : stepAt(game);
  if (at < 0) return null;
  return (
    <div className="pm-track pm-ink" data-sea-block>
      <ol aria-label={zh ? "本回合的步骤" : "Steps this round"}>
        {steps.map((s, i) => (
          <li
            key={String(s.phase)}
            title={i === at ? undefined : s.full[locale]}
            data-state={i < at ? "done" : i === at ? "now" : "next"}
            aria-current={i === at ? "step" : undefined}
          >
            <span className="pm-track-mark">
              <Picto glyph={s.mark} eager />
              {i < at && <Check aria-hidden />}
            </span>
            <span className="pm-track-name">
              {s.short[locale]}
              {i < at && (
                <span className="sr-only">{zh ? "，已完成" : ", done"}</span>
              )}
            </span>
          </li>
        ))}
      </ol>
      <span className="pm-track-line" aria-hidden>
        {steps.map((s, i) => (
          <span key={String(s.phase)} data-on={i <= at || undefined} />
        ))}
      </span>
    </div>
  );
}
