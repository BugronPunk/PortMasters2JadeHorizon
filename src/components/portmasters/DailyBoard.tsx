"use client";

// [HORIZON 10] The day's board. Ranked by legs cleared, then Reputation,
// then Gold (see compareDailyResults in src/lib/game/daily.ts). At launch
// it only names captains this account has sailed with, so the Lobby card,
// the board dialog and the endgame all read the same rows the API ranks.
import type { DailyBoardRow } from "@/lib/api";
import { Avatar } from "./shared";
import { cn } from "@/lib/utils";
import { useLocale, type Locale } from "@/lib/i18n";

const MEDALS = ["🥇", "🥈", "🥉"];

function outcomeLabel(row: DailyBoardRow, locale: Locale): string {
  const zh = locale === "zh";
  if (!row.completed) return zh ? "航行中" : "Under way";
  if (row.outcome === "completed") return zh ? "完成" : "Finished";
  if (row.outcome === "bankrupt") return zh ? "破产" : "Bankrupt";
  if (row.outcome === "defaulted") return zh ? "违约" : "Defaulted";
  if (row.outcome === "impounded") return zh ? "扣押" : "Impounded";
  return zh ? "完成" : "Finished";
}

export function DailyBoard({
  rows,
  emptyHint,
  maxRows,
}: {
  rows: DailyBoardRow[];
  emptyHint?: string;
  maxRows?: number;
}) {
  const { locale } = useLocale();
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-foreground/15 p-3 text-center text-[11px] leading-snug text-muted-foreground">
        {emptyHint ??
          (locale === "zh"
            ? "今日尚无同行船长发布成绩。"
            : "No captains you have sailed with have posted a result today.")}
      </div>
    );
  }
  const shown = maxRows ? rows.slice(0, maxRows) : rows;
  return (
    <div className="overflow-hidden rounded-xl border border-foreground/[0.08]">
      <div className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto_auto] gap-2 bg-black/[0.03] px-2.5 py-1.5 text-[9.5px] font-semibold tracking-wide text-muted-foreground uppercase dark:bg-white/[0.05]">
        <span>#</span>
        <span>{locale === "zh" ? "船长" : "Captain"}</span>
        <span className="text-right">{locale === "zh" ? "航段" : "Legs"}</span>
        <span className="text-right">
          {locale === "zh" ? "声望 · 金币" : "Rep · Gold"}
        </span>
      </div>
      <div className="divide-y divide-foreground/[0.06]">
        {shown.map((row) => (
          <div
            key={row.userId}
            data-daily-row={row.userId}
            className={cn(
              "grid grid-cols-[1.5rem_minmax(0,1fr)_auto_auto] items-center gap-2 px-2.5 py-1.5 text-[11px]",
              row.isMe && "bg-teal-500/[0.06]",
            )}
          >
            <span className="text-[10px] font-semibold">
              {MEDALS[row.rank - 1] ?? row.rank}
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <Avatar hue={row.avatarHue} name={row.displayName} size={18} />
              <span className="min-w-0 truncate font-medium">
                {row.displayName}
              </span>
              <span className="shrink-0 text-[9px] text-muted-foreground">
                {outcomeLabel(row, locale)}
              </span>
            </span>
            <span className="text-right font-semibold tabular-nums">
              {row.legsCleared}
            </span>
            <span className="text-right tabular-nums text-muted-foreground">
              {row.reputation} · {row.gold}
            </span>
          </div>
        ))}
      </div>
      {maxRows && rows.length > maxRows && (
        <div className="border-t border-foreground/[0.06] px-2.5 py-1 text-[10px] text-muted-foreground">
          {locale === "zh"
            ? `显示前 ${maxRows} 名，共 ${rows.length} 名。`
            : `Showing the top ${maxRows} of ${rows.length}.`}
        </div>
      )}
    </div>
  );
}
