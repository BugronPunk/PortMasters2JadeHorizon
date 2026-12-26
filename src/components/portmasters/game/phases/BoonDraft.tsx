"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import type { Act } from "@/lib/useGameSession";
import { Button } from "@/components/ui/button";
import {
  boonDraftPool,
  boonDraftSize,
  canPay,
  selectBoon,
  skipBoon,
  swapBoonChoices,
} from "@/lib/game/engine";
import type { GameContext, GameState } from "@/lib/game/types";
import type { PublicUser } from "@/lib/api";
import { useLocale, tn } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import {
  boonDraftLead,
  boonPoolLines,
  boonSwapText,
  joinPoolLines,
} from "@/lib/i18n/draftPoolText";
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
  const picks = boonDraftSize(game) === 0 ? [] : game.boonChoices;
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = picks.find((b) => b.id === picked);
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
  const { swapCost, priceNote, swapLabel } = boonSwapText(game, locale);
  const canSwap = !game.boonSwapUsed && canPay(game, swapCost);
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
        lead={boonDraftLead(game, locale)}
      >
        <Button
          size="tool"
          variant="ink"
          disabled={!canSwap}
          onClick={() => act((g, l) => swapBoonChoices(g, l))}
        >
          <RefreshCw aria-hidden />
          {swapLabel}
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
            phaseSync.markReady(
              (g, l) => selectBoon(g, ctx, chosen.id, l),
              undefined,
              chosen.id,
            )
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
