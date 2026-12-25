"use client";

import type { LucideIcon } from "lucide-react";
import { useLocale } from "@/lib/i18n";

export type PanelTab<T extends string> = {
  id: T;
  label: string;
  icon: LucideIcon;
  // Something new has happened on a panel that is out of view.
  dot?: boolean;
};

// The tabs a screen shows where its panels take turns: the lobby, a voyage and
// the Harbor Office.
export function PanelNav<T extends string>({
  label,
  tabs,
  open,
  onOpen,
}: {
  label: string;
  tabs: readonly PanelTab<T>[];
  open: T | undefined;
  onOpen: (id: T) => void;
}) {
  const { locale } = useLocale();
  return (
    <nav className="pm-nav" aria-label={label}>
      {tabs.map(({ id, label, icon: Icon, dot }) => (
        <button
          key={id}
          type="button"
          className="pm-nav-item"
          aria-current={open === id ? "page" : undefined}
          onClick={() => onOpen(id)}
        >
          <span className="pm-tool-icon">
            <Icon aria-hidden />
            {dot && (
              <span
                className="pm-tool-dot"
                role="status"
                aria-label={locale === "zh" ? "有新动静" : "New"}
              />
            )}
          </span>
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
