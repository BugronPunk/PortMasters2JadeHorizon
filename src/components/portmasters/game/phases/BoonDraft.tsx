"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import type { Act } from "@/lib/useGameSession";
import { Button } from "@/components/ui/button";
import {
  boonDraftPool,
  canPay,
  boonRerollCost,
  hasOrigin,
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
import {
  ActionBar,
  DraftCard,
  DraftRow,
  ForwardButton,
  PhaseHeader,
  PhaseMoment,
  PhaseWaiting,
  StageNote,
  type PhaseSync,
} from "./PhaseShared";

export function BoonDraft({
  game,
  ctx,
  act,
  phaseSync,
  members,
}: {
  game: GameState;
  ctx: GameContext;
  act: Act;
  phaseSync: PhaseSync;
  members: PublicUser[];
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const picks = game.boonChoices;
  // A swap deals new cards, and one that is gone is no longer the choice.
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = picks.find((b) => b.id === picked);
  // This is the screen the user specifically called out for a visible
  // ready indicator: once a captain locks in a boon, swap the picker for
  // the same "x/y ready" readout everyone else gets, rather than leaving
  // a now meaningless set of cards on screen.
  if (phaseSync.waiting) {
    const emptyDraft = picks.length === 0;
    return (
      <PhaseWaiting
        icon={emptyDraft ? "🏯" : "🧭"}
        title={
          emptyDraft
            ? zh
              ? "礼部谕令"
              : "The Ministry of Rites"
            : zh
              ? "福缘已锁定"
              : "Boon Locked In"
        }
        lead={
          zh
            ? "等待其余船长准备就绪。"
            : "Waiting for every captain to get ready."
        }
        phaseSync={phaseSync}
        members={members}
        backLabel={
          emptyDraft
            ? zh
              ? "取消就绪"
              : "Cancel ready"
            : zh
              ? "重新选择福缘"
              : "Choose a different Boon"
        }
      />
    );
  }
  // The Free Trader's first reroll each leg costs nothing, so
  // the button's affordability and its price both read the engine's figure.
  const swapCost = boonRerollCost(game);
  const canSwap = !game.boonSwapUsed && canPay(game, swapCost);
  // A Classic voyage always charges 10 Gold. When a Horizon
  // price differs, say why: Seal IV sets every swap at its own price, and
  // the Free Trader's first swap each leg is free.
  const whim = sealBoonRerollCost(game.seal) > 0 ? sealByLevel(4) : null;
  const priceNote = game.boonSwapUsed
    ? null
    : whim
      ? zh
        ? `${whim.icon} 玉印${sealRoman(whim.level)}「${whim.nameZh}」：每次换福缘都要付 ${swapCost} 金币。`
        : `${whim.icon} Seal ${sealRoman(whim.level)}, ${whim.name}: every boon swap costs ${swapCost} Gold.`
      : swapCost === 0
        ? zh
          ? "🧭 自由商人每个航段的第一次换福缘免费，之后每次 10 金币。"
          : "🧭 The Free Trader swaps boons free once each leg. After that a swap costs 10 Gold."
        : null;
  // The Ministry of Rites Edict forbids boons this round and
  // empties the draft. Without a way past it the captain would sit in front
  // of three empty slots forever.
  if (picks.length === 0) {
    return (
      <PhaseMoment
        icon="🏯"
        title={zh ? "礼部谕令" : "The Ministry of Rites"}
        lead={
          zh
            ? "朝廷敕令，本回合不可抽取福缘。继续前行。"
            : "By imperial order no boon may be drafted this round. Sail on."
        }
      >
        <ReadyBar ready={phaseSync.ready} members={members} />
        <ForwardButton
          onClick={() => phaseSync.markReady((g, l) => skipBoon(g, ctx, l))}
        >
          {uiString("no_boon", locale)}
        </ForwardButton>
      </PhaseMoment>
    );
  }
  return (
    <div className="pm-phase">
      <PhaseHeader
        title={zh ? "福缘罗盘" : "The Navigator's Compass"}
        lead={
          hasOrigin(game, "wind_keeper")
            ? zh
              ? "选择一项福缘，它将在本回合与下一回合生效。"
              : "Choose one boon. It lasts for this round and the next."
            : zh
              ? "选择一项福缘，它只在本回合生效。"
              : "Choose one boon. It lasts for this round only."
        }
      >
        <Button
          size="tool"
          variant="ink"
          disabled={!canSwap}
          onClick={() => act((g, l) => swapBoonChoices(g, l))}
        >
          <RefreshCw aria-hidden />
          {game.boonSwapUsed
            ? zh
              ? "本回合已换过"
              : "Boons swapped this round"
            : swapCost === 0
              ? zh
                ? "换一批（本段首次免费）"
                : "Swap boons, first this leg is free"
              : zh
                ? `换一批（${swapCost} 金币，每回合一次）`
                : `Swap boons, ${swapCost} Gold, once a round`}
        </Button>
      </PhaseHeader>
      <DraftRow>
        {picks.map((b) => (
          <DraftCard
            key={b.id}
            icon={b.icon}
            title={<Term term={b.name}>{tn(b, "name", locale)}</Term>}
            badge={<TradeLineBadge game={game} line={b.line} />}
            selected={b.id === chosen?.id}
            onSelect={() => setPicked(b.id)}
          >
            {tn(b, "desc", locale)}
          </DraftCard>
        ))}
      </DraftRow>
      {/* What this draft can deal and why the rest is missing: a short pool
          is a rule of the voyage, and the swap only ever deals boons the
          captain was not just offered. */}
      <StageNote>
        {priceNote && <p>{priceNote}</p>}
        <p>
          {joinPoolLines(
            boonPoolLines(boonDraftPool(game), locale, !game.boonSwapUsed),
            locale,
          )}
        </p>
      </StageNote>
      <ActionBar
        note={chosen ? undefined : zh ? "请先选择一项" : "Choose one boon"}
      >
        <ReadyBar ready={phaseSync.ready} members={members} />
        <ForwardButton
          disabled={!chosen}
          onClick={() =>
            chosen &&
            phaseSync.markReady((g, l) => selectBoon(g, ctx, chosen.id, l))
          }
        >
          {chosen
            ? zh
              ? `锁定${tn(chosen, "name", locale)}`
              : `Lock in ${chosen.name}`
            : zh
              ? "锁定福缘"
              : "Lock In Boon"}
        </ForwardButton>
      </ActionBar>
    </div>
  );
}
