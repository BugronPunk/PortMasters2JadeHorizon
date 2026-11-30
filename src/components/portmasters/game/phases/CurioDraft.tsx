"use client";

import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { chooseCurio, startCharting } from "@/lib/game/engine";
import { curioById, type Curio } from "@/lib/game/constants";
import type { GameContext, GameState } from "@/lib/game/types";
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
  act: (fn: (g: GameState, logs: string[]) => void) => void;
  ctx: GameContext;
}) {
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
          {pilgrim ? "🏺 The Pilgrim's Jade" : "🏺 Jade Curios"}
        </div>
        <p className="text-sm text-muted-foreground mb-4">
          The assessor&apos;s tray is empty. Continue to the{" "}
          {pilgrim ? "Sea Chart" : "Shipyard"}.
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
            ? "⏭️ Continue to the Sea Chart"
            : "⏭️ Continue to the Shipyard"}
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto text-center">
      <div className="text-2xl font-bold mb-1">
        {pilgrim ? "🏺 The Pilgrim's Jade" : "🏺 Jade Curios"}
      </div>
      <p className="text-sm text-muted-foreground mb-4">
        {pilgrim
          ? "Two jade pieces from the temple's own shelf. Choose one to carry for the whole voyage; the other stays behind."
          : offerCount === 1
            ? "A duty well done. This curio is yours to keep for the rest of the voyage."
            : offerCount === 2
              ? "A duty well done. Choose one curio to keep for the rest of the voyage. The other curio leaves the deck for good."
              : "A duty well done. Choose one curio to keep for the rest of the voyage. The other two leave the deck for good."}
      </p>
      <motion.div
        className={
          pilgrim || offerCount === 2
            ? "grid grid-cols-1 sm:grid-cols-2 gap-4"
            : "grid grid-cols-1 sm:grid-cols-3 gap-4"
        }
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
            className="pm-glass rounded-2xl p-5 flex flex-col items-center text-center border border-teal-500/20"
          >
            <div className="text-5xl mb-2">{c.icon}</div>
            <div className="font-semibold mb-1">
              <Term term={c.name}>{c.name}</Term>
            </div>
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground/70 mb-2">
              <TradeLineBadge
                game={game}
                line={c.line}
                className="normal-case tracking-wide"
              />
              {!c.line && "Jade Curio"}
            </div>
            <div className="text-xs text-muted-foreground leading-relaxed flex-1 mb-4">
              {c.desc}
            </div>
            <Button
              className="pm-grad-gold text-amber-950 font-semibold rounded-xl w-full"
              onClick={() => act((g, l) => chooseCurio(g, c.id, l, ctx))}
            >
              🏺 Take this Curio
            </Button>
          </motion.div>
        ))}
      </motion.div>
      <p className="text-[11px] text-muted-foreground mt-4">
        {pilgrim
          ? "The other piece is gone for good. Choose what this voyage needs."
          : offerCount === 1
            ? "Choose what this voyage needs."
            : offerCount === 2
              ? "The other curio is gone for good. Choose what this voyage needs."
              : "The other two are gone for good. Choose what this voyage needs."}
      </p>
    </div>
  );
}
