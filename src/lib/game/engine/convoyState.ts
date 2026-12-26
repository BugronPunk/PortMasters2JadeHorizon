import type { VentureOutcome } from "../convoy";
import type { LogLine } from "../logEntry";
import type { GameState } from "../types";
import { claimTradeReceipt, escrowGold } from "../trade";

export function contributeToVenture(
  state: GameState,
  amount: number,
  logs: LogLine[],
  ventureId?: string,
  total?: number,
) {
  escrowGold(
    state,
    amount,
    logs,
    "convoy",
    ventureId && `stake:${ventureId}:${total}`,
  );
}

export function receiveVentureSettlement(
  state: GameState,
  amount: number,
  logs: LogLine[],
  outcome: VentureOutcome,
  ventureId?: string,
) {
  if (!Number.isSafeInteger(amount) || amount < 1) return;
  if (ventureId && !claimTradeReceipt(state, `venture:${ventureId}`)) return;
  state.money += amount;
  logs.push({
    key:
      outcome === "filled"
        ? "convoy.filled"
        : outcome === "failed"
          ? "convoy.failed"
          : "convoy.destroyed",
    params: { gold: amount },
  });
}
