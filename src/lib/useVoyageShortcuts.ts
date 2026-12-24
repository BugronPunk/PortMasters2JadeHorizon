"use client";

import { useEffect } from "react";

// A voyage's keyboard shortcuts. Ctrl+Enter is the documented way to move on,
// because most browsers on Windows and Linux keep Ctrl+N for a new window and
// never hand it to the page; Ctrl+N still works wherever the browser allows it.
export function useVoyageShortcuts({
  onSave,
  onNext,
  onRestart,
  onGuide,
}: {
  onSave: () => void;
  onNext: () => void;
  onRestart: () => void;
  onGuide: () => void;
}): void {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      // With a window open, only saving still makes sense. The rest would
      // sail on, or stack another window, behind the one being read.
      const covered = document.querySelector(
        '[role="dialog"][data-state="open"]',
      );
      // Caps Lock turns "s" into "S".
      const key = e.key.toLowerCase();
      if (e.ctrlKey && key === "s") {
        e.preventDefault();
        onSave();
      } else if (e.ctrlKey && (key === "enter" || key === "n")) {
        e.preventDefault();
        // Holding the keys down must not run through several phases.
        if (!e.repeat && !covered) onNext();
      } else if (e.ctrlKey && key === "r") {
        e.preventDefault();
        if (!covered) onRestart();
      } else if (key === "f1") {
        e.preventDefault();
        if (!covered) onGuide();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSave, onNext, onRestart, onGuide]);
}
