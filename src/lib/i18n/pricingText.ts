import type { Locale } from "./index";
import {
  BOONS,
  BURDENS,
  CURIOS,
  EDICTS,
  MODULES,
  ORIGINS,
  TRADE_LINES,
  WORKER_TYPES,
} from "@/lib/game/constants";
import { CHART_TRAIT_INFO } from "@/lib/game/types";

// Quotes use bare names, while price breakdowns qualify the same sources.
const names = new Map<string, string>();
for (const item of [
  ...BOONS,
  ...MODULES,
  ...CURIOS,
  ...EDICTS,
  ...BURDENS,
  ...ORIGINS,
  ...TRADE_LINES,
  ...Object.values(CHART_TRAIT_INFO),
]) {
  if (item.nameZh) names.set(item.name, item.nameZh);
}
for (const m of MODULES)
  if (m.nameZh) names.set(`${m.name} module`, `${m.nameZh}船只模块`);
for (const c of CURIOS)
  if (c.nameZh) names.set(`${c.name} curio`, `${c.nameZh}珍玩`);
for (const line of TRADE_LINES)
  if (line.nameZh) names.set(`${line.name} line`, `${line.nameZh}商路`);
for (const e of EDICTS)
  if (e.nameZh) names.set(`${e.name}'s Edict`, `${e.nameZh}的敕令`);
for (const worker of WORKER_TYPES)
  if (worker.labelZh)
    names.set(`${worker.label} wage`, `${worker.labelZh}工钱`);

export function entityNameZh(name: string): string | undefined {
  return names.get(name);
}

const fixed: Record<string, string> = {
  "Minimum freight": "最低运费",
  "Minimum freight (Tide Table curio)": "最低运费（潮汐宝图）",
  "Minimum freight (Ride the Wind Talent)": "最低运费（乘风破浪天赋）",
  "Freight line capstone (capped at 10 Gold)": "航运商路压轴加成（封顶10金币）",
  "Silk Road Monopoly module (Silk freight waived)":
    "丝路垄断船只模块（丝绸类货物免运费）",
  "The Salt Commissioner's Edict (freight doubled)": "盐政监察敕令（运费翻倍）",
  "The Salt Commissioner's Edict (halved by Friends Everywhere)":
    "盐政监察敕令（左右逢源使额外运费减半）",
  "Average material cost": "材料平均成本",
  "5% VAT on the margin": "按利润征收5%增值税",
  "Tax Evasion Ledger module (halved)": "避税账本船只模块（减半）",
  "Ledger line capstone (halved)": "账房商路压轴加成（减半）",
  "Half the Duty Talent (halved)": "税负减半天赋（增值税减半）",
  "The Customs Censor's Edict (VAT doubled)": "榷税御史敕令（增值税翻倍）",
  "The Customs Censor's Edict (halved by Friends Everywhere)":
    "榷税御史敕令（左右逢源使额外增值税减半）",
  "Floor at 0 Gold": "最低为零金币",
  "Artisan wage": "匠人工钱",
  "Active boon": "生效福缘",
};

const perUnit: Record<string, string> = {
  unit: "每份",
  Hemp: "每份麻布",
  Silk: "每份丝绸",
  "Hemp or Silk": "每份麻布或丝绸",
  "Porcelain Clay or Copper Ore": "每份瓷土或铜矿",
};

export function priceLabel(label: string, locale: Locale): string {
  if (locale === "en") return label;
  if (Object.hasOwn(fixed, label)) return fixed[label];
  const ship = label.match(/^Ship Level (\d+) discount$/);
  if (ship) return `船只${ship[1]}级折扣`;
  const silk = label.match(
    /^(.+) on Silk, Cotton Clothes, Brocade and Sachet$/,
  );
  if (silk && names.has(silk[1]))
    return `${names.get(silk[1])}（丝绸、布衣、绫罗绸缎和香囊）`;
  const percent = label.match(/^(.+) \((\d+)% off\)$/);
  if (percent && names.has(percent[1]))
    return `${names.get(percent[1])}（减免${percent[2]}%）`;
  const gold = label.match(/^(.+) \((\d+) Gold off(?: per (.+))?\)$/);
  if (gold && names.has(gold[1])) {
    const unit = gold[3] ? perUnit[gold[3]] : "";
    if (unit !== undefined)
      return `${names.get(gold[1])}（${unit}减免${gold[2]}金币）`;
  }
  return names.get(label) ?? "其他价格调整";
}
