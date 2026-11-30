// [BILINGUAL] Notification text at render time. Ledger notifications carry
// engine lines, which are written once in English and translated when the
// bubble or the history draws them. Chat notifications carry a captain's
// own words and are never translated, only the title's suffix is.
import type { Locale } from "./index";
import { translateLogEntry } from "@/lib/game/logText";

export type NotificationKind = "ledger" | "chat";

export function notificationTitle(title: string, locale: Locale): string {
  if (locale !== "zh") return title;
  if (title === "Captain's Ledger") return "船长日志";
  return title
    .replace(/ · Harbor$/, " · 港口")
    .replace(/ · Direct$/, " · 私信");
}

export function notificationLine(
  line: string,
  locale: Locale,
  kind: NotificationKind | undefined,
): string {
  if (locale !== "zh" || kind !== "ledger") return line;
  return translateLogEntry(line, locale);
}
