// [BILINGUAL] Price breakdown labels at render time. The explain functions
// in engine/pricing.ts stay locale free so their math mirrors the balance
// functions untouched; the tooltips translate the labels they return.
import type { Locale } from "./index";
import {
  BOONS,
  BURDENS,
  CURIOS,
  EDICTS,
  ITEM_NAMES_ZH,
  MODULES,
  TRADE_LINES,
  WORKER_TYPES,
} from "@/lib/game/constants";
import { CHART_TRAIT_INFO } from "@/lib/game/types";

function nameMap(items: { name: string; nameZh?: string }[]) {
  return new Map(
    items
      .filter((i) => i.nameZh)
      .map((i) => [i.name, i.nameZh as string] as const),
  );
}

const BOON_NAMES = nameMap(BOONS);
const MODULE_NAMES = nameMap(MODULES);
const CURIO_NAMES = nameMap(CURIOS);
const EDICT_NAMES = nameMap(EDICTS);
const BURDEN_NAMES = nameMap(BURDENS);
const LINE_NAMES = nameMap(TRADE_LINES);
const TRAIT_NAMES = new Map(
  Object.values(CHART_TRAIT_INFO)
    .filter((t) => t.nameZh)
    .map((t) => [t.name, t.nameZh as string] as const),
);
const WORKER_NAMES = new Map(
  WORKER_TYPES.filter((w) => w.labelZh).map(
    (w) => [w.label, w.labelZh as string] as const,
  ),
);

const EXACT_ZH: Record<string, string> = {
  // Transport
  "Minimum freight": "最低运费",
  "Minimum freight (Tide Table curio)": "最低运费（潮汐宝图）",
  "Minimum freight (Ride the Wind Talent)": "最低运费（乘风破浪天赋）",
  "Freight line (2 Gold off)": "航运商路（减免2金币）",
  "Freight line capstone (capped at 10 Gold)": "航运商路终章（封顶10金币）",
  "Bulk Hauler Rigging module": "散货索具船只模块",
  "Overdrive Engine module": "超载引擎船只模块",
  "Silk Road Monopoly module (Silk freight waived)":
    "丝路垄断船只模块（丝绸货物免运费）",
  "The Salt Commissioner's edict (freight doubled)": "盐政监察敕令（运费翻倍）",
  "The Salt Commissioner's edict (halved by Friends Everywhere)":
    "盐政监察敕令（左右逢源减半）",
  // Taxes
  "Average material cost": "材料平均成本",
  "5% VAT on the margin": "利润增值税5%",
  "Tax Evasion Ledger module (halved)": "避税账本船只模块（减半）",
  "Ledger line capstone (halved)": "账房商路终章（减半）",
  "Half the Duty Talent (halved)": "税负减半天赋（减半）",
  "The Customs Censor's edict (VAT doubled)": "榷税御史敕令（增值税翻倍）",
  "The Customs Censor's edict (halved by Friends Everywhere)":
    "榷税御史敕令（左右逢源减半）",
  // Market cards and expected prices
  "Silkworm Basket curio (1 Gold off per Silk)":
    "蚕丝宝篓珍玩（每份丝绸减免1金币）",
  "Loom line (1 Gold off per Hemp or Silk)":
    "织造商路（每份麻布或丝绸减免1金币）",
  "Kiln Cellar module (2 Gold off per unit)":
    "窑火地窖船只模块（每份减免2金币）",
  "Kiln line (1 Gold off per Porcelain Clay or Copper Ore)":
    "窑火商路（每份瓷土或铜矿减免1金币）",
  "Foreign Quarter Pass module (3 Gold off per unit)":
    "蕃坊通令船只模块（每份减免3金币）",
  "Smuggler's Hold module (15% off)": "走私暗舱船只模块（减免15%）",
  "Floor at 0 Gold": "最低为零金币",
  "Silkworm Basket curio (1 Gold off per unit)":
    "蚕丝宝篓珍玩（每份减免1金币）",
  "Loom line (1 Gold off per unit)": "织造商路（每份减免1金币）",
  "Kiln line (1 Gold off per unit)": "窑火商路（每份减免1金币）",
  // Wages and the boon lookup fallback
  "Artisan wage": "匠人工钱",
  "Active boon": "生效福缘",
};

