"use client";

import { useState } from "react";
import { renderLog, type LogLine } from "@/lib/game/logEntry";
import { useLocale } from "@/lib/i18n";
import { useStickToBottom } from "@/lib/useStickToBottom";
import { cn } from "@/lib/utils";
import { SectionLabel } from "../shared";

// The engine opens each chapter of the voyage with a line such as
// "⚓=== Round 2 · Phase 1 ===". Here the icon and the words are kept, and the
// rules around them become a heading.
const CHAPTER = /^\s*([^\s=]*)\s*===\s*(.+?)\s*===\s*$/;

// The Captain's Ledger: every line the voyage has written. A solo captain
// has it as a panel of its own; in a shared harbor it is a tab of the ship
// panel, where `embedded` drops the heading the tab already gives it.
export function GameLogPanel({
  logs,
  embedded,
}: {
  logs: LogLine[];
  embedded?: boolean;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const { ref, onScroll } = useStickToBottom<HTMLDivElement>(logs);
  // Lines written since the panel opened light up for a moment, which is how
  // a captain with the ledger in view learns what an action just did.
  const [openedAt] = useState(logs.length);
  const shown = logs.slice(-100);
  const first = logs.length - shown.length;
  const count = zh
    ? `${logs.length} 条`
    : `${logs.length} ${logs.length === 1 ? "entry" : "entries"}`;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={cn(embedded ? "px-1 pb-1.5" : "pm-side-head")}>
        <SectionLabel className="w-full" trailing={count}>
          {embedded
            ? zh
              ? "日志"
              : "Ledger"
            : zh
              ? "船长日志"
              : "Captain's Ledger"}
        </SectionLabel>
      </div>
      <div
        ref={ref}
        onScroll={onScroll}
        className={cn(
          "pm-scroll pm-fades min-h-0 flex-1 overflow-y-auto",
          embedded ? "pr-1" : "px-3 py-2",
        )}
      >
        {logs.length === 0 ? (
          <p className="px-1 py-2 text-sm text-muted-foreground">
            {zh
              ? "日志尚无记录。扬帆启航，开始记录你的远航。"
              : "The ledger is empty. Set sail to begin recording your voyage."}
          </p>
        ) : (
          <ol className="divide-y divide-border">
            {shown.map((m, i) => {
              const line = renderLog(m, locale);
              const chapter = CHAPTER.exec(line);
              return (
                <li
                  key={first + i}
                  className={cn(
                    "px-1 py-1 text-xs leading-relaxed break-words whitespace-pre-wrap",
                    first + i >= openedAt && "pm-fresh",
                  )}
                >
                  {chapter ? (
                    <strong className="flex items-baseline gap-1.5 pt-1.5 text-sm leading-snug font-bold">
                      <span aria-hidden>{chapter[1]}</span>
                      {chapter[2]}
                    </strong>
                  ) : (
                    line
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
