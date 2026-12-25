"use client";

import { ArrowLeft } from "lucide-react";
import { ITEM_NAMES_ZH } from "@/lib/game/constants";
import { cargoChange } from "@/lib/game/engine";
import { unlockedProducts, unlockedResources } from "@/lib/game/pools";
import type { GameState } from "@/lib/game/types";
import { localeName, useLocale } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { GoodTile } from "../shared";
import type { HoldTab } from "./HoldPanel";
import { mateSays } from "./mateSays";
import { Purse } from "./Purse";
import { stepName } from "./steps";

/**
 * The dock along the bottom of a voyage. It never changes place: what is in
 * the hold, what the purse can bear, a word from the mate, and at the far end
 * the one button that moves the voyage on.
 *
 * That button belongs to the step on the stage, which draws it into `slot`
 * (ActionBar in phases/PhaseShared.tsx). While another page covers the stage
 * the way back stands in its place.
 */
export function Quay({
  game,
  after,
  words,
  news,
  away,
  onBack,
  onOpenHold,
  slot,
}: {
  game: GameState;
  // The voyage as the marked lots and orders will leave it (see useMarks).
  after: GameState;
  // What the mate says in place of a word on the bills.
  words?: string;
  // The newest notification, while there is one.
  news: React.ReactNode;
  // Another page covers the step.
  away: boolean;
  onBack: () => void;
  onOpenHold: (tab: HoldTab) => void;
  slot: React.Ref<HTMLDivElement>;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const sailing = !["endgame", "bankruptcy"].includes(String(game.phase));
  const step = stepName(game, locale);
  return (
    <footer
      className="pm-quay pm-ink"
      data-sea-block
      data-away={away || undefined}
      data-sailing={sailing || undefined}
    >
      {sailing && (
        <button
          type="button"
          className="pm-quay-hold pm-pressable"
          title={zh ? "打开货舱" : "Open the hold"}
          onClick={() => onOpenHold("hold")}
        >
          <span className="sr-only">{zh ? "货舱：" : "Your hold: "}</span>
          <HoldTiles game={game} after={after} />
        </button>
      )}
      {sailing && (
        <button
          type="button"
          className="pm-quay-purse pm-pressable"
          title={zh ? "本回合应付" : "What this round's Settlement takes"}
          onClick={() => onOpenHold("dues")}
        >
          <span className="sr-only">{zh ? "钱袋：" : "Your purse: "}</span>
          <Purse game={game} after={after} />
        </button>
      )}
      <div className="pm-quay-says">
        {news}
        <p className="pm-quay-advice">
          {sailing
            ? (words ?? mateSays(after, locale))
            : game.phase === "bankruptcy"
              ? zh
                ? "船长，来日方长，我们定会再度出海。"
                : "We will put to sea again, Captain."
              : zh
                ? "船长，这趟航程已写入日志。"
                : "That voyage is in the logbook now, Captain."}
        </p>
      </div>
      <div ref={slot} className="pm-quay-act" />
      {away && (
        <Button
          size="dock"
          variant="gold"
          className="pm-quay-back justify-start"
          onClick={onBack}
        >
          <ArrowLeft aria-hidden />
          <span>
            {step
              ? zh
                ? `回到${step}`
                : `Back to ${step}`
              : zh
                ? "返回航程"
                : "Back to the voyage"}
          </span>
        </Button>
      )}
    </footer>
  );
}

// Every good this voyage has opened, in the order the hold lists them, each
// with how many there will be. One that a mark brings in or sends out wears a
// gold edge.
function HoldTiles({ game, after }: { game: GameState; after: GameState }) {
  const { locale } = useLocale();
  const change = cargoChange(game, after);
  const goods = [
    ...unlockedResources(game, game.currentRound),
    ...unlockedProducts(game, game.currentRound),
  ];
  return (
    <span
      className="pm-quay-tiles"
      data-many={goods.length > 8 || undefined}
      style={{ "--goods": goods.length } as React.CSSProperties}
    >
      {goods.map((good) => {
        const count = after.inventory[good] || 0;
        const name = localeName(good, ITEM_NAMES_ZH, locale);
        return (
          <span
            key={good}
            className="pm-quay-good"
            title={`${name} ×${count}`}
            data-empty={count === 0 || undefined}
            data-changes={change[good] !== undefined || undefined}
          >
            <GoodTile item={good} />
            <span className="pm-quay-name">{shortName(name)}</span>
            {count > 0 && <span className="pm-quay-count">{count}</span>}
          </span>
        );
      })}
    </span>
  );
}

// "Linen Clothes" under a tile is just "Linen".
const shortName = (name: string) => name.replace(/ (Clothes|Bowls?|Tea)$/, "");
