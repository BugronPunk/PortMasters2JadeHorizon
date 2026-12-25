"use client";

import type { LogLine } from "@/lib/game/logEntry";
import { keepLedger, recallLedger } from "@/lib/keptLedger";
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { api } from "@/lib/api";
import type { Socket } from "socket.io-client";
import { phaseLabel, showWelcome, snapToCheckpoint } from "@/lib/game/engine";
import {
  createInitialGameState,
  normalizeHorizonFields,
  normalizeInventory,
  normalizeWorkerRoster,
  type GameContext,
  type GameState,
} from "@/lib/game/types";
import { normalizeSeal } from "@/lib/game/seals";
import { clampAgeLenderRenown, clampAgeTraderTrades } from "@/lib/game/ages";
import { renownStartingGoldBonus } from "@/lib/game/legacy";
import { normalizeOrigin, type OriginId } from "@/lib/game/constants";
import {
  normalizeDifficulty,
  type Difficulty,
  type VoyageMode,
} from "@/lib/game/difficulty";

// The most log lines a session keeps around at once (see the APPLY case
// below, the only place this is enforced). Named so the two places that
// once used a bare 500 stay in sync by construction rather than by habit.
const LEDGER_LINE_CAP = 500;

// Applies one change to the captain's save, writing its ledger lines.
export type Act = (fn: (g: GameState, logs: LogLine[]) => void) => void;

// Exported (along with Action and reducer below) so the reducer, a pure
// function with no React dependency, can be unit tested directly without
// mounting a component or a browser. See scripts/tests/unit.session.ts.
export type SessionState = {
  game: GameState;
  logs: LogLine[];
  // The lines a single APPLY just added, before the LEDGER_LINE_CAP trim
  // (below) drops entries off the front. GameRoom's toast effect used to
  // infer "what's new" by diffing state.logs.length against a remembered
  // count, which silently stopped working the moment a voyage's ledger hit
  // that cap: once logs.length pins at the cap forever, length never grows
  // again, so the diff read as "nothing new" for every action from then on,
  // even though each one was still landing in the ledger. Handing the
  // actual new lines out of the reducer sidesteps length entirely.
  newLines: LogLine[];
  loaded: boolean;
  saving: boolean;
  lastSavedAt: number | null;
};

type Action =
  | { type: "INIT"; game: GameState; logs: LogLine[] }
  | { type: "APPLY"; fn: (g: GameState, logs: LogLine[]) => void }
  | {
      type: "START_FRESH";
      checkpoint?: { round: number; phase: string } | null;
      ctx?: GameContext;
      startingGoldBonus?: number;
      renownLevel?: number;
      voyageEpoch?: number;
      difficulty?: Difficulty;
      // [HORIZON 01] A fresh state has to be born in the room's voyage mode,
      // not the classic default, or a Horizon Voyage would start as a classic
      // one and never skip barter, roll Assessments, or show a curio.
      mode?: VoyageMode;
      solo?: boolean;
      // [HORIZON 07] The room's origin, for a solo voyage. A multiplayer
      // captain's own save carries their choice instead.
      origin?: OriginId;
      // [HORIZON 08] The room's Jade Seal.
      seal?: number;
      // [HORIZON 10] The UTC day key when this is a Daily Voyage.
      dailyKey?: string | null;
    }
  | { type: "SET_SAVING"; saving: boolean; at: number };

