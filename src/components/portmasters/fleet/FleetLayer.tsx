"use client";

// =====================================================================
// [FLEET 03] Fleet Voyage on screen (docs/FLEET_PLAN.md, wave 03): one
// dock beside the Fleet Ticker that charters the fleet before the voyage
// and carries its headline numbers during it, the setup dialog, the Fleet
// guide, and the hooks that write Fleet onto the captain's save. The Fleet
// dialog the dock opens lives in FleetDetails.tsx.
//
// GameRoom renders this once, in the Fleet Ticker's row. It renders nothing
// unless Fleet is switched on (FLEET_ENABLED) and the harbor is a shared
// Horizon harbor, so every other harbor, and every harbor when the switch
// is off, looks exactly as before.
// =====================================================================
import type { LogLine } from "@/lib/game/logEntry";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Socket } from "socket.io-client";
import { BookOpen } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ManualDialog } from "../ManualDialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { RoomDetail } from "@/lib/api";
import { type GameState } from "@/lib/game/types";
import {
  FLEET_ENDINGS,
  FLEET_GUIDE,
  FLEET_MAX_CAPTAINS,
  FLEET_MIN_CAPTAINS,
  FLEET_MODE_NAME,
  MAX_FLEET_ENSIGN,
  FLEET_ROLES,
  FLEET_ROLE_IDS,
  FLEET_UI,
  LAID_UP_RETURN_GOLD,
  alignFleetAssessments,
  applyFleetDelivery,
  applyFleetDeposit,
  applyFleetEnsignEffects,
  applyFleetFormation,
  applyFleetRedSailsEffects,
  applyFleetRejoin,
  applyFleetRoleEffects,
  applyFleetTalentEffects,
  applyFleetTidingEffects,
  ensignRenownMultiplier,
  ensignStageShift,
  fleetEnsignEffects,
  fleetEnsignNeeded,
  fleetEnsignRule,
  fleetRedSailsEffects,
  fleetRedSailsNeeded,
  fleetTidingEffects,
  fleetTidingNeeded,
  redSailsStage,
  isFinalLeg,
  laidUpNoticeText,
  settlementShortfall,
  fleetAlignmentNeeded,
  fleetFormationMissing,
  fleetRoleEffects,
  fleetRoleNeeded,
  fleetTalentEffects,
  fleetTalentNeeded,
  fleetTributeDue,
  formationText,
  formationView,
  FLEET_FORMATIONS,
  type FleetFormationId,
  pardonsLeft,
  captainCountText,
  fleetRefusalText,
  fleetText,
  fleetColon,
  savedCourse,
  type Bilingual,
  type FleetLocale,
} from "@/lib/game/fleet";
import { useFleet } from "./useFleet";
import { ensignLabel, FleetDetails } from "./FleetDetails";

type Props = {
  socket: Socket | null;
  room: RoomDetail;
  isHost: boolean;
  memberCount: number;
  game: GameState;
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
  locale: FleetLocale;
  myUserId: string;
};

// [FLEET 12] The Fleet dock: one row beside the Fleet Ticker, at the
// ticker's own height and on its own paper, so it reads as part of that
// line rather than a panel pushed into the play area.
const DOCK =
  "pm-paper flex h-11 min-w-0 max-w-full shrink-0 items-center gap-2 rounded-2xl px-2.5 text-[11px] [@media(max-height:520px)]:h-9";

// The icon each Formation wears in the dock, matching its line in the log.
const FORMATION_ICONS: Record<FleetFormationId, string> = {
  rendezvous: "🤝",
  together: "⛵",
  spread: "🧭",
};

// [FLEET 11] Every choice the Ensign picker offers, none through VIII.
const ENSIGN_LEVELS = Array.from({ length: MAX_FLEET_ENSIGN + 1 }, (_, i) => i);

