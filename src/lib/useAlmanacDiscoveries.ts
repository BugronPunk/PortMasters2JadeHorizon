"use client";

import { useEffect, useRef } from "react";
import { api } from "@/lib/api";
import { discoveriesFromGameState } from "@/lib/game/almanac";
import type { GameState } from "@/lib/game/types";

// [HORIZON 09] The Almanac is account wide, so discoveries during play are
// posted as they happen rather than only at the end. The pending sets
// accumulate across state changes, which means an offer that was shown and
// then replaced before the debounce still reaches the book. The signature
// stops a quiet state from re posting what was already sent.
export function useAlmanacDiscoveries(game: GameState, loaded: boolean) {
  const pendingAlmanac = useRef<{ seen: Set<string>; used: Set<string> }>({
    seen: new Set(),
    used: new Set(),
  });
  const sentAlmanac = useRef("");
  useEffect(() => {
    if (!loaded || game.phase === 0) return;
    const found = discoveriesFromGameState(game);
    for (const key of found.seen) pendingAlmanac.current.seen.add(key);
    for (const key of found.used) pendingAlmanac.current.used.add(key);
    const seen = [...pendingAlmanac.current.seen].sort();
    const used = [...pendingAlmanac.current.used].sort();
    if (seen.length === 0 && used.length === 0) return;
    const signature = `${seen.join("|")}::${used.join("|")}`;
    if (signature === sentAlmanac.current) return;
    const timer = setTimeout(() => {
      api
        .discoverAlmanac(seen, used)
        .then(() => {
          sentAlmanac.current = signature;
        })
        .catch(() => {
          // Retry happens on the next state change when sentAlmanac stays behind.
        });
    }, 700);
    return () => clearTimeout(timer);
  }, [game, loaded]);
}
