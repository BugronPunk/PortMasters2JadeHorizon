"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { useCallback } from "react";
import type { Words } from "@/lib/i18n/notificationText";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString, type UIKey } from "@/lib/i18n/strings";
import type { useNotificationCenter } from "@/lib/useNotifications";

type Notice = {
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

export function uiWords(key: UIKey): Words {
  return { en: uiString(key, "en"), zh: uiString(key, "zh") };
}

export function serverWords(text: string): Words {
  return {
    en: localizeServerText(text, "en"),
    zh: localizeServerText(text, "zh"),
  };
}
