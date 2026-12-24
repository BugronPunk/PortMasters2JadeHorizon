import { tradeLineById, type TradeLineId } from "@/lib/game/constants";
import { lineCounts, lineThresholds } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { useLocale, tn } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

// [HORIZON 05] The line badge every boon, module, and curio card wears. It
// names the Trade Line and, on a Horizon Voyage, shows how many pieces of it
// the captain holds so a card can be read as "one closer to lighting this".
// A classic voyage gets the name alone, since Trade Lines never apply there.
// [HORIZON 07] The thresholds come from the engine, so the Silk Heiress's
// Loom reads one piece early exactly where the bonus actually applies.
export function TradeLineBadge({
  game,
  line,
  className,
}: {
  game: GameState;
  line: TradeLineId | null | undefined;
  className?: string;
}) {
  const { locale } = useLocale();
  if (!line) return null;
  const info = tradeLineById(line);
  const horizon = game.mode === "horizon";
  const count = horizon ? lineCounts(game)[line] : null;
  const thresholds = lineThresholds(game, line);
  const lit = count !== null && count >= thresholds.first;
  const capped = count !== null && count >= thresholds.capstone;
  const lineName = tn(info, "name", locale);
  const zh = locale === "zh";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* An unlit line stays in plain ink. It takes its own hue once the
            first bonus applies, and fills in at the capstone. */}
        <span
          data-trade-line={line}
          data-trade-line-count={count ?? ""}
          data-tone={lit ? info.tone : "ink"}
          data-solid={capped || undefined}
          className={cn("pm-chip cursor-help", className)}
        >
          <span aria-hidden>{info.icon}</span>
          <span className="pm-chip-text">{lineName}</span>
          {count !== null && (
            <span className="pm-num">
              {count}/{thresholds.capstone}
            </span>
          )}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        <div className="space-y-1">
          <div className="font-bold">
            {info.icon} {lineName}
            {horizon
              ? zh
                ? ` · ${count}/${thresholds.capstone} 件`
                : ` · ${count}/${thresholds.capstone} pieces`
              : ""}
          </div>
          {horizon ? (
            <>
              <div className={lit ? "text-jade-ink" : "text-muted-foreground"}>
                {zh
                  ? `${thresholds.first} 件：`
                  : `${thresholds.first} ${thresholds.first === 1 ? "piece" : "pieces"}: `}
                {tn(info, "light", locale)}
              </div>
              <div
                className={capped ? "text-gold-ink" : "text-muted-foreground"}
              >
                {zh
                  ? `${thresholds.capstone} 件：`
                  : `${thresholds.capstone} pieces: `}
                {tn(info, "capstone", locale)}
              </div>
            </>
          ) : (
            <div className="text-muted-foreground">
              {zh
                ? "商路仅在远洋航程中生效。"
                : "Trade Lines only light on a Horizon Voyage."}
            </div>
          )}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
