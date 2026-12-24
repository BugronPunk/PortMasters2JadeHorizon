"use client";

import type { LogLine } from "@/lib/game/logEntry";
import type { NotificationKind, Words } from "@/lib/i18n/notificationText";
import { useCallback, useEffect, useRef, useState } from "react";

export type NotificationItem = {
  id: string;
  icon: React.ReactNode;
  // Left out by a message that is a single line and speaks for itself.
  title?: string | Words;
  lines: (LogLine | Words | string)[];
  // The rail layout hides the title of a ledger digest (styles/game.css).
  kind?: NotificationKind;
  // Where the captain can read it for themselves: the ledger, the harbor's
  // chat, or the id of the captain who wrote.
  about?: "ledger" | "harbor" | (string & {});
  // How the thing the captain just tried turned out.
  tone?: "good" | "bad";
  at: number;
  onActivate?: () => void;
};
type NewItem = Omit<NotificationItem, "id" | "at">;

const HISTORY_LIMIT = 50;
const BUBBLE_DURATION_MS = 8000;
const FLASH_DURATION_MS = 5000;

/**
 * Everything a voyage has to say to its captain in passing: ledger digests,
 * harbor chat, direct messages, and the outcome of what they just did. Only
 * ever one bubble is visible at a time, a new one replaces whatever is
 * currently showing instead of stacking, and nothing is actually lost since
 * every push also lands in `items`, the full history a notification button
 * can expand to show. A flash (progress saved, code copied, a refusal) is
 * only of use the moment it happens, so it shows and leaves no trace.
 */
export function useNotificationCenter() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [current, setCurrent] = useState<NotificationItem | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showing = useRef(0);

  useEffect(() => {
    return () => {
      if (dismissTimer.current) clearTimeout(dismissTimer.current);
    };
  }, []);

  const dismissCurrent = useCallback(() => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    setCurrent(null);
  }, []);

  const show = useCallback((item: NotificationItem, forMs: number) => {
    setCurrent(item);
    showing.current = forMs;
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    dismissTimer.current = setTimeout(() => setCurrent(null), forMs);
  }, []);

  // A bubble under the pointer or holding the focus is being read, so it
  // waits, and starts its time over once it is let go.
  const hold = useCallback((held: boolean) => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    dismissTimer.current = held
      ? null
      : setTimeout(() => setCurrent(null), showing.current);
  }, []);

  const push = useCallback(
    (
      item: NewItem,
      // True when the captain is already looking at the panel this came
      // from. It joins the history and nothing else: no bubble repeating
      // what is on screen, and nothing left unread.
      seen = false,
    ) => {
      const full = stamped(item);
      setItems((prev) => [full, ...prev].slice(0, HISTORY_LIMIT));
      if (seen) return;
      setUnreadCount((n) => n + 1);
      show(full, BUBBLE_DURATION_MS);
    },
    [show],
  );

  const flash = useCallback(
    (item: NewItem) => show(stamped(item), FLASH_DURATION_MS),
    [show],
  );

  const markAllRead = useCallback(() => setUnreadCount(0), []);

  return {
    items,
    current,
    unreadCount,
    push,
    flash,
    hold,
    dismissCurrent,
    markAllRead,
  };
}

function stamped(item: NewItem): NotificationItem {
  return {
    ...item,
    id: `${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
    at: Date.now(),
  };
}
