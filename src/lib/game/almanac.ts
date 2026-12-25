// =====================================================================
// [HORIZON 09] The Almanac: the captain's account wide book of everything
// the voyage can show (see docs/HORIZON_PLAN.md). Renown does not only gate
// what a captain may choose; it also reveals the book's pages. Each entry
// has an unlock level, is marked seen the first time it is offered, and used
// the first time it is actually chosen. The catalogue is built from the same
// content tables the engine reads, so a page can never describe something
// that no longer exists.
//
// This module is pure. Both the engine (content gating) and the server
// (merging discoveries) import it, and it imports nothing React or Prisma
// specific. The unlock schedule lives here alone, so rebalancing the ladder
// is one file.
// =====================================================================
import {
  BOONS,
  CURIOS,
  MODULES,
  ORIGINS,
  originSummary,
  PORTS_TIER0,
  PORTS_TIER1,
  PORTS_TIER2,
} from "./constants";
import { TIDINGS } from "./tidings";
import { CHART_TRAIT_INFO, STANDING_TRAITS, type GameState } from "./types";

export type AlmanacType =
  "boon" | "module" | "curio" | "port" | "tiding" | "origin";

export type AlmanacEntry = {
  key: string;
  type: AlmanacType;
  id: string;
  name: string;
  icon: string;
  summary: string;
  // [BILINGUAL] The same page in Chinese, for ports whose summary is
  // written here rather than lifted from a content table.
  summaryZh?: string;
  // The Renown level this page opens at.
  unlockLevel: number;
};

// ========== The unlock ladder ==========
// Renown 1 opens eight curios, twelve Tidings, every boon, and every module
// except those held back below. The rest of the book opens a little at a time
// all the way up: an origin at each even level to 20, a curio at each odd level
// from 7 to 19, and modules and Tidings in between, so no level passes without
// something new until the last origin.
const HELD_BACK_MODULES: Record<string, number> = {
  salvage_crane: 2,
  smugglers_hold: 4,
  tax_evasion: 4,
  mulberry_deck: 8,
  family_quarters: 12,
  watertight_bulkheads: 16,
};

export function moduleUnlockLevel(id: string): number {
  return HELD_BACK_MODULES[id] ?? 1;
}

// Curios are counted in table order: the first eight are open at Renown 1,
// the next four at 3, four more at 5, and the rest one at a time, at every
// second level from 7.
export function curioUnlockLevel(id: string): number {
  const idx = CURIOS.findIndex((c) => c.id === id);
  if (idx < 0) return 1;
  if (idx < 8) return 1;
  if (idx < 12) return 3;
  if (idx < 16) return 5;
  return 7 + 2 * (idx - 16);
}

// Tidings are counted by position within their leg: the first four stories
// of every leg open at Renown 1, the next two at 3, two more at 6, and the
// last two one at a time, at 10 and 14. With ten stories per leg that is
// twelve, six, six, three and three across the whole book.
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

// ========== The catalogue ==========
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

// [BILINGUAL] The same labels in Chinese, for the harbor's other tongue.
export const ALMANAC_TYPE_LABEL_ZH: Record<AlmanacType, string> = {
  curio: "玉制珍玩",
  boon: "福缘",
  module: "船只模块",
  port: "港口",
  tiding: "见闻",
  origin: "船长出身",
};

// What a blank, not yet discovered page says, kept per type so a captain
// knows what they are looking for.
export const ALMANAC_HINT: Record<AlmanacType, string> = {
  curio: "Pass an Imperial Assessment to be offered a Jade Curio.",
  boon: "Draft a boon at the start of a round.",
  module: "Draft a ship module at the Shipyard.",
  port: "Chart a course on the Sea Chart.",
  tiding: "Choose a chart stop marked with a Tiding.",
  origin: "Pick a Captain Origin before setting sail.",
};

// [BILINGUAL] The same hints in Chinese.
export const ALMANAC_HINT_ZH: Record<AlmanacType, string> = {
  curio: "通过一次朝廷考核，即可获赠一件玉制珍玩。",
  boon: "每回合开始时抽取一份福缘。",
  module: "在船坞抽取一件船只模块。",
  port: "在海图上规划航线。",
  tiding: "选择一处带有见闻标记的航点。",
  origin: "启航前选择一位船长出身。",
};

const ALMANAC_KEY_SET = new Set(ALMANAC_ENTRIES.map((e) => e.key));

export function almanacKey(type: AlmanacType, id: string): string {
  return `${type}:${id}`;
}

export function isKnownAlmanacKey(key: unknown): key is string {
  return typeof key === "string" && ALMANAC_KEY_SET.has(key);
}

// ========== Stored progress ==========
type AlmanacState = { seen: string[]; used: string[] };

const asKeyList = (value: unknown): string[] =>
  Array.isArray(value)
    ? [...new Set(value.filter(isKnownAlmanacKey))].sort()
    : [];

