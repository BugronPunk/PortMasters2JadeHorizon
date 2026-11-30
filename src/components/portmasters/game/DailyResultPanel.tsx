"use client";

// [HORIZON 10] The Daily Voyage's ending card. It reads the day's board
// from the API, so it shows how the captains this account has sailed with
// did on the same waters. The conclusion writes the final row a moment
// after the endgame screen appears, so the panel refreshes while it stays
// open rather than pinning the first, still live, reading.
import { useEffect, useState } from "react";
import { api, type DailyResponse } from "@/lib/api";
import { difficultyConfig } from "@/lib/game/difficulty";
import { DailyBoard } from "../DailyBoard";

export function DailyResultPanel() {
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
  return (
    <div
      data-daily-results
      className="rounded-xl border border-amber-600/25 bg-amber-500/[0.06] p-3 text-left"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <div className="text-[12px] font-semibold">
          🗓️ Daily Voyage · {daily.label}
        </div>
        <div className="text-[10px] text-muted-foreground">
          {cfg.icon} {cfg.name} · {daily.origin.icon} {daily.origin.name}
        </div>
      </div>
      {mine ? (
        <div className="mt-1 text-[11px] leading-snug text-muted-foreground">
          You cleared <b className="text-foreground">{mine.legsCleared}</b> leg
          {mine.legsCleared === 1 ? "" : "s"}, with{" "}
          <b className="text-foreground">{mine.reputation}</b> Reputation and{" "}
          <b className="text-foreground">{mine.gold}</b> Gold. Ranked{" "}
          <b className="text-foreground">{mine.rank}</b> of {daily.board.length}{" "}
          among captains you have sailed with.
        </div>
      ) : (
        <div className="mt-1 text-[11px] text-muted-foreground">
          The day&apos;s result is still being written.
        </div>
      )}
      <div className="mt-2">
        <DailyBoard rows={daily.board} />
      </div>
      <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
        One attempt a day. A new voyage comes at the next UTC day.
      </p>
    </div>
  );
}
