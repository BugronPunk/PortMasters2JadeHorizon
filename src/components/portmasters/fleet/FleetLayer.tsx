"use client";

// =====================================================================
// [FLEET 03] Fleet Voyage on screen (docs/FLEET_PLAN.md, wave 03): one
// dock beside the Fleet Ticker that charters the fleet before the voyage
// and carries its headline numbers during it, with its details dialog
// (status, briefing, captains, Fleet log) and the Fleet guide.
//
// GameRoom renders this once, in the Fleet Ticker's row. It renders nothing
// unless Fleet is switched on (FLEET_ENABLED) and the harbor is a shared
// Horizon harbor, so every other harbor, and every harbor when the switch
// is off, looks exactly as before.
// =====================================================================
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Socket } from "socket.io-client";
import { BookOpen } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { RoomDetail } from "@/lib/api";
import { edictById } from "@/lib/game/constants";
import { difficultyConfig } from "@/lib/game/difficulty";
import { CHART_TRAIT_INFO, type GameState } from "@/lib/game/types";
import {
  FLEET_ENDINGS,
  FLEET_GUIDE,
  FLEET_MAX_CAPTAINS,
  FLEET_MIN_CAPTAINS,
  FLEET_MODE_NAME,
  MAX_FLEET_ENSIGN,
  FLEET_ORDER_HELP,
  FLEET_ROLE_PASSIVE,
  FLEET_ROLES,
  FLEET_ROLE_IDS,
  FLEET_ROLE_ORDER,
  FLEET_TALENT_BRANCHES,
  FLEET_TALENT_BRANCH_IDS,
  FLEET_TALENT_HELP,
  FLEET_TIDINGS,
  FLEET_UI,
  LAID_UP_RETURN_GOLD,
  RED_SAILS_BOUNTY_PER_CAPTAIN,
  RED_SAILS_HUNT_COST,
  RED_SAILS_STAGE_HELP,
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
  audienceLevyDelivered,
  audienceLevyDone,
  audienceLevyRemaining,
  commissionDelivered,
  commissionReward,
  ensignRenownMultiplier,
  ensignStageShift,
  fleetCommissionName,
  fleetEnsignEffects,
  fleetEnsignName,
  fleetEnsignNeeded,
  fleetEnsignRule,
  fleetEnsignRoman,
  fleetItemName,
  fleetNameList,
  fleetRedSailsEffects,
  fleetRedSailsNeeded,
  fleetTidingEffects,
  fleetTidingNeeded,
  redSailsStage,
  redSailsStageId,
  isFinalLeg,
  laidUpNoticeText,
  settlementShortfall,
  fleetAlignmentNeeded,
  fleetFormationMissing,
  fleetLegRound,
  fleetLegStartRound,
  fleetPortName,
  fleetRoleEffects,
  fleetRoleNeeded,
  fleetTalentEffects,
  fleetTalentNeeded,
  fleetTributeDue,
  formationText,
  formationView,
  FLEET_FORMATIONS,
  type FleetFormationId,
  nextTalentFor,
  pardonsLeft,
  captainCountText,
  fleetEventText,
  fleetRefusalText,
  fleetText,
  fleetTier,
  fleetColon,
  rescuePolicyText,
  savedCourse,
  talentCost,
  talentId,
  tidingAsksVolunteer,
  tidingOutcome,
  type Bilingual,
  type FleetAudience,
  type FleetCommission,
  type FleetLocale,
  type FleetState,
  type FleetTalentId,
  type FleetTidingEffect,
  type FleetTidingOptionId,
} from "@/lib/game/fleet";
import { useFleet } from "./useFleet";