// A pricing label names at most one entity (a boon, module, curio or
// edict) or one artisan roster label, so each pattern resolves its name
// through one map at a time. Returning null lets the exact table and the
// plain name tables below take their turn.
function translate(label: string): string | null {
  let m = label.match(/^(.+) \((\d+)% off\)$/);
  if (m) {
    const name = BOON_NAMES.get(m[1]) ?? MODULE_NAMES.get(m[1]);
    if (name) return `${name}（减免${m[2]}%）`;
  }
  m = label.match(/^(.+) \((\d+) Gold off\)$/);
  if (m) {
    const name = BOON_NAMES.get(m[1]);
    if (name) return `${name}（减免${m[2]}金币）`;
  }
  m = label.match(/^(.+) \((\d+) Gold off per unit\)$/);
  if (m) {
    const name =
      BOON_NAMES.get(m[1]) ?? MODULE_NAMES.get(m[1]) ?? CURIO_NAMES.get(m[1]);
    if (name) return `${name}（每份减免${m[2]}金币）`;
  }
  m = label.match(/^(.+) \((\d+) Gold off per Hemp\)$/);
  if (m) {
    const name = BOON_NAMES.get(m[1]);
    if (name) return `${name}（每份麻布减免${m[2]}金币）`;
  }
  m = label.match(/^(.+) on Silk, Cotton Clothes, Brocade and Sachet$/);
  if (m) {
    const name = BOON_NAMES.get(m[1]);
    if (name) return `${name}（丝绸类货物）`;
  }
  m = label.match(/^Ship Level (\d+) discount$/);
  if (m) return `船只${m[1]}级折扣`;
  m = label.match(/^(.+) wage$/);
  if (m) {
    const name = WORKER_NAMES.get(m[1]);
    if (name) return `${name}工钱`;
  }
  m = label.match(/^(.+) module$/);
  if (m) {
    const name = MODULE_NAMES.get(m[1]);
    if (name) return `${name}船只模块`;
  }
  return null;
}

// Named content in a tooltip or quote, resolved to its Chinese name when it
// has one. Used for order bonus rows, which name a boon, module, curio,
// burden, chart trait, trade line or edict. Trade lines and edicts appear
// with their display suffix here, so the row reads the same name as the
// badge or status panel beside it.
export function entityNameZh(name: string): string | undefined {
  const line = name.match(/^(.+) line$/);
  if (line) {
    const zh = LINE_NAMES.get(line[1]);
    if (zh) return `${zh}商路`;
  }
  const edict = name.match(/^(.+)'s edict$/);
  if (edict) {
    const zh = EDICT_NAMES.get(edict[1]);
    if (zh) return `${zh}的敕令`;
  }
  return (
    BOON_NAMES.get(name) ??
    MODULE_NAMES.get(name) ??
    CURIO_NAMES.get(name) ??
    BURDEN_NAMES.get(name) ??
    TRAIT_NAMES.get(name) ??
    EDICT_NAMES.get(name)
  );
}

export function priceLabel(label: string, locale: Locale): string {
  if (locale !== "zh") return label;
  return EXACT_ZH[label] ?? translate(label) ?? label;
}

// The modifiers on an expected price range use the same shapes as the
// breakdown labels, with two phrasings the breakdown never produces.
export function priceModifier(modifier: string, locale: Locale): string {
  if (locale !== "zh") return modifier;
  return (
    EXACT_ZH[modifier] ??
    translate(modifier) ??
    modifier
      .replace(/ \((\d+) Gold off per unit\)$/, "（每份减免$1金币）")
      .replace(/ \((\d+)% off\)$/, "（减免$1%）")
  );
}

// A product card's recipe hint, "Hemp×2 + Silk×1", drawn in Chinese as
// "麻布×2、丝绸×1".
export function materialDetailsZh(details: string): string {
  return details
    .split(" + ")
    .map((part) => {
      const m = part.match(/^(.*)×(\d+)$/);
      if (!m) return part;
      return `${ITEM_NAMES_ZH[m[1]] ?? m[1]}×${m[2]}`;
    })
    .join("、");
}
