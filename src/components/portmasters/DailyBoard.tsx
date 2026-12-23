"use client";

// [HORIZON 10] The day's board. Ranked by legs cleared, then Reputation,
// then Gold (see compareDailyResults in src/lib/game/daily.ts). At launch
// it only names captains this account has sailed with, so the Lobby card,
// the board dialog and the endgame all read the same rows the API ranks.
import type { DailyBoardRow } from "@/lib/api";
import { Trophy } from "lucide-react";
import { Avatar, EmptyState } from "./shared";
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
  const zh = locale === "zh";
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Trophy}
        className="pm-inset py-4"
        title={
          emptyHint ??
          (zh
            ? "今日尚无同行船长发布成绩。"
            : "No captains you have sailed with have posted a result today.")
        }
      />
    );
  }
  const shown = maxRows ? rows.slice(0, maxRows) : rows;
  // Every row borrows the columns of the one grid around it, so a figure and
  // its heading always line up however wide the names are.
  const line = "col-span-full grid grid-cols-subgrid items-center px-2.5";
  return (
    <div className="pm-inset grid grid-cols-[auto_minmax(0,1fr)_auto_auto] gap-x-3 divide-y divide-border overflow-hidden">
      <div
        className={cn(line, "py-1 text-2xs font-bold text-muted-foreground")}
      >
        <span>#</span>
        <span>{zh ? "船长" : "Captain"}</span>
        <span className="text-right">{zh ? "航段" : "Legs"}</span>
        <span className="text-right">{zh ? "声望 · 金币" : "Rep · Gold"}</span>
      </div>
      {shown.map((row) => (
        <div
          key={row.userId}
          data-daily-row={row.userId}
          className={cn(line, "py-1.5 text-xs", row.isMe && "bg-jade/10")}
        >
          <span className="font-bold">{MEDALS[row.rank - 1] ?? row.rank}</span>
          <span className="flex min-w-0 items-center gap-2">
            <Avatar hue={row.avatarHue} name={row.displayName} size={22} />
            <span className="min-w-0">
              <span className="pm-wrap block leading-tight font-bold">
                {row.displayName}
              </span>
              <span className="block text-2xs text-muted-foreground">
                {outcomeLabel(row, locale)}
              </span>
            </span>
          </span>
          <span className="pm-num text-right font-bold">{row.legsCleared}</span>
          <span className="pm-num text-right text-muted-foreground">
            {row.reputation} · {row.gold}
          </span>
        </div>
      ))}
      {maxRows && rows.length > maxRows && (
        <div className="col-span-full px-2.5 py-1 text-2xs text-muted-foreground">
          {zh
            ? `显示前 ${maxRows} 名，共 ${rows.length} 名。`
            : `Showing the top ${maxRows} of ${rows.length}.`}
        </div>
      )}
    </div>
  );
}
