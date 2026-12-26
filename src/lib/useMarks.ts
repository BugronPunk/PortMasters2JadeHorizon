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
  } catch {
    // Nothing kept, or storage refused: no marks.
  }
  return { key: "", ids: [] };
}

export type Marks = {
  // The lots or the orders that will be settled on the way to the next step.
  // Null on every other screen.
  purchase: PurchasePlan | null;
  delivery: DeliveryPlan | null;
  // The voyage as it will stand then, or as it stands when nothing is marked.
  after: GameState;
  toggle: (id: number) => void;
  // Pays for and delivers what is marked. Undefined when nothing is.
  settle: ((g: GameState, logs: LogLine[]) => void) | undefined;
};

export function settleMarks(
  plan: PurchasePlan | DeliveryPlan,
  g: GameState,
  logs: LogLine[],
) {
  // Lot and order IDs start again at zero on each board. A delayed
  // confirmation belongs only to the board that supplied the quote.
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

/**
 * The market and the trade board let a captain mark what they want, see what
 * the round would leave them with, and settle all of it with the one button
 * that moves on. Until then nothing has been paid and any mark can be taken
 * back.
 *
 * Marks belong to one phase of one round of one voyage. They live in this tab
 * only, where a reload finds them again, and never in the save: no other
 * captain and no rule knows about them.
 */
export function useMarks(
  roomId: string,
  game: GameState,
  // A captain who has said they are ready has settled already.
  waiting: boolean,
  userId: string,
): Marks {
  // Signing out leaves this tab open. The next captain can be at exactly
  // the same checkpoint in this harbor with a different set of lots.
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
        // The marks still hold until the page is closed.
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
