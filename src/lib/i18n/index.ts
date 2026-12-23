// =====================================================================
// [BILINGUAL] Locale infrastructure for English / Chinese bilingual UI.
// Per player, stored in localStorage, so two captains in the same harbor
// can each read the game in their own language.
// =====================================================================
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

// The stored choice, readable outside React. Used by the fetch wrapper so
// a server error is already in the captain's tongue when it is thrown.
export function currentLocale(): Locale {
  return readStoredLocale();
}

// The choice made since this page loaded, for a browser that refuses storage.
let chosen: Locale | null = null;
const listeners = new Set<() => void>();
function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

function readStoredLocale(): Locale {
  if (chosen) return chosen;
  if (typeof window === "undefined") return "en";
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === "zh") return "zh";
  } catch {}
  return "en";
}

// ----- Context -----

interface LocaleCtx {
  locale: Locale;
  setLocale: (l: Locale) => void;
}

const Ctx = createContext<LocaleCtx>({ locale: "en", setLocale: () => {} });

export function LocaleProvider({ children }: { children: ReactNode }) {
  // The server cannot know the captain's choice and writes every page in
  // English. Reading it as an outside store lets the browser take over that
  // page first and change the language right after. Reading it on the first
  // render instead made the two disagree, and React threw the page away.
  const locale = useSyncExternalStore<Locale>(
    subscribe,
    readStoredLocale,
    () => "en",
  );

  const setLocale = useCallback((l: Locale) => {
    chosen = l;
    listeners.forEach((tell) => tell());
    // A toast is drawn once, in the language it was fired in, so one still
    // on screen after the switch would sit in the new interface in the old
    // tongue. Clear them; anything important is also in the in game
    // notification history, which redraws on every render.
    toast.dismiss();
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {}
  }, []);

  // Keep the document's own language and tab title in step with the
  // captain's choice, so screen readers, spell check and the browser's own
  // hyphenation rules all treat Chinese text as Chinese, and the browser
  // chrome does not stay English in Chinese mode. The server renders
  // lang="en"; this only ever runs after hydration, so it cannot cause a
  // mismatch. Next's metadata manager can write the build time title once
  // more during the hydration commit, so watch the head and restore the
  // captain's title if that happens.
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

// ----- Game data helpers -----

// Pick the right field from a game item that carries both name/nameZh,
// desc/descZh, etc. Falls back to the English field when Chinese is
// missing, so partially translated data never shows undefined.
export function tn(item: object, field: string, locale: Locale): string {
  const record = item as Record<string, unknown>;
  if (locale === "zh") {
    const zh = record[`${field}Zh`];
    if (typeof zh === "string" && zh) return zh;
  }
  return (record[field] as string) ?? "";
}

// Look up a localized name from a Record<string, string> map. If the
// locale is zh and the zh map has an entry, return that; otherwise
// return the English key itself (which is the original item name).
export function localeName(
  key: string,
  zhMap: Record<string, string>,
  locale: Locale,
): string {
  if (locale === "zh" && key in zhMap) return zhMap[key];
  return key;
}
