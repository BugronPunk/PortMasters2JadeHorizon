"use client";

import type { LogLine } from "@/lib/game/logEntry";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import {
  boonDraftPool,
  canPay,
  boonRerollCost,
  selectBoon,
  skipBoon,
  swapBoonChoices,
} from "@/lib/game/engine";
import type { GameContext, GameState } from "@/lib/game/types";
import { sealBoonRerollCost, sealByLevel, sealRoman } from "@/lib/game/seals";
import type { PublicUser } from "@/lib/api";
import { useLocale, tn } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { boonPoolLines, joinPoolLines } from "@/lib/i18n/draftPoolText";
import { ReadyBar } from "../ReadyBar";
import { TradeLineBadge } from "../TradeLineBadge";
import { Term } from "../../Term";
import type { PhaseSync } from "./PhaseShared";

export function BoonDraft({
  game,
  ctx,
  act,
  phaseSync,
  members,
}: {
  game: GameState;
  ctx: GameContext;
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
  phaseSync: PhaseSync;
  members: PublicUser[];
}) {
  const { locale } = useLocale();
  const picks = game.boonChoices;
  // This is the screen the user specifically called out for a visible
  // ready indicator: once a captain locks in a boon, swap the picker for
  // the same "x/y ready" readout everyone else gets, rather than leaving
  // a now meaningless set of cards on screen.
  if (phaseSync.waiting) {
    const emptyDraft = picks.length === 0;
    return (
      <div className="max-w-md mx-auto text-center py-10">
        <div className="text-2xl font-bold mb-1 pm-text-gold">
          {emptyDraft
            ? locale === "zh"
              ? "🏯 礼部谕令"
              : "🏯 The Ministry of Rites"
            : locale === "zh"
              ? "🧭 福缘已锁定"
              : "🧭 Boon Locked In"}
        </div>
        <p className="text-sm text-muted-foreground mb-5">
          {locale === "zh"
            ? "等待其余船长准备就绪。"
            : "Waiting for every captain to get ready."}
        </p>
        <ReadyBar
          ready={phaseSync.ready}
          members={members}
          className="justify-center mb-5"
        />
        <Button
          variant="secondary"
          className="rounded-xl"
          onClick={phaseSync.cancelReady}
        >
          {emptyDraft
            ? locale === "zh"
              ? "↩️ 取消就绪"
              : "↩️ Cancel ready"
            : locale === "zh"
              ? "↩️ 重新选择福缘"
              : "↩️ Choose a different Boon"}
        </Button>
      </div>
    );
  }
  // [HORIZON 07] The Free Trader's first reroll each leg costs nothing, so
  // the button's affordability and its price both read the engine's figure.
  const swapCost = boonRerollCost(game);
  const canSwap = !game.boonSwapUsed && canPay(game, swapCost);
  // [HORIZON 07, 08] A Classic voyage always charges 10 Gold. When a Horizon
  // price differs, say why: Seal IV sets every swap at its own price, and
  // the Free Trader's first swap each leg is free.
  const whim = sealBoonRerollCost(game.seal) > 0 ? sealByLevel(4) : null;
  const priceNote = game.boonSwapUsed
    ? null
    : whim
      ? locale === "zh"
        ? `${whim.icon} 玉印${sealRoman(whim.level)}「${whim.nameZh}」：每次换福缘都要付 ${swapCost} 金币。`
        : `${whim.icon} Seal ${sealRoman(whim.level)}, ${whim.name}: every boon swap costs ${swapCost} Gold.`
      : swapCost === 0
        ? locale === "zh"
          ? "🧭 自由商人每个航段的第一次换福缘免费，之后每次 10 金币。"
          : "🧭 The Free Trader swaps boons free once each leg. After that a swap costs 10 Gold."
        : null;
  // [HORIZON 03] The Ministry of Rites edict forbids boons this round and
  // empties the draft. Without a way past it the captain would sit in front
  // of three empty slots forever.
  if (picks.length === 0) {
    return (
      <div className="max-w-md mx-auto text-center py-10">
        <div className="text-2xl font-bold mb-1 pm-text-gold">
          {locale === "zh" ? "🏯 礼部谕令" : "🏯 The Ministry of Rites"}
        </div>
        <p className="text-sm text-muted-foreground mb-5">
          {locale === "zh"
            ? "朝廷敕令，本回合不可抽取福缘。继续前行。"
            : "By imperial order no boon may be drafted this round. Sail on."}
        </p>
        <Button
          className="pm-grad-emerald text-white rounded-xl"
          onClick={() => phaseSync.markReady((g, l) => skipBoon(g, ctx, l))}
        >
          ⏭️ {uiString("no_boon", locale)}
        </Button>
      </div>
    );
  }
  return (
    <div className="max-w-4xl mx-auto text-center py-2">
      <div className="text-2xl font-bold mb-1 pm-text-gold">
        {locale === "zh" ? "🧭 福缘罗盘" : "🧭 The Navigator's Compass"}
      </div>
      <p className="text-sm text-muted-foreground mb-2">
        {uiString("pick_boon", locale)}
      </p>
      {/* [HORIZON 01] A solo captain has no one to wait for, so the ready
          readout would only ever say 0 of 1. */}
      {!game.solo && (
        <ReadyBar
          ready={phaseSync.ready}
          members={members}
          className="justify-center mb-3"
        />
      )}
      <div className="flex justify-center mb-4">
        <Button
          size="sm"
          variant="secondary"
          className="rounded-lg"
          disabled={!canSwap}
          onClick={() => act((g, l) => swapBoonChoices(g, l))}
        >
          {game.boonSwapUsed
            ? locale === "zh"
              ? "✅ 本回合已换过"
              : "✅ Boons Swapped This Round"
            : swapCost === 0
              ? locale === "zh"
                ? "🔄 换一批（本段首次免费）"
                : "🔄 Swap Boons (free, first this leg)"
              : locale === "zh"
                ? `🔄 换一批（${swapCost}💰，每回合一次）`
                : `🔄 Swap Boons (${swapCost}💰, 1 use/round)`}
        </Button>
      </div>
      {/* What this draft can deal and why the rest is missing: a short pool
          is a rule of the voyage, and the swap only ever deals boons the
          captain was not just offered. */}
      <div className="-mt-2 mb-4 space-y-1 text-xs text-muted-foreground">
        {priceNote && <p>{priceNote}</p>}
        <p className="mx-auto max-w-2xl pm-wrap">
          {joinPoolLines(
            boonPoolLines(boonDraftPool(game), locale, !game.boonSwapUsed),
            locale,
          )}
        </p>
      </div>
      <motion.div
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
        initial="hidden"
        animate="visible"
        variants={{
          hidden: {},
          visible: { transition: { staggerChildren: 0.06 } },
        }}
      >
        {picks.map((b) => (
          <motion.div
            key={b.id}
            variants={{
              hidden: { opacity: 0, y: 16 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.22, ease: "easeOut" },
              },
            }}
            whileHover={{ y: -6 }}
            className="pm-glass rounded-2xl p-5 flex flex-col items-center text-center border border-amber-500/20"
          >
            <div className="text-5xl mb-2">{b.icon}</div>
            <div className="font-semibold text-foreground mb-2">
              <Term term={b.name}>{tn(b, "name", locale)}</Term>
            </div>
            <TradeLineBadge game={game} line={b.line} className="mb-2" />
            <div className="text-xs text-muted-foreground leading-relaxed flex-1 mb-4">
              {tn(b, "desc", locale)}
            </div>
            <Button
              className="pm-grad-gold text-amber-950 font-semibold rounded-xl w-full h-auto min-h-10 px-1 py-1.5 whitespace-normal break-keep"
              onClick={() =>
                phaseSync.markReady((g, l) => selectBoon(g, ctx, b.id, l))
              }
            >
              {locale === "zh" ? "🔒 锁定福缘" : "🔒 Lock In Boon"}
            </Button>
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}
