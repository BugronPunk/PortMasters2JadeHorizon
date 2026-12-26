"use client";

import type { Act } from "@/lib/useGameSession";
import type { LogLine } from "@/lib/game/logEntry";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import type { GameContext, GameState } from "@/lib/game/types";
import {
  beginVoyage,
  completeBarterPhase,
  completePhase1,
  completePhase2,
  finishSettlement,
  selectBoon,
  setSail,
  skipBoon,
  skipUpgrade,
  startPhase2,
  restartGame,
  tallyPurchasesByResource,
  applyHarborPulse,
} from "@/lib/game/engine";
import { renownStartingGoldBonus } from "@/lib/game/legacy";
import {
  normalizeDifficulty,
  normalizeVoyageMode,
} from "@/lib/game/difficulty";
import { api } from "@/lib/api";
import { checkpointRank } from "@/lib/game/checkpoint";
import {
  alignFleetAssessments,
  applyFleetEnsignEffects,
  rememberFleetAdvance,
  withFleetAdvance,
  type FleetAdvanceFields,
} from "@/lib/game/fleet";

type Advance = FleetAdvanceFields & {
  round: number;
  phase: string;
  harborPulse?: Record<string, number>;
};

type Launch = {
  fleetChartered?: boolean;
  fleetStartPenalty?: number;
};

// A captain can spend Gold on the first chart before the separate Fleet
// subscription replies. Apply the charter with the Origin in one transition.
export function beginRoomVoyage(
  game: GameState,
  ctx: GameContext,
  logs: LogLine[],
  roomId: string,
  launch: Launch,
) {
  if (game.phase !== 0 || game.gameOver) return;
  beginVoyage(game, ctx, logs);
  if (!launch.fleetChartered || game.mode !== "horizon" || game.solo) return;
  alignFleetAssessments(game, roomId, logs);
  if (launch.fleetStartPenalty)
    applyFleetEnsignEffects(game, { startPenalty: launch.fleetStartPenalty });
}

export type ReadyState = Launch & {
  voyageEpoch: number;
  lastAdvance?: Advance;
  round: number;
  phase: string;
  readyUserIds: string[];
  requiredUserIds: string[];
  harborPulse?: Record<string, number>;
};

function hasVote(g: GameState): boolean {
  return (
    !g.solo &&
    !g.gameOver &&
    g.pendingReady?.round === g.currentRound &&
    g.pendingReady.phase === String(g.phase)
  );
}

// A reload loses the click handler, but the captain's vote travels with
// the save. Purchases and deliveries were already committed before voting.
// The only choice left to apply on advance is the specific Boon.
export function restoredTransition(
  g: GameState,
  ctx: GameContext,
): Parameters<Act>[0] | null {
  if (!hasVote(g)) return null;
  const boonId = g.pendingReady?.boonId;
  switch (g.phase) {
    case "chart":
      return setSail;
    case 5:
      return boonId
        ? (state, logs) => selectBoon(state, ctx, boonId, logs)
        : (state, logs) => skipBoon(state, ctx, logs);
    case 1:
      return completePhase1;
    case "barter":
      return (state, logs) => completeBarterPhase(state, [], logs);
    case "worker_mgmt":
      return (state, logs) => startPhase2(state, ctx, logs);
    case 2:
      return completePhase2;
    case 3:
      return finishSettlement;
    case 4:
      return (state, logs) => skipUpgrade(state, logs, ctx);
    default:
      return null;
  }
}

function gate(roomId: string, g: GameState) {
  return {
    roomId,
    voyageEpoch: g.voyageEpoch,
    round: g.currentRound,
    phase: g.phase,
  };
}

/**
 * Gates the recurring "everyone advances together" phase transitions
 * (locking in a boon, finishing buying/trading/maintenance/shipyard)
 * behind a room wide ready check. Calling `markReady` does not run the
 * transition immediately. It tells the server "I'm done here," and the
 * actual engine call only fires once every other room member has done
 * the same, via the `phase:advance` broadcast. Each client runs the exact
 * same deterministic transition locally, so everyone lands on the same
 * next phase without the server needing to know any game rules.
 *
 * Starting the voyage itself (phase 0, the lobby) is not part of that
 * vote. It is a one time, host only action gated on the room having at
 * least two members, handled by `startGame` below and answered with a
 * dedicated `room:started` broadcast rather than `phase:advance`, since
 * nobody but the host called anything and there is no per client pending
 * action to resume. Every client just runs beginVoyage the moment they
 * hear it, which rolls the Horizon Voyage's Assessments (if the room is on
 * one) and then starts boon drafting.
 *
 * A solo voyage has nobody to wait for, so `markReady` runs the
 * transition immediately instead of filing a ready vote, and `room:started`
 * carries the same meaning it always did. The server also skips its ready
 * protocol for a solo room, so there is no vote to file even if we sent one.
 */
