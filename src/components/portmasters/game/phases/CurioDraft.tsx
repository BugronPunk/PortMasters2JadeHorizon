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

// The curios an Imperial Assessment pass leaves on the
// assessor's tray, three or two under Seal VII. One is kept for the rest of
// the voyage; every curio in the offer leaves the deck with the choice, so a
// voyage never repeats an offer. Personal like ModuleDraft, not a room
// checkpoint: each captain draws from their own seeded deck.
// The Pilgrim opens the voyage on the same screen with two
// pieces instead of three, and the choice leads to the Sea Chart rather
// than the Shipyard, since nothing has been sailed yet. The Fallen Prince
// sees the pieces already aboard and hands one of them over.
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
    // A save that landed here without an offer (a damaged save, or a reload
    // after the choice was already taken) must not strand the captain on a
    // blank screen; the Shipyard is the next phase either way, except for
    // the Pilgrim, whose choice opens the chart.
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
        lead={
          zh
            ? `考核使的托盘已空。请继续前往${pilgrim ? "海图" : "船坞"}。`
            : `The assessor's tray is empty. Continue to the ${pilgrim ? "Sea Chart" : "Shipyard"}.`
        }
      >
        <ForwardButton
          next={null}
          onClick={() =>
            act((g, l) => {
              if (g.originCurioDraft) finishOriginDraft(g, l, ctx);
              else g.phase = 4;
            })
          }
        >
          {pilgrim
            ? zh
              ? "前往海图"
              : "Continue to the Sea Chart"
            : zh
              ? "前往船坞"
              : "Continue to the Shipyard"}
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
      {/* The tray holds two or three pieces, and a nearly empty deck can
          leave one. */}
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
