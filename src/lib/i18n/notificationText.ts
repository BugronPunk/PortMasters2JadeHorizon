// [BILINGUAL] Notification text at render time. Ledger notifications carry
// engine lines, which are worded in the reader's language when the bubble
// or the history draws them. Chat notifications carry a captain's own words
// and are never translated, only the title's suffix is. A message written by
// the interface itself carries both languages and picks one as it is drawn.
import type { Locale } from "./index";
import { renderLog, type LogLine } from "@/lib/game/logEntry";

export type NotificationKind = "ledger" | "chat";
export type Words = { en: string; zh: string };

export function notificationTitle(
  title: string | Words,
  locale: Locale,
): string {
  if (typeof title !== "string") return title[locale];
  if (locale !== "zh") return title;
  if (title === "Captain's Ledger") return "船长日志";
  return title
    .replace(/ · Harbor$/, " · 港口")
    .replace(/ · Direct$/, " · 私信");
}

export function notificationLine(
  line: LogLine | Words | string,
  locale: Locale,
): string {
  // A plain string is a captain's own words, never translated.
  if (typeof line === "string") return line;
  if ("en" in line) return line[locale];
  return renderLog(line, locale).trim();
}
