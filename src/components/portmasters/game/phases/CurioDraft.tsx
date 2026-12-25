"use client";

import type { Act } from "@/lib/useGameSession";
import { Button } from "@/components/ui/button";
import { chooseCurio, finishOriginDraft } from "@/lib/game/engine";
import { curioById, type Curio } from "@/lib/game/constants";
import type { GameContext, GameState } from "@/lib/game/types";
import { useLocale, tn } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { Pill } from "../../shared";
import { TradeLineBadge } from "../TradeLineBadge";
import { Term } from "../../Term";
import {
  ChoiceCard,
  ChoiceRow,
  ForwardButton,
  PhaseHeader,
  PhaseMark,
} from "./PhaseShared";

// [HORIZON 04] The curios an Imperial Assessment pass leaves on the
// assessor's tray, three or two under Seal VII. One is kept for the rest of
// the voyage; every curio in the offer leaves the deck with the choice, so a
// voyage never repeats an offer. Personal like ModuleDraft, not a room
// checkpoint: each captain draws from their own seeded deck.
// [HORIZON 07] The Pilgrim opens the voyage on the same screen with two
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
  const pilgrim = game.originCurioDraft;
  const tribute = game.curioTribute;

  if (picks.length === 0) {
    // A save that landed here without an offer (a damaged save, or a reload
    // after the choice was already taken) must not strand the captain on a
    // blank screen; the Shipyard is the next phase either way, except for
    // the Pilgrim, whose choice opens the chart.
    return (
      <div className="pm-phase pm-phase-center">
        <PhaseMark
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
        />
        <ForwardButton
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
      </div>
    );
  }

  return (
    <div className="pm-phase">
      <PhaseHeader
        icon="🏺"
        tone="gold"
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
        hint={uiString(
          pilgrim ? "curio_pilgrim" : tribute ? "curio_tribute" : "curio_stays",
          locale,
        )}
      />
      {/* The tray holds two or three pieces, and a nearly empty deck can
          leave one. The row centers whatever is on it. */}
      <ChoiceRow>
        {picks.map((c) => (
          <ChoiceCard
            key={c.id}
            icon={c.icon}
            tone="teal"
            title={<Term term={c.name}>{tn(c, "name", locale)}</Term>}
            badge={
              c.line ? (
                <TradeLineBadge game={game} line={c.line} />
              ) : (
                <Pill>{uiString("curio", locale)}</Pill>
              )
            }
            action={
              <Button
                variant={tribute ? "secondary" : "gold"}
                className="w-full"
                onClick={() => act((g, l) => chooseCurio(g, c.id, l, ctx))}
              >
                {tribute
                  ? zh
                    ? "交出这件"
                    : "Hand this over"
                  : zh
                    ? "选此玉制珍玩"
                    : "Take this Curio"}
              </Button>
            }
          >
            <p>{tn(c, "desc", locale)}</p>
          </ChoiceCard>
        ))}
      </ChoiceRow>
      {!tribute && (
        <p className="pm-wrap text-xs text-muted-foreground">
          {uiString("curio_choose_hint", locale)}
        </p>
      )}
    </div>
  );
}
