"use client";

import type { LogLine } from "@/lib/game/logEntry";
import { useLayoutEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { GameContext, GameState } from "@/lib/game/types";
import type { PublicUser } from "@/lib/api";
import type { VoyageCompleteEvent } from "@/lib/realtime";
import type { CaptainLegacySummary } from "@/lib/game/legacy";
import type { Aid, Backing, Barter, PhaseSync } from "./phases/PhaseShared";
import { Welcome } from "./phases/Welcome";
import { SeaChart } from "./phases/SeaChart";
import { BoonDraft } from "./phases/BoonDraft";
import { Purchase } from "./phases/Purchase";
import { BarterPhase } from "./phases/BarterPhase";
import { WorkerMgmt } from "./phases/WorkerMgmt";
import { Orders } from "./phases/Orders";
import { Settlement } from "./phases/Settlement";
import { Shipyard, ModuleDraft, ModuleSwap } from "./phases/Shipyard";
import { CurioDraft } from "./phases/CurioDraft";
import { Bankruptcy } from "./phases/Bankruptcy";
import { Endgame } from "./phases/Endgame";

// The dispatcher for every phase screen. Each phase used to be a nested
// function component declared directly in this file (a 2500+ line single
// file holding all twenty of them); they're now one module per phase under
// ./phases, each still a module level export for the same reason they were
// pulled out of GamePhasePanel's own body in the first place: a stable
// component identity across renders, so React rerenders a phase in place
// on every game state update instead of unmounting and remounting the whole
// subtree (which used to reset local useState mid interaction, see
// PhaseShared.tsx's ReadyFooter comment for the original incident).
type Props = {
  game: GameState;
  ctx: GameContext;
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
  members: PublicUser[];
  myUserId: string;
  isHost: boolean;
  phaseSync: PhaseSync;
  barter: Barter;
  aid: Aid;
  backing: Backing;
  voyageResult: VoyageCompleteEvent | null;
  myLegacy: CaptainLegacySummary | null;
  onRestart: () => void;
  onShowRumors: () => void;
  onShowTutorial: () => void;
  // [MANIFEST 16: Colorblind Safe Palette] Optional, falls back to the
  // plain COLORS lookup inside each phase when a caller hasn't wired
  // useColorPreference in.
  colorFor?: (item: string) => string | undefined;
};

export function GamePhasePanel({
  game,
  ctx,
  act,
  members,
  myUserId,
  isHost,
  phaseSync,
  barter,
  aid,
  backing,
  voyageResult,
  myLegacy,
  onRestart,
  onShowRumors,
  onShowTutorial,
  colorFor,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const phaseKey = String(game.phase) + ":" + game.currentRound;

  // A new phase always opens at its masthead, never halfway down the
  // previous screen's scroll position. No state is set here, so this stays
  // clear of react-hooks/set-state-in-effect.
  const shownPhase = useRef(phaseKey);
  useLayoutEffect(() => {
    const panel = scrollRef.current;
    if (!panel) return;
    panel.scrollTop = 0;
    // On a phone in landscape the page scrolls rather than this panel, so
    // bring the new masthead into view there.
    if (
      shownPhase.current !== phaseKey &&
      getComputedStyle(panel).overflowY === "visible"
    ) {
      panel.scrollIntoView({ block: "start" });
    }
    shownPhase.current = phaseKey;
  }, [phaseKey]);

  return (
    <div className="pm-glass flex h-full min-h-0 flex-col overflow-hidden rounded-2xl">
      <div
        ref={scrollRef}
        className="pm-scroll min-h-0 flex-1 overflow-y-auto p-4 sm:p-5"
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={phaseKey}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.25, 0.1, 0.25, 1.0] }}
            className="min-h-full"
          >
            {renderPhase()}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );

  function renderPhase() {
    const p = game.phase;
    if (p === 0)
      return (
        <Welcome
          game={game}
          act={act}
          phaseSync={phaseSync}
          members={members}
          isHost={isHost}
          onShowTutorial={onShowTutorial}
        />
      );
    if (p === "chart")
      return (
        <SeaChart
          game={game}
          ctx={ctx}
          act={act}
          phaseSync={phaseSync}
          members={members}
        />
      );
    if (p === 5)
      return (
        <BoonDraft
          game={game}
          ctx={ctx}
          act={act}
          phaseSync={phaseSync}
          members={members}
        />
      );
    if (p === 1)
      return (
        <Purchase
          game={game}
          act={act}
          phaseSync={phaseSync}
          members={members}
          onShowRumors={onShowRumors}
          colorFor={colorFor}
        />
      );
    if (p === "barter")
      return (
        <BarterPhase
          game={game}
          act={act}
          barter={barter}
          myUserId={myUserId}
          phaseSync={phaseSync}
          members={members}
          colorFor={colorFor}
        />
      );
    if (p === "worker_mgmt")
      return (
        <WorkerMgmt
          game={game}
          ctx={ctx}
          act={act}
          phaseSync={phaseSync}
          members={members}
          colorFor={colorFor}
        />
      );
    if (p === 2)
      return (
        <Orders
          game={game}
          act={act}
          phaseSync={phaseSync}
          members={members}
          colorFor={colorFor}
        />
      );
    if (p === 3)
      return (
        <Settlement
          game={game}
          act={act}
          aid={aid}
          backing={backing}
          myUserId={myUserId}
          phaseSync={phaseSync}
          members={members}
        />
      );
    if (p === 4)
      return (
        <Shipyard
          game={game}
          ctx={ctx}
          act={act}
          phaseSync={phaseSync}
          members={members}
        />
      );
    if (p === "bankruptcy")
      return (
        <Bankruptcy
          game={game}
          members={members}
          backing={backing}
          myUserId={myUserId}
        />
      );
    if (p === "endgame")
      return (
        <Endgame
          game={game}
          isHost={isHost}
          onRestart={onRestart}
          voyageResult={voyageResult}
          myLegacy={myLegacy}
          myUserId={myUserId}
        />
      );
    if (p === "module_draft") return <ModuleDraft game={game} act={act} />;
    if (p === "module_swap") return <ModuleSwap game={game} act={act} />;
    // [HORIZON 04] Personal like the module draft above, and likewise not a
    // room checkpoint: each captain draws from their own seeded curio deck.
    // [HORIZON 07] The Pilgrim's opening draft hands off to the chart, which
    // needs the room context to seed it.
    if (p === "curio_draft")
      return <CurioDraft game={game} act={act} ctx={ctx} />;
    return null;
  }
}
