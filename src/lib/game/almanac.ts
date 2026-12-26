import {
  BOONS,
  BROKERS_FAVOR_UNLOCK_LEVEL,
  CURIOS,
  MODULES,
  ORIGINS,
  originSummary,
  PORT_NAMES_ZH,
  PORTS_TIER0,
  PORTS_TIER1,
  PORTS_TIER2,
} from "./constants";
import { moduleUnlockLevel } from "./pools";
import { pendingTiding, TIDINGS, tidingText, tidingTitle } from "./tidings";
import { CHART_TRAIT_INFO, STANDING_TRAITS, type GameState } from "./types";

export { moduleUnlockLevel };

export type AlmanacType =
  "boon" | "module" | "curio" | "port" | "tiding" | "origin";

export type AlmanacEntry = {
  key: string;
  type: AlmanacType;
  id: string;
  name: string;
  icon: string;
  summary: string;
  summaryZh?: string;
  unlockLevel: number;
};

// Curio unlocks follow catalog order. Append new entries to preserve existing levels.
export function curioUnlockLevel(id: string): number {
  const idx = CURIOS.findIndex((c) => c.id === id);
  if (idx < 8) return 1;
  if (idx < 12) return 3;
  if (idx < 16) return 5;
  return 7 + 2 * (idx - 16);
}

// Tiding unlocks follow story order within each leg.
export function tidingUnlockLevel(id: string): number {
  const tiding = TIDINGS.find((t) => t.id === id);
  if (!tiding) return 1;
  const leg = tiding.legs[0] ?? 1;
  const sameLeg = TIDINGS.filter((t) => (t.legs[0] ?? 1) === leg);
  const idx = sameLeg.findIndex((t) => t.id === id);
  if (idx < 4) return 1;
  if (idx < 6) return 3;
  if (idx < 8) return 6;
  return idx < 9 ? 10 : 14;
}

const PORT_TIER_LABELS = ["Home waters", "Outer islands", "Far waters"];
const PORT_TIER_LABELS_ZH = ["近海", "外岛", "远海"];

function portEntries(): AlmanacEntry[] {
  const tiers = [PORTS_TIER0, PORTS_TIER1, PORTS_TIER2];
  return tiers.flatMap((ports, tier) =>
    ports.map((name) => ({
      key: `port:${name}`,
      type: "port" as const,
      id: name,
      name,
      icon: STANDING_TRAITS[name]
        ? CHART_TRAIT_INFO[STANDING_TRAITS[name]].icon
        : "⚓",
      summary: STANDING_TRAITS[name]
        ? `${PORT_TIER_LABELS[tier]} port of call. ${CHART_TRAIT_INFO[STANDING_TRAITS[name]].desc}`
        : `${PORT_TIER_LABELS[tier]} port of call, charted on the Sea Chart.`,
      summaryZh: STANDING_TRAITS[name]
        ? `${PORT_TIER_LABELS_ZH[tier]}停靠港。${CHART_TRAIT_INFO[STANDING_TRAITS[name]].descZh}`
        : `${PORT_TIER_LABELS_ZH[tier]}停靠港，绘于海图之上。`,
      unlockLevel: 1,
    })),
  );
}

export const ALMANAC_ENTRIES: readonly AlmanacEntry[] = [
  ...CURIOS.map((c) => ({
    key: `curio:${c.id}`,
    type: "curio" as const,
    id: c.id,
    name: c.name,
    icon: c.icon,
    summary: c.desc,
    unlockLevel: curioUnlockLevel(c.id),
  })),
  ...BOONS.map((b) => ({
    key: `boon:${b.id}`,
    type: "boon" as const,
    id: b.id,
    name: b.name,
    icon: b.icon,
    summary: b.desc,
    unlockLevel: 1,
  })),
  ...MODULES.map((m) => ({
    key: `module:${m.id}`,
    type: "module" as const,
    id: m.id,
    name: m.name,
    icon: m.icon,
    summary: m.desc,
    unlockLevel: moduleUnlockLevel(m.id),
  })),
  ...portEntries(),
  ...TIDINGS.map((t) => ({
    key: `tiding:${t.id}`,
    type: "tiding" as const,
    id: t.id,
    name: t.title,
    icon: "📖",
    summary: t.text,
    unlockLevel: tidingUnlockLevel(t.id),
  })),
  ...ORIGINS.map((o) => ({
    key: `origin:${o.id}`,
    type: "origin" as const,
    id: o.id,
    name: o.name,
    icon: o.icon,
    summary: originSummary(o),
    unlockLevel: o.unlockLevel,
  })),
];

