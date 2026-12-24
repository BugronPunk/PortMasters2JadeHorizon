import { getHireCost, maintenanceDue } from "@/lib/game/engine";
import { unlockedWorkerTypes } from "@/lib/game/pools";
import type { GameState } from "@/lib/game/types";

/**
 * What the round will charge when it ends, and whether the captain can pay
 * it. The header's Due figure, the ship panel and the settlement screen all
 * read it from here, so they can never disagree.
 *
 * Wages are summed across the whole unlocked roster, not the three founding
 * trades. Counting only those left charter artisans out of the figure, which
 * understated the bill and with it the bankruptcy risk it warns about.
 * Maintenance comes from the engine for the same reason: the Lacquered Hull
 * curio lowers what is actually charged.
 */
export function roundDues(game: GameState) {
  const roster = unlockedWorkerTypes(game, game.currentRound).map((w) => {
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
    safe: game.money >= total,
    // Nothing is owed before the voyage sails or after it is over.
    owed: ![0, 5, "endgame", "bankruptcy"].includes(game.phase),
  };
}
