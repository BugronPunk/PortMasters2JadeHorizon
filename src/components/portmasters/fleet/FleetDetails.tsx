"use client";

// =====================================================================
// [FLEET 03] The Fleet dialog the dock's Fleet button opens: the status
// block, the briefing, the captains, the role and its Fleet Order, the Red
// Sails, Grand Commissions, the Fleet Council, Fleet Tidings, the Imperial
// Audience and the Fleet log. Split out of FleetLayer.tsx, which keeps the
// dock, the setup dialog and the hooks that write Fleet onto the save.
// =====================================================================
import { useState, type ComponentProps, type ReactNode } from "react";
import { BookOpen, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Avatar, Grid, Notice, Pill, type Tone } from "../shared";
import { edictById } from "@/lib/game/constants";
import { difficultyConfig } from "@/lib/game/difficulty";
import { CHART_TRAIT_INFO, type GameState } from "@/lib/game/types";
import {
  FLEET_ENDINGS,
  FLEET_MODE_NAME,
  FLEET_ORDER_HELP,
  FLEET_ROLE_PASSIVE,
  FLEET_ROLES,
  FLEET_ROLE_ORDER,
  FLEET_TALENT_BRANCHES,
  FLEET_TALENT_BRANCH_IDS,
  FLEET_TALENT_HELP,
  FLEET_TIDINGS,
  FLEET_UI,
  RED_SAILS_BOUNTY_PER_CAPTAIN,
  RED_SAILS_HUNT_COST,
  RED_SAILS_STAGE_HELP,
  audienceLevyDelivered,
  audienceLevyDone,
  commissionDelivered,
  commissionReward,
  ensignRenownMultiplier,
  ensignStageShift,
  fleetCommissionName,
  fleetEnsignName,
  fleetEnsignRule,
  fleetEnsignRoman,
  fleetItemName,
  fleetNameList,
  fleetRedSailsEffects,
  redSailsStage,
  redSailsStageId,
  fleetLegRound,
  fleetLegStartRound,
  fleetPortName,
  nextTalentFor,
  fleetEventText,
  fleetText,
  fleetTier,
  fleetColon,
  rescuePolicyText,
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

// "No Ensign" or "IV · Empty Coffers", for the picker and the dialog.
export function ensignLabel(level: number, locale: FleetLocale): string {
  if (level <= 0) return fleetText(FLEET_UI.ensignNone, locale);
  const name = fleetEnsignName(level);
  return `${fleetEnsignRoman(level)} · ${name ? fleetText(name, locale) : ""}`;
}

export function FleetDetails({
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
  const bountyCost = RED_SAILS_BOUNTY_PER_CAPTAIN * state.captainsAtLegStart;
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

  // The Flagship sees the next leg's Edict before the fleet reaches it.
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

  const zh = locale === "zh";
  const fine = "text-xs text-muted-foreground";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl">
        <DialogHeader icon="⚓">
          <DialogTitle>{tx(FLEET_MODE_NAME)}</DialogTitle>
          <DialogDescription>{tierName}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {/* [FLEET 12] The briefing flows into two balanced columns where
              the window has room for both. What a captain can act on comes
              first, and what they may look up comes after it. */}
          {status}
          <div className="pm-columns">
            <Panel
              tone="teal"
              icon="🚩"
              title={
                <>
                  {tx(FLEET_UI.roles)}
                  {fleetColon(locale)}
                  {role ? tx(FLEET_ROLES[role]) : tx(FLEET_UI.noRole)}
                </>
              }
              data-fleet-orders
            >
              {role && <p className={fine}>{tx(FLEET_ROLE_PASSIVE[role])}</p>}
              {order && role ? (
                <div className="pm-inset grid gap-2 px-3 py-2.5">
                  <div>
                    <p className="text-sm font-bold">
                      {tx(FLEET_ROLES[role].order)}
                    </p>
                    <p className={fine}>{tx(FLEET_ORDER_HELP[order])}</p>
                  </div>
                  {order === "open_stores" && !used && (
                    <Field label={tx(FLEET_UI.orderTarget)}>
                      <Select
                        value={chosenTarget}
                        onChange={(e) => setTarget(e.target.value)}
                      >
                        {sailing.map((c) => (
                          <option key={c.userId} value={c.userId}>
                            {c.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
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
                      <span className={fine}>{tx(FLEET_UI.orderOnChart)}</span>
                    )}
                  </div>
                </div>
              ) : (
                <p className={fine}>{tx(FLEET_UI.noRoleNote)}</p>
              )}
              {nextEdict && (
                <p className="text-sm">
                  🔮 {tx(FLEET_UI.nextEdict)}
                  {fleetColon(locale)}
                  <strong>
                    {nextEdict.icon}{" "}
                    {zh ? (nextEdict.nameZh ?? nextEdict.name) : nextEdict.name}
                  </strong>
                </p>
              )}
              {scoutSight.length > 0 && (
                <p className="text-sm">
                  🧭 {tx(FLEET_UI.scoutSight)}
                  {fleetColon(locale)}
                  {scoutSight
                    .map(({ port, trait }) => {
                      const info = trait ? CHART_TRAIT_INFO[trait] : undefined;
                      const name = fleetPortName(port, locale);
                      if (!info) return name;
                      const traitName = zh
                        ? (info.nameZh ?? info.name)
                        : info.name;
                      return `${name} · ${info.icon} ${traitName}`;
                    })
                    .join(separator)}
                </p>
              )}
            </Panel>

            <Panel
              tone="rose"
              icon="🏴"
              title={tx(FLEET_UI.redSails)}
              aside={
                <Pill tone="rose">
                  {tx(stage)} · {state.redSails}
                </Pill>
              }
              data-fleet-red-sails-panel
            >
              <p className={fine}>{tx(RED_SAILS_STAGE_HELP[stageId])}</p>
              {blockadePort && (
                <Notice tone="rose" icon="⛔" role="status">
                  {tx(FLEET_UI.redSailsClosed)}
                  {fleetColon(locale)}
                  {fleetPortName(blockadePort, locale)}
                </Notice>
              )}
              {redSailsEffects?.escortCover && (
                <Notice tone="jade" icon="🛡️">
                  {tx(FLEET_UI.redSailsCover)}
                </Notice>
              )}
              <Grid min="10rem" className="gap-2">
                <Choice
                  icon="⚔️"
                  title={tx(FLEET_UI.redSailsHunt)}
                  help={`${tx(FLEET_UI.redSailsHuntNote)} ${RED_SAILS_HUNT_COST} ${tx(FLEET_UI.gold)}`}
                >
                  {role === "warship" && (
                    <Button size="sm" disabled={!canHunt} onClick={onHunt}>
                      {huntedThisRound
                        ? tx(FLEET_UI.redSailsHuntUsed)
                        : tx(FLEET_UI.redSailsHunt)}
                    </Button>
                  )}
                </Choice>
                <Choice
                  icon="💰"
                  title={tx(FLEET_UI.redSailsBounty)}
                  help={`${tx(FLEET_UI.redSailsBountyNote)} ${bountyCost} ${tx(FLEET_UI.gold)}`}
                >
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!canBounty}
                    onClick={onBounty}
                  >
                    {tx(FLEET_UI.redSailsBounty)}
                  </Button>
                </Choice>
              </Grid>
              {!onChart && (
                <p className={fine}>{tx(FLEET_UI.redSailsOnChart)}</p>
              )}
            </Panel>

            <Panel
              tone="gold"
              icon="📜"
              title={tx(FLEET_UI.commissions)}
              aside={
                <Pill tone="violet">
                  {tx(FLEET_UI.honor)} {state.honor}
                </Pill>
              }
              data-fleet-commissions
            >
              {openCommissions.length === 0 ? (
                <p className={fine}>{tx(FLEET_UI.commissionNoOpen)}</p>
              ) : (
                openCommissions.map((commission) => (
                  <CommissionCard
                    key={commission.id}
                    commission={commission}
                    state={state}
                    game={game}
                    locale={locale}
                    canDeliver={canDeliver}
                    onDeliver={onDeliver}
                  />
                ))
              )}
              {!trading && (
                <p className={fine}>{tx(FLEET_UI.commissionTradeOnly)}</p>
              )}
              {merchantSailing && openCommissions.length > 0 && (
                <p className={fine}>🛒 {tx(FLEET_UI.commissionMerchant)}</p>
              )}
              {pastCommissions.length > 0 && (
                <div className={fine}>
                  <p className="font-bold">{tx(FLEET_UI.commissionHistory)}</p>
                  <ul>
                    {pastCommissions.map((c) => (
                      <li key={c.id}>
                        {fleetCommissionName(c.id, locale)} ·{" "}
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
            </Panel>

            <Panel
              tone="violet"
              icon="📖"
              title={tx(FLEET_UI.tidings)}
              aside={
                tidingDef && <Pill tone="violet">{tx(tidingDef.name)}</Pill>
              }
              data-fleet-tiding
            >
              {!tidingDef || !tiding ? (
                <p className={fine}>{tx(FLEET_UI.tidingNoTiding)}</p>
              ) : (
                <>
                  <p className="text-sm">{tx(tidingDef.story)}</p>
                  <p className={fine}>
                    {tiding.choice !== null
                      ? tx(FLEET_UI.tidingAnswered)
                      : tidingRound
                        ? tx(FLEET_UI.tidingWinner)
                        : tx(FLEET_UI.tidingNoAnswer)}
                  </p>
                  <Grid min="10rem" className="gap-2">
                    {(["a", "b"] as const).map((optionId) => {
                      const option = tidingDef.options[optionId];
                      const votes = tidingVoteCounts.get(optionId) ?? [];
                      const mine = myTidingVote === optionId;
                      return (
                        <Choice
                          key={optionId}
                          title={tx(option.name)}
                          help={tx(option.help)}
                          data-fleet-tiding-option={optionId}
                        >
                          {!option.odds && (
                            <span className="text-xs font-bold text-jade-ink">
                              {effectText(option.effect)}
                            </span>
                          )}
                          {option.odds && exactOdds && (
                            <Pill>
                              {tx(FLEET_UI.tidingChance)}{" "}
                              {Math.round(option.odds.chance * 100)}%
                            </Pill>
                          )}
                          <Button
                            size="sm"
                            variant={mine ? "default" : "outline"}
                            disabled={!tidingOpen}
                            aria-pressed={mine}
                            data-fleet-tiding-vote={optionId}
                            onClick={() => onVoteTiding(optionId)}
                          >
                            {mine && <Check />}
                            {mine
                              ? tx(FLEET_UI.tidingVoted)
                              : tx(FLEET_UI.tidingVote)}
                          </Button>
                          {votes.length > 0 && (
                            <span className={fine}>
                              {tx(FLEET_UI.tidingVotes)} {votes.length} ·{" "}
                              {fleetNameList(votes, zh)}
                            </span>
                          )}
                        </Choice>
                      );
                    })}
                  </Grid>
                  {tidingAsksVolunteer(tiding.id) && tiding.choice === null && (
                    <div className="pm-row">
                      <span className="text-xs">
                        {tx(FLEET_UI.tidingVolunteer)}
                        {fleetColon(locale)}
                        <strong>
                          {tiding.volunteer
                            ? nameOf(tiding.volunteer)
                            : tx(FLEET_UI.tidingVolunteerNone)}
                        </strong>
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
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
                    <Notice
                      tone="violet"
                      icon="🏳️"
                      title={
                        <>
                          {tx(FLEET_UI.tidingChosen)}
                          {fleetColon(locale)}
                          {tx(tidingOut.option.name)}
                        </>
                      }
                      className="text-xs"
                    >
                      {tidingOut.succeeded !== null && (
                        <p>
                          {tx(
                            tidingOut.succeeded
                              ? FLEET_UI.tidingSuccess
                              : FLEET_UI.tidingFailure,
                          )}
                        </p>
                      )}
                      {effectText(tidingOut.effect) && (
                        <p>{effectText(tidingOut.effect)}</p>
                      )}
                      {tiding.volunteer && (
                        <p>
                          {tx(FLEET_UI.tidingVolunteerNamed)}
                          {fleetColon(locale)}
                          {nameOf(tiding.volunteer)}
                        </p>
                      )}
                    </Notice>
                  )}
                </>
              )}
            </Panel>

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

            <Panel
              tone="tide"
              icon="🏛️"
              title={tx(FLEET_UI.council)}
              aside={
                <Pill tone="violet">
                  {tx(FLEET_UI.honor)} {state.honor}
                </Pill>
              }
              className="pm-columns-span"
              data-fleet-council
            >
              <p className={fine}>
                {councilOpen
                  ? tx(FLEET_UI.councilOpen)
                  : tx(FLEET_UI.councilNoCouncil)}{" "}
                {tx(FLEET_UI.councilWinner)}{" "}
                {state.talents.length === 0 &&
                  !councilOpen &&
                  tx(FLEET_UI.councilNone)}
              </p>
              <Grid min="13rem" className="gap-2.5">
                {FLEET_TALENT_BRANCH_IDS.map((branch) => {
                  const info = FLEET_TALENT_BRANCHES[branch];
                  const next = nextTalentFor(state.talents, branch);
                  return (
                    <div
                      key={branch}
                      className="pm-inset min-w-0 px-3 py-2"
                      data-fleet-branch={branch}
                    >
                      <h4 className="text-sm font-bold">{tx(info)}</h4>
                      <ul className="divide-y divide-border">
                        {info.talents.map((name, i) => {
                          const id = talentId(branch, i + 1);
                          const owned = state.talents.includes(id);
                          const isNext = next === id;
                          const votes = voteCounts.get(id) ?? [];
                          const mine = myVote === id;
                          return (
                            <li key={id} className="grid gap-1 py-2">
                              <div className="flex items-baseline justify-between gap-2">
                                <span
                                  className={cn(
                                    "pm-wrap min-w-0 text-sm font-semibold",
                                    !owned &&
                                      !isNext &&
                                      "text-muted-foreground",
                                  )}
                                >
                                  {tx(name)}
                                </span>
                                <span className={cn(fine, "shrink-0")}>
                                  {tx(FLEET_UI.councilCost)} {talentCost(id)}
                                </span>
                              </div>
                              <p className={fine}>
                                {tx(FLEET_TALENT_HELP[id])}
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                {owned ? (
                                  <Pill tone="jade">
                                    <Check aria-hidden />{" "}
                                    {tx(FLEET_UI.councilOwned)}
                                  </Pill>
                                ) : isNext ? (
                                  <>
                                    <Button
                                      size="sm"
                                      variant={mine ? "default" : "outline"}
                                      disabled={
                                        !councilOpen ||
                                        talentCost(id) > state.honor
                                      }
                                      aria-pressed={mine}
                                      data-fleet-vote={id}
                                      onClick={() => onVote(id)}
                                    >
                                      {mine && <Check />}
                                      {mine
                                        ? tx(FLEET_UI.councilVoted)
                                        : tx(FLEET_UI.councilVote)}
                                    </Button>
                                    {votes.length > 0 && (
                                      <span className={fine}>
                                        {tx(FLEET_UI.councilVotes)}{" "}
                                        {votes.length} ·{" "}
                                        {fleetNameList(votes, zh)}
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <span className={fine}>
                                    🔒 {tx(FLEET_UI.councilLocked)}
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
              </Grid>
            </Panel>

            <Panel icon="👥" title={tx(FLEET_UI.captains)}>
              <ul className="divide-y divide-border">
                {state.captains.map((c, i) => (
                  <li
                    key={c.userId}
                    className="flex items-center gap-2.5 py-1.5"
                  >
                    {/* The fleet record keeps no avatar hue, so each berth
                        wears its own. */}
                    <Avatar
                      hue={(i * 95 + 170) % 360}
                      name={c.name}
                      size={28}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="pm-wrap block text-sm leading-tight font-bold">
                        {c.name}
                      </span>
                      <span className={cn(fine, "block")}>
                        {c.role ? tx(FLEET_ROLES[c.role]) : tx(FLEET_UI.noRole)}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                      <span className="pm-num text-xs">
                        {c.deposited} {tx(FLEET_UI.gold)}
                      </span>
                      <Pill tone={c.status === "sailing" ? "jade" : "amber"}>
                        {tx(
                          c.departedLeg !== null
                            ? FLEET_UI.departed
                            : c.status === "sailing"
                              ? FLEET_UI.sailing
                              : FLEET_UI.laidUp,
                        )}
                      </Pill>
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>

            <Panel icon="🗺️" title={tx(FLEET_UI.briefing)}>
              <dl>
                {state.outcome !== null && (
                  <div className="pm-kv">
                    <dt>{tx(FLEET_UI.result)}</dt>
                    <dd data-fleet-outcome={state.outcome}>
                      🏁 {tx(FLEET_ENDINGS[state.outcome])}
                    </dd>
                  </div>
                )}
                <div className="pm-kv">
                  <dt>{tx(FLEET_UI.legs)}</dt>
                  <dd>{tier.legs.join(" · ")}</dd>
                </div>
                <div className="pm-kv">
                  <dt>{tx(FLEET_UI.tributeByLeg)}</dt>
                  <dd>{tier.tributePerCaptain.join(separator)}</dd>
                </div>
                <div className="pm-kv">
                  <dt>{tx(FLEET_UI.pardons)}</dt>
                  <dd>{pardons}</dd>
                </div>
                <div className="pm-kv">
                  <dt>{tx(FLEET_UI.rescues)}</dt>
                  <dd>{rescues}</dd>
                </div>
                <div className="pm-kv">
                  <dt>{tx(FLEET_UI.ensignCurrent)}</dt>
                  <dd data-fleet-ensign-state={state.ensign}>
                    {ensignLabel(state.ensign, locale)}
                    {state.ensign > 0 && (
                      <span className={cn(fine, "block font-normal")}>
                        {tx(FLEET_UI.ensignRenown)} +
                        {Math.round(
                          (ensignRenownMultiplier(state.ensign) - 1) * 100,
                        )}
                        %
                      </span>
                    )}
                  </dd>
                </div>
              </dl>
              {ensignRule && <p className={fine}>{tx(ensignRule)}</p>}
            </Panel>

            <Panel icon="🚩" title={tx(FLEET_UI.ordersThisLeg)}>
              {legOrders.length === 0 ? (
                <p className={fine}>{tx(FLEET_UI.noOrders)}</p>
              ) : (
                <ul className="grid gap-1 text-sm">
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
            </Panel>

            <Panel icon="🪶" title={tx(FLEET_UI.feed)}>
              {feed.length === 0 ? (
                <p className={fine}>{tx(FLEET_UI.noEvents)}</p>
              ) : (
                <ul className="pm-scroll max-h-[13rem] divide-y divide-border overflow-y-auto text-sm">
                  {feed.map((event, i) => (
                    <li key={`${event.kind}-${i}`} className="py-1">
                      {fleetEventText(event, locale, nameOf)}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </DialogBody>
        <DialogFooter className="justify-between">
          <Button variant="outline" onClick={onGuide}>
            <BookOpen /> {tx(FLEET_UI.guide)}
          </Button>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {zh ? "关闭" : "Close"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// One section of the briefing: a card with its name, an optional figure
// beside it, and whatever can be done there.
function Panel({
  tone,
  icon,
  title,
  aside,
  className,
  children,
  ...props
}: Omit<ComponentProps<"section">, "title"> & {
  tone?: Tone;
  icon: string;
  title: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section data-tone={tone} className={cn("pm-card", className)} {...props}>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 className="pm-wrap min-w-0 text-base font-bold">
          <span aria-hidden>{icon}</span> {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

// One of two courses the fleet can take, with what it means and its button.
function Choice({
  icon,
  title,
  help,
  children,
  ...props
}: Omit<ComponentProps<"div">, "title"> & {
  icon?: string;
  title: ReactNode;
  help: ReactNode;
}) {
  return (
    <div
      className="pm-inset flex min-w-0 flex-col gap-1.5 px-3 py-2.5"
      {...props}
    >
      <div>
        <p className="pm-wrap text-sm font-bold">
          {icon} {title}
        </p>
        <p className="pm-wrap text-xs text-muted-foreground">{help}</p>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-2">
        {children}
      </div>
    </div>
  );
}

// One good the fleet has been asked for: how much has been delivered, what
// this captain holds, and a box to deliver part of it from their own hold.
// The server checks every delivery against the stored save, so this only
// decides what the button offers.
function GoodsRow({
  item,
  units,
  delivered,
  held,
  locale,
  canDeliver,
  label,
  onDeliver,
}: {
  item: string;
  units: number;
  delivered: number;
  held: number;
  locale: FleetLocale;
  canDeliver: boolean;
  label: string;
  onDeliver: (units: number) => void;
}) {
  const tx = (entry: Bilingual) => fleetText(entry, locale);
  const [raw, setRaw] = useState("");
  const remaining = Math.max(0, units - delivered);
  const max = Math.min(remaining, held);
  const n = Number(raw);
  const ok = canDeliver && Number.isInteger(n) && n > 0 && n <= max;
  const name = fleetItemName(item, locale);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-1.5">
      <span className="min-w-0 flex-1 basis-32 text-sm">
        <strong>
          {name} ×{units}
        </strong>
        <span className="block text-xs text-muted-foreground">
          {tx(FLEET_UI.commissionDelivered)} {delivered}/{units} ·{" "}
          {tx(FLEET_UI.commissionHave)} {held}
        </span>
      </span>
      {remaining > 0 && canDeliver && (
        <form
          className="flex shrink-0 items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!ok) return;
            onDeliver(n);
            setRaw("");
          }}
        >
          <Input
            aria-label={`${tx(FLEET_UI.commissionUnits)} ${name}`}
            inputMode="numeric"
            value={raw}
            placeholder={String(max)}
            onChange={(e) => setRaw(e.target.value.replace(/[^0-9]/g, ""))}
            className="h-(--control-h-sm) w-16 text-center"
          />
          <Button type="submit" size="sm" disabled={!ok}>
            {label}
          </Button>
        </form>
      )}
    </li>
  );
}

// [FLEET 10] The Imperial Audience 进宫面圣: the final leg's Levy and Feat.
// The Levy asks for two goods, one unit per captain of each, delivered
// during Trade Transactions from each captain's own hold; the Feat is the
// Gold the Treasury must still hold after the Tribute is paid.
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
  return (
    <Panel
      tone="gold"
      icon="👑"
      title={tx(FLEET_UI.audience)}
      aside={
        <Pill
          tone={
            audience.passed === null ? "ink" : audience.passed ? "jade" : "rose"
          }
        >
          {audience.passed === null
            ? tx(FLEET_UI.audienceNotYet)
            : tx(
                audience.passed
                  ? FLEET_UI.audiencePassed
                  : FLEET_UI.audienceFailed,
              )}
        </Pill>
      }
      data-fleet-audience
    >
      <p className="text-xs text-muted-foreground">
        {tx(FLEET_UI.audienceIntro)}
      </p>
      <div className="pm-inset px-3 py-2">
        <h4 className="text-sm font-bold">{tx(FLEET_UI.audienceLevy)}</h4>
        <ul className="divide-y divide-border">
          {audience.levy.map((g) => (
            <GoodsRow
              key={g.item}
              item={g.item}
              units={g.units}
              delivered={audienceLevyDelivered(audience, g.item)}
              held={game.inventory[g.item] || 0}
              locale={locale}
              canDeliver={canDeliver}
              label={tx(FLEET_UI.audienceDeliver)}
              onDeliver={(units) => onDeliver(g.item, units)}
            />
          ))}
        </ul>
        {!audienceLevyDone(audience) && (
          <p className="text-xs text-muted-foreground">
            {tx(FLEET_UI.audienceLevyNote)}
          </p>
        )}
      </div>
      <div className="pm-inset px-3 py-2">
        <h4 className="text-sm font-bold">{tx(FLEET_UI.audienceFeat)}</h4>
        <p className="text-sm">
          <strong>
            {state.treasury}/{audience.feat}
          </strong>{" "}
          {tx(FLEET_UI.gold)}
          <span className="text-muted-foreground">
            {" "}
            · {tx(FLEET_UI.audienceHeld)}
          </span>
        </p>
        <p className="text-xs text-muted-foreground">
          {tx(FLEET_UI.audienceFeatNote)}
        </p>
      </div>
    </Panel>
  );
}

// [FLEET 08] One open Grand Commission, delivered to while the room is in
// Trade Transaction.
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
  return (
    <div
      className="pm-inset min-w-0 px-3 py-2"
      data-fleet-commission={commission.id}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h4 className="pm-wrap text-sm font-bold">
          {fleetCommissionName(commission.id, locale)}
        </h4>
        <Pill tone="gold">
          {tx(FLEET_UI.commissionReward)} {commissionReward(state, commission)}{" "}
          {tx(FLEET_UI.gold)}
        </Pill>
      </div>
      <ul className="divide-y divide-border">
        {commission.items.map((g) => (
          <GoodsRow
            key={g.item}
            item={g.item}
            units={g.units}
            delivered={commissionDelivered(commission, g.item)}
            held={game.inventory[g.item] || 0}
            locale={locale}
            canDeliver={canDeliver}
            label={tx(FLEET_UI.commissionDeliver)}
            onDeliver={(units) => onDeliver(commission.id, g.item, units)}
          />
        ))}
      </ul>
    </div>
  );
}
