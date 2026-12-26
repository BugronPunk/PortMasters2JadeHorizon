import {
  activeEdict,
  boonRerollCost,
  fleetFreeBoonReroll,
  hasOrigin,
} from "@/lib/game/engine";
import { sealBoonRerollCost, sealByLevel, sealRoman } from "@/lib/game/seals";
import type { GameState } from "@/lib/game/types";
import { tn, type Locale } from "./index";
import { EMERGENCY_LOAN_PURSE, type Boon } from "@/lib/game/constants";
import type {
  BoonDraftPool,
  LaterTier,
  ModuleDraftPool,
} from "@/lib/game/engine";

type Named = { name: string; nameZh?: string };

function joinEn(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function joinZh(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join("、")}和${items[items.length - 1]}`;
}

function nameZh(item: Named): string {
  return `「${tn(item, "name", "zh")}」`;
}

// When the tiers not yet open arrive, and how many never arrive at all.
function laterLines(later: LaterTier[], locale: Locale): string[] {
  const zh = locale === "zh";
  const opening = later.filter((t) => t.round !== null && t.count > 0);
  const never = later
    .filter((t) => t.round === null)
    .reduce((n, t) => n + t.count, 0);
  const lines: string[] = [];
  if (opening.length) {
    const parts = opening.map((t) =>
      zh
        ? t.leg !== null
          ? `第 ${t.leg} 航段 ${t.count} 种`
          : `第 ${t.round} 回合 ${t.count} 种`
        : t.leg !== null
          ? `${t.count} in leg ${t.leg}`
          : `${t.count} at round ${t.round}`,
    );
    lines.push(
      zh
        ? `之后还会开放：${parts.join("，")}。`
        : `More open later: ${joinEn(parts)}.`,
    );
  }
  if (never > 0)
    lines.push(
      zh
        ? `另有 ${never} 种在本次航程中不会出现。`
        : `${never} more never ${never === 1 ? "comes" : "come"} up in this voyage.`,
    );
  return lines;
}

export function boonDraftLead(game: GameState, locale: Locale): string {
  const zh = locale === "zh";
  if (!hasOrigin(game, "wind_keeper"))
    return zh
      ? "选择一项福缘，它只在本回合生效。"
      : "Choose one boon. It lasts for this round only.";
  if (game.currentRound >= game.maxRounds)
    return zh
      ? "选择一项福缘，在最后一回合生效。"
      : "Choose one boon for this final round.";
  const next = activeEdict({ ...game, currentRound: game.currentRound + 1 });
  if (next === "ministry_of_rites")
    return zh
      ? "选择一项福缘，仅本回合生效。下回合「礼部传旨」禁止福缘。"
      : "Choose one boon for this round only. The Ministry of Rites forbids boons next round.";
  const lead = zh
    ? "选择一项福缘，它将在本回合与下一回合生效。"
    : "Choose one boon. It lasts for this round and the next.";
  return game.boonChoices.some((b) => b.id === "emergency_loan")
    ? lead +
        (zh ? "紧急钱庄的金币仅发放一次。" : " Emergency Loan pays only once.")
    : lead;
}

export function boonInEffectText(
  game: GameState,
  boon: Boon,
  locale: Locale,
): string {
  if (boon.id === "emergency_loan" && game.windBoonId === boon.id) {
    const gold = boon.modifiers.instant_gold;
    return locale === "zh"
      ? `上回合已获得 ${gold} 金币。本回合仍计入账房商路。`
      : `You received ${gold} Gold last round. This boon still counts toward the Ledger line this round.`;
  }
  return tn(boon, "desc", locale);
}

export function boonSwapText(game: GameState, locale: Locale) {
  const zh = locale === "zh";
  const swapCost = boonRerollCost(game);
  if (game.boonSwapUsed)
    return {
      swapCost,
      swapLabel: zh ? "本回合已换过" : "Boons swapped this round",
      priceNote: null,
    };
  if (fleetFreeBoonReroll(game))
    return {
      swapCost,
      swapLabel: zh ? "换一批（本回合免费）" : "Swap boons, free this round",
      priceNote: zh
        ? "旗语传令让本回合可抽取福缘的船长免费换一次福缘。"
        : "Signal Flags gives each captain drafting this round one free boon swap.",
    };
  if (swapCost === 0)
    return {
      swapCost,
      swapLabel: zh
        ? "换一批（本段首次免费）"
        : "Swap boons, first this leg is free",
      priceNote: zh
        ? "🧭 自由商人每个航段的第一次换福缘免费，之后每次 10 金币。"
        : "🧭 The Free Trader swaps boons free once each leg. After that a swap costs 10 Gold.",
    };
  const whim = sealBoonRerollCost(game.seal) > 0 ? sealByLevel(4) : null;
  const priceNote = whim
    ? zh
      ? `${whim.icon} 玉印${sealRoman(whim.level)}「${tn(whim, "name", locale)}」：每次换福缘都要付 ${swapCost} 金币。`
      : `${whim.icon} Seal ${sealRoman(whim.level)}, ${whim.name}: every boon swap costs ${swapCost} Gold.`
    : null;
  const swapLabel = zh
    ? `换一批（${swapCost} 金币，每回合一次）`
    : `Swap boons, ${swapCost} Gold, once a round`;
  return { swapCost, priceNote, swapLabel };
}

export function boonPoolLines(
  pool: BoonDraftPool,
  locale: Locale,
  swapOpen: boolean,
): string[] {
  const zh = locale === "zh";
  const lines = [
    zh
      ? `本回合可能出现的福缘：${pool.offerable} 种（共 ${pool.total} 种）。`
      : `${pool.offerable} of ${pool.total} boons can come up this round.`,
  ];
  if (pool.waitsForArtisan)
    lines.push(
      zh
        ? `${nameZh(pool.waitsForArtisan)}要等你雇到匠人才会出现。`
        : `${pool.waitsForArtisan.name} waits until an artisan is on your roster.`,
    );
  if (pool.rareLoan)
    lines.push(
      zh
        ? `${nameZh(pool.rareLoan)}除非你手头不足 ${EMERGENCY_LOAN_PURSE} 金币，否则很少出现。`
        : `${pool.rareLoan.name} is rare unless you hold under ${EMERGENCY_LOAN_PURSE} Gold.`,
    );
  if (pool.stillBlowing)
    lines.push(
      zh
        ? `${nameZh(pool.stillBlowing)}仍在生效，因此不会再次出现。`
        : `${pool.stillBlowing.name} is still active and cannot appear again this round.`,
    );
  lines.push(...laterLines(pool.later, locale));
  if (swapOpen)
    lines.push(
      zh
        ? "换一批时只会抽出刚才没有出现的福缘。"
        : "A swap deals boons you were not just offered.",
    );
  return lines;
}

export function modulePoolLines(
  pool: ModuleDraftPool,
  locale: Locale,
): string[] {
  const zh = locale === "zh";
  const lines = [
    zh
      ? `本回合可能出现的船只模块：${pool.offerable} 种（共 ${pool.total} 种）。`
      : `${pool.offerable} of ${pool.total} modules can come up this round.`,
  ];
  if (pool.installed.length)
    lines.push(
      zh
        ? `本次抽取不含已装备的船只模块：${joinZh(pool.installed.map(nameZh))}。`
        : `Installed modules are excluded from this draft: ${joinEn(pool.installed.map((m) => m.name))}.`,
    );
  const locks = pool.daily
    ? [...pool.renownLocked, ...pool.later.flatMap((t) => t.renownLocked)]
    : pool.renownLocked;
  const levels = [...new Set(locks.map((r) => r.level))].sort((a, b) => a - b);
  if (pool.daily && levels.length) {
    const mods = locks.map((r) => r.module);
    lines.push(
      zh
        ? `每日航程对所有船长一视同仁，只抽取人人都已开放的船只模块，因此不会出现：${joinZh(mods.map(nameZh))}。`
        : `A Daily Voyage deals only the modules open to every captain, so ${mods.length === 1 ? "this stays" : "these stay"} ashore: ${joinEn(mods.map((m) => m.name))}.`,
    );
  } else if (levels.length) {
    const parts = levels.map((level) => {
      const mods = locks.filter((r) => r.level === level).map((r) => r.module);
      return zh
        ? `${joinZh(mods.map(nameZh))}在名望 ${level} 级开放`
        : `${joinEn(mods.map((m) => m.name))} ${mods.length === 1 ? "opens" : "open"} at Renown ${level}`;
    });
    lines.push(zh ? `${parts.join("。")}。` : `${parts.join(". ")}.`);
  }
  const opening = pool.later.map((t) => ({
    ...t,
    count: t.count - t.renownLocked.length,
  }));
  lines.push(...laterLines(opening, locale));
  if (!pool.daily) {
    for (const tier of pool.later) {
      for (const { module, level } of tier.renownLocked)
        lines.push(
          zh
            ? `第 ${tier.leg} 航段的${nameZh(module)}还需名望 ${level} 级。`
            : `${module.name} in leg ${tier.leg} also requires Renown ${level}.`,
        );
    }
  }
  return lines;
}

// One paragraph from the lines: English sentences take a space between them,
// Chinese sentences close on their own full stop and take none.
export function joinPoolLines(lines: string[], locale: Locale): string {
  return lines.join(locale === "zh" ? "" : " ");
}
