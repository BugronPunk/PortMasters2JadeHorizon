"use client";

import type { LucideIcon } from "lucide-react";
import { useLocale } from "@/lib/i18n";

// A tool of a header: its picture and its name, side by side where there is
// width for it and one above the other on a phone.
export function Tool({
  icon: Icon,
  label,
  title,
  unread = 0,
  dot,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  title?: string;
  unread?: number;
  // Something is waiting behind it, without a number to put on it.
  dot?: boolean;
  onClick: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <button
      type="button"
      className="pm-tool pm-pressable"
      title={title}
      onClick={onClick}
    >
      <span className="pm-tool-icon" aria-hidden>
        <Icon />
        {unread > 0 && (
          <span className="pm-tool-count pm-num">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
        {dot && <span className="pm-tool-dot" />}
      </span>
      <span className="pm-tool-name">{label}</span>
      {(unread > 0 || dot) && (
        <span className="sr-only">
          {unread > 0
            ? zh
              ? `，${unread} 条未读`
              : `, ${unread} unread`
            : zh
              ? "，有新动静"
              : ", something new"}
        </span>
      )}
    </button>
  );
}
