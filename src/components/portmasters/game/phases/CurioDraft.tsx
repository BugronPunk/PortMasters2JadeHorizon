"use client";

import { useState } from "react";
import type { Act } from "@/lib/useGameSession";
import { chooseCurio, finishOriginDraft } from "@/lib/game/engine";
import { curioById, type Curio } from "@/lib/game/constants";
import type { GameContext, GameState } from "@/lib/game/types";
import { useLocale, tn } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { Pill } from "../../shared";
import { TradeLineBadge } from "../TradeLineBadge";
import { Term } from "../../Term";
import {
  ActionBar,
  DraftCard,
  DraftRow,
  ForwardButton,
  PhaseHeader,
  PhaseMoment,
  StageNote,
} from "./PhaseShared";

export function CurioDraft({
  game,
  act,
  ctx,
}: {
  game: GameState;
  act: Act;
  ctx: GameContext;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const picks = game.curioChoices
    .map((id) => curioById(id))
    .filter((c): c is Curio => Boolean(c));
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = picks.find((c) => c.id === picked);
  const pilgrim = game.originCurioDraft;
  const tribute = game.curioTribute;

  if (picks.length === 0) {
    return (
      <PhaseMoment
        icon="🏺"
        title={
          pilgrim
            ? zh
              ? "香客之玉"
              : "The Pilgrim's Jade"
            : zh
              ? "玉制珍玩抽选"
              : "Jade Curios"
        }
        lead={zh ? "暂无可选珍玩。" : "No Curios are available."}
      >
        <ForwardButton
          onClick={() =>
            act((g, l) => {
              if (g.phase !== "curio_draft") return;
              if (g.originCurioDraft) finishOriginDraft(g, l, ctx);
              else {
                g.curioTribute = false;
                g.phase = 4;
              }
            })
          }
        >
          {uiString("continue", locale)}
        </ForwardButton>
      </PhaseMoment>
    );
  }

  return (
    <div className="pm-phase">
      <PhaseHeader
        title={
          pilgrim
            ? zh
              ? "香客之玉"
              : "The Pilgrim's Jade"
            : tribute
              ? zh
                ? "交出珍玩"
                : "The Court's Price"
              : zh
                ? "珍玩抽选"
                : "Curio Draft"
        }
        lead={uiString(
          pilgrim ? "curio_pilgrim" : tribute ? "curio_tribute" : "curio_stays",
          locale,
        )}
      />
      <DraftRow>
        {picks.map((c) => (
          <DraftCard
            key={c.id}
            icon={c.icon}
            title={<Term term={c.name}>{tn(c, "name", locale)}</Term>}
            badge={
              c.line ? (
                <TradeLineBadge game={game} line={c.line} />
              ) : (
                <Pill>{uiString("curio", locale)}</Pill>
              )
            }
            selected={c.id === chosen?.id}
            onSelect={() => setPicked(c.id)}
          >
            {tn(c, "desc", locale)}
          </DraftCard>
        ))}
      </DraftRow>
      {!tribute && (
        <StageNote>
          <p>{uiString("curio_choose_hint", locale)}</p>
        </StageNote>
      )}
      <ActionBar
        note={chosen ? undefined : zh ? "请先选择一件" : "Choose one piece"}
      >
        <ForwardButton
          disabled={!chosen}
          onClick={() =>
            chosen && act((g, l) => chooseCurio(g, chosen.id, l, ctx))
          }
        >
          {tribute
            ? zh
              ? `交出${chosen ? tn(chosen, "name", locale) : "一件珍玩"}`
              : `Hand over ${chosen ? chosen.name : "a Curio"}`
            : zh
              ? `选取${chosen ? tn(chosen, "name", locale) : "一件珍玩"}`
              : `Take ${chosen ? chosen.name : "a Curio"}`}
        </ForwardButton>
      </ActionBar>
    </div>
  );
}
