"use client";

import type { LogLine } from "@/lib/game/logEntry";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { chooseCurio, startCharting } from "@/lib/game/engine";
import { curioById, type Curio } from "@/lib/game/constants";
import type { GameContext, GameState } from "@/lib/game/types";
import { useLocale, tn } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { TradeLineBadge } from "../TradeLineBadge";
import { Term } from "../../Term";

// [HORIZON 04] The curios an Imperial Assessment pass leaves on the
// assessor's tray, three or two under Seal VII. One is kept for the rest of
// the voyage; every curio in the offer leaves the deck with the choice, so a
// voyage never repeats an offer. Personal like ModuleDraft, not a room
// checkpoint: each captain draws from their own seeded deck.
// [HORIZON 07] The Pilgrim opens the voyage on the same screen with two
// pieces instead of three, and the choice leads to the Sea Chart rather
// than the Shipyard, since nothing has been sailed yet.
export function CurioDraft({
  game,
  act,
  ctx,
}: {
  game: GameState;
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
  ctx: GameContext;
}) {
  const { locale } = useLocale();
  const picks = game.curioChoices
    .map((id) => curioById(id))
    .filter((c): c is Curio => Boolean(c));
  const pilgrim = game.originCurioDraft;
  // Seal VII trims the tray to two, and a nearly empty deck can leave one,
  // so the farewell counts what is really on screen rather than assume three.
  const offerCount = picks.length;

  if (picks.length === 0) {
    // A save that landed here without an offer (a damaged save, or a reload
    // after the choice was already taken) must not strand the captain on a
    // blank screen; the Shipyard is the next phase either way, except for
    // the Pilgrim, whose choice opens the chart.
    return (
      <div className="max-w-2xl mx-auto text-center">
        <div className="text-2xl font-bold mb-1">
          {pilgrim
            ? locale === "zh"
              ? "🏺 香客之玉"
              : "🏺 The Pilgrim's Jade"
            : locale === "zh"
              ? "🏺 玉制珍玩抽选"
              : "🏺 Jade Curios"}
        </div>
        <p className="text-sm text-muted-foreground mb-4">
          {locale === "zh" ? (
            `御史的托盘已空。请继续前往${pilgrim ? "海图" : "船坞"}。`
          ) : (
            <>
              The assessor&apos;s tray is empty. Continue to the{" "}
              {pilgrim ? "Sea Chart" : "Shipyard"}.
            </>
          )}
        </p>
        <Button
          className="pm-grad-emerald text-white rounded-xl"
          onClick={() =>
            act((g, l) => {
              if (g.originCurioDraft) {
                g.originCurioDraft = false;
                startCharting(g, l, ctx);
              } else {
                g.phase = 4;
              }
            })
          }
        >
          {pilgrim
            ? locale === "zh"
              ? "⏭️ 前往海图"
              : "⏭️ Continue to the Sea Chart"
            : locale === "zh"
              ? "⏭️ 前往船坞"
              : "⏭️ Continue to the Shipyard"}
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto text-center">
      <div className="text-2xl font-bold mb-1">
        {pilgrim
          ? locale === "zh"
            ? "🏺 香客之玉"
            : "🏺 The Pilgrim's Jade"
          : locale === "zh"
            ? "🏺 珍玩抽选"
            : "🏺 Curio Draft"}
      </div>
      <p className="text-sm text-muted-foreground mb-4">
        {pilgrim
          ? uiString("curio_pilgrim", locale)
          : uiString("curio_stays", locale)}
      </p>
      {/* The tray holds two or three pieces, and a nearly empty deck can
          leave one. The row centers whatever is on it. */}
      <motion.div
        className="flex flex-wrap justify-center gap-4"
        initial="hidden"
        animate="visible"
        variants={{
          hidden: {},
          visible: { transition: { staggerChildren: 0.06 } },
        }}
      >
        {picks.map((c) => (
          <motion.div
            key={c.id}
            variants={{
              hidden: { opacity: 0, y: 16 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.22, ease: "easeOut" },
              },
            }}
            whileHover={{ y: -6 }}
            className={`pm-glass rounded-2xl p-5 flex flex-col items-center text-center border border-teal-500/20 w-full ${
              pilgrim || offerCount === 2
                ? "sm:w-[calc((100%_-_1rem)/2)]"
                : "sm:w-[calc((100%_-_2rem)/3)]"
            }`}
          >
            <div className="text-5xl mb-2">{c.icon}</div>
            <div className="font-semibold mb-1">
              <Term term={c.name}>{tn(c, "name", locale)}</Term>
            </div>
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground/70 mb-2">
              <TradeLineBadge
                game={game}
                line={c.line}
                className="normal-case tracking-wide"
              />
              {!c.line && uiString("curio", locale)}
            </div>
            <div className="text-xs text-muted-foreground leading-relaxed flex-1 mb-4">
              {tn(c, "desc", locale)}
            </div>
            <Button
              className="pm-grad-gold text-amber-950 font-semibold rounded-xl w-full"
              onClick={() => act((g, l) => chooseCurio(g, c.id, l, ctx))}
            >
              {locale === "zh" ? "🏺 选此玉制珍玩" : "🏺 Take this Curio"}
            </Button>
          </motion.div>
        ))}
      </motion.div>
      <p className="text-[11px] text-muted-foreground mt-4">
        {uiString("curio_choose_hint", locale)}
      </p>
    </div>
  );
}
