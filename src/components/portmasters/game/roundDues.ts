import { getHireCost, maintenanceDue } from "@/lib/game/engine";
import { WORKER_TYPES } from "@/lib/game/constants";
import type { GameState } from "@/lib/game/types";

// payWages bills everyone aboard, including artisans retained in an older save.
export function roundDues(game: GameState) {
  const roster = WORKER_TYPES.map((w) => {
    const list = game.workers[w.id] ?? [];
    return { ...w, list, due: list.length * getHireCost(game, w.id) };
  });
  const wages = roster.reduce((sum, r) => sum + r.due, 0);
  const artisans = roster.reduce((sum, r) => sum + r.list.length, 0);
  const maintenance = maintenanceDue(game);
  const total = wages + maintenance;
  return {
    roster,
    artisans,
    wages,
    maintenance,
    total,
    // The Shipyard and its drafts follow payment. The next round's bill
    // starts on the chart or Boon draft, including a Pilgrim's first pick.
    owed:
      !game.gameOver &&
      (["chart", 5, 1, "barter", "worker_mgmt", 2, 3].includes(game.phase) ||
        (game.phase === "curio_draft" && game.originCurioDraft)),
  };
}
