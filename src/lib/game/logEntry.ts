// =====================================================================
// [LEDGER] A ledger line, and how to read one. The engine records a line as
// a key and its values, written out from logCatalog.ts in the reader's
// language. A line can also still be a finished English sentence, from an
// older build, which logText.ts turns into Chinese. See docs/LEDGER_PLAN.md.
// =====================================================================
import type { Locale } from "@/lib/i18n";
import { LOG_CATALOG, type LogKey, type LogMessage } from "./logCatalog";
import type { Values } from "./logKinds";
import { translateLogEntry } from "./logText";

type ParamsOf<K extends LogKey> = Values<(typeof LOG_CATALOG)[K]["params"]>;

// Each key with exactly the values its message asks for.
export type LogEntry = {
  [K in LogKey]: keyof ParamsOf<K> extends never
    ? { key: K; params?: undefined }
    : { key: K; params: ParamsOf<K> };
}[LogKey];
export type LogLine = string | LogEntry;

// The words for a keyed line, or null when this build cannot write it: not
// an object, an unknown key, or a value of the wrong kind. Lines from
// another captain come through here, so it never throws.
export function renderEntry(
  entry: unknown,
  locale: Locale,
  catalog: Record<string, LogMessage> = LOG_CATALOG,
): string | null {
  if (typeof entry !== "object" || entry === null) return null;
  const { key, params } = entry as { key?: unknown; params?: unknown };
  if (
    typeof key !== "string" ||
    !Object.prototype.hasOwnProperty.call(catalog, key)
  ) {
    return null;
  }
  const message = catalog[key];
  const values = (params ?? {}) as Record<string, unknown>;
  for (const [name, fits] of Object.entries(message.params)) {
    if (!fits(values[name])) return null;
  }
  return message[locale](values as never);
}

export function renderLog(line: LogLine, locale: Locale): string {
  if (typeof line === "string") return translateLogEntry(line, locale);
  return renderEntry(line, locale) ?? line.key;
}

// One line of another captain's ledger. `text` is their English sentence,
// which every build sends. `entry` is the same line as they recorded it,
// which an older build leaves out.
export function renderShared(
  text: string,
  entry: unknown,
  locale: Locale,
): string {
  return renderEntry(entry, locale) ?? translateLogEntry(text, locale);
}