export function usePhaseSync(
  roomId: string,
  socket: Socket | null,
  game: GameState,
  act: Act,
  authed: boolean,
  // Whether the captain's save has arrived. Until it has, `game` is a blank
  // stand in that looks exactly like a captain waiting in the lobby.
  loaded: boolean,
  myUserId: string,
  // beginVoyage needs the captain's deterministic seed to roll
  // the voyage's Assessments, so the same ctx useGameSession built is handed
  // in here rather than rebuilt from a different source.
  ctx: GameContext,
  solo: boolean = false,
  // The exact snapshot currently on screen has reached the server.
  saved = false,
) {
  const waiting = hasVote(game);
  const [ready, setReady] = useState<ReadyState | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const pendingFn = useRef<((g: GameState, logs: LogLine[]) => void) | null>(
    null,
  );
  const savedRef = useRef(saved);
  const withdrawing = useRef<number | null>(null);
  const restartingEpoch = useRef<number | null>(null);
  // Guards the voyage opening against running twice for the same
  // epoch: room:started and the desync catch up below can both see the client
  // still in the lobby on the same tick.
  const begunEpoch = useRef<number | null>(null);

  // Keep the latest game snapshot available to the listeners below
  // without resubscribing them on every change.
  const gameRef = useRef(game);
  const loadedRef = useRef(loaded);
  useEffect(() => {
    gameRef.current = game;
    loadedRef.current = loaded;
    savedRef.current = saved;
  }, [game, loaded, saved]);

  useEffect(() => {
    if (!socket) return;

    // Opens the voyage once per epoch: rolls the Horizon
    // Voyage's Assessments (a no op on a classic voyage) and starts the
    // boon draft. A duplicate call would only reroll the same seeded picks.
    const beginOnce = (launch: Launch) => {
      const g = gameRef.current;
      if (!loadedRef.current || begunEpoch.current === g.voyageEpoch) return;
      begunEpoch.current = g.voyageEpoch;
      act((state, logs) => beginRoomVoyage(state, ctx, logs, roomId, launch));
    };

    // A live advance and a missed one use the same receipt and the same
    // action. Consume it only for the checkpoint the captain voted on.
    const advance = (receipt: Advance) => {
      const g = gameRef.current;
      if (receipt.round !== g.currentRound || receipt.phase !== String(g.phase))
        return;
      const fn = pendingFn.current ?? restoredTransition(g, ctx);
      if (!fn || !hasVote(g)) return;
      withdrawing.current = null;
      pendingFn.current = null;
      rememberFleetAdvance(roomId, receipt, g.voyageEpoch);
      if (g.phase === 1) {
        socket.emit("harbor:pulse:report", {
          roomId,
          voyageEpoch: g.voyageEpoch,
          round: g.currentRound,
          tally: tallyPurchasesByResource(g),
        });
      }
      const run = withFleetAdvance(
        fn,
        roomId,
        receipt.phase,
        receipt.round,
        myUserId,
        g.voyageEpoch,
      );
      act((state, logs) => {
        if (
          !hasVote(state) ||
          state.voyageEpoch !== g.voyageEpoch ||
          state.currentRound !== g.currentRound ||
          state.phase !== g.phase
        )
          return;
        delete state.pendingReady;
        if (receipt.harborPulse && state.phase === 5)
          applyHarborPulse(state, receipt.harborPulse);
        run(state, logs);
      });
    };

    const onReadyUpdate = (data: ReadyState & { roomId: string }) => {
      if (data.roomId !== roomId || !loadedRef.current) return;
      const g = gameRef.current;
      if (data.voyageEpoch !== g.voyageEpoch) {
        // A reconnect after missing room:restarted must also discard
        // private state from the previous voyage, including its standings.
        if (
          data.voyageEpoch > g.voyageEpoch &&
          restartingEpoch.current !== data.voyageEpoch
        )
          window.location.reload();
        return;
      }
      const serverRank = checkpointRank(data.round, data.phase);
      const clientRank = checkpointRank(g.currentRound, String(g.phase));
      if (serverRank !== null && clientRank !== null && serverRank < clientRank)
        return;
      setReady(data);

      const receipt = data.lastAdvance;
      if (
        receipt?.round === g.currentRound &&
        receipt.phase === String(g.phase)
      ) {
        advance(receipt);
        return;
      }
      if (
        serverRank !== null &&
        clientRank !== null &&
        serverRank > clientRank &&
        hasVote(g)
      ) {
        advance({
          round: g.currentRound,
          phase: String(g.phase),
          harborPulse: data.harborPulse,
        });
        return;
      }

      // A voyage that started while this captain was away (they
      // were reloading, or their phone had locked its screen) sent its one
      // room:started broadcast out without them. They would otherwise sit in
      // the lobby forever, and the whole harbor with them, since it waits for
      // every captain aboard. The checkpoint the server just handed us is the
      // truth: if it is already past the lobby and this client is not, run
      // the same opening every captain runs on room:started, once.
      // A Horizon room opens on "chart".
      if (
        data.round === 1 &&
        (data.phase === "5" || data.phase === "chart") &&
        g.currentRound === 1 &&
        String(g.phase) === "0"
      ) {
        beginOnce(data);
        return;
      }

      // An interrupted connection may have dropped a ready vote. A Set
      // insertion is idempotent, but never send it ahead of its save.
      if (
        withdrawing.current === null &&
        hasVote(g) &&
        savedRef.current &&
        data.round === g.currentRound &&
        data.phase === String(g.phase) &&
        !data.readyUserIds.includes(myUserId)
      )
        socket.emit("phase:ready", gate(roomId, g));
    };
    const onWithdrawn = (
      data: ReturnType<typeof gate> & { revision: number },
    ) => {
      const g = gameRef.current;
      if (
        data.roomId !== roomId ||
        data.voyageEpoch !== g.voyageEpoch ||
        data.round !== g.currentRound ||
        String(data.phase) !== String(g.phase) ||
        data.revision !== withdrawing.current ||
        !hasVote(g)
      )
        return;
      // The roster broadcast can arrive before React has rendered this edit.
      savedRef.current = false;
      withdrawing.current = null;
      pendingFn.current = null;
      act((state) => {
        delete state.pendingReady;
      });
    };
    const onDisconnect = () => {
      withdrawing.current = null;
    };
    const onAdvance = (
      data: Advance & { roomId: string; voyageEpoch: number },
    ) => {
      if (
        data.roomId !== roomId ||
        data.voyageEpoch !== gameRef.current.voyageEpoch
      )
        return;
      advance(data);
    };
    const onStarted = (
      data: Launch & { roomId: string; voyageEpoch: number },
    ) => {
      if (data.roomId !== roomId) return;
      const g = gameRef.current;
      if (g.voyageEpoch !== data.voyageEpoch) return;
      // Only the captains still sitting in the lobby need to act on this;
      // anyone who has already moved on (a late reconnect, say) ignores it.
      if (g.currentRound !== 1 || String(g.phase) !== "0") return;
      beginOnce(data);
    };
    const onError = (data: { roomId: string; error: string }) => {
      if (data.roomId === roomId) setStartError(data.error);
    };
    // The host's "restart the voyage" went through. Every captain still in
    // the room, not just whoever clicked it, drops back to a fresh run, and
    // any ready vote in flight no longer means anything.
    //
    // Refetch the captain's legacy before restarting so the starting gold
    // bonus reflects any Renown gained from the voyage that just concluded.
    const onRestarted = async (data: {
      roomId: string;
      voyageEpoch: number;
      difficulty?: string;
      // The room's voyage mode and solo flag ride along so the
      // fresh run is born in the same mode even if this client's save was
      // loaded before the server started reporting them.
      mode?: string;
      solo?: boolean;
    }) => {
      // An in-flight load can still install the previous voyage. Leave its
      // epoch unclaimed so the post-load ready check can detect that mismatch.
      if (!loadedRef.current) return;
      if (
        data.roomId !== roomId ||
        data.voyageEpoch <= gameRef.current.voyageEpoch ||
        data.voyageEpoch <= (restartingEpoch.current ?? -1)
      )
        return;
      restartingEpoch.current = data.voyageEpoch;
      withdrawing.current = null;
      pendingFn.current = null;
      setReady(null);
      setStartError(null);
      // A failed profile refresh must not save a pre-payout stake. The
      // ordinary room load also returns the captain's current account level.
      const level = await api
        .getLegacy()
        .then(({ legacy }) => legacy.renownLevel)
        .catch(async () => (await api.getGameState(roomId)).renownLevel)
        .catch(() => null);
      if (
        restartingEpoch.current !== data.voyageEpoch ||
        gameRef.current.voyageEpoch >= data.voyageEpoch
      )
        return;
      if (level === null) {
        // Let the regular load screen handle retrying an interrupted join.
        window.location.reload();
        return;
      }
      // Stamp the room's bumped voyage epoch (from the server) onto the fresh
      // voyage so its market, orders, and intel reroll into a brand new one.
      act((state, logs) =>
        restartGame(
          state,
          logs,
          renownStartingGoldBonus(level),
          level,
          data.voyageEpoch,
          // The room's tier is the source of truth; if the payload lacks it,
          // keep the captain's current tier rather than silently resetting it.
          normalizeDifficulty(data.difficulty ?? state.difficulty),
          // Same for the mode and the solo flag: a restart must not turn a
          // Horizon Voyage into a classic one (or back).
          {
            mode: normalizeVoyageMode(data.mode ?? state.mode),
            solo: data.solo ?? state.solo,
          },
        ),
      );
    };

    socket.on("phase:ready_update", onReadyUpdate);
    socket.on("phase:withdrawn", onWithdrawn);
    socket.on("disconnect", onDisconnect);
    socket.on("phase:advance", onAdvance);
    socket.on("room:started", onStarted);
    socket.on("room:restarted", onRestarted);
    socket.on("room:error", onError);

    // The initial and reconnected ready state is asked for in the effect below
    // alone, so mounting on a live connection never asks twice.
    return () => {
      socket.off("phase:ready_update", onReadyUpdate);
      socket.off("phase:withdrawn", onWithdrawn);
      socket.off("disconnect", onDisconnect);
      socket.off("phase:advance", onAdvance);
      socket.off("room:started", onStarted);
      socket.off("room:restarted", onRestarted);
      socket.off("room:error", onError);
    };
  }, [socket, roomId, act, myUserId, ctx]);

  // Asks for the room's current checkpoint and ready set once the connection
  // is authenticated and the save is in hand. The answer to room:join can
  // arrive before the save does, with nothing real to compare it to yet, so
  // this is the one the catch up above can rely on.
  useEffect(() => {
    if (!socket || !authed || !loaded) return;
    socket.emit("phase:state:request", { roomId });
  }, [socket, authed, loaded, roomId, game.voyageEpoch]);

  // The last ready vote can settle the entire Fleet. A timer is not proof
  // the saved figures arrived. Autosave flushes pending decisions immediately.
  useEffect(() => {
    if (socket && authed && waiting && saved && withdrawing.current === null)
      socket.emit("phase:ready", gate(roomId, game));
  }, [socket, authed, waiting, saved, roomId, game]);

  const markReady = useCallback(
    (
      fn: (g: GameState, logs: LogLine[]) => void,
      // What the captain settles on the way out: the lots and the orders they
      // had marked. It happens now, not when the room moves on, since the
      // harbor reads what was bought at that moment.
      first?: (g: GameState, logs: LogLine[]) => void,
      boonId?: string,
    ) => {
      // A solo captain is the whole room, so there is nobody to vote with and
      // nothing to wait for: run the transition now. The server's ready
      // protocol is already skipped for solo rooms; this is the client half
      // of the same rule.
      if (solo) {
        pendingFn.current = null;
        act((g, logs) => {
          first?.(g, logs);
          fn(g, logs);
        });
        return;
      }
      if (!socket || waiting || pendingFn.current) return;
      pendingFn.current = fn;
      act((g, logs) => {
        first?.(g, logs);
        g.pendingReady = {
          round: g.currentRound,
          phase: String(g.phase),
          boonId,
        };
      });
    },
    [socket, waiting, solo, act],
  );

  const cancelReady = useCallback(() => {
    if (!socket?.connected || !waiting) return;
    // Keep the vote intact until the server accepts the withdrawal. If
    // the other captain finished first we must still take the advance.
    withdrawing.current = game.saveRevision ?? 0;
    socket.emit("phase:unready", {
      ...gate(roomId, game),
      revision: withdrawing.current,
    });
  }, [socket, roomId, waiting, game]);

  const startGame = useCallback(() => {
    if (!socket) return;
    setStartError(null);
    socket.emit("room:start", { roomId, voyageEpoch: game.voyageEpoch });
  }, [socket, roomId, game.voyageEpoch]);

  // Host only: reopens the room (so new captains can join again) and
  // resets every member's voyage, not just the caller's. The server is
  // the source of truth for the "started" flag; this only asks it to flip
  // it back. See the "room:restart" handler in src/server/realtime.ts.
  const restartVoyage = useCallback(() => {
    if (!socket) return;
    socket.emit("room:restart", { roomId, voyageEpoch: game.voyageEpoch });
  }, [socket, roomId, game.voyageEpoch]);

  const readyCount = ready?.readyUserIds.length ?? 0;
  const requiredCount = ready?.requiredUserIds.length ?? 0;

  return {
    waiting,
    ready,
    readyCount,
    requiredCount,
    markReady,
    cancelReady,
    startGame,
    restartVoyage,
    startError,
  };
}