type Props = {
  socket: Socket | null;
  room: RoomDetail;
  isHost: boolean;
  memberCount: number;
  game: GameState;
  act: (fn: (g: GameState, logs: string[]) => void) => void;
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

// "No Ensign" or "IV · Empty Coffers", for the picker and the dialog.
function ensignLabel(level: number, locale: FleetLocale): string {
  if (level <= 0) return fleetText(FLEET_UI.ensignNone, locale);
  const name = fleetEnsignName(level);
  return `${fleetEnsignRoman(level)} · ${name ? fleetText(name, locale) : ""}`;
}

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

  const guide = (
    <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>⚓ {tx(FLEET_UI.guide)}</DialogTitle>
          <DialogDescription>{tx(FLEET_MODE_NAME)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-[13px] leading-relaxed">
          {FLEET_GUIDE.map((section) => (
            <section key={section.title.en}>
              <h3 className="mb-0.5 font-semibold">{tx(section.title)}</h3>
              <p className="text-muted-foreground">{tx(section.body)}</p>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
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
                        <span className="block text-[12px] font-semibold">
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

function FleetDetails({
  open,
  onOpenChange,
  state,
  feed,
  locale,
  myUserId,
  game,
  checkpoint,
  onOrder,
  onHunt,
  onBounty,
  onDeliver,
  onVote,
  onVoteTiding,
  onVolunteerTiding,
  onDeliverLevy,
  status,
  onGuide,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: FleetState;
  feed: ReturnType<typeof useFleet>["feed"];
  locale: FleetLocale;
  myUserId: string;
  game: GameState;
  checkpoint: { round: number; phase: string } | null;
  onOrder: (target?: string) => void;
  onHunt: () => void;
  onBounty: () => void;
  onDeliver: (commissionId: string, item: string, units: number) => void;
  onVote: (talent: FleetTalentId) => void;
  onVoteTiding: (option: FleetTidingOptionId) => void;
  onVolunteerTiding: () => void;
  onDeliverLevy: (item: string, units: number) => void;
  status: ReactNode;
  onGuide: () => void;
}) {
  const tx = (entry: Bilingual) => fleetText(entry, locale);
  const tier = fleetTier(state.difficulty);
  const config = difficultyConfig(state.difficulty);
  const tierName =
    locale === "zh" ? (config.nameZh ?? config.name) : config.name;
  const nameOf = (userId: string) =>
    state.captains.find((c) => c.userId === userId)?.name ?? userId;
  const pardons =
    tier.pardons === "unlimited"
      ? tx(FLEET_UI.unlimited)
      : String(tier.pardons);
  const rescues = rescuePolicyText(tier.rescues, locale);
  const ensignRule = fleetEnsignRule(state.ensign);
  const separator = locale === "zh" ? "、" : ", ";
  // [FLEET 10] What a tiding's answer gives the fleet, in one short line.
  const effectText = (effect: FleetTidingEffect) => {
    const parts: string[] = [];
    if (effect.treasury)
      parts.push(
        `${effect.treasury > 0 ? "+" : ""}${effect.treasury} ${tx(FLEET_UI.gold)}`,
      );
    if (effect.honor)
      parts.push(
        `${effect.honor > 0 ? "+" : ""}${effect.honor} ${tx(FLEET_UI.honor)}`,
      );
    if (effect.redSails)
      parts.push(`-${effect.redSails} ${tx(FLEET_UI.redSails)}`);
    return parts.join(separator);
  };
  const [target, setTarget] = useState(myUserId);

  // [FLEET 06] This captain's role and its order. An order can be given
  // only while the room is on the Sea Chart, once per leg; the server has
  // the last word, so this only decides what the button offers.
  const me = state.captains.find((c) => c.userId === myUserId) ?? null;
  const role = me?.role ?? null;
  const order = role ? FLEET_ROLE_ORDER[role] : null;
  const used = state.orders.some(
    (o) => o.leg === state.leg && o.userId === myUserId,
  );
  const onChart = checkpoint
    ? checkpoint.phase === "chart" && checkpoint.round === game.currentRound
    : String(game.phase) === "chart";
  const sailing = state.captains.filter((c) => c.status === "sailing");
  const chosenTarget = sailing.some((c) => c.userId === target)
    ? target
    : myUserId;
  const legOrders = state.orders.filter((o) => o.leg === state.leg);

  // [FLEET 07] The Red Sails, as this dialog shows them: the stage in force,
  // a Blockade's port for this round, and the two ways to lower them. The
  // server has the last word on both.
  const stageId = redSailsStageId(
    state.redSails,
    ensignStageShift(state.ensign),
  );
  const stage = redSailsStage(state.redSails, ensignStageShift(state.ensign));
  const blockadePort =
    state.blockade && state.blockade.round === game.currentRound
      ? state.blockade.port
      : null;
  const redSailsEffects = fleetRedSailsEffects(
    state,
    myUserId,
    game.currentRound,
  );
  const huntedThisRound = state.hunts.some(
    (h) => h.leg === state.leg && h.round === game.currentRound,
  );
  const bountyCost = RED_SAILS_BOUNTY_PER_CAPTAIN * state.captains.length;
  const canHunt =
    role === "warship" &&
    me?.status === "sailing" &&
    onChart &&
    !huntedThisRound &&
    state.redSails > 0 &&
    state.treasury >= RED_SAILS_HUNT_COST;
  const canBounty =
    me?.status === "sailing" &&
    onChart &&
    state.redSails > 0 &&
    state.treasury >= bountyCost;

  // [FLEET 08] Grand Commissions: the open ones for this leg, what has
  // already closed, and whether goods may be delivered right now. The
  // server has the last word on every delivery.
  const trading = checkpoint
    ? checkpoint.phase === "2" && checkpoint.round === game.currentRound
    : String(game.phase) === "2";
  const canDeliver = trading && me?.status === "sailing";
  const openCommissions = state.commissions.filter(
    (c) => c.leg === state.leg && !c.completed && !c.expired,
  );
  const pastCommissions = state.commissions.filter(
    (c) => c.leg === state.leg && (c.completed || c.expired),
  );
  const merchantSailing = state.captains.some(
    (c) => c.role === "merchantman" && c.status === "sailing",
  );

  // [FLEET 09] The Fleet Council: whether the ballot is open now, the votes
  // cast so far, and the next step of each branch. The server counts the
  // ballot as the fleet sets sail, so this only decides what the panel shows.
  const councilRound =
    state.leg >= 2 &&
    state.councilLeg === state.leg &&
    game.currentRound === fleetLegStartRound(state.difficulty, state.leg);
  const councilOpen = councilRound && onChart && me?.status === "sailing";
  const myVote = state.votes[myUserId] ?? null;
  const voteCounts = new Map<FleetTalentId, string[]>();
  for (const [userId, talent] of Object.entries(state.votes)) {
    const names = voteCounts.get(talent) ?? [];
    names.push(nameOf(userId));
    voteCounts.set(talent, names);
  }

  // [FLEET 10] The Fleet Tiding: where the ballot stands, who answered
  // what, and the answer the fleet chose once the ballot is counted. The
  // server keeps the last word; Diplomacy I turns the odds exact.
  const tiding =
    state.tiding && state.tiding.leg === state.leg ? state.tiding : null;
  const tidingRound =
    !!tiding &&
    game.currentRound === fleetLegStartRound(state.difficulty, state.leg);
  const tidingOpen =
    !!tiding &&
    tiding.choice === null &&
    tidingRound &&
    onChart &&
    me?.status === "sailing";
  const myTidingVote = tiding?.votes[myUserId] ?? null;
  const tidingVoteCounts = new Map<FleetTidingOptionId, string[]>();
  if (tiding)
    for (const [userId, option] of Object.entries(tiding.votes)) {
      const names = tidingVoteCounts.get(option) ?? [];
      names.push(nameOf(userId));
      tidingVoteCounts.set(option, names);
    }
  const tidingOut = tiding ? tidingOutcome(tiding) : null;
  const tidingDef = tiding ? FLEET_TIDINGS[tiding.id] : null;
  const exactOdds = state.talents.includes("diplomacy_1");

  // [FLEET 10] The Imperial Audience: heard on Monsoon Season's final leg.
  // The Levy lives in each captain's own hold; the Feat is read from the
  // Treasury after the Tribute is paid.
  const audience =
    state.audience && state.audience.leg === state.leg ? state.audience : null;
  const canDeliverLevy = trading && me?.status === "sailing";

  // The Flagship sees the next leg's edict before the fleet reaches it.
  const nextEdictId =
    role === "flagship" && state.leg < tier.legs.length
      ? game.assessments.find(
          (a) => a.round === fleetLegRound(state.difficulty, state.leg + 1),
        )?.edict
      : undefined;
  const nextEdict = nextEdictId ? edictById(nextEdictId) : undefined;
  // The Scout sees the next round's chart, traits and all.
  const chart = game.chart;
  const nextOffset = chart ? game.currentRound - chart.rounds[0] + 1 : -1;
  const scoutSight =
    role === "scout" && chart && nextOffset >= 0
      ? (chart.columns[nextOffset] ?? []).map((c) => ({
          port: c.port,
          trait: chart.traits[c.port],
        }))
      : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>⚓ {tx(FLEET_MODE_NAME)}</DialogTitle>
          <DialogDescription>{tierName}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 text-[13px]">
          {status}
          <section>
            <h3 className="mb-1 font-semibold">{tx(FLEET_UI.briefing)}</h3>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              {state.outcome !== null && (
                <>
                  <dt className="text-muted-foreground">
                    {tx(FLEET_UI.result)}
                  </dt>
                  <dd data-fleet-outcome={state.outcome}>
                    🏁 {tx(FLEET_ENDINGS[state.outcome])}
                  </dd>
                </>
              )}
              <dt className="text-muted-foreground">{tx(FLEET_UI.legs)}</dt>
              <dd>{tier.legs.join(" · ")}</dd>
              <dt className="text-muted-foreground">
                {tx(FLEET_UI.tributeByLeg)}
              </dt>
              <dd>{tier.tributePerCaptain.join(separator)}</dd>
              <dt className="text-muted-foreground">{tx(FLEET_UI.pardons)}</dt>
              <dd>{pardons}</dd>
              <dt className="text-muted-foreground">{tx(FLEET_UI.rescues)}</dt>
              <dd>{rescues}</dd>
              <dt className="text-muted-foreground">
                {tx(FLEET_UI.ensignCurrent)}
              </dt>
              <dd data-fleet-ensign-state={state.ensign}>
                {ensignLabel(state.ensign, locale)}
                {state.ensign > 0 && (
                  <span className="block text-[11px] text-muted-foreground">
                    {tx(FLEET_UI.ensignRenown)} +
                    {Math.round(
                      (ensignRenownMultiplier(state.ensign) - 1) * 100,
                    )}
                    %
                  </span>
                )}
              </dd>
            </dl>
            {ensignRule && (
              <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                {tx(ensignRule)}
              </p>
            )}
          </section>
          <section>
            <h3 className="mb-1 font-semibold">{tx(FLEET_UI.captains)}</h3>
            <ul className="space-y-1">
              {state.captains.map((c) => (
                <li
                  key={c.userId}
                  className="flex items-start justify-between gap-3"
                >
                  <span className="min-w-0">
                    <span className="block truncate">{c.name}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {c.role ? tx(FLEET_ROLES[c.role]) : tx(FLEET_UI.noRole)}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-muted-foreground">
                    {tx(
                      c.status === "sailing"
                        ? FLEET_UI.sailing
                        : FLEET_UI.laidUp,
                    )}{" "}
                    · {c.deposited} {tx(FLEET_UI.gold)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section
            className="rounded-xl border border-teal-500/25 px-2.5 py-2"
            data-fleet-orders
          >
            <h3 className="mb-1 font-semibold">
              {tx(FLEET_UI.roles)}
              {fleetColon(locale)}
              {role ? tx(FLEET_ROLES[role]) : tx(FLEET_UI.noRole)}
            </h3>
            {role && (
              <p className="mb-1.5 text-[12px] leading-snug text-muted-foreground">
                {tx(FLEET_ROLE_PASSIVE[role])}
              </p>
            )}
            {order && role ? (
              <div className="space-y-1.5">
                <p className="font-medium">🚩 {tx(FLEET_ROLES[role].order)}</p>
                <p className="text-[12px] leading-snug text-muted-foreground">
                  {tx(FLEET_ORDER_HELP[order])}
                </p>
                {order === "open_stores" && !used && (
                  <label className="flex flex-wrap items-center gap-1.5 text-[12px]">
                    <span className="text-muted-foreground">
                      {tx(FLEET_UI.orderTarget)}
                    </span>
                    <select
                      value={chosenTarget}
                      onChange={(e) => setTarget(e.target.value)}
                      className="h-8 max-w-full rounded-lg border border-border/70 bg-card/80 px-2 text-[12px]"
                    >
                      {sailing.map((c) => (
                        <option key={c.userId} value={c.userId}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    className="h-8 rounded-lg"
                    disabled={
                      used ||
                      !onChart ||
                      me?.status !== "sailing" ||
                      (order === "open_stores" && !chosenTarget)
                    }
                    onClick={() =>
                      onOrder(
                        order === "open_stores" ? chosenTarget : undefined,
                      )
                    }
                  >
                    {used ? tx(FLEET_UI.orderUsed) : tx(FLEET_UI.orderNow)}
                  </Button>
                  {!used && !onChart && (
                    <span className="text-[11px] text-muted-foreground">
                      {tx(FLEET_UI.orderOnChart)}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-[12px] text-muted-foreground">
                {tx(FLEET_UI.noRoleNote)}
              </p>
            )}
            {nextEdict && (
              <p className="mt-1.5 text-[12px]">
                🔮 {tx(FLEET_UI.nextEdict)}
                {fleetColon(locale)}
                {nextEdict.icon}{" "}
                {locale === "zh"
                  ? (nextEdict.nameZh ?? nextEdict.name)
                  : nextEdict.name}
              </p>
            )}
            {scoutSight.length > 0 && (
              <p className="mt-1.5 text-[12px]">
                🧭 {tx(FLEET_UI.scoutSight)}
                {fleetColon(locale)}
                {scoutSight
                  .map(({ port, trait }) => {
                    const info = trait ? CHART_TRAIT_INFO[trait] : undefined;
                    const name = fleetPortName(port, locale);
                    if (!info) return name;
                    const traitName =
                      locale === "zh" ? (info.nameZh ?? info.name) : info.name;
                    return `${name} · ${info.icon} ${traitName}`;
                  })
                  .join(separator)}
              </p>
            )}
          </section>
          <section
            className="rounded-xl border border-rose-500/25 px-2.5 py-2"
            data-fleet-red-sails-panel
          >
            <h3 className="mb-1 flex flex-wrap items-baseline gap-x-1.5 font-semibold">
              <span>🏴 {tx(FLEET_UI.redSails)}</span>
              <span className="text-[12px] font-normal text-muted-foreground">
                {tx(FLEET_UI.redSailsStage)}
                {fleetColon(locale)}
                {tx(stage)} · {state.redSails}
              </span>
            </h3>
            <p className="text-[12px] leading-snug text-muted-foreground">
              {tx(RED_SAILS_STAGE_HELP[stageId])}
            </p>
            {blockadePort && (
              <p className="mt-1.5 text-[12px] text-rose-700 dark:text-rose-300">
                ⛔ {tx(FLEET_UI.redSailsClosed)}
                {fleetColon(locale)}
                {fleetPortName(blockadePort, locale)}
              </p>
            )}
            {redSailsEffects?.escortCover && (
              <p className="mt-1.5 text-[12px] text-teal-700 dark:text-teal-300">
                🛡️ {tx(FLEET_UI.redSailsCover)}
              </p>
            )}
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <div className="min-w-0 rounded-lg border border-border/60 px-2 py-1.5">
                <p className="font-medium">⚔️ {tx(FLEET_UI.redSailsHunt)}</p>
                <p className="text-[11px] leading-snug text-muted-foreground">
                  {tx(FLEET_UI.redSailsHuntNote)} {RED_SAILS_HUNT_COST}{" "}
                  {tx(FLEET_UI.gold)}
                </p>
                {role === "warship" && (
                  <Button
                    size="sm"
                    className="mt-1.5 h-8 rounded-lg"
                    disabled={!canHunt}
                    onClick={onHunt}
                  >
                    {huntedThisRound
                      ? tx(FLEET_UI.redSailsHuntUsed)
                      : tx(FLEET_UI.redSailsHunt)}
                  </Button>
                )}
              </div>
              <div className="min-w-0 rounded-lg border border-border/60 px-2 py-1.5">
                <p className="font-medium">💰 {tx(FLEET_UI.redSailsBounty)}</p>
                <p className="text-[11px] leading-snug text-muted-foreground">
                  {tx(FLEET_UI.redSailsBountyNote)} {bountyCost}{" "}
                  {tx(FLEET_UI.gold)}
                </p>
                <Button
                  size="sm"
                  variant="secondary"
                  className="mt-1.5 h-8 rounded-lg"
                  disabled={!canBounty}
                  onClick={onBounty}
                >
                  {tx(FLEET_UI.redSailsBounty)}
                </Button>
              </div>
            </div>
            {!onChart && (
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                {tx(FLEET_UI.redSailsOnChart)}
              </p>
            )}
          </section>
          <section
            className="rounded-xl border border-amber-500/25 px-2.5 py-2"
            data-fleet-commissions
          >
            <h3 className="mb-1 flex flex-wrap items-baseline gap-x-1.5 font-semibold">
              <span>📜 {tx(FLEET_UI.commissions)}</span>
              <span className="text-[12px] font-normal text-muted-foreground">
                {tx(FLEET_UI.honor)}
                {fleetColon(locale)}
                {state.honor}
              </span>
            </h3>
            {openCommissions.length === 0 ? (
              <p className="text-[12px] text-muted-foreground">
                {tx(FLEET_UI.commissionNoOpen)}
              </p>
            ) : (
              <div className="space-y-2">
                {openCommissions.map((commission) => (
                  <CommissionCard
                    key={commission.id}
                    commission={commission}
                    state={state}
                    game={game}
                    locale={locale}
                    canDeliver={canDeliver}
                    onDeliver={onDeliver}
                  />
                ))}
              </div>
            )}
            {!trading && (
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                {tx(FLEET_UI.commissionTradeOnly)}
              </p>
            )}
            {merchantSailing && openCommissions.length > 0 && (
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                🛒 {tx(FLEET_UI.commissionMerchant)}
              </p>
            )}
            {pastCommissions.length > 0 && (
              <div className="mt-2">
                <p className="text-[11px] font-semibold text-muted-foreground">
                  {tx(FLEET_UI.commissionHistory)}
                </p>
                <ul className="mt-0.5 space-y-0.5 text-[12px] text-muted-foreground">
                  {pastCommissions.map((c) => (
                    <li key={c.id}>
                      📜 {fleetCommissionName(c.id, locale)} ·{" "}
                      {tx(
                        c.completed
                          ? FLEET_UI.commissionCompleted
                          : FLEET_UI.commissionExpired,
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
          <section
            className="rounded-xl border border-sky-500/25 px-2.5 py-2"
            data-fleet-council
          >
            <h3 className="mb-1 flex flex-wrap items-baseline gap-x-1.5 font-semibold">
              <span>🏛️ {tx(FLEET_UI.council)}</span>
              <span className="text-[12px] font-normal text-muted-foreground">
                {tx(FLEET_UI.talents)} · {tx(FLEET_UI.honor)}
                {fleetColon(locale)}
                {state.honor}
              </span>
            </h3>
            <p className="text-[12px] leading-snug text-muted-foreground">
              {councilOpen
                ? tx(FLEET_UI.councilOpen)
                : tx(FLEET_UI.councilNoCouncil)}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {tx(FLEET_UI.councilWinner)}
            </p>
            {state.talents.length === 0 && !councilOpen && (
              <p className="mt-1 text-[12px] text-muted-foreground">
                {tx(FLEET_UI.councilNone)}
              </p>
            )}
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {FLEET_TALENT_BRANCH_IDS.map((branch) => {
                const info = FLEET_TALENT_BRANCHES[branch];
                const next = nextTalentFor(state.talents, branch);
                return (
                  <div
                    key={branch}
                    className="min-w-0 rounded-lg border border-border/60 px-2 py-1.5"
                    data-fleet-branch={branch}
                  >
                    <p className="font-medium">{tx(info)}</p>
                    <ul className="mt-1 space-y-1.5">
                      {info.talents.map((name, i) => {
                        const id = talentId(branch, i + 1);
                        const owned = state.talents.includes(id);
                        const isNext = next === id;
                        const votes = voteCounts.get(id) ?? [];
                        const mine = myVote === id;
                        return (
                          <li key={id} className="min-w-0 text-[12px]">
                            <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-0.5">
                              <span className="min-w-0 leading-snug">
                                <span
                                  className={
                                    owned ? "font-semibold" : undefined
                                  }
                                >
                                  {tx(name)}
                                </span>
                                <span className="block text-[11px] text-muted-foreground">
                                  {tx(FLEET_TALENT_HELP[id])}
                                </span>
                              </span>
                              <span className="shrink-0 text-[11px] text-muted-foreground">
                                {tx(FLEET_UI.councilCost)} {talentCost(id)}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                              {owned ? (
                                <span className="rounded-full border border-teal-500/30 px-1.5 py-0.5 text-[10px] text-teal-700 dark:text-teal-300">
                                  ✓ {tx(FLEET_UI.councilOwned)}
                                </span>
                              ) : isNext ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant={mine ? "default" : "secondary"}
                                    className="h-7 rounded-lg px-2 text-[11px]"
                                    disabled={!councilOpen}
                                    aria-pressed={mine}
                                    data-fleet-vote={id}
                                    onClick={() => onVote(id)}
                                  >
                                    {mine
                                      ? tx(FLEET_UI.councilVoted)
                                      : tx(FLEET_UI.councilVote)}
                                  </Button>
                                  {votes.length > 0 && (
                                    <span className="min-w-0 text-[11px] text-muted-foreground">
                                      {tx(FLEET_UI.councilVotes)} {votes.length}{" "}
                                      · {fleetNameList(votes, locale === "zh")}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-[10px] text-muted-foreground">
                                  {tx(FLEET_UI.councilLocked)}
                                </span>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>
          <section
            className="rounded-xl border border-violet-500/25 px-2.5 py-2"
            data-fleet-tiding
          >
            <h3 className="mb-1 flex flex-wrap items-baseline gap-x-1.5 font-semibold">
              <span>📖 {tx(FLEET_UI.tidings)}</span>
              {tidingDef && (
                <span className="text-[12px] font-normal text-muted-foreground">
                  {tx(tidingDef.name)}
                </span>
              )}
            </h3>
            {!tidingDef || !tiding ? (
              <p className="text-[12px] text-muted-foreground">
                {tx(FLEET_UI.tidingNoTiding)}
              </p>
            ) : (
              <>
                <p className="text-[12px] leading-snug text-muted-foreground">
                  {tx(tidingDef.story)}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {tiding.choice !== null
                    ? tx(FLEET_UI.tidingAnswered)
                    : tidingRound
                      ? tx(FLEET_UI.tidingWinner)
                      : tx(FLEET_UI.tidingNoAnswer)}
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {(["a", "b"] as const).map((optionId) => {
                    const option = tidingDef.options[optionId];
                    const votes = tidingVoteCounts.get(optionId) ?? [];
                    const mine = myTidingVote === optionId;
                    return (
                      <div
                        key={optionId}
                        className="min-w-0 rounded-lg border border-border/60 px-2 py-1.5"
                        data-fleet-tiding-option={optionId}
                      >
                        <p className="font-medium">{tx(option.name)}</p>
                        <p className="text-[11px] leading-snug text-muted-foreground">
                          {tx(option.help)}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                          {!option.odds && (
                            <span className="text-[11px] text-teal-700 dark:text-teal-300">
                              {effectText(option.effect)}
                            </span>
                          )}
                          {option.odds && exactOdds && (
                            <span className="rounded-full border border-border/60 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              {tx(FLEET_UI.tidingChance)}
                              {fleetColon(locale)}
                              {Math.round(option.odds.chance * 100)}%
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                          <Button
                            size="sm"
                            variant={mine ? "default" : "secondary"}
                            className="h-7 rounded-lg px-2 text-[11px]"
                            disabled={!tidingOpen}
                            aria-pressed={mine}
                            data-fleet-tiding-vote={optionId}
                            onClick={() => onVoteTiding(optionId)}
                          >
                            {mine
                              ? tx(FLEET_UI.tidingVoted)
                              : tx(FLEET_UI.tidingVote)}
                          </Button>
                          {votes.length > 0 && (
                            <span className="min-w-0 text-[11px] text-muted-foreground">
                              {tx(FLEET_UI.tidingVotes)} {votes.length} ·{" "}
                              {fleetNameList(votes, locale === "zh")}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {tidingAsksVolunteer(tiding.id) && tiding.choice === null && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                    <span className="text-muted-foreground">
                      {tx(FLEET_UI.tidingVolunteer)}
                      {fleetColon(locale)}
                      {tiding.volunteer
                        ? nameOf(tiding.volunteer)
                        : tx(FLEET_UI.tidingVolunteerNone)}
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-7 rounded-lg px-2 text-[11px]"
                      disabled={
                        !tidingOpen ||
                        (!!tiding.volunteer && tiding.volunteer !== myUserId)
                      }
                      data-fleet-tiding-volunteer
                      onClick={onVolunteerTiding}
                    >
                      {tiding.volunteer === myUserId
                        ? tx(FLEET_UI.tidingVolunteered)
                        : tx(FLEET_UI.tidingVolunteer)}
                    </Button>
                  </div>
                )}
                {tiding.choice !== null && tidingOut && (
                  <div className="mt-2 rounded-lg border border-violet-500/30 bg-violet-500/5 px-2 py-1.5 text-[12px]">
                    <p>
                      🏳️ {tx(FLEET_UI.tidingChosen)}
                      {fleetColon(locale)}
                      <strong>{tx(tidingOut.option.name)}</strong>
                    </p>
                    {tidingOut.succeeded !== null && (
                      <p className="text-[11px] text-muted-foreground">
                        {tx(
                          tidingOut.succeeded
                            ? FLEET_UI.tidingSuccess
                            : FLEET_UI.tidingFailure,
                        )}
                      </p>
                    )}
                    {effectText(tidingOut.effect) && (
                      <p className="text-[11px] text-muted-foreground">
                        {effectText(tidingOut.effect)}
                      </p>
                    )}
                    {tiding.volunteer && (
                      <p className="text-[11px] text-muted-foreground">
                        {tx(FLEET_UI.tidingVolunteerNamed)}
                        {fleetColon(locale)}
                        {nameOf(tiding.volunteer)}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
          {audience && (
            <AudiencePanel
              audience={audience}
              state={state}
              game={game}
              locale={locale}
              canDeliver={canDeliverLevy}
              onDeliver={onDeliverLevy}
            />
          )}
          <section>
            <h3 className="mb-1 font-semibold">{tx(FLEET_UI.ordersThisLeg)}</h3>
            {legOrders.length === 0 ? (
              <p className="text-muted-foreground">{tx(FLEET_UI.noOrders)}</p>
            ) : (
              <ul className="space-y-1">
                {legOrders.map((o) => (
                  <li key={`${o.leg}-${o.userId}`}>
                    {fleetEventText(
                      {
                        kind: "order_used",
                        userId: o.userId,
                        role: o.role,
                        order: o.order,
                        ...(o.targetUserId
                          ? { targetUserId: o.targetUserId }
                          : {}),
                      },
                      locale,
                      nameOf,
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h3 className="mb-1 font-semibold">{tx(FLEET_UI.feed)}</h3>
            {feed.length === 0 ? (
              <p className="text-muted-foreground">{tx(FLEET_UI.noEvents)}</p>
            ) : (
              <ul className="max-h-48 space-y-1 overflow-y-auto">
                {feed.map((event, i) => (
                  <li key={`${event.kind}-${i}`}>
                    {fleetEventText(event, locale, nameOf)}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <Button
            variant="secondary"
            size="sm"
            className="rounded-lg"
            onClick={onGuide}
          >
            <BookOpen className="h-3.5 w-3.5" /> {tx(FLEET_UI.guide)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// [FLEET 10] The Imperial Audience 进宫面圣: the final leg's Levy and Feat.
// The Levy asks for two goods, one unit per captain of each, delivered
// during Trade Transactions from each captain's own hold; the Feat is the
// Gold the Treasury must still hold after the Tribute is paid. The server
// checks every delivery against the stored save.
function AudiencePanel({
  audience,
  state,
  game,
  locale,
  canDeliver,
  onDeliver,
}: {
  audience: FleetAudience;
  state: FleetState;
  game: GameState;
  locale: FleetLocale;
  canDeliver: boolean;
  onDeliver: (item: string, units: number) => void;
}) {
  const tx = (entry: Bilingual) => fleetText(entry, locale);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const done = audienceLevyDone(audience);
  return (
    <section
      className="rounded-xl border border-yellow-500/30 px-2.5 py-2"
      data-fleet-audience
    >
      <h3 className="mb-1 flex flex-wrap items-baseline gap-x-1.5 font-semibold">
        <span>👑 {tx(FLEET_UI.audience)}</span>
        <span className="text-[12px] font-normal text-muted-foreground">
          {tx(FLEET_UI.audienceLevy)} · {tx(FLEET_UI.audienceFeat)}
        </span>
      </h3>
      <p className="text-[12px] leading-snug text-muted-foreground">
        {tx(FLEET_UI.audienceIntro)}
      </p>
      <p
        className={`mt-1 text-[12px] ${
          audience.passed === null
            ? "text-muted-foreground"
            : audience.passed
              ? "text-teal-700 dark:text-teal-300"
              : "text-rose-700 dark:text-rose-300"
        }`}
      >
        {audience.passed === null
          ? tx(FLEET_UI.audienceNotYet)
          : tx(
              audience.passed
                ? FLEET_UI.audiencePassed
                : FLEET_UI.audienceFailed,
            )}
      </p>
      <div className="mt-2 space-y-1.5">
        <p className="text-[11px] font-semibold">{tx(FLEET_UI.audienceLevy)}</p>
        <ul className="space-y-1">
          {audience.levy.map((g) => {
            const delivered = audienceLevyDelivered(audience, g.item);
            const remaining = audienceLevyRemaining(audience, g.item);
            const held = game.inventory[g.item] || 0;
            const max = Math.min(remaining, held);
            const raw = amounts[g.item] ?? "";
            const n = Number(raw);
            const ok =
              canDeliver &&
              remaining > 0 &&
              Number.isInteger(n) &&
              n > 0 &&
              n <= max;
            return (
              <li
                key={g.item}
                className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]"
              >
                <span className="min-w-0 leading-snug">
                  <span className="font-medium">
                    {fleetItemName(g.item, locale)}
                  </span>{" "}
                  <span className="text-muted-foreground">
                    ×{g.units} · {tx(FLEET_UI.commissionDelivered)} {delivered}/
                    {g.units} · {tx(FLEET_UI.commissionHave)} {held}
                  </span>
                </span>
                {remaining > 0 && canDeliver && (
                  <span className="ml-auto flex shrink-0 items-center gap-1">
                    <Input
                      aria-label={`${tx(FLEET_UI.commissionUnits)} ${fleetItemName(g.item, locale)}`}
                      inputMode="numeric"
                      value={raw}
                      placeholder={String(max)}
                      onChange={(e) => {
                        const next = e.target.value.replace(/[^0-9]/g, "");
                        setAmounts((prev) => ({ ...prev, [g.item]: next }));
                      }}
                      className="h-7 w-14 text-[12px]"
                    />
                    <Button
                      size="sm"
                      className="h-7 rounded-lg px-2 text-[11px]"
                      disabled={!ok}
                      onClick={() => {
                        if (!ok) return;
                        onDeliver(g.item, n);
                        setAmounts((prev) => ({ ...prev, [g.item]: "" }));
                      }}
                    >
                      {tx(FLEET_UI.audienceDeliver)}
                    </Button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {!done && (
          <p className="text-[11px] leading-snug text-muted-foreground">
            {tx(FLEET_UI.audienceLevyNote)}
          </p>
        )}
      </div>
      <p className="mt-1.5 text-[12px]">
        {tx(FLEET_UI.audienceFeat)}
        {fleetColon(locale)}
        <strong>{audience.feat}</strong> {tx(FLEET_UI.gold)} ·{" "}
        {tx(FLEET_UI.audienceHeld)}
        {fleetColon(locale)}
        {state.treasury} {tx(FLEET_UI.gold)}
      </p>
      <p className="text-[11px] leading-snug text-muted-foreground">
        {tx(FLEET_UI.audienceFeatNote)}
      </p>
    </section>
  );
}

// [FLEET 08] One open Grand Commission: every good it asks for, how much the
// fleet has delivered, what this captain holds, and a box to deliver part of
// it while the room is in Trade Transaction. The server checks the delivery
// against the stored save, so this only decides what the button offers.
function CommissionCard({
  commission,
  state,
  game,
  locale,
  canDeliver,
  onDeliver,
}: {
  commission: FleetCommission;
  state: FleetState;
  game: GameState;
  locale: FleetLocale;
  canDeliver: boolean;
  onDeliver: (commissionId: string, item: string, units: number) => void;
}) {
  const tx = (entry: Bilingual) => fleetText(entry, locale);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const reward = commissionReward(state, commission);
  return (
    <div
      className="min-w-0 rounded-lg border border-border/60 px-2 py-1.5"
      data-fleet-commission={commission.id}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <p className="font-medium">
          📜 {fleetCommissionName(commission.id, locale)}
        </p>
        <p className="text-[11px] text-muted-foreground">
          {tx(FLEET_UI.commissionReward)}
          {fleetColon(locale)}
          <strong>
            {reward} {tx(FLEET_UI.gold)}
          </strong>
        </p>
      </div>
      <ul className="mt-1 space-y-1">
        {commission.items.map((g) => {
          const delivered = commissionDelivered(commission, g.item);
          const remaining = Math.max(0, g.units - delivered);
          const held = game.inventory[g.item] || 0;
          const max = Math.min(remaining, held);
          const raw = amounts[g.item] ?? "";
          const n = Number(raw);
          const ok =
            canDeliver &&
            remaining > 0 &&
            Number.isInteger(n) &&
            n > 0 &&
            n <= max;
          return (
            <li
              key={g.item}
              className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]"
            >
              <span className="min-w-0 leading-snug">
                <span className="font-medium">
                  {fleetItemName(g.item, locale)}
                </span>{" "}
                <span className="text-muted-foreground">
                  ×{g.units} · {tx(FLEET_UI.commissionDelivered)} {delivered}/
                  {g.units} · {tx(FLEET_UI.commissionHave)} {held}
                </span>
              </span>
              {remaining > 0 && canDeliver && (
                <span className="ml-auto flex shrink-0 items-center gap-1">
                  <Input
                    aria-label={`${tx(FLEET_UI.commissionUnits)} ${fleetItemName(g.item, locale)}`}
                    inputMode="numeric"
                    value={raw}
                    placeholder={String(max)}
                    onChange={(e) => {
                      const next = e.target.value.replace(/[^0-9]/g, "");
                      setAmounts((prev) => ({ ...prev, [g.item]: next }));
                    }}
                    className="h-7 w-14 text-[12px]"
                  />
                  <Button
                    size="sm"
                    className="h-7 rounded-lg px-2 text-[11px]"
                    disabled={!ok}
                    onClick={() => {
                      if (!ok) return;
                      onDeliver(commission.id, g.item, n);
                      setAmounts((prev) => ({ ...prev, [g.item]: "" }));
                    }}
                  >
                    {tx(FLEET_UI.commissionDeliver)}
                  </Button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
