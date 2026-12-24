"use client";

import { useCallback, useMemo, useState } from "react";
import { currentAgeId } from "./game/ages";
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

const storeKey = (roomId: string) => `portmasters_marks:${roomId}`;

function recall(roomId: string): Marked {
  try {
    const { key, ids } = JSON.parse(
      sessionStorage.getItem(storeKey(roomId)) ?? "",
    );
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
): Marks {
  const [marked, setMarked] = useState(() => recall(roomId));
  const buying = game.phase === 1 && !waiting;
  const trading = game.phase === 2 && !waiting;
  const key = `${game.voyageEpoch}:${game.currentRound}:${game.phase}`;
  const ids = useMemo(
    () => (marked.key === key ? marked.ids : []),
    [marked, key],
  );

  const purchase = useMemo(
    () => (buying ? planPurchases(game, ids) : null),
    [buying, game, ids],
  );
  const delivery = useMemo(
    () => (trading ? planDeliveries(game, ids, currentAgeId()) : null),
    [trading, game, ids],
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
        sessionStorage.setItem(storeKey(roomId), JSON.stringify(next));
      } catch {
        // The marks still hold until the page is closed.
      }
    },
    [plan, key, roomId],
  );

  const settle = useMemo(() => {
    if (!plan || plan.ids.length === 0) return undefined;
    const due = plan.ids;
    return (g: GameState, logs: LogLine[]) => {
      for (const id of due) {
        if (g.phase === 1) purchaseCard(g, id, logs);
        else completeOrder(g, id, logs, currentAgeId());
      }
    };
  }, [plan]);

  return { purchase, delivery, after: plan?.after ?? game, toggle, settle };
}
