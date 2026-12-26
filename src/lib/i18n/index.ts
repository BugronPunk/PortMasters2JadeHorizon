"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import React from "react";
import { toast } from "sonner";
import { uiString } from "./strings";

export type Locale = "en" | "zh";

const STORAGE_KEY = "pm2jh_locale";

// Keep a choice in memory when browser storage is unavailable.
let chosen: Locale | null = null;
const listeners = new Set<() => void>();
function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

export function currentLocale(): Locale {
  if (chosen) return chosen;
  if (typeof window === "undefined") return "en";
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === "zh") return "zh";
  } catch {}
  return "en";
}

interface LocaleCtx {
  locale: Locale;
  setLocale: (l: Locale) => void;
}

const Ctx = createContext<LocaleCtx>({ locale: "en", setLocale: () => {} });

export function LocaleProvider({ children }: { children: ReactNode }) {
  // Match the English server render until hydration completes.
  const locale = useSyncExternalStore<Locale>(
    subscribe,
    currentLocale,
    () => "en",
  );

  const setLocale = useCallback((l: Locale) => {
    chosen = l;
    listeners.forEach((tell) => tell());
    // Toasts are snapshots and cannot change language in place.
    toast.dismiss();
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {}
  }, []);

  // Next may restore the server title during hydration.
  useEffect(() => {
    const localized = uiString("document_title", locale);
    document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
    document.title = localized;
    const keepTitle = () => {
      if (document.title !== localized) document.title = localized;
    };
    const observer = new MutationObserver(keepTitle);
    observer.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [locale]);

  return React.createElement(
    Ctx.Provider,
    { value: { locale, setLocale } },
    children,
  );
}

export function useLocale() {
  return useContext(Ctx);
}

// Older saves and server responses may omit a translated field.
export function tn<T extends object>(
  item: T,
  field: keyof T & string,
  locale: Locale,
): string {
  const key = locale === "zh" ? `${field}Zh` : field;
  const value = (item as Record<string, unknown>)[key];
  if (typeof value === "string" && value.trim()) return value;
  return locale === "zh" ? "暂无资料" : "Unavailable";
}

export function localeName(
  key: string,
  zhMap: Record<string, string>,
  locale: Locale,
): string {
  if (locale === "zh")
    return Object.hasOwn(zhMap, key) && zhMap[key] ? zhMap[key] : "未知";
  return /[\u3400-\u9fff]/.test(key) ? "Unknown" : key;
}
