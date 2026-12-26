"use client";

import type { Act } from "@/lib/useGameSession";
import { useCallback, useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import { BookOpen, Flag, Info, Landmark, Lock, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ManualDialog } from "../ManualDialog";
import { Grid, Notice, Pill } from "../shared";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { RoomSummary } from "@/lib/api";
import type { Notify } from "@/lib/notice";
import { type GameState } from "@/lib/game/types";
import {
  FLEET_ENDINGS,
  FLEET_GUIDE,
  FLEET_MAX_CAPTAINS,
  FLEET_MIN_CAPTAINS,
  FLEET_MODE_NAME,
  MAX_FLEET_ENSIGN,
  FLEET_ROLES,
  FLEET_ROLE_PASSIVE,
  FLEET_ROLE_IDS,
  FLEET_UI,
  LAID_UP_RETURN_GOLD,
  alignFleetAssessments,
  applyFleetDebits,
  fleetDebitsFit,
  type FleetDebits,
  applyFleetRejoin,
  applyLaidUpAssessment,
  pendingLaidUpAssessment,
  pendingFleetEffects,
  ensignRenownMultiplier,
  ensignStartingGoldPenalty,
  fleetEnsignRule,
  laidUpNoticeText,
  settlementShortfall,
  fleetAlignmentNeeded,
  fleetTributeDue,
  formationText,
  formationView,
  FLEET_FORMATIONS,
  type FleetFormationId,
  captainCountText,
  fleetRefusalText,
  fleetText,
  fleetColon,
  fleetDesk,
  fleetCaptainName,
  savedCourse,
  type Bilingual,
  type FleetLocale,
} from "@/lib/game/fleet";
import { fleetRejoinRound, useFleet } from "./useFleet";
import { ensignLabel, FleetDetails, WaitingDot } from "./FleetDetails";

type Props = {
  onStartPenalty: (gold: number) => void;
  socket: Socket | null;
  flush: () => Promise<void>;
  room: RoomSummary;
  isHost: boolean;
  memberCount: number;
  game: GameState;
  act: Act;
  locale: FleetLocale;
  myUserId: string;
  notify: Notify;
};

const FORMATION_ICONS: Record<FleetFormationId, string> = {
  rendezvous: "🤝",
  together: "⛵",
  spread: "🧭",
};

const ENSIGN_LEVELS = Array.from({ length: MAX_FLEET_ENSIGN + 1 }, (_, i) => i);

export function FleetLayer({
  onStartPenalty,
  socket,
  flush,
  room,
  isHost,
  memberCount,
  game,
  act,
  locale,
  myUserId,
  notify,
}: Props) {
  const eligible = room.mode === "horizon" && !room.solo && !room.dailyKey;
  const started = game.phase !== 0;
  const sequence = game.fleetDebits?.sequence ?? 0;
  const onDebits = useCallback(
    (debits: FleetDebits) => {
      if (debits.epoch !== game.voyageEpoch || debits.sequence <= sequence)
        return;
      if (!fleetDebitsFit(game, debits)) {
        window.location.reload();
        return;
      }
      act((g) => applyFleetDebits(g, debits));
    },
    [act, game, sequence],
  );
  const fleet = useFleet(
    socket,
    room.id,
    eligible,
    isHost,
    started,
    game.currentRound,
    game.voyageEpoch,
    sequence,
    game.saveRevision ?? 0,
    flush,
    onDebits,
  );
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const startPenalty =
    !started && fleet.enabled && fleet.chartered
      ? ensignStartingGoldPenalty(fleet.ensign)
      : 0;
  useEffect(() => {
    onStartPenalty(startPenalty);
  }, [onStartPenalty, startPenalty]);

  // Once the fleet has formed, this captain's own Assessments are
  // aligned to the fleet's: the same Tribute share and edict on every leg.
  // Asked first, so the save is written only when something changes.
  const fleetFormed =
    eligible && started && fleet.enabled && fleet.chartered && !!fleet.state;
  const needsAlignment = fleetFormed && fleetAlignmentNeeded(game, room.id);
  useEffect(() => {
    if (needsAlignment)
      act((g, logs) => {
        alignFleetAssessments(g, room.id, logs);
      });
  }, [needsAlignment, act, room.id]);

  // While in Settlement, this captain's own shortfall for the
  // round's bills goes to the server on every change, ahead of their ready
  // vote on the same connection, so a Rescue pays exactly what they need.
  const { reportBills } = fleet;
  const billShortfall =
    fleetFormed && String(game.phase) === "3" && game.pirateAttackResolved
      ? settlementShortfall(game)
      : null;
  useEffect(() => {
    if (billShortfall !== null)
      reportBills(game.currentRound, game.voyageEpoch, billShortfall);
  }, [billShortfall, game.currentRound, game.voyageEpoch, reportBills]);

  // On the Sea Chart, this captain's chosen course goes to the
  // server ahead of their ready vote, so the Formation it settles at Set Sail
  // knows where every ship is going. Reported again whenever the course
  // changes, so the last word before the advance is the one that counts.
  const { reportCourse } = fleet;
  const coursePort =
    fleetFormed && String(game.phase) === "chart"
      ? savedCourse(game, game.currentRound)
      : null;
  useEffect(() => {
    if (coursePort !== null)
      reportCourse(game.currentRound, game.voyageEpoch, coursePort);
  }, [coursePort, game.currentRound, game.voyageEpoch, reportCourse]);

  // A laid up ship comes back once the fleet has moved to a new
  // leg (its place is sailing again) and the room reaches a Shipyard, the
  // one point in a round a ship can join without missing a step.
  const me = fleet.state?.captains.find((c) => c.userId === myUserId) ?? null;
  const settled = fleet.state?.settled;
  const rejoinRound =
    fleetFormed &&
    fleet.state?.outcome === null &&
    me?.status === "sailing" &&
    game.gameOver &&
    game.outcome === "bankrupt"
      ? fleetRejoinRound(fleet.checkpoint, game.currentRound, settled)
      : null;
  useEffect(() => {
    if (rejoinRound === null || !settled) return;
    act((g, logs) => {
      if (g.gameOver && g.outcome === "bankrupt")
        applyFleetRejoin(
          g,
          rejoinRound,
          LAID_UP_RETURN_GOLD,
          settled,
          logs,
          myUserId,
        );
    });
  }, [rejoinRound, settled, act, myUserId]);

  const terminalFleet =
    fleetFormed &&
    fleet.state &&
    pendingLaidUpAssessment(game, fleet.state, myUserId)
      ? fleet.state
      : null;
  useEffect(() => {
    if (!terminalFleet) return;
    act((g, logs) => {
      if (g.voyageEpoch === game.voyageEpoch)
        applyLaidUpAssessment(g, terminalFleet, myUserId, logs);
    });
  }, [terminalFleet, game.voyageEpoch, act, myUserId]);

  useEffect(() => {
    if (!fleetFormed || !fleet.state) return;
    const update = pendingFleetEffects(game, fleet.state, myUserId);
    if (update) act(update);
  }, [act, game, fleetFormed, fleet.state, myUserId]);

  const { reportEscort } = fleet;
  const coverPort =
    fleetFormed &&
    me?.role === "warship" &&
    String(game.phase) === "3" &&
    game.escortHired &&
    fleet.state?.covered?.round !== game.currentRound &&
    fleet.state?.formation?.round === game.currentRound
      ? (fleet.state.formation.ports[myUserId] ?? null)
      : null;
  useEffect(() => {
    if (coverPort === null || !socket) return;
    const report = () => reportEscort(game.currentRound, coverPort);
    if (socket.connected) report();
    socket.on("connect", report);
    return () => {
      socket.off("connect", report);
    };
  }, [coverPort, game.currentRound, reportEscort, socket]);

  // The dock is one row with no room for a message under it, so
  // a refusal from the server that arrives while no Fleet dialog is open is
  // shown the way the rest of the voyage reports one, in its message slot,
  // and then cleared. An open dialog shows it inline instead.
  const anyDialogOpen = detailsOpen || setupOpen || guideOpen;
  const { error: fleetError, clearError } = fleet;
  useEffect(() => {
    if (!fleetError || anyDialogOpen) return;
    notify({
      tone: "bad",
      text: {
        en: fleetRefusalText(fleetError, "en"),
        zh: fleetRefusalText(fleetError, "zh"),
      },
    });
    clearError();
  }, [fleetError, anyDialogOpen, notify, clearError]);

  if (!eligible || !fleet.enabled) return null;

  const tx = (entry: Bilingual) => fleetText(entry, locale);
  const errorCode = localError ?? fleet.error;
  const dismissError = () => {
    setLocalError(null);
    fleet.clearError();
  };
  const errorLine = errorCode ? (
    <Notice
      tone="rose"
      action={
        <Button variant="outline" size="sm" onClick={dismissError}>
          {tx(FLEET_UI.dismiss)}
        </Button>
      }
    >
      {fleetRefusalText(errorCode, locale)}
    </Notice>
  ) : null;
  const countOff =
    memberCount < FLEET_MIN_CAPTAINS || memberCount > FLEET_MAX_CAPTAINS;

  // The same book as the Navigation Guide, one page per rule,
  // rather than every rule stacked in one tall column.
  const guide = (
    <ManualDialog
      open={guideOpen}
      onOpenChange={setGuideOpen}
      icon="⚓"
      title={tx(FLEET_UI.guide)}
      lead={tx(FLEET_MODE_NAME)}
      pages={FLEET_GUIDE.map((section, i) => ({
        id: `${i}`,
        title: tx(section.title),
        body: (
          <div className="pm-manual-prose">
            <p>{tx(section.body)}</p>
          </div>
        ),
      }))}
    />
  );

  const dockName = (
    <span className="pm-dock-name">
      ⚓ <span className="pm-dock-more">{tx(FLEET_MODE_NAME)}</span>
    </span>
  );
  const dockNote = (short: Bilingual, full: Bilingual) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" className="pm-dock-note">
          <span className="truncate">{tx(short)}</span>
          <Info aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent>{tx(full)}</TooltipContent>
    </Tooltip>
  );
  const countChip = countOff ? (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" className="pm-chip" data-tone="amber">
          ⚠️ <span className="pm-dock-more">{tx(FLEET_UI.captainRange)}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent>{captainCountText(memberCount, locale)}</TooltipContent>
    </Tooltip>
  ) : null;
  const guideButton = (
    <Button
      variant="ghost"
      size="icon-sm"
      className="pm-dock-aside"
      aria-label={tx(FLEET_UI.guide)}
      title={tx(FLEET_UI.guide)}
      onClick={() => setGuideOpen(true)}
    >
      <BookOpen />
    </Button>
  );

  // Before the voyage: the host may charter; once chartered, every captain
  // sees that the harbor sails as a fleet.
  if (!started) {
    if (!fleet.chartered) {
      // Only a harbor made with the Shared Sea Chart can sail as a
      // fleet, and the setting cannot change once the harbor exists. Its host
      // is told why, rather than offered a charter the server would refuse;
      // the other captains chose nothing, so they see nothing.
      if (!room.sharedChart) {
        if (!isHost) return null;
        return (
          <div
            className="pm-dock pm-ink"
            data-sea-block
            data-fleet="charter-closed"
          >
            {dockName}
            {dockNote(
              FLEET_UI.charterClosedShort,
              FLEET_UI.charterNeedsSharedChart,
            )}
            {guideButton}
            {guide}
          </div>
        );
      }
      // Every other captain learns that the host can charter, so
      // the mode is not invisible to all but one seat.
      if (!isHost) {
        return (
          <div
            className="pm-dock pm-ink"
            data-sea-block
            data-fleet="charter-wait"
          >
            {dockName}
            {dockNote(FLEET_UI.charterWaitShort, FLEET_UI.charterHostOnly)}
            {guideButton}
            {guide}
          </div>
        );
      }
      return (
        <div className="pm-dock pm-ink" data-sea-block data-fleet="charter">
          {dockName}
          {countChip}
          <Button
            size="sm"
            variant="glass"
            title={tx(FLEET_UI.charterPitch)}
            onClick={fleet.charter}
          >
            {locale === "zh" ? (
              tx(FLEET_UI.charterButton)
            ) : (
              // The smallest phones have room for the verb alone.
              <span>
                Charter<span className="pm-dock-tail"> as a Fleet</span>
              </span>
            )}
          </Button>
          {guideButton}
          {guide}
        </div>
      );
    }
    const memberName = (userId: string) =>
      room.members.find((m) => m.id === userId)?.displayName ?? userId;
    const ensignRule = fleetEnsignRule(fleet.ensign);
    const rolesTaken = Object.keys(fleet.roles).length;
    // The roster and Ensign pickers live in a dialog. They are set
    // up once before the voyage, and the single row left in the header keeps
    // the voyage the height it always had.
    const setup = (
      <Dialog open={setupOpen} onOpenChange={setSetupOpen}>
        <DialogContent size="lg">
          <DialogHeader icon="⚓">
            <DialogTitle>{tx(FLEET_MODE_NAME)}</DialogTitle>
            <DialogDescription>{tx(FLEET_UI.chartered)}</DialogDescription>
          </DialogHeader>
          <DialogBody className="gap-5">
            {countOff && (
              <Notice tone="amber">
                {captainCountText(memberCount, locale)}
              </Notice>
            )}
            {errorLine}
            <section className="grid gap-2">
              <div>
                <h3 className="text-base font-bold">{tx(FLEET_UI.roles)}</h3>
                <p className="text-xs text-muted-foreground">
                  {tx(FLEET_UI.rolePitch)}
                </p>
              </div>
              <Grid min="14rem" className="gap-2">
                {FLEET_ROLE_IDS.map((roleId) => {
                  const holderId = Object.entries(fleet.roles).find(
                    ([, held]) => held === roleId,
                  )?.[0];
                  const mine = holderId === myUserId;
                  return (
                    <button
                      key={roleId}
                      type="button"
                      aria-pressed={mine}
                      data-fleet-role-pick={roleId}
                      disabled={!!holderId && !mine}
                      onClick={() => fleet.claimRole(mine ? null : roleId)}
                      className="pm-card gap-1 px-3 py-2.5"
                    >
                      <span className="flex items-baseline justify-between gap-2 text-sm">
                        <strong>{tx(FLEET_ROLES[roleId])}</strong>
                        <span className="pm-wrap min-w-0 text-end text-xs font-semibold text-jade-ink">
                          {mine
                            ? tx(FLEET_UI.release)
                            : holderId
                              ? memberName(holderId)
                              : tx(FLEET_UI.claim)}
                        </span>
                      </span>
                      <span className="pm-wrap text-xs text-muted-foreground">
                        {tx(FLEET_ROLE_PASSIVE[roleId])}
                      </span>
                    </button>
                  );
                })}
              </Grid>
            </section>
            <section className="grid gap-2" data-fleet-ensigns>
              <div>
                <h3 className="text-base font-bold">{tx(FLEET_UI.ensigns)}</h3>
                <p className="text-xs text-muted-foreground">
                  {isHost ? tx(FLEET_UI.ensignPitch) : tx(FLEET_UI.ensignHost)}
                </p>
              </div>
              {isHost && (
                <Grid min="max(7.4rem, 31%)" className="gap-2">
                  {ENSIGN_LEVELS.map((level) => {
                    const mine = fleet.ensign === level;
                    // A replacement host keeps the room's choice, but can
                    // only select levels their own record has opened.
                    const locked = level > fleet.ensignsUnlocked;
                    return (
                      <button
                        key={level}
                        type="button"
                        aria-pressed={mine}
                        data-fleet-ensign-pick={level}
                        disabled={locked}
                        onClick={() => fleet.setEnsign(level)}
                        className="pm-card flex-row items-center gap-1.5 px-3 py-2.5 text-sm font-bold"
                      >
                        {locked && (
                          <Lock aria-hidden className="size-[0.9em] shrink-0" />
                        )}
                        <span className="pm-wrap min-w-0">
                          {ensignLabel(level, locale)}
                        </span>
                      </button>
                    );
                  })}
                </Grid>
              )}
              {/* The picker already says so when the host has chosen none. */}
              {(!isHost || fleet.ensign > 0) && (
                <Notice
                  tone="gold"
                  icon={<Flag />}
                  title={ensignLabel(fleet.ensign, locale)}
                >
                  {fleet.ensign > 0 && (
                    <p>
                      {tx(FLEET_UI.ensignRenown)} +
                      {Math.round(
                        (ensignRenownMultiplier(fleet.ensign) - 1) * 100,
                      )}
                      %
                    </p>
                  )}
                  {ensignRule && <p>{tx(ensignRule)}</p>}
                </Notice>
              )}
              {isHost && fleet.ensignsUnlocked < MAX_FLEET_ENSIGN && (
                <p className="text-xs text-muted-foreground">
                  🔒 {tx(FLEET_UI.ensignLocked)}
                </p>
              )}
            </section>
          </DialogBody>
        </DialogContent>
      </Dialog>
    );
    return (
      <div className="pm-dock pm-ink" data-sea-block data-fleet="chartered">
        <span title={tx(FLEET_UI.chartered)}>{dockName}</span>
        <span
          data-fleet-ensign={fleet.ensign}
          className="pm-dock-aside"
          title={ensignLabel(fleet.ensign, locale)}
        >
          🚩{" "}
          <span className="pm-dock-text">
            {ensignLabel(fleet.ensign, locale)}
          </span>
        </span>
        <span className="pm-dock-more text-muted-foreground">
          {tx(FLEET_UI.roles)}
          {fleetColon(locale)}
          {rolesTaken}/{FLEET_ROLE_IDS.length}
        </span>
        {countChip}
        <Button size="sm" variant="glass" onClick={() => setSetupOpen(true)}>
          {tx(FLEET_UI.setupFleet)}
        </Button>
        {guideButton}
        {setup}
        {guide}
      </div>
    );
  }

  if (!fleet.chartered) return null;
  const state = fleet.state;
  if (!state) {
    return (
      <div className="pm-dock pm-ink" data-sea-block data-fleet="forming">
        {dockName}
        <span className="truncate text-muted-foreground">
          {tx(FLEET_UI.waitingToStart)}
        </span>
        {guideButton}
        {guide}
      </div>
    );
  }

  const submit = () => {
    const n = Number(amount);
    if (!Number.isInteger(n) || n <= 0) return setLocalError("invalid_amount");
    if (n > game.money) return setLocalError("not_enough_gold");
    setLocalError(null);
    fleet.deposit(n, game.money);
    setAmount("");
  };

  // The settled Formation for this round, and the fleetmates'
  // names it speaks of.
  const view =
    state.formation && state.formation.round === game.currentRound
      ? formationView(
          state.formation.ports,
          myUserId,
          state.formation.rendezvous,
        )
      : null;
  const nameOf = (userId: string) => fleetCaptainName(state, userId, locale);
  const due = fleet.due ?? fleetTributeDue(state);
  const desk = fleetDesk(state, game, myUserId, fleet.checkpoint);
  const laidUpNote =
    me?.status === "laid_up"
      ? laidUpNoticeText(desk.rejoinLeg, LAID_UP_RETURN_GOLD, locale)
      : null;

  // What the Fleet window tells a captain first, whether or not
  // they hold a role: a voyage that is over, a ship laid up, and this
  // round's Formation in full, which the dock has no room for.
  const notices = (
    <>
      {state.outcome !== null && (
        <Notice
          tone="gold"
          icon="🏁"
          title={
            <span data-fleet-outcome={state.outcome}>
              {tx(FLEET_ENDINGS[state.outcome])}
            </span>
          }
          data-fleet-ended-note
        >
          {tx(FLEET_UI.voyageEnded)}
        </Notice>
      )}
      {laidUpNote && (
        <Notice tone="amber" icon="⚓" role="status">
          {laidUpNote}
        </Notice>
      )}
      {view && (
        <Notice tone="teal" icon={FORMATION_ICONS[view.kind]}>
          {formationText(view, nameOf, locale)}
        </Notice>
      )}
    </>
  );
  const deposit = me?.status === "sailing" && !game.gameOver && (
    <form
      className="grid gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="flex items-center gap-2">
        <Input
          aria-label={tx(FLEET_UI.deposit)}
          inputMode="numeric"
          value={amount}
          placeholder={tx(FLEET_UI.gold)}
          onChange={(e) => {
            setAmount(e.target.value.replace(/[^0-9]/g, ""));
            dismissError();
          }}
          className="w-20 flex-1"
        />
        <Button type="submit" variant="gold" disabled={!amount}>
          {tx(FLEET_UI.deposit)}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {tx(FLEET_UI.purse)}
        {fleetColon(locale)}
        <span className="pm-num">
          {game.money} {tx(FLEET_UI.gold)}
        </span>
      </p>
    </form>
  );

  // One row on the header's second line: the two numbers a captain
  // checks every round, whatever needs their attention, and the Fleet button.
  // A chip opens the dialog, where its full sentence waits.
  const openDetails = () => setDetailsOpen(true);
  return (
    <div className="pm-dock pm-ink" data-sea-block data-fleet="bar">
      {dockName}
      {me?.role && (
        <Pill data-fleet-role={me.role} className="pm-dock-more">
          {tx(FLEET_ROLES[me.role])}
        </Pill>
      )}
      <span
        data-fleet-treasury={state.treasury}
        title={tx(FLEET_UI.treasury)}
        className="pm-dock-figure text-gold-ink"
      >
        <Landmark aria-hidden />
        <span className="pm-dock-more">{tx(FLEET_UI.treasury)}</span>
        <strong>{state.treasury}</strong>
      </span>
      {state.outcome === null ? (
        <span
          data-fleet-due={due}
          title={tx(FLEET_UI.tributeDue)}
          className="pm-dock-figure"
        >
          <Scale aria-hidden />
          <span className="pm-dock-more">{tx(FLEET_UI.tributeDue)}</span>
          <strong>{due}</strong>
        </span>
      ) : (
        <button
          type="button"
          data-fleet-ended={state.outcome}
          onClick={openDetails}
          className="pm-chip pm-pressable"
          data-tone="gold"
        >
          🏁 {tx(FLEET_ENDINGS[state.outcome])}
        </button>
      )}
      {view && (
        <button
          type="button"
          data-fleet-formation={view.kind}
          title={formationText(view, nameOf, locale)}
          onClick={openDetails}
          className="pm-chip pm-pressable"
          data-tone="teal"
        >
          {FORMATION_ICONS[view.kind]}{" "}
          <span className="pm-dock-more">
            {tx(FLEET_FORMATIONS[view.kind])}
          </span>
        </button>
      )}
      {laidUpNote && (
        <button
          type="button"
          data-fleet-laid-up
          title={laidUpNote}
          onClick={openDetails}
          className="pm-chip pm-pressable"
          data-tone="amber"
        >
          ⚓ {tx(FLEET_UI.laidUp)}
        </button>
      )}
      <Button
        size="sm"
        variant="glass"
        title={desk.waiting.length > 0 ? tx(FLEET_UI.waiting) : undefined}
        onClick={openDetails}
      >
        {tx(FLEET_UI.openFleet)}
        {desk.waiting.length > 0 && <WaitingDot />}
      </Button>
      <FleetDetails
        open={detailsOpen}
        onOpenChange={(open) => {
          setDetailsOpen(open);
          if (!open) setLocalError(null);
        }}
        state={state}
        desk={desk}
        due={due}
        deposit={deposit}
        notices={notices}
        error={errorLine}
        locale={locale}
        myUserId={myUserId}
        game={game}
        onOrder={fleet.giveOrder}
        onHunt={fleet.hunt}
        onBounty={fleet.bounty}
        onDeliver={fleet.deliver}
        onVote={fleet.vote}
        onVoteTiding={fleet.voteTiding}
        onVolunteerTiding={fleet.volunteerTiding}
        onDeliverLevy={fleet.deliverLevy}
        onGuide={() => setGuideOpen(true)}
      />
      {guide}
    </div>
  );
}
