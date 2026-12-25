// The note on the boon and module drafts that says what the
// draft can deal this round and why everything else is missing. The engine
// reports the pool (boonDraftPool, moduleDraftPool in engine/boons.ts); this
// module only words it, so the two screens and their tests read one source.
import type { Locale } from "./index";
import { EMERGENCY_LOAN_PURSE } from "@/lib/game/constants";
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
  return `「${item.nameZh ?? item.name}」`;
}

// When the tiers not yet open arrive, and how many never arrive at all.
function laterLines(later: LaterTier[], locale: Locale): string[] {
  const zh = locale === "zh";
  const opening = later.filter((t) => t.round !== null);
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
        : `${never} more never come up in this voyage.`,
    );
  return lines;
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
        : `${pool.stillBlowing.name} still blows, so it is not offered again.`,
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
        ? `已装备的船只模块不会再出现：${joinZh(pool.installed.map(nameZh))}。`
        : `Installed modules are never offered: ${joinEn(pool.installed.map((m) => m.name))}.`,
    );
  const levels = [...new Set(pool.renownLocked.map((r) => r.level))].sort(
    (a, b) => a - b,
  );
  if (pool.daily && levels.length) {
    const mods = pool.renownLocked.map((r) => r.module);
    lines.push(
      zh
        ? `每日航程对所有船长一视同仁，只抽取人人都已开放的船只模块，因此不会出现：${joinZh(mods.map(nameZh))}。`
        : `A Daily Voyage deals only the modules open to every captain, so these stay ashore: ${joinEn(mods.map((m) => m.name))}.`,
    );
  } else if (levels.length) {
    const parts = levels.map((level) => {
      const mods = pool.renownLocked
        .filter((r) => r.level === level)
        .map((r) => r.module);
      return zh
        ? `${joinZh(mods.map(nameZh))}在名望 ${level} 级开放`
        : `${joinEn(mods.map((m) => m.name))} ${mods.length === 1 ? "opens" : "open"} at Renown ${level}`;
    });
    lines.push(zh ? `${parts.join("；")}。` : `${parts.join("; ")}.`);
  }
  lines.push(...laterLines(pool.later, locale));
  return lines;
}

// One paragraph from the lines: English sentences take a space between them,
// Chinese sentences close on their own full stop and take none.
export function joinPoolLines(lines: string[], locale: Locale): string {
  return lines.join(locale === "zh" ? "" : " ");
}
