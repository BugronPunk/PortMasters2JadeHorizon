"use client";

import { useLocale } from "@/lib/i18n";
import {
  notificationLine,
  notificationTitle,
} from "@/lib/i18n/notificationText";
import type { NotificationItem } from "@/lib/useNotifications";
import { splitIcon } from "./ManualDialog";
import { Mark, Picto } from "./Picto";
import { Avatar } from "./shared";

export function NewsLines({ item }: { item: NotificationItem }) {
  const { locale } = useLocale();
  return (
    <>
      {item.lines.map((line, i) => {
        const text = notificationLine(line, locale);
        const { icon, label } =
          typeof line === "string"
            ? { icon: undefined, label: text }
            : splitIcon(text);
        return (
          <span key={i} className="pm-news-line">
            <span className="pm-news-mark" aria-hidden>
              {icon && <Picto glyph={icon} />}
            </span>
            <span className="pm-wrap min-w-0">{label}</span>
          </span>
        );
      })}
    </>
  );
}

export function NewsMark({ item }: { item: NotificationItem }) {
  return item.from ? (
    <Avatar hue={item.from.hue} name={item.from.name} size={22} />
  ) : (
    <span className="pm-news-icon" aria-hidden>
      <Mark of={item.icon} />
    </span>
  );
}

export function NewsName({ item }: { item: NotificationItem }) {
  const { locale } = useLocale();
  if (!item.title) return null;
  return (
    <span className="pm-news-name">
      {notificationTitle(item.title, locale)}
    </span>
  );
}