export const ALMANAC_TYPE_ORDER: readonly AlmanacType[] = [
  "curio",
  "boon",
  "module",
  "port",
  "tiding",
  "origin",
];

export const ALMANAC_TYPE_LABEL: Record<AlmanacType, string> = {
  curio: "Jade Curios",
  boon: "Boons",
  module: "Modules",
  port: "Ports",
  tiding: "Tidings",
  origin: "Captain Origins",
};

export const ALMANAC_TYPE_LABEL_ZH: Record<AlmanacType, string> = {
  curio: "玉制珍玩",
  boon: "福缘",
  module: "船只模块",
  port: "港口",
  tiding: "见闻",
  origin: "船长出身",
};

export const ALMANAC_HINT: Record<AlmanacType, string> = {
  curio: "Pass an Assessment before the final leg, or visit a Temple.",
  boon: "Draft a boon at the start of a round.",
  module: "Draft a ship module at the Shipyard.",
  port: "Chart a course on the Sea Chart.",
  tiding: "Choose a chart stop marked with a Tiding.",
  origin: "Pick a Captain Origin before setting sail.",
};

export const ALMANAC_HINT_ZH: Record<AlmanacType, string> = {
  curio: "在最后一个航段前通过朝廷考核，或前往庙宇。",
  boon: "每回合开始时抽取一份福缘。",
  module: "在船坞抽取一件船只模块。",
  port: "在海图上规划航线。",
  tiding: "选择一处带有见闻标记的航点。",
  origin: "启航前选择一种船长出身。",
};

const catalog = new Map(ALMANAC_ENTRIES.map((entry) => [entry.key, entry]));

export function almanacText(key: string, locale: "en" | "zh") {
  const entry = catalog.get(key);
  if (entry && locale === "en")
    return { name: entry.name, summary: entry.summary };
  if (entry) {
    const { type, id } = entry;
    if (type === "port" && PORT_NAMES_ZH[id] && entry.summaryZh)
      return { name: PORT_NAMES_ZH[id], summary: entry.summaryZh };
    if (type === "origin") {
      const origin = ORIGINS.find((o) => o.id === id);
      if (origin?.nameZh)
        return { name: origin.nameZh, summary: originSummary(origin, "zh") };
    } else if (type === "tiding") {
      const t = TIDINGS.find((t) => t.id === id);
      if (t)
        return { name: tidingTitle(t, "zh"), summary: tidingText(t, "zh") };
    } else if (type !== "port") {
      const effects =
        type === "boon" ? BOONS : type === "module" ? MODULES : CURIOS;
      const effect = effects.find((e) => e.id === id);
      if (effect?.nameZh && effect.descZh)
        return { name: effect.nameZh, summary: effect.descZh };
    }
  }
  return locale === "zh"
    ? { name: "未知条目", summary: "当前版本暂无此条目的说明。" }
    : { name: "Unknown entry", summary: "No description in this version." };
}

export function almanacKey(type: AlmanacType, id: string): string {
  return `${type}:${id}`;
}

export function isKnownAlmanacKey(key: unknown): key is string {
  return typeof key === "string" && catalog.has(key);
}

type AlmanacState = { seen: string[]; used: string[] };

const asKeyList = (value: unknown): string[] =>
  Array.isArray(value)
    ? [...new Set(value.filter(isKnownAlmanacKey))].sort()
    : [];

export function parseAlmanac(raw: string | null | undefined): AlmanacState {
  if (!raw) return { seen: [], used: [] };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return { seen: [], used: [] };
    const p = parsed as Record<string, unknown>;
    return { seen: asKeyList(p.seen), used: asKeyList(p.used) };
  } catch {
    return { seen: [], used: [] };
  }
}

export function mergeAlmanac(
  raw: string | null | undefined,
  seen: unknown,
  used: unknown,
): string {
  const { seen: nextSeen, used: nextUsed } = almanacProgress(raw);
  for (const key of asKeyList(seen)) nextSeen.add(key);
  for (const key of asKeyList(used)) {
    nextSeen.add(key);
    nextUsed.add(key);
  }
  return JSON.stringify({
    seen: [...nextSeen].sort(),
    used: [...nextUsed].sort(),
  });
}

