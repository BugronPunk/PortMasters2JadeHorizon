// [BILINGUAL] Notification text at render time. Ledger notifications carry
// engine lines, which are worded in the reader's language when the bubble
// or the history draws them. Chat notifications carry a captain's own words
// and are never translated, only the title's suffix is.
import type { Locale } from "./index";
import { renderLog, type LogLine } from "@/lib/game/logEntry";

export type NotificationKind = "ledger" | "chat";

export function notificationTitle(title: string, locale: Locale): string {
  if (locale !== "zh") return title;
  if (title === "Captain's Ledger") return "船长日志";
  return title
    .replace(/ · Harbor$/, " · 港口")
    .replace(/ · Direct$/, " · 私信");
}

export function notificationLine(
  line: LogLine,
  locale: Locale,
  kind: NotificationKind | undefined,
): string {
  // A chat line is a captain's own words, always a plain string.
  if (kind !== "ledger") return line as string;
  return renderLog(line, locale).trim();
}
