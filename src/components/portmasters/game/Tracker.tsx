"use client";

import { BOONS, burdenById, curioById, originById } from "@/lib/game/constants";
import type { GameState } from "@/lib/game/types";
import { tn, useLocale } from "@/lib/i18n";
import { Picto } from "../Picto";
import { AssessmentCard } from "./AssessmentCard";

/**
 * What the voyage is working toward, always in the same corner: the next
 * Assessment, and the pictures of everything at work on the ship. Those open
 * the page that explains them.
 */
export function Tracker({
  game,
  after,
  onOpenShip,
}: {
  game: GameState;
  // The voyage as the marked lots and orders will leave it (see useMarks).
  after: GameState;
  onOpenShip: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const marks = [
    ...BOONS.filter(
      (b) => b.id === game.activeBoonId || b.id === game.windBoonId,
    ),
    ...game.burdens.flatMap((id) => burdenById(id) ?? []),
    ...game.equippedModules,
    ...game.curios
      .filter((id) => !game.curiosSpent.includes(id))
      .flatMap((id) => curioById(id) ?? []),
    ...(game.origin ? [originById(game.origin)] : []),
  ];
  const shown = marks.length > 5 ? marks.slice(0, 4) : marks;
  return (
    <aside
      className="pm-tracker pm-ink pm-scroll pm-fades"
      data-sea-block
      aria-label={zh ? "目标与效果" : "Bearings"}
    >
      <AssessmentCard after={after} />
      <button
        type="button"
        className="pm-tracker-effects pm-pressable"
        onClick={onOpenShip}
      >
        {shown.map((mark) => (
          <span
            key={mark.id}
            className="pm-tracker-mark"
            title={tn(mark, "name", locale)}
          >
            <Picto glyph={mark.icon} />
          </span>
        ))}
        {marks.length > shown.length && (
          <span className="pm-tracker-mark pm-num">
            +{marks.length - shown.length}
          </span>
        )}
        <span>
          {marks.length === 0
            ? zh
              ? "船上尚无生效之物"
              : "Nothing at work on the ship yet"
            : zh
              ? `${marks.length} 项效果生效中`
              : `${marks.length} ${marks.length === 1 ? "effect" : "effects"} at work`}
        </span>
      </button>
    </aside>
  );
}
