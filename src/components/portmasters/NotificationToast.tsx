"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import type { NotificationItem } from "@/lib/useNotifications";
import { NewsLines, NewsMark, NewsName } from "./NewsLines";

export function NotificationToast({
  item,
  dismiss,
}: {
  item: NotificationItem;
  dismiss: () => void;
}) {
  const { locale } = useLocale();
  const { kind, tone, onActivate } = item;
  const body = (
    <>
      <NewsMark item={item} />
      <NewsName item={item} />
      <span className="pm-news-lines pm-scroll">
        <NewsLines item={item} />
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
