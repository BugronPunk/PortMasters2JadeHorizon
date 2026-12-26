// Start a temporary voyage so the preview applies the day's Origin and its loadout.
import type { DailyVoyage } from "./daily";
import { edictById, type Edict } from "./constants";
import { normalizeDifficulty } from "./difficulty";
import {
  beginVoyage,
  describeDemand,
  dragonKingDue,
  hasOrigin,
  termsOffered,
} from "./engine";
import { createInitialGameState } from "./types";

type DailyFirstAssessment = {
  round: number;
  leg: number;
  descriptions: string[];
  descriptionsZh: string[];
  edict: Edict | undefined;
  edictBinds: boolean;
};

export function dailyFirstAssessment(
  voyage: DailyVoyage,
): DailyFirstAssessment | null {
  const state = createInitialGameState(
    0,
    1,
    0,
    normalizeDifficulty(voyage.difficulty),
    {
      mode: "horizon",
      solo: true,
      origin: voyage.origin,
      seedBase: voyage.seedBase,
      dailyKey: voyage.dayKey,
    },
  );
  beginVoyage(state, { seedBase: voyage.seedBase }, []);
  const first = state.assessments[0];
  if (!first) return null;
  const demands = termsOffered(state, first);
  const toll = dragonKingDue(state);
  return {
    round: first.round,
    leg: first.leg,
    descriptions: demands.map(
      (d) =>
        describeDemand(d) +
        (toll ? `, plus ${toll} Gold for the Dragon King` : ""),
    ),
    descriptionsZh: demands.map(
      (d) => describeDemand(d, "zh") + (toll ? `，另付龙王 ${toll} 金币` : ""),
    ),
    edict: edictById(first.edict),
    edictBinds: !hasOrigin(state, "uncrowned_emperor"),
  };
}
