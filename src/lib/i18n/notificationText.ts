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
