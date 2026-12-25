"use client";

import { useState } from "react";
import { renderLog, type LogLine } from "@/lib/game/logEntry";
import { useLocale } from "@/lib/i18n";
import { useStickToBottom } from "@/lib/useStickToBottom";
import { cn } from "@/lib/utils";

// The engine opens each chapter of the voyage with a line such as
// "⚓=== Round 2 · Port Purchase ===". Here the icon and the words are kept, and the
// rules around them become a heading.
// A bare rule between two of them says nothing on a page with headings.
export const LOG_RULE = /^[=\s]+$/;
const CHAPTER = /^\s*([^\s=]*)\s*===\s*(.+?)\s*===\s*$/;

// The words of a line, without the rules around a heading.
export function LogWords({ line }: { line: string }) {
  const chapter = CHAPTER.exec(line);
  if (!chapter) return line;
  return (
    <strong>
      <span aria-hidden>{chapter[1]}</span> {chapter[2]}
    </strong>
  );
}

// The Captain's Ledger: every line the voyage has written, newest last.
export function GameLogPanel({ logs }: { logs: LogLine[] }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const { ref, onScroll } = useStickToBottom<HTMLDivElement>(logs);
  // Lines written since the panel opened light up for a moment, which is how
  // a captain with the ledger in view learns what an action just did.
  const [openedAt] = useState(logs.length);
  const first = Math.max(0, logs.length - 100);

  return (
    <div className="h-full min-h-0">
      <div
        ref={ref}
        onScroll={onScroll}
        role="region"
        aria-label={zh ? "船长日志" : "Captain's Ledger"}
        // A keyboard needs a way to scroll back through it.
        tabIndex={0}
        className="pm-scroll pm-fades pm-hold-page h-full overflow-y-auto"
      >
        {logs.length === 0 ? (
          <p className="px-1 py-2 text-sm text-muted-foreground">
            {zh
              ? "日志尚无记录。扬帆启航，开始记录你的远航。"
              : "The ledger is empty. Set sail to begin recording your voyage."}
          </p>
        ) : (
          <ol className="pm-logbook">
            {logs.slice(first).map((m, i) => {
              const line = renderLog(m, locale);
              if (LOG_RULE.test(line)) return null;
              const chapter = CHAPTER.test(line);
              return (
                <li
                  key={first + i}
                  data-chapter={chapter ? "" : undefined}
                  className={cn(
                    "pm-wrap whitespace-pre-wrap",
                    first + i >= openedAt && "pm-fresh",
                  )}
                >
                  <LogWords line={line} />
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