// Deliberately tolerant: this parses a JSON column written by older
// versions, so anything malformed reads as an empty book rather than
// throwing inside a save or a voyage conclusion.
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

// Merges a delta into the stored book and returns the JSON string the
// CaptainLegacy column holds. Used is a subset of seen by construction, but
// both are merged independently so a caller that only knows one of them
// cannot widen what the other contains.
export function mergeAlmanac(
  raw: string | null | undefined,
  seen: unknown,
  used: unknown,
): string {
  const prior = parseAlmanac(raw);
  const nextSeen = new Set(prior.seen);
  const nextUsed = new Set(prior.used);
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

// ========== Discoveries from a game state ==========
// Everything offered (seen) and everything actually chosen (used) that can
// be read from one save. The client posts this after each change and the
// server merges it, which is what lets an offer that vanished from the
// screen still be remembered. Fields a classic voyage never carries simply
// contribute nothing.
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
  add(seen, "boon", state.activeBoonId);
  if (state.activeBoonId) add(used, "boon", state.activeBoonId);

  for (const m of state._draftChoices ?? []) add(seen, "module", m.id);
  add(seen, "module", state._newModule?.id);
  for (const m of state.equippedModules ?? []) {
    add(seen, "module", m.id);
    add(used, "module", m.id);
  }

  for (const id of state.curioChoices ?? []) add(seen, "curio", id);
  for (const id of state.templeCurioChoices ?? []) add(seen, "curio", id);
  for (const id of state.curios ?? []) {
    add(seen, "curio", id);
    add(used, "curio", id);
  }

  for (const card of state.chart?.columns.flat() ?? []) {
    add(seen, "port", card.port);
    if (card.tiding) add(seen, "tiding", card.tiding);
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

// ========== Reading the book ==========
type AlmanacProgress = {
  seen: Set<string>;
  used: Set<string>;
};

export function almanacProgress(
  raw: string | null | undefined,
): AlmanacProgress {
  const parsed = parseAlmanac(raw);
  return { seen: new Set(parsed.seen), used: new Set(parsed.used) };
}

// The plain schedule shown at the foot of the book, in the plan's words.
export const ALMANAC_UNLOCK_SCHEDULE: readonly string[] = [
  "Renown 1: The Free Trader and the Silk Heiress, eight curios, twelve Tidings, and every boon.",
  "Renown 2: The Shipwright's Daughter and the Salvage Crane module.",
  "Renown 3: Four more curios and six more Tidings.",
  "Renown 4: The Smuggler, Smuggler's Hold, and the Tax Evasion Ledger.",
  "Renown 5: Broker's Favor and four more curios.",
  "Renown 6: The Imperial Clerk and six more Tidings.",
  "Renown 7: The Hundred Patch Robe curio.",
  "Renown 8: The Pilgrim and the Mulberry Deck module.",
  "Renown 9: The Empty Gourd curio.",
  "Renown 10: The Star Reader and three more Tidings.",
  "Renown 11: The Twin Carp Casket curio.",
  "Renown 12: The Dragon King's Debtor and the Family Quarters module.",
  "Renown 13: The Cricket Cage curio.",
  "Renown 14: The Wind Keeper and the last three Tidings.",
  "Renown 15: The Incense Clock curio.",
  "Renown 16: The Exiled Minister and the Watertight Bulkheads module.",
  "Renown 17: The Chicken Cup curio.",
  "Renown 18: The Fallen Prince.",
  "Renown 19: The curio Luban's Rule.",
  "Renown 20: The Uncrowned Emperor.",
];

// [BILINGUAL] The same schedule in Chinese.
export const ALMANAC_UNLOCK_SCHEDULE_ZH: readonly string[] = [
  "名望 1：自由商人与丝绸世家、八件玉制珍玩、十二则见闻，以及全部福缘。",
  "名望 2：船匠之后与沧海沉钩。",
  "名望 3：再启四件玉制珍玩与六则见闻。",
  "名望 4：走私枭雄、走私暗舱与避税账本。",
  "名望 5：牙行恩惠与又四件玉制珍玩。",
  "名望 6：朝廷书吏与又六则见闻。",
  "名望 7：百衲衣。",
  "名望 8：朝圣香客与桑蚕甲板。",
  "名望 9：空葫芦。",
  "名望 10：观星客与又三则见闻。",
  "名望 11：双鲤信匣。",
  "名望 12：龙王债客与家眷舱。",
  "名望 13：金丝蟋蟀笼。",
  "名望 14：守风人与最后三则见闻。",
  "名望 15：香篆时钟。",
  "名望 16：贬谪重臣与水密隔舱。",
  "名望 17：斗彩鸡缸杯。",
  "名望 18：落难王孙。",
  "名望 19：鲁班尺。",
  "名望 20：无冕之君。",
];
