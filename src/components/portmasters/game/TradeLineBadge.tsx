import { tradeLineById, type TradeLineId } from "@/lib/game/constants";
import { lineCounts, lineThresholds } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { useLocale, tn } from "@/lib/i18n";
import { cn } from "@/lib/utils";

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
  const title = horizon
    ? locale === "zh"
      ? `${lineName}商路，${count}/${thresholds.capstone}件。${thresholds.first}件：${tn(info, "light", locale)} ${thresholds.capstone}件：${tn(info, "capstone", locale)}`
      : `${lineName} line, ${count} of ${thresholds.capstone} pieces. ${thresholds.first} pieces: ${info.light} ${thresholds.capstone} pieces: ${info.capstone}`
    : locale === "zh"
      ? `${lineName}商路。商路仅在远洋航程中生效。`
      : `${lineName} line. Trade Lines only light on a Horizon Voyage.`;

  return (
    <span
      title={title}
      data-trade-line={line}
      data-trade-line-count={count ?? ""}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wide",
        lit ? info.tone : "border-white/10 text-muted-foreground/70",
        capped && "shadow-[0_0_12px_rgba(250,240,210,0.18)]",
        className,
      )}
    >
      <span aria-hidden>{info.icon}</span>
      <span>{lineName}</span>
      {count !== null && (
        <span className="tabular-nums opacity-80">
          {count}/{thresholds.capstone}
        </span>
      )}
    </span>
  );
}
