import { tn, type Locale } from "./index";
import type { Burden, Origin } from "@/lib/game/constants";
import { hasOrigin, sailsInFleet } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";

// No Assessment lifts a Burden from the Exiled Minister, so the two that
// normally end with one read differently.
const STAYS: Record<string, { en: string; zh: string }> = {
  under_watch: {
    en: "Every Assessment demands 25% more until a Temple rite or a Tiding lifts it.",
    zh: "每次朝廷考核要求提高25%，直到庙宇祈福或一则见闻解除。",
  },
  owed_favor: {
    en: "Every Assessment demands 20% more until a Temple rite or a Tiding lifts it.",
    zh: "每次朝廷考核要求提高20%，直到庙宇祈福或一则见闻解除。",
  },
};

export function burdenText(
  state: GameState,
  burden: Burden,
  locale: Locale,
): string {
  const stays = hasOrigin(state, "exiled_minister") && STAYS[burden.id];
  return stays ? stays[locale] : tn(burden, "desc", locale);
}

export function originRuleText(
  state: GameState,
  origin: Origin,
  locale: Locale,
): string {
  return tn(
    origin,
    origin.fleetRule && sailsInFleet(state) ? "fleetRule" : "rule",
    locale,
  );
}