export function reducer(state: SessionState, action: Action): SessionState {
  switch (action.type) {
    case "INIT":
      return {
        ...state,
        game: action.game,
        logs: action.logs,
        newLines: [],
        loaded: true,
      };
    case "START_FRESH": {
      const g = createInitialGameState(
        action.startingGoldBonus ?? 0,
        action.renownLevel ?? 1,
        action.voyageEpoch ?? 0,
        action.difficulty,
        {
          mode: action.mode,
          solo: action.solo,
          origin: action.origin,
          seal: action.seal,
          // [HORIZON 09, 10] A fresh state carries the same seed identity the
          // context does, so the engine draws that have no context in hand
          // still reproduce this voyage exactly. The daily key rides along so
          // the day's granted origin is honoured even when it is normally
          // still locked.
          seedBase: action.ctx?.seedBase,
          dailyKey: action.dailyKey,
        },
      );
      const logs: LogLine[] = [];
      showWelcome(g, logs);
      // A genuinely new captain (no save of their own yet) joins wherever
      // the room's checkpoint already is, instead of always at round 1.
      const cp = action.checkpoint;
      if (cp && action.ctx && (cp.round > 1 || cp.phase !== "0")) {
        snapToCheckpoint(g, action.ctx, cp.round, cp.phase, logs);
      }
      return { ...state, game: g, logs, newLines: [], loaded: true };
    }
    case "APPLY": {
      const game = structuredClone(state.game) as GameState;
      const logs = [...state.logs];
      const before = logs.length;
      action.fn(game, logs);
      const newLines = logs.slice(before);
      if (logs.length > LEDGER_LINE_CAP)
        logs.splice(0, logs.length - LEDGER_LINE_CAP);
      return { ...state, game, logs, newLines };
    }
    case "SET_SAVING":
      return { ...state, saving: action.saving, lastSavedAt: action.at };
    default:
      return state;
  }
}

// The status line every captain broadcasts to the room (see the game:status
// handler in src/server/realtime.ts), sent both on change and on a heartbeat.
function statusOf(roomId: string, game: GameState) {
  return {
    roomId,
    round: game.currentRound,
    phase: game.phase,
    phaseLabel: phaseLabel(game),
    gold: game.money,
    reputation: game.score,
    shipLevel: game.shipLevel,
    gameOver: game.gameOver,
    // [HORIZON 03] How the voyage ended, so the server can tell a completed
    // run from a bankruptcy, a default, or an impounded ship. Without this a
    // captain who defaulted on a loan would still be crowned Sea Master.
    outcome: game.outcome,
    // [MANIFEST 09: House Rally] The saved origin, so captains in the
    // same harbor can see a shared origin majority while they sail. An
    // unknown value stays invalid rather than becoming the Free Trader.
    origin: game.mode === "horizon" ? (game.origin ?? null) : null,
  };
}

