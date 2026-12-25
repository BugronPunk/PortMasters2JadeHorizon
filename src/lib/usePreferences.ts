"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  DEFAULTS,
  KEYS,
  readPreferences,
  writeOnPage,
  type Preferences,
} from "./preferences";

// The choices as they stand, read from storage once and kept here after that,
// so they hold for the visit even where storage is refused.
let chosen: Preferences | null = null;
const listeners = new Set<() => void>();

function current(): Preferences {
  return (chosen ??= readPreferences());
}

function subscribe(tell: () => void) {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
}

export function setPreference<K extends keyof Preferences>(
  name: K,
  value: Preferences[K],
) {
  chosen = { ...current(), [name]: value };
  writeOnPage(chosen);
  listeners.forEach((tell) => tell());
  try {
    localStorage.setItem(
      KEYS[name],
      typeof value === "boolean" ? (value ? "1" : "0") : value,
    );
  } catch {
    // The choice still holds until the page is closed.
  }
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribe, current, () => DEFAULTS);
}

// Keeps <html> in step with the choices and with the height of the window.
// Mounted once, by the providers around every page.
export function usePreferencesOnPage() {
  useEffect(() => {
    const write = () => writeOnPage(current());
    write();
    window.addEventListener("resize", write);
    return () => window.removeEventListener("resize", write);
  }, []);
}
