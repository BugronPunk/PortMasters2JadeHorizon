import type { Locale } from "@/lib/i18n";
import { LOG_CATALOG, type LogKey, type LogMessage } from "./logCatalog";
import type { Values } from "./logKinds";

type ParamsOf<K extends LogKey> = Values<(typeof LOG_CATALOG)[K]["params"]>;

export type LogLine = {
  [K in LogKey]: keyof ParamsOf<K> extends never
    ? { key: K; params?: undefined }
    : { key: K; params: ParamsOf<K> };
}[LogKey];

// Saved and shared lines can come from another game version.
export function renderEntry(
  entry: unknown,
  locale: Locale,
  catalog: Record<string, LogMessage> = LOG_CATALOG,
): string | null {
  if (typeof entry !== "object" || entry === null) return null;
  const { key, params } = entry as { key?: unknown; params?: unknown };
  if (typeof key !== "string" || !Object.hasOwn(catalog, key)) return null;
  if (
    params !== undefined &&
    (!params || typeof params !== "object" || Array.isArray(params))
  )
    return null;
  const message = catalog[key];
  const values = (params ?? {}) as Record<string, unknown>;
  for (const [name, fits] of Object.entries(message.params)) {
    if (!fits(values[name])) return null;
  }
  return message[locale](values as never);
}

const unavailable = {
  en: "This ledger entry is unavailable.",
  zh: "无法显示这条日志。",
};

export function renderLog(line: LogLine, locale: Locale): string {
  return renderEntry(line, locale) ?? unavailable[locale];
}

// Older clients sent only an English sentence. Recover fixed messages by
// exact match, without guessing parameters for an unknown rule.
export function renderShared(
  text: unknown,
  entry: unknown,
  locale: Locale,
): string {
  const rendered = renderEntry(entry, locale);
  if (rendered !== null) return rendered;
  if (typeof text !== "string" || !text.trim()) return unavailable[locale];
  if (locale === "en")
    return /\p{Script=Han}/u.test(text) ? unavailable.en : text;
  for (const message of Object.values(LOG_CATALOG)) {
    if (!Object.keys(message.params).length && message.en({} as never) === text)
      return message.zh({} as never);
  }
  return unavailable.zh;
}
