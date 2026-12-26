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
import { beginRoomVoyage } from "@/lib/usePhaseSync";
import type { Socket } from "socket.io-client";
import {
  ensureChart,
  phaseLabel,
  showWelcome,
  snapToCheckpoint,
} from "@/lib/game/engine";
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

const LEDGER_LINE_CAP = 500;

export type Act = (fn: (g: GameState, logs: LogLine[]) => void) => void;

export type SessionState = {
  game: GameState;
  logs: LogLine[];
  // Keep the appended slice before truncating the ledger at its cap.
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
      checkpoint?: {
        round: number;
        phase: string;
        fleet?: { roomId: string; startPenalty: number };
      } | null;
      ctx?: GameContext;
      startingGoldBonus?: number;
      renownLevel?: number;
      voyageEpoch?: number;
      difficulty?: Difficulty;
      mode?: VoyageMode;
      solo?: boolean;
      // The room's origin, for a solo voyage. A multiplayer
      // captain's own save carries their choice instead.
      origin?: OriginId;
      seal?: number;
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
          seedBase: action.ctx?.seedBase,
          dailyKey: action.dailyKey,
        },
      );
      const logs: LogLine[] = [];
      showWelcome(g, logs);
      const cp = action.checkpoint;
      if (cp?.fleet && action.ctx && cp.round === 1 && cp.phase === "chart") {
        // A captain without a first save may have missed both launch events.
        beginRoomVoyage(g, action.ctx, logs, cp.fleet.roomId, {
          fleetChartered: true,
          fleetStartPenalty: cp.fleet.startPenalty,
        });
      } else if (cp && action.ctx && (cp.round > 1 || cp.phase !== "0")) {
        snapToCheckpoint(g, action.ctx, cp.round, cp.phase, logs);
      }
      g.saveRevision = 1;
      return { ...state, game: g, logs, newLines: [], loaded: true };
    }
    case "APPLY": {
      const game = structuredClone(state.game) as GameState;
      const logs = [...state.logs];
      const before = logs.length;
      action.fn(game, logs);
      game.saveRevision =
        game.voyageEpoch === state.game.voyageEpoch
          ? (state.game.saveRevision ?? 0) + 1
          : 1;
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

function statusOf(roomId: string, game: GameState) {
  return {
    roomId,
    voyageEpoch: game.voyageEpoch,
    saveRevision: game.saveRevision,
    tradeReceipts: game.tradeReceipts ?? [],
    round: game.currentRound,
    phase: game.phase,
    phaseLabel: phaseLabel(game),
    gold: game.money,
    reputation: game.score,
    pendingDocksClaim: game._pendingDocksClaim?.total,
    docksRewardClaimed: Boolean(game.docksRewardClaimed),
    tidewatchSurge: Boolean(game.tidewatchSurge),
    shipLevel: game.shipLevel,
    gameOver: game.gameOver,
    outcome: game.outcome,
    origin: game.mode === "horizon" ? (game.origin ?? null) : null,
  };
}

export function useGameSession(
  roomId: string,
  socket: Socket | null,
  userId: string,
  voyage: {
    mode?: VoyageMode;
    solo?: boolean;
    origin?: string | null;
    seal?: number;
    seedBase?: string;
    chartSeedBase?: string;
    dailyKey?: string | null;
  } = {},
) {
  const voyageMode = voyage.mode;
  const voyageSolo = voyage.solo;
  const voyageOrigin: OriginId | undefined = voyage.origin
    ? normalizeOrigin(voyage.origin)
    : undefined;
  const voyageSeal = normalizeSeal(voyage.seal ?? 0);
  const voyageDailyKey = voyage.dailyKey ?? null;
  // The captain's deterministic seed identity. Folding userId in gives every
  // captain their own market, orders and Broker intel. A Daily Voyage passes
  // a day key base instead, and a shared chart passes a chart only override.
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
  const [loadFailure, setLoadFailure] = useState<{
    roomId: string;
    attempt: number;
  } | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const loadError =
    loadFailure?.roomId === roomId && loadFailure.attempt === loadAttempt;

  useEffect(() => {
    let alive = true;

    // A timeout offers Retry without discarding a late valid response.
    const LOAD_TIMEOUT_MS = 12_000;
    const timeoutId = setTimeout(() => {
      if (!alive) return;
      setLoadFailure({ roomId, attempt: loadAttempt });
    }, LOAD_TIMEOUT_MS);

    (async () => {
      try {
        // Starting Gold and unlocked Origins belong to this same load.
        // A slow profile request must never start a level-one voyage.
        const {
          state: raw,
          checkpoint,
          renownLevel,
          difficulty: roomDifficulty,
          mode: roomMode,
          solo: roomSolo,
          origin: roomOrigin,
          seal: roomSeal,
          fleetActive,
          dailyKey: roomDailyKey,
        } = await api.getGameState(roomId);
        if (!alive) return;
        clearTimeout(timeoutId);
        setLoadFailure(null);
        if (raw) {
          const game = JSON.parse(raw) as GameState;
          game.purchasedCards = game.purchasedCards ?? [];
          game.completedOrders = game.completedOrders ?? [];
          game.resourceCards = game.resourceCards ?? [];
          game.customerCards = game.customerCards ?? [];
          game.equippedModules = game.equippedModules ?? [];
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
          game.otherCosts = Number.isFinite(game.otherCosts)
            ? game.otherCosts
            : 0;
          game.renownLevel = renownLevel;
          game.saveRevision = (game.saveRevision ?? 0) + 1;
          game.brokersFavorUsed = game.brokersFavorUsed ?? false;
          game.helperReputationEarned = game.helperReputationEarned ?? 0;
          game.ageLenderRenown = clampAgeLenderRenown(game.ageLenderRenown);
          game.ageTraderTrades = clampAgeTraderTrades(game.ageTraderTrades);
          game.voyageEpoch = game.voyageEpoch ?? 0;
          game.difficulty = normalizeDifficulty(
            roomDifficulty ?? game.difficulty,
          );
          normalizeHorizonFields(game, {
            fleetActive,
            mode: roomMode ?? voyageMode,
            solo: roomSolo ?? voyageSolo,
            seal: roomSeal ?? voyageSeal,
            seedBase: ctx.seedBase,
            dailyKey: roomDailyKey ?? voyageDailyKey,
          });
          // Restore a missing chart without reopening the phase or resetting
          // the captain's committed Tiding or Temple services.
          if (game.phase === "chart" || game.originDraftResume === "chart")
            ensureChart(game, ctx);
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
                  fleet: fleetActive
                    ? {
                        roomId,
                        startPenalty: checkpoint.fleetStartPenalty ?? 0,
                      }
                    : undefined,
                }
              : null,
            ctx,
            startingGoldBonus: renownStartingGoldBonus(renownLevel),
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

  const epoch = state.game.voyageEpoch;
  useEffect(() => {
    if (state.loaded) keepLedger({ roomId, userId, epoch }, state.logs);
  }, [state.loaded, state.logs, roomId, userId, epoch]);

  // Settlement and conclusion both read the save. A response for an older
  // snapshot cannot release a newer vote or announce the end of a voyage.
  const [savedSnapshot, setSavedSnapshot] = useState<GameState | null>(null);
  const saved = savedSnapshot === state.game;
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestGameRef = useRef(state.game);
  const lastSavedAtRef = useRef(0);
  const dirtyRef = useRef(false);

  const saveCurrent = useCallback(async () => {
    const saving = latestGameRef.current;
    try {
      await api.saveGameState(roomId, saving);
    } catch (error) {
      if (latestGameRef.current !== saving) return false;
      const { status, en } = error as { status?: number; en?: string };
      // A newer tab or a missed restart makes this entire snapshot obsolete.
      if (
        status === 409 &&
        (en?.startsWith("A newer save") ||
          en?.startsWith("This voyage was restarted"))
      ) {
        dirtyRef.current = false;
        window.location.reload();
        return false;
      }
      throw error;
    }
    if (latestGameRef.current !== saving) return false;
    dirtyRef.current = false;
    const now = Date.now();
    lastSavedAtRef.current = now;
    setSavedSnapshot(saving);
    dispatch({ type: "SET_SAVING", saving: false, at: now });
    return true;
  }, [roomId]);

  useEffect(() => {
    if (!state.loaded) return;
    let active = true;
    const hadVote = !!latestGameRef.current.pendingReady;
    latestGameRef.current = state.game;
    dirtyRef.current = true;
    dispatch({ type: "SET_SAVING", saving: true, at: lastSavedAtRef.current });
    const attempt = async () => {
      if (!active || !dirtyRef.current) return;
      try {
        await saveCurrent();
      } catch (error) {
        if (!active || !dirtyRef.current) return;
        const failure = error as { status?: number; en?: string };
        // A transfer can commit without its private receipt reaching this
        // tab. Request the cumulative receipt so FleetLayer can reconcile
        // the purse without losing a pending vote. Retry if the reply is lost.
        if (
          failure.status === 409 &&
          failure.en?.startsWith("Fleet transfers changed")
        ) {
          if (socket?.connected) socket.emit("fleet:state", { roomId });
          saveTimer.current = setTimeout(attempt, 2000);
          return;
        }
        if (failure.status && failure.status < 500) {
          dispatch({
            type: "SET_SAVING",
            saving: false,
            at: lastSavedAtRef.current,
          });
          return;
        }
        // Retry a transient outage even when the captain has no further
        // action to take (waiting on the crew, or at the end of a voyage).
        saveTimer.current = setTimeout(attempt, 2000);
      }
    };
    const delay =
      state.game.gameOver ||
      hadVote ||
      state.game.pendingReady ||
      state.game._pendingDebtSettlements?.length
        ? 0
        : 700;
    saveTimer.current = setTimeout(attempt, delay);
    return () => {
      active = false;
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [state.game, state.loaded, saveCurrent, socket, roomId]);

  // Heartbeats also wait for the final save. Otherwise a slow connection
  // can settle the voyage using the previous build, route and Renown.
  const joinedSocket = useRef<string | null>(null);
  const reportedStep = useRef<string | null>(null);
  const canReport = state.loaded && (!state.game.gameOver || saved);
  useEffect(() => {
    if (!canReport || !socket) return;
    const step = [
      roomId,
      epoch,
      state.game.currentRound,
      state.game.phase,
    ].join("/");
    const report = () => {
      reportedStep.current = step;
      socket.emit("game:status", statusOf(roomId, state.game));
    };
    // Phase-specific actions can follow immediately. Only debounce changes
    // within the same step, such as buying several lots together.
    const first = setTimeout(report, reportedStep.current === step ? 120 : 0);
    // A status sent before room:join finishes is ignored. The first room
    // checkpoint confirms membership. Reply once per connection so an
    // ordinary status broadcast cannot trigger a loop of acknowledgements.
    const joined = (data: { roomId: string }) => {
      if (data.roomId !== roomId || !socket.id) return;
      const key = roomId + "/" + socket.id;
      if (joinedSocket.current === key) return;
      joinedSocket.current = key;
      clearTimeout(first);
      report();
    };
    socket.on("phase:ready_update", joined);
    const heartbeat = setInterval(report, 8000);
    return () => {
      socket.off("phase:ready_update", joined);
      clearTimeout(first);
      clearInterval(heartbeat);
    };
  }, [state.game, canReport, socket, roomId, epoch]);

  const flush = useCallback(async () => {
    if (!dirtyRef.current) return;
    try {
      await saveCurrent();
    } catch {
      // Leave dirtyRef set and let the existing autosave retry.
    }
  }, [saveCurrent]);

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

  const retry = useCallback(() => setLoadAttempt((n) => n + 1), []);

  return {
    state,
    act,
    ctx,
    saveCurrent,
    flush,
    saved,
    loadError,
    retry,
  };
}
