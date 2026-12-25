"use client";

import { useState } from "react";
import { Bell, BellOff, ChevronRight } from "lucide-react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/segmented";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import type { NotificationItem } from "@/lib/useNotifications";
import { clockTime } from "@/lib/utils";
import { NewsLines, NewsMark, NewsName } from "../NewsLines";
import { EmptyState } from "../shared";

type Kind = "all" | "ledger" | "chat";

/**
 * Everything that came up during this session, newest first, under the round
 * it happened in. A line of the ledger is one line here, with nothing around
 * it, and only a message says who it is from. What arrived since the window
 * was last open has a dot beside it. Only one of these ever shows over the
 * table at a time (NotificationCenter.tsx); this is where the rest are.
 */
export function NewsDialog({
  open,
  onOpenChange,
  items,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  items: NotificationItem[];
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [kind, setKind] = useState<Kind>("all");
  const kinds: { value: Kind; label: string }[] = [
    { value: "all", label: zh ? "全部" : "All" },
    { value: "ledger", label: zh ? "日志" : "Ledger" },
    { value: "chat", label: zh ? "私信与聊天" : "Messages" },
  ];
  const shown = items.filter((n) => kind === "all" || n.kind === kind);
  const rounds: { round: number; news: NotificationItem[] }[] = [];
  for (const n of shown) {
    const last = rounds.at(-1);
    if (last && last.round === n.round) last.news.push(n);
    else rounds.push({ round: n.round, news: [n] });
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="pm-news-dialog">
        <DialogHeader icon={<Bell />}>
          <DialogTitle>{uiString("notifications", locale)}</DialogTitle>
          <DialogDescription>
            {zh
              ? "本次登船以来，最新在前"
              : "Since you came aboard, newest first"}
          </DialogDescription>
        </DialogHeader>
        <div className="pm-news-kinds">
          <Segmented
            label={zh ? "显示哪些消息" : "Which news to show"}
            value={kind}
            options={kinds}
            onChange={setKind}
          />
        </div>
        <DialogBody>
          {shown.length === 0 ? (
            <EmptyState
              icon={BellOff}
              title={
                kind === "chat"
                  ? zh
                    ? "尚无船长来信。"
                    : "No captain has written yet."
                  : zh
                    ? "本次航程尚无消息。"
                    : "Nothing yet this voyage."
              }
            />
          ) : (
            rounds.map(({ round, news }, i) => (
              <section key={`${round}:${news[0].id}`} className="pm-news-round">
                <h3>
                  {round === 0
                    ? zh
                      ? "启航之前"
                      : "Before setting sail"
                    : zh
                      ? `第${round}回合`
                      : `Round ${round}`}
                </h3>
                <ul>
                  {news.map((n, k) => {
                    // The time stands once for everything of the same minute.
                    const time = clockTime(n.at, locale);
                    const above = news[k - 1] ?? rounds[i - 1]?.news.at(-1);
                    const again = above && clockTime(above.at, locale) === time;
                    const body = (
                      <>
                        <span className="pm-news-words">
                          {n.kind !== "ledger" && (
                            <span className="pm-news-from">
                              <NewsMark item={n} />
                              <NewsName item={n} />
                              {n.onActivate && <ChevronRight aria-hidden />}
                            </span>
                          )}
                          <NewsLines item={n} />
                        </span>
                        <time
                          className="pm-num"
                          data-again={again || undefined}
                          dateTime={new Date(n.at).toISOString()}
                        >
                          {time}
                        </time>
                      </>
                    );
                    // Only a message that leads somewhere is a button.
                    return (
                      <li key={n.id} data-unread={n.unread || undefined}>
                        {n.onActivate ? (
                          <button
                            type="button"
                            className="pm-news-entry pm-pressable"
                            onClick={() => {
                              n.onActivate?.();
                              onOpenChange(false);
                            }}
                          >
                            {body}
                          </button>
                        ) : (
                          <div className="pm-news-entry">{body}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
