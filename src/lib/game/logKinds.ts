import {
  BOONS,
  BURDENS,
  CURIOS,
  EDICTS,
  ITEM_NAMES_ZH,
  MERCHANT_RATINGS,
  MODULES,
  ORIGINS,
  PORT_NAMES_ZH,
  WORKER_TYPES,
} from "./constants";
import { TIDINGS } from "./tidings";
import { CHART_TRAIT_INFO, isAssessmentDemand } from "./types";

export type Kind<T> = (value: unknown) => value is T;
export type Shape = Record<string, Kind<unknown>>;
export type Values<S extends Shape> = {
  [K in keyof S]: S[K] extends Kind<infer T> ? T : never;
};

export function msg<S extends Shape>(
  params: S,
  en: (p: Values<S>) => string,
  zh: (p: Values<S>) => string,
) {
  return { params, en, zh };
}

export const fixed = (en: string, zh: string) =>
  msg(
    {},
    () => en,
    () => zh,
  );

export const num: Kind<number> = (v): v is number => Number.isFinite(v);
export const text: Kind<string> = (v): v is string =>
  typeof v === "string" && v.trim().length > 0;
export const flag: Kind<boolean> = (v): v is boolean => typeof v === "boolean";

function oneOf(names: string[]): Kind<string> {
  const known = new Set(names);
  return (v): v is string => typeof v === "string" && known.has(v);
}
const ids = (table: readonly { id: string }[]) => oneOf(table.map((e) => e.id));

export const good = oneOf(Object.keys(ITEM_NAMES_ZH));
export const port = oneOf(Object.keys(PORT_NAMES_ZH));
export const worker = ids(WORKER_TYPES);
export const boon = ids(BOONS);
export const module_ = ids(MODULES);
export const curio = ids(CURIOS);
export const edict = ids(EDICTS);
export const burden = ids(BURDENS);
export const origin = ids(ORIGINS);
export const story = ids(TIDINGS);
export const trait = oneOf(Object.keys(CHART_TRAIT_INFO));
export const rating = oneOf(MERCHANT_RATINGS.map((r) => r.label));

export function list<T>(item: Kind<T>): Kind<T[]> {
  return (v): v is T[] => Array.isArray(v) && v.length > 0 && v.every(item);
}

export function shape<S extends Shape>(fields: S): Kind<Values<S>> {
  return (v): v is Values<S> =>
    typeof v === "object" &&
    v !== null &&
    !Array.isArray(v) &&
    Object.entries(fields).every(([name, fits]) =>
      fits((v as Record<string, unknown>)[name]),
    );
}

const pickFields = shape({ story, choice: text, outcome: num });
export const tidingPick: Kind<{
  story: string;
  choice: string;
  outcome: number;
}> = (v): v is { story: string; choice: string; outcome: number } =>
  pickFields(v) &&
  Boolean(
    TIDINGS.find((t) => t.id === v.story)?.choices.find(
      (c) => c.id === v.choice,
    )?.outcomes[v.outcome],
  );

export const demand = isAssessmentDemand;
