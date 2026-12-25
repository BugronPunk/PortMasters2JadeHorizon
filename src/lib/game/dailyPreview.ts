// =====================================================================
// [HORIZON 10] What the Lobby's Daily Voyage card says of the first
// Assessment.
//
// It opens the day's voyage with the engine's own functions and reads the
// demand from there, so an origin that asks for less, asks for more or
// offers a choice shows the figure the assessor will hold the captain to.
// Kept apart from ./daily, which the Lobby loads without the engine.
// =====================================================================
import type { DailyVoyage } from "./daily";
import { edictById, type Edict } from "./constants";
import { normalizeDifficulty } from "./difficulty";
import { beginVoyage, describeDemand, hasOrigin, termsOffered } from "./engine";
import { createInitialGameState } from "./types";

type DailyFirstAssessment = {
  round: number;
  leg: number;
  // One demand, or the two the Uncrowned Emperor chooses from.
  descriptions: string[];
  descriptionsZh: string[];
  edict: Edict | undefined;
  // False for the Uncrowned Emperor, whom no Edict binds.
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
  return {
    round: first.round,
    leg: first.leg,
    descriptions: demands.map((d) => describeDemand(d)),
    descriptionsZh: demands.map((d) => describeDemand(d, "zh")),
    edict: edictById(first.edict),
    edictBinds: !hasOrigin(state, "uncrowned_emperor"),
  };
}
