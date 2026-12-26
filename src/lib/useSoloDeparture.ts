"use client";

import { useEffect, useRef } from "react";
import type { Socket } from "socket.io-client";
import type { GameState } from "@/lib/game/types";

const RETRY_MS = 1200;
const MAX_TRIES = 8;

// A solo voyage has no harbor to wait for: its one captain is the
// whole crew, so the room sets sail as soon as the state is loaded. The first
// room:start can arrive before the socket has actually joined the channel (the
// server drops a start from a socket it does not yet see as a member, with no
// error), so this retries a few times until the phase leaves the lobby. A
// restart bumps voyageEpoch, which arms it again for the fresh run; once the
// voyage is under way the effect does nothing.
export function useSoloDeparture(
  socket: Socket | null,
  roomId: string,
  // The room is solo, its connection is authenticated and its save is loaded.
  ready: boolean,
  game: GameState,
): void {
  const startedEpoch = useRef<number | null>(null);
  const awaitingSail =
    game.solo === true &&
    !game.gameOver &&
    game.currentRound === 1 &&
    String(game.phase) === "0";
  const { voyageEpoch } = game;
  useEffect(() => {
    if (!socket || !ready || !awaitingSail) return;
    if (startedEpoch.current === voyageEpoch) return;
    startedEpoch.current = voyageEpoch;

    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const attempt = () => {
      if (tries >= MAX_TRIES) return;
      tries += 1;
      socket.emit("room:start", { roomId, voyageEpoch });
      timer = setTimeout(attempt, RETRY_MS);
    };
    timer = setTimeout(attempt, 0);
    return () => {
      clearTimeout(timer);
      // A connection lost before the start got through has to ask again.
      startedEpoch.current = null;
    };
  }, [socket, roomId, ready, awaitingSail, voyageEpoch]);
}
