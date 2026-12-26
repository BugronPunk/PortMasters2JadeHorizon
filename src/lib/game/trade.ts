import type { LogLine } from "./logEntry";
import { ITEMS } from "./constants";
import type { GameState } from "./types";

export function validBarterSide(item: unknown, amount: unknown): boolean {
  return (
    typeof item === "string" &&
    (item === "Gold" || ITEMS.some((good) => good === item)) &&
    typeof amount === "number" &&
    Number.isSafeInteger(amount) &&
    amount > 0
  );
}

// A room may deliver the same settlement twice. Claim it on the same save
// as the balance change, so reloading cannot separate the two.
export function claimTradeReceipt(state: GameState, id: string): boolean {
  const paid = (state.tradeReceipts ??= []);
  if (paid.includes(id)) return false;
  paid.push(id);
  return true;
}

// Replays must be silent even when the first debit emptied the purse.
export function escrowGold(
  state: GameState,
  amount: number,
  logs: LogLine[],
  kind: "backing" | "convoy",
  receipt?: string,
) {
  if (amount <= 0 || !Number.isSafeInteger(amount)) return;
  if (receipt && state.tradeReceipts?.includes(receipt)) return;
  if (state.money < amount) {
    logs.push({
      key: kind === "backing" ? "backing.needGold" : "convoy.needGold",
      params: { need: amount, have: state.money },
    });
    return;
  }
  if (receipt) claimTradeReceipt(state, receipt);
  state.money -= amount;
  logs.push({
    key: kind === "backing" ? "backing.pledged" : "convoy.backed",
    params: { gold: amount },
  });
}