export function useGameSession(
  roomId: string,
  socket: Socket | null,
  userId: string,
  // The room's voyage mode and solo flag, when the caller already has them
  // (GameRoom does). The game state endpoint reports both too; these only
  // stand in on the paths where that request never lands (timeout, network
  // error), so a reloaded Horizon Voyage does not silently fall back to a
  // classic state while the server is unreachable.
  voyage: {
    mode?: VoyageMode;
    solo?: boolean;
    origin?: string | null;
    seal?: number;
    seedBase?: string;
    chartSeedBase?: string;
    // [HORIZON 10] Present only for a Daily Voyage.
    dailyKey?: string | null;
  } = {},
) {
  const voyageMode = voyage.mode;
  const voyageSolo = voyage.solo;
  // [HORIZON 07] A solo room's origin, normalized once so every fresh state
  // this hook builds is born with the captain's choice already aboard.
  const voyageOrigin: OriginId | undefined = voyage.origin
    ? normalizeOrigin(voyage.origin)
    : undefined;
  // [HORIZON 08] The room's Jade Seal, normalized once for the same reason.
  const voyageSeal = normalizeSeal(voyage.seal ?? 0);
  // [HORIZON 10] A Daily Voyage's day key, normalized to null everywhere else.
  const voyageDailyKey = voyage.dailyKey ?? null;
  // [HORIZON 09, 10] The captain's deterministic seed identity. Folding
  // userId in is what gives every captain their own market, orders, and
  // Broker intel instead of the room wide identical economy this used to
  // derive from roomId alone. A Daily Voyage passes a day key base instead,
  // and a shared chart passes a chart only override, so those two settings
  // reproduce the voyage they promise without changing anything else.
  const seedBase = voyage.seedBase ?? `${roomId}:${userId}`;
  const chartSeedBase = voyage.chartSeedBase;
  const ctx: GameContext = useMemo(
    () => ({ seedBase, chartSeedBase }),
    [seedBase, chartSeedBase],
  );
  const [state, dispatch] = useReducer(reducer, {
    game: createInitialGameState(),
    logs: [],
    newLines: [],
    loaded: false,
    saving: false,
    lastSavedAt: null,
  });
  // The captain's Renown level translates to a small starting Gold bonus
  // (see src/lib/game/legacy.ts) applied both to a brand new voyage below
  // and, later, to a host triggered restart (see usePhaseSync, which
  // takes this as a parameter so its own reset stays consistent with
  // whatever a fresh join would grant).
  const [startingGoldBonus, setStartingGoldBonus] = useState(0);
  // The load attempt that failed, if any: timeout or network error. The room
  // shows a retry rather than opening a blank voyage, so a failed load can
  // never replace an existing save with round 1. Keyed by room and attempt so
  // a retry or a room change clears it without a synchronous state write in
  // the loading effect.
  const [loadFailure, setLoadFailure] = useState<{
    roomId: string;
    attempt: number;
  } | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const loadError =
    loadFailure?.roomId === roomId && loadFailure.attempt === loadAttempt;

  // Load saved state on mount / room change.
  useEffect(() => {
    let alive = true;

    // Safety net: if the API call hangs (network hiccup, server spinning up),
    // show a retry after 12 s instead of "Weighing anchor…" forever. This is
    // deliberately not a fresh game: the save may still be there, and the
    // captain decides when to try again. A late response is still accepted.
    const LOAD_TIMEOUT_MS = 12_000;
    const timeoutId = setTimeout(() => {
      if (!alive) return;
      setLoadFailure({ roomId, attempt: loadAttempt });
    }, LOAD_TIMEOUT_MS);

    (async () => {
      try {
        // The voyage state is what matters. The profile lookup only adjusts
        // the starting bonus and Renown, so it gets a short grace window
        // after the state is in hand rather than holding the whole load.
        const statePromise = api.getGameState(roomId);
        const legacyPromise = api.getLegacy().catch(() => null);
        const {
          state: raw,
          checkpoint,
          difficulty: roomDifficulty,
          mode: roomMode,
          solo: roomSolo,
          origin: roomOrigin,
          seal: roomSeal,
          dailyKey: roomDailyKey,
        } = await statePromise;
        if (!alive) return;
        clearTimeout(timeoutId);
        let legacyTimer: ReturnType<typeof setTimeout> | undefined;
        const legacyResult = await Promise.race([
          legacyPromise,
          new Promise<null>((resolve) => {
            legacyTimer = setTimeout(() => resolve(null), 2_500);
          }),
        ]);
        if (legacyTimer) clearTimeout(legacyTimer);
        if (!alive) return;
        setLoadFailure(null);
        const goldBonus = legacyResult
          ? renownStartingGoldBonus(legacyResult.legacy.renownLevel)
          : 0;
        const renownLevel = legacyResult ? legacyResult.legacy.renownLevel : 1;
        setStartingGoldBonus(goldBonus);
        if (raw) {
          const game = JSON.parse(raw) as GameState;
          // Ensure required arrays exist (compatibility).
          game.purchasedCards = game.purchasedCards ?? [];
          game.completedOrders = game.completedOrders ?? [];
          game.resourceCards = game.resourceCards ?? [];
          game.customerCards = game.customerCards ?? [];
          game.equippedModules = game.equippedModules ?? [];
          // Rebuild the artisan roster defensively: fills in any type this
          // save predates, and reads a pre charter save that still carried
          // three separate weavers / masterWeavers / sachetMakers arrays.
          game.workers = normalizeWorkerRoster(
            (game as unknown as { workers?: unknown }).workers,
            game as unknown as {
              weavers?: GameState["workers"]["weaver"];
              masterWeavers?: GameState["workers"]["master"];
              sachetMakers?: GameState["workers"]["sachet_maker"];
            },
          );
          game.revealedIntel = game.revealedIntel ?? [];
          game.phase2DemandTags = game.phase2DemandTags ?? [];
          game.modifierFlags = game.modifierFlags ?? {};
          game.activeBoonId = game.activeBoonId ?? null;
          // Guarantees a key for every catalogued good and scrubs any value a
          // pre catalogue save poisoned with NaN (stored as null by JSON), so
          // a damaged hold heals on load instead of staying broken forever.
          game.inventory = normalizeInventory(game.inventory);
          game.boonChoices = game.boonChoices ?? [];
          game.boonSwapUsed = game.boonSwapUsed ?? false;
          game.moduleSwapUsed = game.moduleSwapUsed ?? false;
          game.pirateAttackResolved = game.pirateAttackResolved ?? false;
          game.escortHired = game.escortHired ?? false;
          game.brokerTippedPirates = game.brokerTippedPirates ?? false;
          game.debts = game.debts ?? [];
          game.loansGiven = game.loansGiven ?? [];
          game.defaultedDebt = game.defaultedDebt ?? false;
          // A save written before the ledger split out non freight Horizon
          // costs has no tally; without this it would read as undefined and
          // poison the next round's settlement arithmetic.
          game.otherCosts = Number.isFinite(game.otherCosts)
            ? game.otherCosts
            : 0;
          // Refresh Renown from the freshly loaded legacy so a captain who
          // leveled up since this voyage was saved gets the current unlock
          // state; fall back to the saved value (then 1) if legacy is missing.
          game.renownLevel = legacyResult
            ? renownLevel
            : (game.renownLevel ?? 1);
          game.brokersFavorUsed = game.brokersFavorUsed ?? false;
          // A save written before helping other captains had a per voyage
          // ceiling has no tally at all, and the ceiling is arithmetic:
          // cap minus undefined is NaN, which would then be added straight
          // into score the first time that captain lent anyone Gold. A NaN
          // score is not merely wrong, it reads as impossible to the Ledger
          // Integrity Pass and would cost an innocent captain their Renown.
          game.helperReputationEarned = game.helperReputationEarned ?? 0;
          // [MANIFEST 10: Ages of the Ledger] Saves from before Ages have
          // neither tally; clamp both so a damaged or forged value cannot
          // exceed the per voyage caps.
          game.ageLenderRenown = clampAgeLenderRenown(game.ageLenderRenown);
          game.ageTraderTrades = clampAgeTraderTrades(game.ageTraderTrades);
          // Old saves predate per voyage seeding; default their epoch to 0.
          // Their already generated cards restore from the blob untouched, so
          // only a future round would reseed, which is fine.
          game.voyageEpoch = game.voyageEpoch ?? 0;
          // Refresh difficulty from the room (the authoritative source), the
          // same reason renownLevel is refreshed above; default an old save
          // that predates difficulty to whatever tier the room is on.
          game.difficulty = normalizeDifficulty(
            roomDifficulty ?? game.difficulty,
          );
          // [HORIZON 01] The room is the source of truth for the mode and the
          // solo flag, exactly as it is for difficulty. A save written before
          // Horizon Voyages existed carries neither and heals into a classic
          // state unless the room says otherwise; a damaged Horizon save keeps
          // every curio and Assessment still recognisable and drops the rest.
          normalizeHorizonFields(game, {
            mode: roomMode ?? voyageMode,
            solo: roomSolo ?? voyageSolo,
            seal: roomSeal ?? voyageSeal,
            seedBase: ctx.seedBase,
            dailyKey: roomDailyKey ?? voyageDailyKey,
          });
          const logs = recallLedger({
            roomId,
            userId,
            epoch: game.voyageEpoch,
          });
          dispatch({ type: "INIT", game, logs });
        } else {
          dispatch({
            type: "START_FRESH",
            checkpoint: checkpoint
              ? {
                  round: checkpoint.currentRound,
                  phase: checkpoint.currentPhase,
                }
              : null,
            ctx,
            startingGoldBonus: goldBonus,
            renownLevel,
            voyageEpoch: checkpoint?.voyageEpoch ?? 0,
            difficulty: roomDifficulty,
            mode: roomMode ?? voyageMode,
            solo: roomSolo ?? voyageSolo,
            origin: roomOrigin ? normalizeOrigin(roomOrigin) : voyageOrigin,
            seal: roomSeal ?? voyageSeal,
            dailyKey: roomDailyKey ?? voyageDailyKey,
          });
        }
      } catch {
        if (alive) {
          clearTimeout(timeoutId);
          // Do not open a fresh voyage over a failed load. The save may
          // still be there; the captain can retry.
          setLoadFailure({ roomId, attempt: loadAttempt });
        }
      }
    })();
    return () => {
      alive = false;
      clearTimeout(timeoutId);
    };
  }, [
    roomId,
    userId,
    ctx,
    voyageMode,
    voyageSolo,
    voyageOrigin,
    voyageSeal,
    voyageDailyKey,
    loadAttempt,
  ]);

  // Every line is kept as it is written, so a reload finds all of them.
  const epoch = state.game.voyageEpoch;
  useEffect(() => {
    if (state.loaded) keepLedger({ roomId, userId, epoch }, state.logs);
  }, [state.loaded, state.logs, roomId, userId, epoch]);

  // Broadcast live status to the room on every game change.
  const broadcastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!state.loaded || !socket) return;
    if (broadcastTimer.current) clearTimeout(broadcastTimer.current);
    broadcastTimer.current = setTimeout(() => {
      socket.emit("game:status", statusOf(roomId, state.game));
    }, 120);
    return () => {
      if (broadcastTimer.current) clearTimeout(broadcastTimer.current);
    };
  }, [state.game, state.loaded, socket, roomId]);

  // Heartbeat: rebroadcast status every 8s so the server side cache stays
  // fresh and late joiners (or reconnects after a realtime restart) hydrate.
  useEffect(() => {
    if (!state.loaded || !socket) return;
    const t = setInterval(() => {
      socket.emit("game:status", statusOf(roomId, state.game));
    }, 8000);
    return () => clearInterval(t);
  }, [state.loaded, socket, roomId, state.game]);

  // Autosave to the server (flushed immediately when a voyage ends so the
  // conclusion check reads final route, build, and legsCleared).
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestGameRef = useRef(state.game);
  const lastSavedAtRef = useRef(0);
  const dirtyRef = useRef(false);

  useEffect(() => {
    if (!state.loaded) return;
    latestGameRef.current = state.game;
    dirtyRef.current = true;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    dispatch({
      type: "SET_SAVING",
      saving: true,
      at: lastSavedAtRef.current,
    });
    const delay = state.game.gameOver ? 0 : 700;
    saveTimer.current = setTimeout(async () => {
      const saving = latestGameRef.current;
      try {
        await api.saveGameState(roomId, saving);
        // Anything done while this save was on its way still needs its own.
        if (latestGameRef.current === saving) dirtyRef.current = false;
        const now = Date.now();
        lastSavedAtRef.current = now;
        dispatch({ type: "SET_SAVING", saving: false, at: now });
      } catch {
        dispatch({
          type: "SET_SAVING",
          saving: false,
          at: lastSavedAtRef.current,
        });
      }
    }, delay);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [state.game, state.loaded, roomId]);

  const flush = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (!dirtyRef.current) return;
    const saving = latestGameRef.current;
    try {
      await api.saveGameState(roomId, saving);
      if (latestGameRef.current === saving) dirtyRef.current = false;
      const now = Date.now();
      lastSavedAtRef.current = now;
      dispatch({ type: "SET_SAVING", saving: false, at: now });
    } catch {
      // Leave dirtyRef set so the unmount safety net below still tries once more.
    }
  }, [roomId]);

  // Safety net: if the component unmounts (or the room changes) while a save
  // is still pending, flush it instead of silently losing the player's most
  // recent action. Covers any future unmount path that doesn't call flush().
  useEffect(() => {
    return () => {
      if (dirtyRef.current) {
        api.saveGameState(roomId, latestGameRef.current).catch(() => {});
        dirtyRef.current = false;
      }
    };
  }, [roomId]);

  const act = useCallback(
    (fn: (g: GameState, logs: LogLine[]) => void) =>
      dispatch({ type: "APPLY", fn }),
    [],
  );

  // Fetch the voyage record again after a failed load.
  const retry = useCallback(() => setLoadAttempt((n) => n + 1), []);

  return {
    state,
    act,
    ctx,
    flush,
    startingGoldBonus,
    loadError,
    retry,
  };
}
