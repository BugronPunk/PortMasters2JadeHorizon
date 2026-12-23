"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { useCallback } from "react";
import type { Words } from "@/lib/i18n/notificationText";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import type { useNotificationCenter } from "@/lib/useNotifications";

// A word back to the captain on something they just did during a voyage:
// saved, copied, refused. The lobby and the harbor office use a toast for
// this. A voyage keeps a slot of its own for messages, so there it goes to
// that slot and nothing floats over the table while a captain is reading it.
export type Notice = {
  tone: "good" | "bad";
  title?: Words;
  text: Words;
};
export type Notify = (notice: Notice) => void;

export function useVoyageNotify(
  flash: ReturnType<typeof useNotificationCenter>["flash"],
): Notify {
  return useCallback(
    ({ tone, title, text }) =>
      flash({
        icon: tone === "good" ? <CircleCheck /> : <CircleAlert />,
        tone,
        title,
        lines: [text],
      }),
    [flash],
  );
}

// A line of the interface's own string table, in both languages.
export function uiWords(key: string): Words {
  return { en: uiString(key, "en"), zh: uiString(key, "zh") };
}

// The server answers in English. This carries its words in both languages.
export function serverWords(text: string): Words {
  return { en: text, zh: localizeServerText(text, "zh") };
}
