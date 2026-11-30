// [BILINGUAL] Price breakdown labels at render time. The explain functions
// in engine/pricing.ts stay locale free so their math mirrors the balance
// functions untouched; the tooltips translate the labels they return.
import type { Locale } from "./index";
import {
  BOONS,
  CURIOS,
  EDICTS,
  ITEM_NAMES_ZH,
  MODULES,
  WORKER_TYPES,
} from "@/lib/game/constants";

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
const WORKER_NAMES = new Map(
  WORKER_TYPES.filter((w) => w.labelZh).map(
    (w) => [w.label, w.labelZh as string] as const,
  ),
);

const EXACT_ZH: Record<string, string> = {
  // Transport
  "Minimum freight": "最低运费",
  "Minimum freight (Tide Table curio)": "最低运费（潮汐宝图）",
  "Freight line (2g off)": "货运商路（减免2金币）",
  "Freight line capstone (capped at 10g)": "货运商路终章（封顶10金币）",
  "Bulk Hauler Rigging module": "散货索具船械",
  "Overdrive Engine module": "超载引擎船械",
  "Silk Road Monopoly module (Silk freight waived)":
    "丝路垄断船械（丝绸货物免运费）",
  "The Salt Commissioner's edict (freight doubled)": "盐政监察敕令（运费翻倍）",
  // Taxes
  "Average material cost": "材料平均成本",
  "5% VAT on the margin": "利润增值税5%",
  "Tax Evasion Ledger module (halved)": "避税账本船械（减半）",
  "Ledger line capstone (halved)": "账目商路终章（减半）",
  "The Customs Censor's edict (VAT doubled)": "榷税御史敕令（增值税翻倍）",
  // Market cards and expected prices
  "Silkworm Basket curio (1g off per Silk)":
    "蚕丝宝篓珍玩（每份丝绸减免1金币）",
  "Loom line (1g off per Hemp or Silk)": "织机商路（每份麻布或丝绸减免1金币）",
  "Kiln Cellar module (2g off per unit)": "窑火地窖船械（每份减免2金币）",
  "Kiln line (1g off per Porcelain Clay or Copper Ore)":
    "窑炉商路（每份瓷土或铜矿减免1金币）",
  "Foreign Quarter Pass module (3g off per unit)":
    "蕃坊通令船械（每份减免3金币）",
  "Smuggler's Hold module (15% off)": "走私暗舱船械（减免15%）",
  "Floor at 0 Gold": "最低为零金币",
  "Silkworm Basket curio (1g off per unit)": "蚕丝宝篓珍玩（每份减免1金币）",
  "Loom line (1g off per unit)": "织机商路（每份减免1金币）",
  "Kiln line (1g off per unit)": "窑炉商路（每份减免1金币）",
  // Wages and the boon lookup fallback
  "Artisan wage": "匠人工资",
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
  m = label.match(/^(.+) \((\d+)g off\)$/);
  if (m) {
    const name = BOON_NAMES.get(m[1]);
    if (name) return `${name}（减免${m[2]}金币）`;
  }
  m = label.match(/^(.+) \((\d+)g off per unit\)$/);
  if (m) {
    const name =
      BOON_NAMES.get(m[1]) ?? MODULE_NAMES.get(m[1]) ?? CURIO_NAMES.get(m[1]);
    if (name) return `${name}（每份减免${m[2]}金币）`;
  }
  m = label.match(/^(.+) \((\d+)g off per Hemp\)$/);
  if (m) {
    const name = BOON_NAMES.get(m[1]);
    if (name) return `${name}（每份麻布减免${m[2]}金币）`;
  }
  m = label.match(/^(.+) on Silk goods$/);
  if (m) {
    const name = BOON_NAMES.get(m[1]);
    if (name) return `${name}（丝绸货物）`;
  }
  m = label.match(/^Ship Level (\d+) discount$/);
  if (m) return `船只${m[1]}级折扣`;
  m = label.match(/^(.+) wage$/);
  if (m) {
    const name = WORKER_NAMES.get(m[1]);
    if (name) return `${name}工资`;
  }
  m = label.match(/^(.+) module$/);
  if (m) {
    const name = MODULE_NAMES.get(m[1]);
    if (name) return `${name}船械`;
  }
  return null;
}

// Named content in a tooltip or quote, resolved to its Chinese name when it
// has one. Used for order bonus rows, which name a boon, module or curio.
export function entityNameZh(name: string): string | undefined {
  return (
    BOON_NAMES.get(name) ??
    MODULE_NAMES.get(name) ??
    CURIO_NAMES.get(name) ??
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
      .replace(/ \((\d+)g off per unit\)$/, "（每份减免$1金币）")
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
