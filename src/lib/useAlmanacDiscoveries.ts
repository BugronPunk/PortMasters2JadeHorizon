"use client";

import { useEffect, useRef } from "react";
import { api } from "@/lib/api";
import { discoveriesFromGameState } from "@/lib/game/almanac";
import type { GameState } from "@/lib/game/types";

// The Almanac is account wide, so discoveries during play are
// posted as they happen. Only a new offer or choice needs a request. Send
// it before a quick departure can discard the last discovery, and carry
// earlier sightings forward so the next update also covers a lost request.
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
    sentAlmanac.current = signature;
    api.discoverAlmanac(seen, used).catch(() => {
      if (sentAlmanac.current === signature) sentAlmanac.current = "";
    });
  }, [game, loaded]);
}
