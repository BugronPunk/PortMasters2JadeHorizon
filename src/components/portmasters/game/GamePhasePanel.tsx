"use client";

import type { Act } from "@/lib/useGameSession";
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
import type { Marks } from "@/lib/useMarks";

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
  act: Act;
  members: PublicUser[];
  myUserId: string;
  isHost: boolean;
  // Whether this harbor may still sail as a fleet.
  fleet: boolean;
  phaseSync: PhaseSync;
  marks: Marks;
  barter: Barter;
  aid: Aid;
  backing: Backing;
  voyageResult: VoyageCompleteEvent | null;
  myLegacy: CaptainLegacySummary | null;
  onRestart: () => void;
  onShowRumors: () => void;
  onShowTutorial: () => void;
  onShowTips: () => void;
};

// The old screen's fade, the new one's, and a moment to see it.
const SETTLE_MS = 400;

export function GamePhasePanel({
  game,
  ctx,
  act,
  members,
  myUserId,
  isHost,
  fleet,
  phaseSync,
  marks,
  barter,
  aid,
  backing,
  voyageResult,
  myLegacy,
  onRestart,
  onShowRumors,
  onShowTutorial,
  onShowTips,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const phaseKey = String(game.phase) + ":" + game.currentRound;

  // A new phase always opens at its heading, never halfway down the previous
  // screen's scroll position. No state is set here, so this stays clear of
  // react-hooks/set-state-in-effect.
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [phaseKey]);

  // The button that moves on sits in the same corner of every phase, so the
  // tail of a double click would land on the next screen's and skip a phase
  // unread, or take back the ready vote it just cast. A changed screen takes
  // no press until it has finished coming in.
  const settledOn = `${phaseKey}:${phaseSync.waiting}`;
  const firstScreen = useRef(settledOn);
  useLayoutEffect(() => {
    const stage = scrollRef.current;
    if (!stage || firstScreen.current === settledOn) return;
    firstScreen.current = "";
    stage.style.pointerEvents = "none";
    const timer = setTimeout(() => {
      stage.style.pointerEvents = "";
    }, SETTLE_MS);
    return () => {
      clearTimeout(timer);
      stage.style.pointerEvents = "";
    };
  }, [settledOn]);

  return (
    <div className="pm-panel pm-game-stage">
      <div ref={scrollRef} className="pm-stage-scroll pm-scroll">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={phaseKey}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.25, 0.1, 0.25, 1.0] }}
            className="pm-phase-slot"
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
          fleet={fleet}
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
          marks={marks}
          phaseSync={phaseSync}
          members={members}
          onShowRumors={onShowRumors}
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
        />
      );
    if (p === 2)
      return (
        <Orders
          game={game}
          act={act}
          marks={marks}
          phaseSync={phaseSync}
          members={members}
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
          onRestart={onRestart}
          onShowTips={onShowTips}
        />
      );
    if (p === "endgame")
      return (
        <Endgame
          game={game}
          isHost={isHost}
          onRestart={onRestart}
          onShowTips={onShowTips}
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
