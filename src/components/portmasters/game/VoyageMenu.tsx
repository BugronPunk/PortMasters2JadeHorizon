"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Menu, type LucideIcon } from "lucide-react";
import { useLocale } from "@/lib/i18n";

export type MenuEntry = {
  icon: LucideIcon;
  label: string;
  note?: string;
  dot?: boolean;
  onPick: () => void;
};

export function VoyageMenu({
  groups,
  dot,
}: {
  groups: readonly (readonly MenuEntry[])[];
  dot?: boolean;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div
      ref={box}
      className="pm-menu"
      onBlur={(e) => {
        // A press on the page takes the focus nowhere, and is caught above.
        if (e.relatedTarget && !box.current?.contains(e.relatedTarget))
          setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        className="pm-mast-tool pm-pressable"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <Menu aria-hidden />
        <span className="sr-only">
          {zh ? "菜单" : "Menu"}
          {dot && (zh ? "，有新动静" : ", something new")}
        </span>
        {dot && <span className="pm-tool-dot" />}
      </button>
      {open && (
        <div id={id} className="pm-menu-sheet pm-ink">
          {groups.map((entries, i) => (
            <ul key={i}>
              {entries.map(({ icon: Icon, label, note, dot, onPick }) => (
                <li key={label}>
                  <button
                    type="button"
                    className="pm-pressable"
                    onClick={() => {
                      // The entry goes with the sheet, so a window it opens
                      // gives the focus back to the button instead.
                      button.current?.focus();
                      setOpen(false);
                      onPick();
                    }}
                  >
                    <span className="pm-tool-icon" aria-hidden>
                      <Icon />
                      {dot && <span className="pm-tool-dot" />}
                    </span>
                    <span>{label}</span>
                    {note && <small>{note}</small>}
                  </button>
                </li>
              ))}
            </ul>
          ))}
        </div>
      )}
    </div>
  );
}
