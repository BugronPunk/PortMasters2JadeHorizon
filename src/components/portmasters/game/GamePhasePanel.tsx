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
import { useQuay } from "./quayContext";
import { stepKey } from "./steps";

type Props = {
  game: GameState;
  ctx: GameContext;
  act: Act;
  members: PublicUser[];
  myUserId: string;
  isHost: boolean;
  hostName: string;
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

const SETTLE_MS = 400;

export function GamePhasePanel({
  game,
  ctx,
  act,
  members,
  myUserId,
  isHost,
  hostName,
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
  const phaseKey = stepKey(game);
  // The crossing and the bill share one room checkpoint, but each has its
  // own confirmation. A second press on the escort must not force payment.
  const bills = game.phase === 3 && game.pirateAttackResolved;

  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [phaseKey, bills]);

  // Block the second tap of a double click during a phase transition.
  const settledOn = `${phaseKey}:${bills}:${phaseSync.waiting}`;
  const firstScreen = useRef(settledOn);
  const { slot } = useQuay();
  useLayoutEffect(() => {
    const pressed = [scrollRef.current, slot].filter((el) => el !== null);
    if (!slot || firstScreen.current === settledOn) return;
    firstScreen.current = "";
    const take = (presses: "" | "none") =>
      pressed.forEach((el) => (el.style.pointerEvents = presses));
    take("none");
    const timer = setTimeout(() => take(""), SETTLE_MS);
    return () => {
      clearTimeout(timer);
      take("");
    };
  }, [settledOn, slot]);

  return (
    <div className="pm-game-stage">
      <div ref={scrollRef} className="pm-stage-scroll pm-scroll pm-fades">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={phaseKey}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.25, 0.1, 0.25, 1.0] }}
            className="pm-phase-slot"
            data-step={phaseKey}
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
          hostName={hostName}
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
          voyageResult={voyageResult}
          myLegacy={myLegacy}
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
    if (p === "curio_draft")
      return <CurioDraft game={game} act={act} ctx={ctx} />;
    return null;
  }
}
