"use client";

import { useCallback, useSyncExternalStore } from "react";

// Reads a media query as state. The screens that use it only render once the
// session has loaded in the browser, so the first render already has the
// real answer and nothing jumps after it.
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/**
 * The four shapes the lobby and the voyage can take. They share one set of
 * panels, and the shape only decides which of them are on screen together.
 *
 *   wide   a laptop or a monitor: every panel side by side
 *   split  a tablet held sideways: the main panel and one side panel
 *   rail   a phone held sideways: one panel, with the tabs in a side rail so
 *          they take width, which it has, rather than height, which it lacks
 *   stack  anything held upright: one panel, with the tabs along the bottom
 *
 * The screens write the mode to data-layout, and styles/game.css draws each
 * shape from it, so the breakpoints exist only here. Like every breakpoint
 * in the styles they are in em, which follows the text size set in the
 * browser: larger text needs the shape of a smaller screen.
 */
export type LayoutMode = "wide" | "split" | "rail" | "stack";

export function useLayoutMode(): LayoutMode {
  const wide = useMediaQuery("(min-width: 76.25em)");
  const roomy = useMediaQuery("(min-width: 56.25em)");
  const short = useMediaQuery(
    "(max-height: 32.498em) and (orientation: landscape)",
  );
  if (wide) return "wide";
  if (short) return "rail";
  return roomy ? "split" : "stack";
}

/**
 * Whether the screen is too low to stack two panels in one column, which is
 * most laptops once the browser has taken its share. A wide voyage then
 * lets the crew and the chat take turns in theirs.
 */
export function useLowScreen(): boolean {
  return useMediaQuery("(max-height: 49.998em)");
}
