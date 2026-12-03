"use client";

// [HORIZON 10] The Daily Voyage's ending card. It reads the day's board
// from the API, so it shows how the captains this account has sailed with
// did on the same waters. The conclusion writes the final row a moment
// after the endgame screen appears, so the panel refreshes while it stays
// open rather than pinning the first, still live, reading.
import { useEffect, useState } from "react";
import { api, type DailyResponse } from "@/lib/api";
import { difficultyConfig } from "@/lib/game/difficulty";
import { ORIGINS } from "@/lib/game/constants";
import { dailyDateLabel } from "@/lib/game/daily";
import { useLocale, tn } from "@/lib/i18n";
import { DailyBoard } from "../DailyBoard";

export function DailyResultPanel() {
  const { locale } = useLocale();
  const [daily, setDaily] = useState<DailyResponse | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => {
      api
        .getDaily()
        .then((data) => {
          if (alive) setDaily(data);
        })
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  if (!daily) return null;
  const mine = daily.board.find((row) => row.isMe);
  const cfg = difficultyConfig(daily.difficulty);
  const originObj = ORIGINS.find((o) => o.id === daily.origin.id);
  const originName = originObj
    ? tn(originObj, "name", locale)
    : daily.origin.name;
  return (
    <div
      data-daily-results
      className="rounded-xl border border-amber-600/25 bg-amber-500/[0.06] p-3 text-left"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <div className="text-[12px] font-semibold">
          🗓️ {locale === "zh" ? "每日航程" : "Daily Voyage"} ·{" "}
          {dailyDateLabel(daily.dayKey, locale)}
        </div>
        <div className="text-[10px] text-muted-foreground">
          {cfg.icon} {tn(cfg, "name", locale)} · {daily.origin.icon}{" "}
          {originName}
        </div>
      </div>
      {mine ? (
        <div className="mt-1 text-[11px] leading-snug text-muted-foreground">
          {locale === "zh" ? (
            <>
              你通过了 <b className="text-foreground">{mine.legsCleared}</b>{" "}
              个航段，获得 <b className="text-foreground">{mine.reputation}</b>{" "}
              声望与 <b className="text-foreground">{mine.gold}</b>{" "}
              金币。在同行船长中排名第{" "}
              <b className="text-foreground">{mine.rank}</b> 位，共{" "}
              {daily.board.length} 位。
            </>
          ) : (
            <>
              You cleared <b className="text-foreground">{mine.legsCleared}</b>{" "}
              leg{mine.legsCleared === 1 ? "" : "s"}, with{" "}
              <b className="text-foreground">{mine.reputation}</b> Reputation
              and <b className="text-foreground">{mine.gold}</b> Gold. Ranked{" "}
              <b className="text-foreground">{mine.rank}</b> of{" "}
              {daily.board.length} among captains you have sailed with.
            </>
          )}
        </div>
      ) : (
        <div className="mt-1 text-[11px] text-muted-foreground">
          {locale === "zh"
            ? "今日成绩尚在统计中。"
            : "The day's result is still being written."}
        </div>
      )}
      <div className="mt-2">
        <DailyBoard rows={daily.board} />
      </div>
      <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
        {locale === "zh"
          ? "每天仅有一次机会。新航程于次日世界标准时间零点开启。"
          : "One attempt a day. A new voyage comes at the next UTC day."}
      </p>
    </div>
  );
}