export function FleetLayer({
  socket,
  room,
  isHost,
  memberCount,
  game,
  act,
  locale,
  myUserId,
}: Props) {
  const eligible = room.mode === "horizon" && !room.solo && !room.dailyKey;
  const started = game.phase !== 0;
  const onDeposited = useCallback(
    (amount: number) =>
      act((g) => {
        applyFleetDeposit(g, amount);
      }),
    [act],
  );
  const onDelivered = useCallback(
    (item: string, units: number) =>
      act((g) => {
        applyFleetDelivery(g, item, units);
      }),
    [act],
  );
  const fleet = useFleet(
    socket,
    room.id,
    eligible,
    started,
    game.currentRound,
    onDeposited,
    onDelivered,
  );
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  // [FLEET 04] Once the fleet has formed, this captain's own Assessments are
  // aligned to the fleet's: the same Tribute share and edict on every leg.
  // Asked first, so the save is written only when something changes.
  const needsAlignment =
    eligible &&
    fleet.enabled &&
    fleet.chartered &&
    fleet.state !== null &&
    started &&
    fleetAlignmentNeeded(game, room.id);
  useEffect(() => {
    if (needsAlignment)
      act((g) => {
        alignFleetAssessments(g, room.id);
      });
  }, [needsAlignment, act, room.id]);

  // [FLEET 04b] While in Settlement, this captain's own shortfall for the
  // round's bills goes to the server on every change, ahead of their ready
  // vote on the same connection, so a Rescue pays exactly what they need.
  const { reportBills } = fleet;
  const fleetFormed =
    eligible && fleet.enabled && fleet.chartered && fleet.state !== null;
  const billShortfall =
    fleetFormed && String(game.phase) === "3" && game.pirateAttackResolved
      ? settlementShortfall(game)
      : null;
  useEffect(() => {
    if (billShortfall !== null) reportBills(game.currentRound, billShortfall);
  }, [billShortfall, game.currentRound, reportBills]);

  // [FLEET 05] On the Sea Chart, this captain's chosen course goes to the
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

  // [FLEET 04b] A laid up ship comes back once the fleet has moved to a new
  // leg (its place is sailing again) and the room reaches a Shipyard, the
  // one point in a round a ship can join without missing a step.
  const me = fleet.state?.captains.find((c) => c.userId === myUserId) ?? null;
  const settled = fleet.state?.settled;
  const rejoinRound =
    fleetFormed &&
    fleet.state?.outcome === null &&
    me?.status === "sailing" &&
    game.gameOver &&
    game.outcome === "bankrupt" &&
    fleet.checkpoint?.phase === "4" &&
    fleet.checkpoint.round >= game.currentRound
      ? fleet.checkpoint.round
      : null;
  useEffect(() => {
    if (rejoinRound === null || !settled) return;
    act((g, logs) => {
      applyFleetRejoin(g, rejoinRound, LAID_UP_RETURN_GOLD, settled, logs);
    });
  }, [rejoinRound, settled, act]);

  // [FLEET 05] A captain who missed the advance out of the Sea Chart sets
  // the round's Formation as soon as the fleet state brings it back.
  const formation = fleet.state?.formation ?? null;
  const formationMissing =
    fleetFormed &&
    formation !== null &&
    fleetFormationMissing(game, formation, myUserId);
  useEffect(() => {
    if (!formationMissing || !formation) return;
    act((g) => {
      applyFleetFormation(g, formation, myUserId);
    });
  }, [formationMissing, formation, act, myUserId]);

  // [FLEET 06] The round's roles and Fleet Orders, written onto this
  // captain's own save as the fleetRole hook the engine reads. The chart is
  // in the dependencies so a Sound the Shoals given before the chart rolled
  // waits for it rather than spending itself on an empty column.
  const roleEffects = useMemo(
    () =>
      fleetFormed && fleet.state
        ? fleetRoleEffects(fleet.state, myUserId, game.currentRound)
        : null,
    [fleetFormed, fleet.state, myUserId, game.currentRound],
  );
  const roleMissing =
    roleEffects !== null && fleetRoleNeeded(game, roleEffects);
  useEffect(() => {
    if (!roleMissing || !roleEffects) return;
    act((g) => {
      applyFleetRoleEffects(g, roleEffects);
    });
  }, [roleMissing, roleEffects, act, game.chart, game.phase]);

  // [FLEET 07] The round's Red Sails consequences, written onto this
  // captain's own save as the redSails hook: raids, the closed port and a
  // Warship's escort cover. The chart and phase are in the dependencies so a
  // Blockade clears a course set for the closed port before it is sailed.
  const redSailsEffects = useMemo(
    () =>
      fleetFormed && fleet.state
        ? fleetRedSailsEffects(fleet.state, myUserId, game.currentRound)
        : null,
    [fleetFormed, fleet.state, myUserId, game.currentRound],
  );
  const redSailsMissing =
    redSailsEffects !== null && fleetRedSailsNeeded(game, redSailsEffects);
  useEffect(() => {
    if (!redSailsMissing || !redSailsEffects) return;
    act((g) => {
      applyFleetRedSailsEffects(g, redSailsEffects);
    });
  }, [redSailsMissing, redSailsEffects, act, game.chart, game.phase]);

  // [FLEET 09] The Fleet Talents' effects for the round, written onto this
  // captain's own save as the fleetTalents hook: extra cargo lots, the VAT
  // halving, the deeper convoy cut, the freight floor, the warded raid and
  // the halved edicts. Phase is in the dependencies so the hook is written
  // before the market rolls and before Settlement prices anything.
  const talentEffects = useMemo(
    () =>
      fleetFormed && fleet.state
        ? fleetTalentEffects(fleet.state, myUserId, game.currentRound)
        : null,
    [fleetFormed, fleet.state, myUserId, game.currentRound],
  );
  const talentMissing =
    talentEffects !== null && fleetTalentNeeded(game, talentEffects);
  useEffect(() => {
    if (!talentMissing || !talentEffects) return;
    act((g) => {
      applyFleetTalentEffects(g, talentEffects);
    });
  }, [talentMissing, talentEffects, act, game.phase]);

  // [FLEET 10] The volunteer's skipped Port Purchase, written onto this
  // captain's own save as the fleetTidings hook. Phase is in the
  // dependencies so the hook lands before this round's market rolls.
  const tidingEffects = useMemo(
    () =>
      fleetFormed && fleet.state
        ? fleetTidingEffects(fleet.state, myUserId, game.currentRound)
        : null,
    [fleetFormed, fleet.state, myUserId, game.currentRound],
  );
  const tidingMissing =
    tidingEffects !== null && fleetTidingNeeded(game, tidingEffects);
  useEffect(() => {
    if (!tidingMissing || !tidingEffects) return;
    act((g) => {
      applyFleetTidingEffects(g, tidingEffects);
    });
  }, [tidingMissing, tidingEffects, act, game.phase]);

  // [FLEET 11] Thin Purses: the voyage's Ensign takes its starting Gold
  // once, written onto this captain's own save as the fleetEnsign hook.
  const ensignEffects = useMemo(
    () =>
      fleetFormed && fleet.state
        ? fleetEnsignEffects(fleet.state, myUserId)
        : null,
    [fleetFormed, fleet.state, myUserId],
  );
  const ensignMissing =
    ensignEffects !== null && fleetEnsignNeeded(game, ensignEffects);
  useEffect(() => {
    if (!ensignMissing || !ensignEffects) return;
    act((g) => {
      applyFleetEnsignEffects(g, ensignEffects);
    });
  }, [ensignMissing, ensignEffects, act]);

  // [FLEET 07] The Warship reports the escort it hired, so every ship that
  // ends the round at its port is safe from raids.
  const { reportEscort } = fleet;
  const coverPort =
    fleetFormed &&
    me?.role === "warship" &&
    String(game.phase) === "3" &&
    game.escortHired &&
    fleet.state?.formation?.round === game.currentRound
      ? (fleet.state.formation.ports[myUserId] ?? null)
      : null;
  useEffect(() => {
    if (coverPort !== null) reportEscort(game.currentRound, coverPort);
  }, [coverPort, game.currentRound, reportEscort]);

  // [FLEET 12] The dock is one row with no room for a message under it, so
  // a refusal from the server that arrives while no Fleet dialog is open is
  // shown the way the rest of the harbor reports one, as a toast, and then
  // cleared. An open dialog shows it inline instead.
  const anyDialogOpen = detailsOpen || setupOpen || guideOpen;
  const { error: fleetError, clearError } = fleet;
  useEffect(() => {
    if (!fleetError || anyDialogOpen) return;
    toast.error(fleetRefusalText(fleetError, locale));
    clearError();
  }, [fleetError, anyDialogOpen, locale, clearError]);

  if (!eligible || !fleet.enabled) return null;

  const tx = (entry: Bilingual) => fleetText(entry, locale);
  const errorCode = localError ?? fleet.error;
  const errorLine = errorCode ? (
    <p role="alert" className="mt-1.5 text-red-700 dark:text-red-300">
      {fleetRefusalText(errorCode, locale)}
    </p>
  ) : null;
  const countOff =
    memberCount < FLEET_MIN_CAPTAINS || memberCount > FLEET_MAX_CAPTAINS;
  const countWarning = countOff ? (
    <p className="text-amber-700 dark:text-amber-300">
      {captainCountText(memberCount, locale)}
    </p>
  ) : null;

  // [FLEET 12] The same book as the Navigation Guide, one page per rule,
  // rather than every rule stacked in one tall column.
  const guide = (
    <ManualDialog
      open={guideOpen}
      onOpenChange={setGuideOpen}
      icon={<span aria-hidden>⚓</span>}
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

  // [FLEET 12] The pieces every state of the dock shares: its name, a short
  // note that keeps its full sentence as a tooltip, the captain count when
  // it is out of range, and the guide behind an icon.
  const dockName = (
    <span className="shrink-0 font-semibold whitespace-nowrap">
      ⚓ {tx(FLEET_MODE_NAME)}
    </span>
  );
  const dockNote = (short: Bilingual, full: Bilingual = short) => (
    <span title={tx(full)} className="min-w-0 truncate text-muted-foreground">
      {tx(short)}
    </span>
  );
  const countChip = countOff ? (
    <span
      title={captainCountText(memberCount, locale)}
      className="shrink-0 rounded-full border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-amber-700 dark:text-amber-300"
    >
      ⚠ {tx(FLEET_UI.captainRange)}
    </span>
  ) : null;
  const guideButton = (
    <Button
      variant="ghost"
      size="icon"
      className="size-7 shrink-0 rounded-lg"
      aria-label={tx(FLEET_UI.guide)}
      title={tx(FLEET_UI.guide)}
      onClick={() => setGuideOpen(true)}
    >
      <BookOpen className="h-3.5 w-3.5" />
    </Button>
  );

  // Before the voyage: the host may charter; once chartered, every captain
  // sees that the harbor sails as a fleet.
  if (!started) {
    if (!fleet.chartered) {
      // [FLEET 12] Only a harbor made with the Shared Sea Chart can sail as a
      // fleet, and the setting cannot change once the harbor exists. Its host
      // is told why, rather than offered a charter the server would refuse;
      // the other captains chose nothing, so they see nothing.
      if (!room.sharedChart) {
        if (!isHost) return null;
        return (
          <div className={DOCK} data-fleet="charter-closed">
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
      // [FLEET 12] Every other captain learns that the host can charter, so
      // the mode is not invisible to all but one seat.
      if (!isHost) {
        return (
          <div className={DOCK} data-fleet="charter-wait">
            {dockName}
            {dockNote(FLEET_UI.charterWaitShort, FLEET_UI.charterHostOnly)}
            {guideButton}
            {guide}
          </div>
        );
      }
      return (
        <div className={DOCK} data-fleet="charter">
          {dockName}
          <span className="hidden min-w-0 xl:contents">
            {dockNote(FLEET_UI.charterPitch)}
          </span>
          {countChip}
          <Button
            size="sm"
            title={tx(FLEET_UI.charterPitch)}
            className="pm-grad-emerald h-7 shrink-0 rounded-lg px-2.5 text-[11px] text-white"
            onClick={fleet.charter}
          >
            {tx(FLEET_UI.charterButton)}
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
    // [FLEET 03] The roster and Ensign pickers live in a dialog rather than
    // stacked under the phase panel. They are set up once before the voyage,
    // and inline they made the center column taller than a 720px laptop
    // screen: the phase view was squeezed to nothing and even the Welcome
    // screen's Start button could not be reached. The single summary row
    // leaves the voyage the height it always had, and the dialog scrolls its
    // own body on short screens.
    const setup = (
      <Dialog open={setupOpen} onOpenChange={setSetupOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>⚓ {tx(FLEET_MODE_NAME)}</DialogTitle>
            <DialogDescription>{tx(FLEET_UI.chartered)}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <p className="text-[12px] font-semibold">{tx(FLEET_UI.roles)}</p>
              <p className="text-[11px] leading-snug text-muted-foreground">
                {tx(FLEET_UI.rolePitch)}
              </p>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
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
                      className={`min-w-0 rounded-lg border px-2 py-1.5 text-left transition disabled:opacity-60 ${
                        mine
                          ? "border-teal-500/60 bg-teal-500/10"
                          : "border-border/60"
                      }`}
                    >
                      <span className="block text-[12px] font-semibold">
                        {tx(FLEET_ROLES[roleId])}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {mine
                          ? tx(FLEET_UI.release)
                          : holderId
                            ? memberName(holderId)
                            : tx(FLEET_UI.claim)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-1" data-fleet-ensigns>
              <p className="text-[12px] font-semibold">
                {tx(FLEET_UI.ensigns)}
              </p>
              <p className="text-[11px] leading-snug text-muted-foreground">
                {isHost ? tx(FLEET_UI.ensignPitch) : tx(FLEET_UI.ensignHost)}
              </p>
              {isHost && (
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {ENSIGN_LEVELS.map((level) => {
                    const mine = fleet.ensign === level;
                    const locked = level > fleet.ensignsUnlocked && !mine;
                    return (
                      <button
                        key={level}
                        type="button"
                        aria-pressed={mine}
                        data-fleet-ensign-pick={level}
                        disabled={locked}
                        onClick={() => fleet.setEnsign(level)}
                        className={`min-w-0 rounded-lg border px-2 py-1.5 text-left transition disabled:opacity-50 ${
                          mine
                            ? "border-teal-500/60 bg-teal-500/10"
                            : "border-border/60"
                        }`}
                      >
                        <span className="block text-[12px] font-semibold break-keep">
                          {locked ? "🔒 " : ""}
                          {ensignLabel(level, locale)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="text-[12px]">
                🚩 {ensignLabel(fleet.ensign, locale)}
                {fleet.ensign > 0 && (
                  <span className="text-muted-foreground">
                    {" "}
                    · {tx(FLEET_UI.ensignRenown)} +
                    {Math.round(
                      (ensignRenownMultiplier(fleet.ensign) - 1) * 100,
                    )}
                    %
                  </span>
                )}
              </p>
              {ensignRule && (
                <p className="text-[11px] leading-snug text-muted-foreground">
                  {tx(ensignRule)}
                </p>
              )}
              {isHost && fleet.ensignsUnlocked < MAX_FLEET_ENSIGN && (
                <p className="text-[11px] text-muted-foreground">
                  🔒 {tx(FLEET_UI.ensignLocked)}
                </p>
              )}
            </div>
            {countWarning}
            {errorLine}
          </div>
        </DialogContent>
      </Dialog>
    );
    return (
      <div className={DOCK} data-fleet="chartered">
        <span title={tx(FLEET_UI.chartered)} className="contents">
          {dockName}
        </span>
        <span
          data-fleet-ensign={fleet.ensign}
          className="min-w-0 truncate whitespace-nowrap"
        >
          🚩 {ensignLabel(fleet.ensign, locale)}
        </span>
        <span className="shrink-0 whitespace-nowrap text-muted-foreground">
          {tx(FLEET_UI.roles)}
          {fleetColon(locale)}
          {rolesTaken}/{FLEET_ROLE_IDS.length}
        </span>
        {countChip}
        <Button
          size="sm"
          variant="secondary"
          className="h-7 shrink-0 rounded-lg px-2.5 text-[11px]"
          onClick={() => setSetupOpen(true)}
        >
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
      <div className={DOCK} data-fleet="forming">
        {dockName}
        {dockNote(FLEET_UI.waitingToStart)}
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

  // [FLEET 05] The settled Formation for this round, and the fleetmates'
  // names it speaks of.
  const view =
    state.formation && state.formation.round === game.currentRound
      ? formationView(
          state.formation.ports,
          myUserId,
          state.formation.rendezvous,
        )
      : null;
  const nameOf = (userId: string) =>
    state.captains.find((c) => c.userId === userId)?.name ?? userId;
  const due = fleet.due ?? fleetTributeDue(state);
  const left = pardonsLeft(state);
  const laidUpNote =
    me?.status === "laid_up"
      ? laidUpNoticeText(
          isFinalLeg(state) ? null : state.leg + 1,
          LAID_UP_RETURN_GOLD,
          locale,
        )
      : null;

  // [FLEET 12] Everything the dock has no room for sits at the top of the
  // Fleet dialog: every readout, this round's Formation in full, a laid up
  // notice, the Treasury deposit, and any refusal, for every captain whether
  // or not they hold a role.
  const status = (
    <section data-fleet-status>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-muted-foreground">{tx(FLEET_UI.treasury)}</dt>
        <dd>
          <strong>{state.treasury}</strong> {tx(FLEET_UI.gold)}
        </dd>
        {state.outcome === null && (
          <>
            <dt className="text-muted-foreground">{tx(FLEET_UI.tributeDue)}</dt>
            <dd>
              <strong>{due}</strong> {tx(FLEET_UI.gold)}
            </dd>
          </>
        )}
        <dt className="text-muted-foreground">{tx(FLEET_UI.pardonsLeft)}</dt>
        <dd>
          <strong>
            {left === "unlimited" ? tx(FLEET_UI.unlimited) : left}
          </strong>
        </dd>
        <dt className="text-muted-foreground">{tx(FLEET_UI.redSails)}</dt>
        <dd>
          <strong>{state.redSails}</strong> ·{" "}
          {tx(redSailsStage(state.redSails, ensignStageShift(state.ensign)))}
        </dd>
        <dt className="text-muted-foreground">{tx(FLEET_UI.honor)}</dt>
        <dd>
          <strong>{state.honor}</strong>
        </dd>
      </dl>
      {view && (
        <p className="mt-1.5 text-[12px]">
          {formationText(view, nameOf, locale)}
        </p>
      )}
      {state.outcome !== null && (
        <p
          data-fleet-ended-note
          className="mt-1.5 text-[12px] text-muted-foreground"
        >
          {tx(FLEET_UI.voyageEnded)}
        </p>
      )}
      {laidUpNote && (
        <p
          role="status"
          className="mt-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-amber-800 dark:text-amber-200"
        >
          ⚓ {laidUpNote}
        </p>
      )}
      {state.outcome === null && (
        <div className="mt-2 flex items-center gap-1.5">
          <Input
            aria-label={tx(FLEET_UI.deposit)}
            inputMode="numeric"
            value={amount}
            placeholder={tx(FLEET_UI.gold)}
            onChange={(e) => {
              setAmount(e.target.value.replace(/[^0-9]/g, ""));
              setLocalError(null);
              fleet.clearError();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") submit();
            }}
            className="h-8 w-24 text-[12px]"
          />
          <Button
            size="sm"
            className="h-8 rounded-lg"
            disabled={!amount}
            onClick={submit}
          >
            {tx(FLEET_UI.deposit)}
          </Button>
        </div>
      )}
      {errorCode && (
        <p
          role="alert"
          className="mt-1.5 flex items-start justify-between gap-2 text-red-700 dark:text-red-300"
        >
          <span>{fleetRefusalText(errorCode, locale)}</span>
          <button
            type="button"
            aria-label={tx(FLEET_UI.dismiss)}
            className="shrink-0 px-1 text-muted-foreground"
            onClick={() => {
              setLocalError(null);
              fleet.clearError();
            }}
          >
            ×
          </button>
        </p>
      )}
    </section>
  );

  // [FLEET 12] One row in the Fleet Ticker's line: the two numbers a captain
  // checks every round, whatever needs their attention, and the Fleet button.
  // A chip opens the dialog, where its full sentence waits.
  const openDetails = () => setDetailsOpen(true);
  const chip =
    "shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap";
  return (
    <div className={DOCK} data-fleet="bar">
      <span className="shrink-0 font-semibold whitespace-nowrap">
        ⚓<span className="hidden xl:inline"> {tx(FLEET_MODE_NAME)}</span>
      </span>
      {me?.role && (
        <span
          data-fleet-role={me.role}
          className={`${chip} hidden border-teal-500/30 font-normal text-muted-foreground lg:inline`}
        >
          {tx(FLEET_ROLES[me.role])}
        </span>
      )}
      <span
        data-fleet-treasury={state.treasury}
        title={tx(FLEET_UI.treasury)}
        className="shrink-0 whitespace-nowrap"
      >
        🏦
        <span className="hidden lg:inline">
          {" "}
          {tx(FLEET_UI.treasury)}
          {fleetColon(locale)}
        </span>{" "}
        <strong>{state.treasury}</strong>
      </span>
      {state.outcome === null ? (
        <span
          data-fleet-due={due}
          title={tx(FLEET_UI.tributeDue)}
          className="shrink-0 whitespace-nowrap"
        >
          ⚖️
          <span className="hidden lg:inline">
            {" "}
            {tx(FLEET_UI.tributeDue)}
            {fleetColon(locale)}
          </span>{" "}
          <strong>{due}</strong>
        </span>
      ) : (
        <button
          type="button"
          data-fleet-ended={state.outcome}
          onClick={openDetails}
          className={`${chip} border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300`}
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
          className={`${chip} min-w-0 truncate border-teal-500/30 bg-teal-500/[0.06] text-teal-800 dark:text-teal-200`}
        >
          {FORMATION_ICONS[view.kind]} {tx(FLEET_FORMATIONS[view.kind])}
        </button>
      )}
      {laidUpNote && (
        <button
          type="button"
          data-fleet-laid-up
          title={laidUpNote}
          onClick={openDetails}
          className={`${chip} border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200`}
        >
          ⚓ {tx(FLEET_UI.laidUp)}
        </button>
      )}
      <Button
        size="sm"
        variant="secondary"
        className="ml-auto h-7 shrink-0 rounded-lg px-2.5 text-[11px]"
        onClick={openDetails}
      >
        {tx(FLEET_UI.openFleet)}
      </Button>
      <FleetDetails
        open={detailsOpen}
        onOpenChange={(open) => {
          setDetailsOpen(open);
          if (!open) setLocalError(null);
        }}
        status={status}
        state={state}
        feed={fleet.feed}
        locale={locale}
        myUserId={myUserId}
        game={game}
        checkpoint={fleet.checkpoint}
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
