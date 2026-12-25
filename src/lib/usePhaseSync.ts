"use client";

import type { Act } from "@/lib/useGameSession";
import type { LogLine } from "@/lib/game/logEntry";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import type { GameContext, GameState } from "@/lib/game/types";
import {
  beginVoyage,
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
  rememberFleetAdvance,
  withFleetAdvance,
  type FleetAdvanceFields,
} from "@/lib/game/fleet";

export type ReadyState = {
  round: number;
  phase: string;
  readyUserIds: string[];
  requiredUserIds: string[];
  harborPulse?: Record<string, number>;
};

// The shared checkpoint ranking (src/lib/game/checkpoint.ts), used on the
// client to detect when we've fallen behind the room's synchronized
// checkpoint so we can catch up.

// The longest a fleet captain's vote waits for their save to land.
const SAVE_BEFORE_VOTE_MS = 2000;

/**
 * Gates the six recurring "everyone advances together" phase transitions
 * (locking in a boon, finishing buying/trading/maintenance/shipyard)
 * behind a room wide ready check. Calling `markReady` no longer runs the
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
 * action to resume. Every client just runs beginVoyage() the moment they
 * hear it, which rolls the Horizon Voyage's Assessments (if the room is on
 * one) and then starts boon drafting.
 *
 * [HORIZON 01] A solo voyage has nobody to wait for, so `markReady` runs the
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
  // [HORIZON 01] beginVoyage needs the captain's deterministic seed to roll
  // the voyage's Assessments, so the same ctx useGameSession built is handed
  // in here rather than rebuilt from a different source.
  ctx: GameContext,
  startingGoldBonus: number = 0,
  solo: boolean = false,
  // [FLEET 04] Saves this captain's last action now. Given only for a fleet
  // voyage, whose settlement reads the stored saves of every captain.
  saveBeforeVote?: () => Promise<void>,
) {
  const [waiting, setWaiting] = useState(false);
  const [ready, setReady] = useState<ReadyState | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const pendingFn = useRef<((g: GameState, logs: LogLine[]) => void) | null>(
    null,
  );
  // The vote still waiting for its save, which the self heal below must not
  // send early.
  const heldVote = useRef<typeof pendingFn.current>(null);
  // [HORIZON 01] Guards the voyage opening against running twice for the same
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
  }, [game, loaded]);

  // Same pattern as gameRef: this only settles once the captain's
  // CaptainLegacy row has loaded (see useGameSession), a moment after
  // this hook first mounts, so onRestarted below needs the current value
  // without the whole effect resubscribing every time it changes.
  const goldBonusRef = useRef(startingGoldBonus);
  useEffect(() => {
    goldBonusRef.current = startingGoldBonus;
  }, [startingGoldBonus]);

  useEffect(() => {
    if (!socket) return;

    // [HORIZON 01] Opens the voyage once per epoch: rolls the Horizon
    // Voyage's Assessments (a no op on a classic voyage) and starts the
    // boon draft. A duplicate call would only reroll the same seeded picks.
    const beginOnce = () => {
      const g = gameRef.current;
      if (!loadedRef.current || begunEpoch.current === g.voyageEpoch) return;
      begunEpoch.current = g.voyageEpoch;
      act((state, logs) => beginVoyage(state, ctx, logs));
    };

    const onReadyUpdate = (data: ReadyState & { roomId: string }) => {
      if (data.roomId !== roomId) return;
      setReady(data);
      const g = gameRef.current;

      // ========== Desync catch up ==========
      // When the room's synchronized checkpoint has moved ahead of us
      // (we missed a phase:advance broadcast because of a transport
      // blip, common on tunnelled connections like ngrok), execute the
      // pending transition right now instead of staying stuck at
      // "Waiting…" forever.  The pending function was stored by
      // markReady, and since every client runs the same deterministic
      // transition, executing it locally catches us up by exactly one
      // phase, the one the room just left.  If the room somehow
      // advanced multiple phases (extremely rare), the next
      // phase:ready_update heartbeat will trigger another catch up step.
      const serverRank = checkpointRank(data.round, data.phase);
      const clientRank = checkpointRank(g.currentRound, String(g.phase));
      if (
        serverRank !== null &&
        clientRank !== null &&
        serverRank > clientRank &&
        pendingFn.current
      ) {
        if (String(g.phase) === "1") {
          socket.emit("harbor:pulse:report", {
            roomId,
            round: g.currentRound,
            tally: tallyPurchasesByResource(g),
          });
        }
        const fn = pendingFn.current;
        pendingFn.current = null;
        setWaiting(false);
        const pulse = String(g.phase) === "5" ? data.harborPulse : undefined;
        // [FLEET 04, 05] What the fleet decided for the advance this captain
        // missed (a Settlement verdict, or the round's Formation), from the
        // fleet state.
        const run = withFleetAdvance(
          fn,
          roomId,
          String(g.phase),
          g.currentRound,
          myUserId,
        );
        act((state, logs) => {
          if (pulse) applyHarborPulse(state, pulse);
          run(state, logs);
        });
        return;
      }

      // [HORIZON 01] A voyage that started while this captain was away (they
      // were reloading, or their phone had locked its screen) sent its one
      // room:started broadcast out without them. They would otherwise sit in
      // the lobby forever, and the whole harbor with them, since it waits for
      // every captain aboard. The checkpoint the server just handed us is the
      // truth: if it is already past the lobby and this client is not, run
      // the same opening every captain runs on room:started, once.
      // [HORIZON 02] A Horizon room opens on "chart".
      if (
        data.round === 1 &&
        (data.phase === "5" || data.phase === "chart") &&
        g.currentRound === 1 &&
        String(g.phase) === "0"
      ) {
        beginOnce();
        return;
      }

      // ========== Self heal a dropped ready vote ==========
      // A vote emitted the instant a flaky transport blips (common on
      // tunnelled or long polling connections) can reach the server
      // stamped against the pre reconnect socket, fail that handler's
      // `roomId === s.roomId` check, and be silently dropped, leaving
      // the room stuck one vote short of ready forever with no error and the
      // local button still showing "Waiting…".  So whenever the server
      // hands us the authoritative roster: if we still intend to be
      // ready for the checkpoint the room is actually on, but we aren't
      // in it, assert it again.  phase:ready is idempotent (a Set add),
      // so resending when we're already counted is harmless.
      if (
        pendingFn.current &&
        heldVote.current !== pendingFn.current &&
        myUserId &&
        data.round === g.currentRound &&
        data.phase === String(g.phase) &&
        !data.readyUserIds.includes(myUserId)
      ) {
        socket.emit("phase:ready", {
          roomId,
          round: g.currentRound,
          phase: g.phase,
        });
      }
    };
    const onAdvance = (
      data: {
        roomId: string;
        round: number;
        phase: string;
        // [MANIFEST 01: The Harbor Pulse] Only ever present when phase is "5",
        // meaning every captain just readied up out of boon drafting and is
        // about to run startPhase1 for this round. Computed server side from
        // last round's room wide purchase tally (see maybeAdvance in
        // src/server/realtime/phases.ts) and delivered on this same broadcast so it
        // lands before genResourceCard runs, never as a separate race prone
        // round trip.
        harborPulse?: Record<string, number>;
        // [FLEET 04, 05] Only in a fleet: the round's Formation on the
        // advance out of the Sea Chart, and the Settlement verdict on the
        // advance out of Settlement (see fleetAdvance in
        // src/server/realtime/fleet.ts). Absent in every other harbor.
      } & FleetAdvanceFields,
    ) => {
      if (data.roomId !== roomId) return;
      rememberFleetAdvance(roomId, data);
      const g = gameRef.current;
      const advanceRank = checkpointRank(data.round, data.phase);
      const clientRank = checkpointRank(g.currentRound, String(g.phase));
      if (advanceRank === null || clientRank === null) return;
      // Stale advance for a checkpoint we've already passed, ignore.
      if (advanceRank < clientRank) return;
      // [MANIFEST 01: The Harbor Pulse] We are leaving Phase 1 for good this
      // round (purchasedCards/resourceCards are about to be cleared by the
      // pending completePhase1 below), so this is the one moment this
      // captain's own draw can still be read and handed to the server for
      // next round's pulse. A captain who bought nothing still reports an
      // empty tally, exactly like everyone else who sits this round out.
      if (String(g.phase) === "1") {
        socket.emit("harbor:pulse:report", {
          roomId,
          round: g.currentRound,
          tally: tallyPurchasesByResource(g),
        });
      }
      // Exact match (normal case) or advance is ahead (we missed an
      // earlier advance, ngrok drop, etc.).  Either way, execute the
      // pending transition if one is waiting.
      const fn = pendingFn.current;
      pendingFn.current = null;
      setWaiting(false);
      if (fn) {
        // [FLEET 04, 05] What the fleet decided for this advance, if anything.
        const run = withFleetAdvance(
          fn,
          roomId,
          String(g.phase),
          g.currentRound,
          myUserId,
        );
        act((state, logs) => {
          if (data.harborPulse) applyHarborPulse(state, data.harborPulse);
          run(state, logs);
        });
      }
    };
    const onStarted = (data: { roomId: string }) => {
      if (data.roomId !== roomId) return;
      const g = gameRef.current;
      // Only the captains still sitting in the lobby need to act on this;
      // anyone who has already moved on (a late reconnect, say) ignores it.
      if (g.currentRound !== 1 || String(g.phase) !== "0") return;
      beginOnce();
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
    // Without this, goldBonusRef (set once on mount from useGameSession)
    // carries the pre voyage Renown level and the bonus never updates until
    // the captain leaves and rejoins the room.
    const onRestarted = async (data: {
      roomId: string;
      voyageEpoch?: number;
      difficulty?: string;
      // [HORIZON 01] The room's voyage mode and solo flag ride along so the
      // fresh run is born in the same mode even if this client's save was
      // loaded before the server started reporting them.
      mode?: string;
      solo?: boolean;
    }) => {
      if (data.roomId !== roomId) return;
      pendingFn.current = null;
      setWaiting(false);
      setStartError(null);
      let bonus = goldBonusRef.current;
      let level: number | null = null;
      try {
        const { legacy } = await api.getLegacy();
        bonus = renownStartingGoldBonus(legacy.renownLevel);
        level = legacy.renownLevel;
        goldBonusRef.current = bonus;
      } catch {
        // If the fetch fails (network blip, server restart), fall back to
        // the last known bonus rather than blocking the restart entirely.
      }
      // Stamp the room's bumped voyage epoch (from the server) onto the fresh
      // voyage so its market, orders, and intel reroll into a brand new one.
      // If the payload somehow lacks it, advance locally so content still
      // changes. Preserve the captain's current Renown level when the legacy
      // refetch failed, so restartGame never silently relocks a Renown skill.
      act((state, logs) =>
        restartGame(
          state,
          logs,
          bonus,
          level ?? state.renownLevel,
          data.voyageEpoch ?? state.voyageEpoch + 1,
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
    socket.on("phase:advance", onAdvance);
    socket.on("room:started", onStarted);
    socket.on("room:restarted", onRestarted);
    socket.on("room:error", onError);

    // The initial and reconnected ready state is asked for in the effect below
    // alone, so mounting on a live connection never asks twice.
    return () => {
      socket.off("phase:ready_update", onReadyUpdate);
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
  }, [socket, authed, loaded, roomId]);

  const markReady = useCallback(
    (
      fn: (g: GameState, logs: LogLine[]) => void,
      // What the captain settles on the way out: the lots and the orders they
      // had marked. It happens now, not when the room moves on, since the
      // harbor reads what was bought at that moment.
      first?: (g: GameState, logs: LogLine[]) => void,
    ) => {
      // A solo captain is the whole room, so there is nobody to vote with and
      // nothing to wait for: run the transition now. The server's ready
      // protocol is already skipped for solo rooms; this is the client half
      // of the same rule.
      if (solo) {
        pendingFn.current = null;
        setWaiting(false);
        act((g, logs) => {
          first?.(g, logs);
          fn(g, logs);
        });
        return;
      }
      if (!socket) return;
      if (first) act(first);
      pendingFn.current = fn;
      setWaiting(true);
      const vote = () =>
        socket.emit("phase:ready", {
          roomId,
          round: game.currentRound,
          phase: game.phase,
        });
      if (!saveBeforeVote) {
        vote();
        return;
      }
      // The vote may be the one that settles the round, and autosave runs a
      // moment behind the last click. A slow save only delays the vote, and a
      // vote taken back in the meantime is never sent.
      const limit = new Promise<void>((resolve) =>
        setTimeout(resolve, SAVE_BEFORE_VOTE_MS),
      );
      heldVote.current = fn;
      // What was settled a line above reaches the save once it has been drawn.
      const drawn = new Promise<void>((resolve) => setTimeout(resolve, 0));
      const saved = drawn.then(() => saveBeforeVote());
      void Promise.race([saved, limit]).then(() => {
        if (heldVote.current === fn) heldVote.current = null;
        if (pendingFn.current === fn) vote();
      });
    },
    [socket, roomId, game.currentRound, game.phase, solo, act, saveBeforeVote],
  );

  const cancelReady = useCallback(() => {
    if (solo) {
      pendingFn.current = null;
      setWaiting(false);
      return;
    }
    if (!socket) return;
    pendingFn.current = null;
    setWaiting(false);
    socket.emit("phase:unready", { roomId });
  }, [socket, roomId, solo]);

  const startGame = useCallback(() => {
    if (!socket) return;
    setStartError(null);
    socket.emit("room:start", { roomId });
  }, [socket, roomId]);

  // Host only: reopens the room (so new captains can join again) and
  // resets every member's voyage, not just the caller's. The server is
  // the source of truth for the "started" flag; this only asks it to flip
  // it back. See the "room:restart" handler in src/server/realtime.ts.
  const restartVoyage = useCallback(() => {
    if (!socket) return;
    socket.emit("room:restart", { roomId });
  }, [socket, roomId]);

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
