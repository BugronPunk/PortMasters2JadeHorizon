"use client";

import type { LogLine } from "@/lib/game/logEntry";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/i18n";
import {
  notificationLine,
  notificationTitle,
  type NotificationKind,
} from "@/lib/i18n/notificationText";

/**
 * The body for every popup notification (ledger digests, harbor chat,
 * direct messages). Built as plain stacked lines rather than a single
 * joined string, since a toast's default CSS collapses literal newlines
 * down to spaces, which is what made earlier multi line digests read as
 * one squished run on sentence.
 *
 * The close button is always present and separate from the area that
 * activates the notification: activating (jumping to the chat tab a message came
 * from, say) and simply dismissing are two different things a captain
 * might want, and a notification with nothing to activate still needs a
 * way to be closed before its own timer runs out.
 */
export function NotificationToast({
  icon,
  title,
  lines,
  kind,
  onActivate,
  toastId,
  dismiss,
}: {
  icon: string;
  title: string;
  lines: LogLine[];
  kind?: NotificationKind;
  onActivate?: () => void;
  toastId: string | number;
  dismiss: (id: string | number) => void;
}) {
  const { locale } = useLocale();
  const clickable = Boolean(onActivate);
  return (
    <div
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={
        clickable
          ? () => {
              onActivate!();
              dismiss(toastId);
            }
          : undefined
      }
      className={cn(
        "relative flex max-h-[calc(100dvh-1.5rem)] w-full flex-col overflow-hidden text-left pm-glass-strong rounded-xl border border-foreground/12 px-3.5 py-2.5 pr-8 shadow-xl",
        clickable && "cursor-pointer transition-colors hover:border-primary/35",
      )}
    >
      <button
        type="button"
        aria-label={locale === "zh" ? "关闭通知" : "Dismiss notification"}
        onClick={(e) => {
          e.stopPropagation();
          dismiss(toastId);
        }}
        className="absolute top-2.5 right-2.5 rounded-md p-0.5 text-muted-foreground/70 hover:text-foreground hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
      >
        <X className="h-3.5 w-3.5" />
      </button>
      <div className="mb-1 flex items-center gap-1.5 text-[13px] font-semibold text-foreground [@media(max-height:520px)]:mb-0.5">
        <span className="text-sm">{icon}</span>{" "}
        {notificationTitle(title, locale)}
      </div>
      <div className="pm-scroll max-h-24 min-h-0 space-y-0.5 overflow-y-auto pr-0.5 [@media(max-height:520px)]:max-h-16">
        {lines.map((line, i) => (
          <div
            key={i}
            className="text-[13px] leading-snug text-foreground/85 pm-wrap [@media(max-height:520px)]:[&:not(:first-child)]:hidden"
          >
            {notificationLine(line, locale, kind)}
          </div>
        ))}
      </div>
    </div>
  );
}
