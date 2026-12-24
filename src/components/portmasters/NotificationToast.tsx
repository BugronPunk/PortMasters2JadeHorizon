"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import {
  notificationLine,
  notificationTitle,
} from "@/lib/i18n/notificationText";
import type { NotificationItem } from "@/lib/useNotifications";

/**
 * The body for every popup notification (ledger digests, harbor chat,
 * direct messages, and the outcome of what a captain just did). Built as
 * plain stacked lines rather than a single joined string, so a digest of
 * several lines never reads as one squished run on sentence.
 *
 * The close button sits beside the area that activates the notification
 * rather than inside it: activating (jumping to the chat tab a message came
 * from, say) and simply dismissing are two different things a captain
 * might want, and a notification with nothing to activate still needs a
 * way to be closed before its own timer runs out.
 */
export function NotificationToast({
  item,
  dismiss,
}: {
  item: NotificationItem;
  dismiss: () => void;
}) {
  const { locale } = useLocale();
  const { icon, title, lines, kind, tone, onActivate } = item;
  const body = (
    <>
      <span className="pm-news-icon" aria-hidden>
        {icon}
      </span>
      {title && (
        <span className="pm-news-name">{notificationTitle(title, locale)}</span>
      )}
      <span className="pm-news-lines pm-scroll">
        {lines.map((line, i) => (
          <span key={i} className="pm-wrap block">
            {notificationLine(line, locale)}
          </span>
        ))}
      </span>
    </>
  );
  return (
    <div className="pm-lacquer pm-news" data-kind={kind} data-mood={tone}>
      {onActivate ? (
        <button
          type="button"
          className="pm-news-body pm-pressable hover:bg-foreground/[0.06]"
          onClick={() => {
            onActivate();
            dismiss();
          }}
        >
          {body}
        </button>
      ) : (
        <div className="pm-news-body">{body}</div>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={uiString("dismiss_notification", locale)}
        onClick={dismiss}
      >
        <X />
      </Button>
    </div>
  );
}
