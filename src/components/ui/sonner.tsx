"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import { useTheme } from "next-themes";
import { Toaster as Sonner, ToasterProps } from "sonner";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";

// Toasts belong to the lobby and the harbor office; a voyage shows its
// messages in a slot of its own (lib/notice.tsx), on the same lacquer card.
// They drop in from the top center, just under the header: the bottom of the
// screen holds the tab bar and the chat box, and the old bottom right corner
// covered both. --hud-h is the measured height of the header on screen
// (lib/hudHeight.ts); a page without one falls back to the top edge. Where the
// header has a gap between its name and its tools, styles/dialogs.css shrinks
// the card into it, since the lobby has no strip to spare below the header.
const below = "calc(var(--hud-h, var(--safe-t)) + 0.6rem)";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();
  const { locale } = useLocale();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      position="top-center"
      offset={{ top: below }}
      mobileOffset={{ top: below }}
      // Sonner names its region and its close button in English by default;
      // keep both in step with the captain's chosen language.
      containerAriaLabel={uiString("notifications", locale)}
      closeButton
      icons={{
        success: <CircleCheck />,
        error: <CircleAlert />,
        close: <X />,
      }}
      style={
        {
          "--normal-bg": "var(--lacquer-fill)",
          "--normal-border": "var(--lacquer-line)",
          "--width": "min(27rem, calc(100vw - 2rem))",
        } as React.CSSProperties
      }
      {...props}
      toastOptions={{
        className: "pm-lacquer pm-toast",
        closeButtonAriaLabel: uiString("dismiss_notification", locale),
        ...props.toastOptions,
      }}
    />
  );
};

export { Toaster };
