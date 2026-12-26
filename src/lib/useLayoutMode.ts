"use client";

import { useCallback, useSyncExternalStore } from "react";
import { SHORT_EM, TEXT_SCALE } from "./preferences";
import { usePreferences } from "./usePreferences";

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

// Breakpoints are given in em, which follows the text size set in the
// browser. The size chosen in the game's own settings is multiplied in here,
// since a media query cannot see it: larger text needs the shape of a
// smaller screen, whichever of the two places it was asked for in.
function useAtLeast(side: "width" | "height", em: number): boolean {
  const { textSize } = usePreferences();
  return useMediaQuery(`(min-${side}: ${em * TEXT_SCALE[textSize]}em)`);
}

export function useWiderThan(em: number): boolean {
  return useAtLeast("width", em);
}

export function useTallerThan(em: number): boolean {
  return useAtLeast("height", em);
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
 * shape from it, so the breakpoints exist only here.
 */
type LayoutMode = "wide" | "split" | "rail" | "stack";

export function useLayoutMode(): LayoutMode {
  const wide = useAtLeast("width", 76.25);
  const roomy = useAtLeast("width", 56.25);
  const short = !useAtLeast("height", SHORT_EM + 0.002);
  const sideways = useMediaQuery("(orientation: landscape)");
  if (wide) return "wide";
  if (short && sideways) return "rail";
  return roomy ? "split" : "stack";
}

// A phone held upright, which has room for one thing at a time where an
// upright tablet still has two sides.
export function useUprightPhone(): boolean {
  const narrow = !useWiderThan(43.75);
  return useLayoutMode() === "stack" && narrow;
}
