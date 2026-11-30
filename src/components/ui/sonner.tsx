"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner, ToasterProps } from "sonner";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();
  const { locale } = useLocale();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      // Sonner's screen reader region is English by default; keep it in
      // step with the captain's chosen language like the visual toasts.
      containerAriaLabel={uiString("notifications", locale)}
      // Wider and taller than sonner's 356px default so a game log line or
      // a chat preview is actually readable at a glance instead of getting
      // clipped down to a sliver of text.
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--width": "440px",
        } as React.CSSProperties
      }
      {...props}
      toastOptions={{
        className: "text-sm leading-relaxed py-1",
        ...props.toastOptions,
      }}
    />
  );
};

export { Toaster };
