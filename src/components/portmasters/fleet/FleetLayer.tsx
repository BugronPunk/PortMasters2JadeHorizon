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
import type { Act } from "@/lib/useGameSession";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Socket } from "socket.io-client";
import {
  BookOpen,
  Flag,
  Info,
  Landmark,
  Lock,
  Medal,
  Scale,
  ShieldCheck,
  Skull,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ManualDialog } from "../ManualDialog";
import { Grid, Notice, Pill, StatTile } from "../shared";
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
  room: RoomSummary;
  isHost: boolean;
  memberCount: number;
  game: GameState;
  act: Act;
  locale: FleetLocale;
  myUserId: string;
  notify: Notify;
};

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
  notify,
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
    if (billShortfall !== null)
      reportBills(game.currentRound, game.voyageEpoch, billShortfall);
  }, [billShortfall, game.currentRound, game.voyageEpoch, reportBills]);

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

  // [FLEET 12] The Fleet dock is one short row at the end of the Fleet
  // Ticker's line, so it reads as part of the header rather than a panel
  // pushed into the play area. Every state of it shares these pieces: its
  // name, a short note that opens to its full sentence, the captain count
  // when it is out of range, and the guide behind an icon. Words marked
  // pm-dock-more give way first as the line narrows, then the note's text,
  // and last what is marked pm-dock-aside (styles/game.css). A word that
  // gives way is still read out.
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
      // [FLEET 12] Only a harbor made with the Shared Sea Chart can sail as a
      // fleet, and the setting cannot change once the harbor exists. Its host
      // is told why, rather than offered a charter the server would refuse;
      // the other captains chose nothing, so they see nothing.
      if (!room.sharedChart) {
        if (!isHost) return null;
        return (
          <div className="pm-dock" data-fleet="charter-closed">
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
          <div className="pm-dock" data-fleet="charter-wait">
            {dockName}
            {dockNote(FLEET_UI.charterWaitShort, FLEET_UI.charterHostOnly)}
            {guideButton}
            {guide}
          </div>
        );
      }
      return (
        <div className="pm-dock" data-fleet="charter">
          {dockName}
          {countChip}
          <Button
            size="sm"
            variant="gold"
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
    // [FLEET 03] The roster and Ensign pickers live in a dialog. They are set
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
              <Grid min="7.4rem" className="gap-2" data-flow>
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
                      // No narrower than its longest word, so a role's name
                      // never breaks in the middle.
                      className="pm-card min-w-min gap-0.5 px-3 py-2.5"
                    >
                      <strong className="text-sm break-words">
                        {tx(FLEET_ROLES[roleId])}
                      </strong>
                      <span className="pm-wrap text-xs text-muted-foreground">
                        {mine
                          ? tx(FLEET_UI.release)
                          : holderId
                            ? memberName(holderId)
                            : tx(FLEET_UI.claim)}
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
                    const locked = level > fleet.ensignsUnlocked && !mine;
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
                {isHost && fleet.ensignsUnlocked < MAX_FLEET_ENSIGN && (
                  <p className="text-xs text-muted-foreground">
                    🔒 {tx(FLEET_UI.ensignLocked)}
                  </p>
                )}
              </Notice>
            </section>
          </DialogBody>
        </DialogContent>
      </Dialog>
    );
    return (
      <div className="pm-dock" data-fleet="chartered">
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
        <Button size="sm" variant="gold" onClick={() => setSetupOpen(true)}>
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
      <div className="pm-dock" data-fleet="forming">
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
    <section data-fleet-status className="grid gap-2.5">
      <Grid min="7.5rem" className="gap-2" data-flow>
        <StatTile
          tone="gold"
          icon={<Landmark />}
          label={tx(FLEET_UI.treasury)}
          value={state.treasury}
        />
        {state.outcome === null && (
          <StatTile
            tone={state.treasury < due ? "rose" : "jade"}
            icon={<Scale />}
            label={tx(FLEET_UI.tributeDue)}
            value={due}
          />
        )}
        <StatTile
          tone="tide"
          icon={<ShieldCheck />}
          label={tx(FLEET_UI.pardonsLeft)}
          value={left === "unlimited" ? tx(FLEET_UI.unlimited) : left}
        />
        <StatTile
          tone="rose"
          icon={<Skull />}
          label={`${tx(FLEET_UI.redSails)} · ${tx(redSailsStage(state.redSails, ensignStageShift(state.ensign)))}`}
          value={state.redSails}
        />
        <StatTile
          tone="violet"
          icon={<Medal />}
          label={tx(FLEET_UI.honor)}
          value={state.honor}
        />
      </Grid>
      {state.outcome !== null && (
        <Notice tone="gold" icon="🏁" data-fleet-ended-note>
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
      {state.outcome === null && (
        <form
          className="pm-inset flex flex-wrap items-center gap-2 px-3 py-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Input
            aria-label={tx(FLEET_UI.deposit)}
            inputMode="numeric"
            value={amount}
            placeholder={tx(FLEET_UI.gold)}
            onChange={(e) => {
              setAmount(e.target.value.replace(/[^0-9]/g, ""));
              dismissError();
            }}
            className="w-28 flex-1"
          />
          <Button type="submit" variant="gold" disabled={!amount}>
            {tx(FLEET_UI.deposit)}
          </Button>
        </form>
      )}
      {errorLine}
    </section>
  );

  // [FLEET 12] One row in the Fleet Ticker's line: the two numbers a captain
  // checks every round, whatever needs their attention, and the Fleet button.
  // A chip opens the dialog, where its full sentence waits.
  const openDetails = () => setDetailsOpen(true);
  return (
    <div className="pm-dock" data-fleet="bar">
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
      <Button size="sm" variant="gold" onClick={openDetails}>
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