export function discoveriesFromGameState(state: GameState): {
  seen: string[];
  used: string[];
} {
  const seen = new Set<string>();
  const used = new Set<string>();
  const add = (set: Set<string>, type: AlmanacType, id: unknown) => {
    if (typeof id === "string" && id.length > 0) set.add(almanacKey(type, id));
  };

  for (const b of state.boonChoices ?? []) add(seen, "boon", b.id);
  // The Wind Keeper's previous pick still appears on the next round's chart.
  for (const id of [state.activeBoonId, state.windBoonId]) {
    add(seen, "boon", id);
    add(used, "boon", id);
  }

  for (const m of state._draftChoices ?? []) add(seen, "module", m.id);
  add(seen, "module", state._newModule?.id);
  // A confirmed fitting can be replaced before its discovery reaches the server.
  for (const id of state._draftTaken ?? []) {
    add(seen, "module", id);
    add(used, "module", id);
  }
  for (const m of state.equippedModules ?? []) {
    add(seen, "module", m.id);
    add(used, "module", m.id);
  }

  for (const id of state.curioChoices ?? []) add(seen, "curio", id);
  // The chart shows port names in advance, but the story opens only when
  // a port is chosen, and its Temple tray waits for the answer.
  const story = pendingTiding(state);
  if (story) add(seen, "tiding", story.id);
  else if (state.phase !== "chart" || state.portOfCall)
    for (const id of state.templeCurioChoices ?? []) add(seen, "curio", id);
  for (const id of state.curios ?? []) {
    add(seen, "curio", id);
    add(used, "curio", id);
  }

  for (const card of state.chart?.columns.flat() ?? []) {
    add(seen, "port", card.port);
  }
  for (const step of state.route ?? []) {
    add(seen, "port", step.port);
    add(used, "port", step.port);
  }
  for (const record of state.tidingHistory ?? []) {
    add(seen, "tiding", record.tiding);
    add(used, "tiding", record.tiding);
  }

  add(seen, "origin", state.origin);
  add(used, "origin", state.origin);

  return { seen: [...seen].sort(), used: [...used].sort() };
}

type AlmanacProgress = {
  seen: Set<string>;
  used: Set<string>;
};

export function almanacProgress(
  raw: string | null | undefined,
): AlmanacProgress {
  const parsed = parseAlmanac(raw);
  // Older books can record a choice without the corresponding offer.
  return {
    seen: new Set([...parsed.seen, ...parsed.used]),
    used: new Set(parsed.used),
  };
}

const classifiers: Record<AlmanacType, string> = {
  curio: "件",
  boon: "项",
  module: "件",
  port: "座",
  tiding: "则",
  origin: "种",
};

function unlockSchedule(locale: "en" | "zh"): string[] {
  const zh = locale === "zh";
  const levels = new Set(ALMANAC_ENTRIES.map((e) => e.unlockLevel));
  levels.add(BROKERS_FAVOR_UNLOCK_LEVEL);
  return [...levels]
    .sort((a, b) => a - b)
    .map((level) => {
      const entries = ALMANAC_ENTRIES.filter((e) => e.unlockLevel === level);
      const labels: string[] = [];
      for (const type of ALMANAC_TYPE_ORDER) {
        const pages = entries.filter((e) => e.type === type);
        if (!pages.length) continue;
        if (pages.length > 2) {
          const label = (zh ? ALMANAC_TYPE_LABEL_ZH : ALMANAC_TYPE_LABEL)[type];
          labels.push(
            zh
              ? `${pages.length} ${classifiers[type]}${label}`
              : `${pages.length} ${label}`,
          );
        } else {
          for (const page of pages)
            labels.push(almanacText(page.key, locale).name);
        }
      }
      if (level === BROKERS_FAVOR_UNLOCK_LEVEL)
        labels.push(zh ? "牙行恩惠" : "Broker's Favor");
      return zh
        ? `名望 ${level}：${labels.join("、")}。`
        : `Renown ${level}: ${labels.join(", ")}.`;
    });
}

export const ALMANAC_UNLOCK_SCHEDULE = unlockSchedule("en");
export const ALMANAC_UNLOCK_SCHEDULE_ZH = unlockSchedule("zh");
