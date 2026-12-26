"use client";

import { useCallback, useMemo, useState } from "react";
import { currentAgeId } from "./game/ages";
import { useUtcDay } from "./useUtcDay";
import {
  completeOrder,
  planDeliveries,
  planPurchases,
  purchaseCard,
  type DeliveryPlan,
  type PurchasePlan,
} from "./game/engine";
import type { LogLine } from "./game/logEntry";
import type { GameState } from "./game/types";

type Marked = { key: string; ids: number[] };

function recall(storageKey: string): Marked {
  try {
    const { key, ids } = JSON.parse(sessionStorage.getItem(storageKey) ?? "");
    if (typeof key === "string" && Array.isArray(ids))
      return { key, ids: ids.filter((id) => Number.isInteger(id)) };
  } catch {}
  return { key: "", ids: [] };
}

export type Marks = {
  purchase: PurchasePlan | null;
  delivery: DeliveryPlan | null;
  after: GameState;
  toggle: (id: number) => void;
  settle: ((g: GameState, logs: LogLine[]) => void) | undefined;
};

export function settleMarks(
  plan: PurchasePlan | DeliveryPlan,
  g: GameState,
  logs: LogLine[],
) {
  // Boards reuse IDs. A delayed confirmation must match the quoted board.
  if (
    g.seedBase !== plan.after.seedBase ||
    g.voyageEpoch !== plan.after.voyageEpoch ||
    g.currentRound !== plan.after.currentRound ||
    g.phase !== plan.after.phase
  )
    return;
  for (const id of plan.ids) {
    if (g.phase === 1) purchaseCard(g, id, logs);
    else if (g.phase === 2 && "age" in plan)
      completeOrder(g, id, logs, plan.age);
  }
}

// Marks preview uncommitted changes in this tab and stay out of the save.
export function useMarks(
  roomId: string,
  game: GameState,
  waiting: boolean,
  userId: string,
): Marks {
  // A tab can change captains without changing rooms.
  const storageKey = `portmasters_marks:${roomId}:${userId}`;
  const [marked, setMarked] = useState(() => recall(storageKey));
  const buying = game.phase === 1 && !waiting;
  const trading = game.phase === 2 && !waiting;
  const key = `${storageKey}:${game.voyageEpoch}:${game.currentRound}:${game.phase}`;
  const ids = useMemo(
    () => (marked.key === key ? marked.ids : []),
    [marked, key],
  );

  const purchase = useMemo(
    () => (buying ? planPurchases(game, ids) : null),
    [buying, game, ids],
  );
  // Reprice at the UTC rollover, then keep that quote through dispatch.
  const age = currentAgeId(Date.parse(useUtcDay()));
  const delivery = useMemo(
    () => (trading ? planDeliveries(game, ids, age) : null),
    [trading, game, ids, age],
  );
  const plan = purchase ?? delivery;

  const toggle = useCallback(
    (id: number) => {
      const kept = plan?.ids ?? [];
      const next = {
        key,
        ids: kept.includes(id)
          ? kept.filter((other) => other !== id)
          : [...kept, id],
      };
      setMarked(next);
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Keep the selection in memory when storage is unavailable.
      }
    },
    [plan, key, storageKey],
  );

  const settle = useMemo(() => {
    if (!plan || plan.ids.length === 0) return undefined;
    return (g: GameState, logs: LogLine[]) => settleMarks(plan, g, logs);
  }, [plan]);

  return { purchase, delivery, after: plan?.after ?? game, toggle, settle };
}
