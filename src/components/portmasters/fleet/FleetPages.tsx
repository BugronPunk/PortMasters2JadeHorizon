"use client";

// =====================================================================
// [FLEET 13] The four pages of the Fleet window, one for each kind of fleet
// business and each tied to the moment it happens in: orders and hunts on
// the Sea Chart, deliveries in Trade Transaction, the two ballots as a leg
// opens, and the log at any time. What a captain may do is decided once, in
// fleetDesk (lib/game/fleet/desk.ts).
// =====================================================================
import { useState, type ComponentProps, type ReactNode } from "react";
import { Check, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { GoodTile, Grid, Notice, Pill } from "../shared";
import { edictById } from "@/lib/game/constants";
import { CHART_TRAIT_INFO, type GameState } from "@/lib/game/types";
import {
  FLEET_ORDER_HELP,
  FLEET_ROLE_PASSIVE,
  FLEET_ROLES,
  FLEET_TALENT_BRANCHES,
  FLEET_TALENT_BRANCH_IDS,
  FLEET_TALENT_HELP,
  FLEET_TIDINGS,
  FLEET_UI,
  RED_SAILS_HUNT_COST,
  RED_SAILS_STAGE_HELP,
  audienceLevyDelivered,
  audienceLevyDone,
  commissionDelivered,
  commissionReward,
  ensignStageShift,
  fleetColon,
  fleetCommissionName,
  fleetEventText,
  fleetItemName,
  fleetLegRound,
  fleetNameList,
  fleetPortName,
  fleetRedSailsEffects,
  fleetRefusalText,
  fleetText,
  fleetTier,
  nextTalentFor,
  redSailsStage,
  redSailsStageId,
  talentCost,
  talentId,
  tidingAsksVolunteer,
  tidingOutcome,
  type Bilingual,
  type FleetAudience,
  type FleetDesk,
  type FleetEvent,
  type FleetLocale,
  type FleetState,
  type FleetTalentId,
  type FleetTidingEffect,
  type FleetTidingOptionId,
} from "@/lib/game/fleet";

const fine = "text-xs text-muted-foreground";

// What every page is handed: the fleet, this captain's own save, and what
// they may do at this moment.
type PageProps = {
  state: FleetState;
  game: GameState;
  desk: FleetDesk;
  locale: FleetLocale;
  myUserId: string;
};

function captainName(state: FleetState, userId: string): string {
  return state.captains.find((c) => c.userId === userId)?.name ?? userId;
}

// One section of a page: its name, an optional figure at the end of the same
// line, and what can be done there. A line between sections is all that sets
// them apart, so the only boxes on a page are the things that can be acted on.
function FleetPart({
  icon,
  title,
  aside,
  className,
  children,
  ...props
}: Omit<ComponentProps<"section">, "title"> & {
  icon: string;
  title: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className={cn("pm-fleet-part", className)} {...props}>
      <div className="pm-fleet-part-head">
        <h3 className="pm-wrap min-w-0 text-base font-bold">
          <span aria-hidden>{icon}</span> {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

// One thing a captain can do: what it is and what it costs, with its button
// at the end of the line, or under it where the line is too short for both.
function Act({
  title,
  help,
  block,
  children,
}: {
  title: ReactNode;
  help: ReactNode;
  // Why its button is off, when it is the moment for it.
  block?: string | null;
  children?: ReactNode;
}) {
  return (
    <div className="pm-inset pm-fleet-act">
      <div>
        <p className="pm-wrap text-sm font-bold">{title}</p>
        <p className={cn(fine, "pm-wrap")}>{help}</p>
        {block && (
          <p className="pm-wrap text-xs font-bold" data-fleet-block>
            {block}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

// ---------- Orders: this captain's role, and the Red Sails ----------

export function OrdersPage({
  state,
  game,
  desk,
  locale,
  myUserId,
  onOrder,
  onHunt,
  onBounty,
}: PageProps & {
  onOrder: (target?: string) => void;
  onHunt: () => void;
  onBounty: () => void;
}) {
  const tx = (entry: Bilingual) => fleetText(entry, locale);
  const zh = locale === "zh";
  const colon = fleetColon(locale);
  const nameOf = (userId: string) => captainName(state, userId);
  const { role, order } = desk;

  // [FLEET 06] Open the Stores names the captain whose wages it pays.
  const [target, setTarget] = useState(myUserId);
  const sailing = state.captains.filter((c) => c.status === "sailing");
  const chosenTarget = sailing.some((c) => c.userId === target)
    ? target
    : (sailing[0]?.userId ?? myUserId);
  const legOrders = state.orders.filter((o) => o.leg === state.leg);

  // The Flagship sees the next leg's Edict before the fleet reaches it.
  const nextEdictId =
    role === "flagship" && state.leg < fleetTier(state.difficulty).legs.length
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

  // [FLEET 07] The Red Sails: the stage in force, a Blockade's port for this
  // round, and the two ways to lower them.
  const shift = ensignStageShift(state.ensign);
  const blockadePort =
    state.blockade && state.blockade.round === game.currentRound
      ? state.blockade.port
      : null;
  const covered = fleetRedSailsEffects(
    state,
    myUserId,
    game.currentRound,
  )?.escortCover;
  // A hunt is the Warship's alone, so a fleet without one is not offered it.
  const warship = state.captains.some((c) => c.role === "warship");
  const why = (code: string | null) => code && fleetRefusalText(code, locale);
  const cost = (note: Bilingual, gold: number) =>
    `${tx(note)} ${gold} ${tx(FLEET_UI.gold)}${zh ? "。" : "."}`;

  return (
    <>
      <FleetPart
        icon="🚩"
        title={
          <>
            {tx(FLEET_UI.yourRole)}
            {colon}
            {role ? tx(FLEET_ROLES[role]) : tx(FLEET_UI.noRole)}
          </>
        }
        data-fleet-orders
      >
        <p className={fine}>
          {role ? tx(FLEET_ROLE_PASSIVE[role]) : tx(FLEET_UI.noRoleNote)}
        </p>
        {order && role && (
          <Act
            title={tx(FLEET_ROLES[role].order)}
            help={tx(FLEET_ORDER_HELP[order])}
            block={why(desk.orderBlock)}
          >
            {order === "open_stores" && !desk.orderUsed && (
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
            <Button
              size="sm"
              disabled={!desk.canOrder}
              onClick={() =>
                onOrder(order === "open_stores" ? chosenTarget : undefined)
              }
            >
              {desk.orderUsed ? tx(FLEET_UI.orderUsed) : tx(FLEET_UI.orderNow)}
            </Button>
          </Act>
        )}
        {order && !desk.orderUsed && !desk.onChart && (
          <p className={fine}>{tx(FLEET_UI.orderOnChart)}</p>
        )}
        {nextEdict && (
          <p className="text-sm">
            🔮 {tx(FLEET_UI.nextEdict)}
            {colon}
            <strong>
              {nextEdict.icon}{" "}
              {zh ? (nextEdict.nameZh ?? nextEdict.name) : nextEdict.name}
            </strong>
          </p>
        )}
        {scoutSight.length > 0 && (
          <p className="text-sm">
            🧭 {tx(FLEET_UI.scoutSight)}
            {colon}
            {scoutSight
              .map(({ port, trait }) => {
                const info = trait ? CHART_TRAIT_INFO[trait] : undefined;
                const name = fleetPortName(port, locale);
                if (!info) return name;
                const traitName = zh ? (info.nameZh ?? info.name) : info.name;
                return `${name} · ${info.icon} ${traitName}`;
              })
              .join(zh ? "、" : ", ")}
          </p>
        )}
      </FleetPart>

      <FleetPart
        icon="🏴"
        title={tx(FLEET_UI.redSails)}
        aside={
          <Pill tone="rose">
            {tx(redSailsStage(state.redSails, shift))} · {state.redSails}
          </Pill>
        }
        data-fleet-red-sails-panel
      >
        <p className={fine}>
          {tx(RED_SAILS_STAGE_HELP[redSailsStageId(state.redSails, shift)])}
        </p>
        {blockadePort && (
          <Notice tone="rose" icon="⛔" role="status">
            {tx(FLEET_UI.redSailsClosed)}
            {colon}
            {fleetPortName(blockadePort, locale)}
          </Notice>
        )}
        {covered && (
          <Notice tone="jade" icon="🛡️">
            {tx(FLEET_UI.redSailsCover)}
          </Notice>
        )}
        {warship && (
          <Act
            title={<>⚔️ {tx(FLEET_UI.redSailsHunt)}</>}
            help={cost(FLEET_UI.redSailsHuntNote, RED_SAILS_HUNT_COST)}
            block={why(desk.huntBlock)}
          >
            {role === "warship" && (
              <Button size="sm" disabled={!desk.canHunt} onClick={onHunt}>
                {desk.huntedThisRound
                  ? tx(FLEET_UI.redSailsHuntUsed)
                  : tx(FLEET_UI.redSailsHunt)}
              </Button>
            )}
          </Act>
        )}
        <Act
          title={<>💰 {tx(FLEET_UI.redSailsBounty)}</>}
          help={cost(FLEET_UI.redSailsBountyNote, desk.bountyCost)}
          block={why(desk.bountyBlock)}
        >
          <Button
            size="sm"
            variant="outline"
            disabled={!desk.canBounty}
            onClick={onBounty}
          >
            {tx(FLEET_UI.redSailsBounty)}
          </Button>
        </Act>
        {!desk.onChart && (
          <p className={fine}>{tx(FLEET_UI.redSailsOnChart)}</p>
        )}
      </FleetPart>

      <FleetPart icon="📣" title={tx(FLEET_UI.ordersThisLeg)}>
        {legOrders.length === 0 ? (
          <p className={fine}>{tx(FLEET_UI.noOrders)}</p>
        ) : (
          <ul className="grid gap-1 text-sm">
            {legOrders.map((o) => (
              <li key={`${o.leg}-${o.userId}`} className="pm-wrap">
                {fleetEventText(
                  {
                    kind: "order_used",
                    userId: o.userId,
                    role: o.role,
                    order: o.order,
                    ...(o.targetUserId ? { targetUserId: o.targetUserId } : {}),
                  },
                  locale,
                  nameOf,
                )}
              </li>
            ))}
          </ul>
        )}
      </FleetPart>
    </>
  );
}

// ---------- Trade: the Audience and the Grand Commissions ----------

export function TradePage({
  state,
  game,
  desk,
  locale,
  onDeliver,
  onDeliverLevy,
}: Omit<PageProps, "myUserId"> & {
  onDeliver: (commissionId: string, item: string, units: number) => void;
  onDeliverLevy: (item: string, units: number) => void;
}) {
  const tx = (entry: Bilingual) => fleetText(entry, locale);
  const { audience, openCommissions, pastCommissions, canDeliver } = desk;
  const merchantSailing = state.captains.some(
    (c) => c.role === "merchantman" && c.status === "sailing",
  );
  return (
    <>
      {audience && (
        <AudiencePart
          audience={audience}
          state={state}
          game={game}
          locale={locale}
          canDeliver={canDeliver}
          onDeliver={onDeliverLevy}
        />
      )}
      {/* [FLEET 08] The leg's Grand Commissions: the open ones to deliver to,
          and a line for each that has closed. */}
      <FleetPart
        icon="📜"
        title={tx(FLEET_UI.commissions)}
        data-fleet-commissions
      >
        <p className={fine}>
          {openCommissions.length === 0
            ? tx(FLEET_UI.commissionNoOpen)
            : tx(FLEET_UI.commissionTradeOnly)}
          {merchantSailing && openCommissions.length > 0 && (
            <> {tx(FLEET_UI.commissionMerchant)}</>
          )}
        </p>
        {openCommissions.length > 0 && (
          <Grid min="15rem" className="gap-2.5">
            {openCommissions.map((commission) => (
              <div
                key={commission.id}
                className="pm-inset min-w-0 px-3 py-2"
                data-fleet-commission={commission.id}
              >
                <div className="pm-fleet-part-head">
                  <h4 className="pm-wrap text-sm font-bold">
                    {fleetCommissionName(commission.id, locale)}
                  </h4>
                  <Pill tone="gold">
                    {tx(FLEET_UI.commissionReward)}{" "}
                    {commissionReward(state, commission)} {tx(FLEET_UI.gold)}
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
                      onDeliver={(units) =>
                        onDeliver(commission.id, g.item, units)
                      }
                    />
                  ))}
                </ul>
              </div>
            ))}
          </Grid>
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
      </FleetPart>
    </>
  );
}

// [FLEET 10] The Imperial Audience 进宫面圣: the final leg's Levy and Feat.
// The Levy asks for two goods, one unit per captain of each, delivered
// during Trade Transactions from each captain's own hold; the Feat is the
// Gold the Treasury must still hold after the Tribute is paid.
function AudiencePart({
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
    <FleetPart icon="👑" title={tx(FLEET_UI.audience)} data-fleet-audience>
      {audience.passed === null ? (
        <p className={fine}>
          {tx(FLEET_UI.audienceIntro)} {tx(FLEET_UI.audienceNotYet)}
        </p>
      ) : (
        <Notice tone={audience.passed ? "jade" : "rose"} role="status">
          {tx(
            audience.passed ? FLEET_UI.audiencePassed : FLEET_UI.audienceFailed,
          )}
        </Notice>
      )}
      <Grid min="15rem" className="gap-2.5">
        <div className="pm-inset min-w-0 px-3 py-2">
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
            <p className={fine}>{tx(FLEET_UI.audienceLevyNote)}</p>
          )}
        </div>
        <div className="pm-inset grid min-w-0 content-start gap-1.5 px-3 py-2">
          <h4 className="text-sm font-bold">{tx(FLEET_UI.audienceFeat)}</h4>
          <p className="text-sm">
            <strong className="pm-num">
              {state.treasury}/{audience.feat}
            </strong>{" "}
            {tx(FLEET_UI.gold)}
            <span className="text-muted-foreground">
              {" "}
              · {tx(FLEET_UI.audienceHeld)}
            </span>
          </p>
          <Progress
            aria-label={tx(FLEET_UI.audienceFeat)}
            data-tone="gold"
            value={audience.feat ? (state.treasury / audience.feat) * 100 : 100}
          />
          <p className={fine}>{tx(FLEET_UI.audienceFeatNote)}</p>
        </div>
      </Grid>
    </FleetPart>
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
    <li className="pm-fleet-good">
      <GoodTile item={item} size={26} />
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
          <strong className="pm-wrap">
            {name} ×{units}
          </strong>
          <span className={cn(fine, "pm-num")}>
            {tx(FLEET_UI.commissionHave)} {held}
          </span>
        </span>
        <Progress
          aria-label={`${tx(FLEET_UI.commissionDelivered)} ${name}`}
          data-tone={remaining === 0 ? "jade" : "gold"}
          value={units ? (delivered / units) * 100 : 100}
        />
        <span className={cn(fine, "pm-num")}>
          {tx(FLEET_UI.commissionDelivered)} {delivered}/{units}
        </span>
      </span>
      {/* Nothing to deliver, nothing to press. */}
      {canDeliver && max > 0 && (
        <form
          className="flex w-full items-center justify-end gap-1.5"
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

// ---------- Council: the leg's Tiding, and the Fleet Talents ----------

export function CouncilPage({
  state,
  desk,
  locale,
  myUserId,
  onVote,
  onVoteTiding,
  onVolunteerTiding,
}: Omit<PageProps, "game"> & {
  onVote: (talent: FleetTalentId) => void;
  onVoteTiding: (option: FleetTidingOptionId) => void;
  onVolunteerTiding: () => void;
}) {
  const tx = (entry: Bilingual) => fleetText(entry, locale);
  const zh = locale === "zh";
  // [FLEET 09] The votes cast so far. The server counts the ballot as the
  // fleet sets sail.
  const myVote = state.votes[myUserId] ?? null;
  const votesFor = (id: FleetTalentId) =>
    Object.entries(state.votes)
      .filter(([, talent]) => talent === id)
      .map(([userId]) => captainName(state, userId));
  return (
    <>
      <TidingPart
        state={state}
        desk={desk}
        locale={locale}
        myUserId={myUserId}
        onVote={onVoteTiding}
        onVolunteer={onVolunteerTiding}
      />
      <FleetPart
        icon="🏛️"
        title={tx(FLEET_UI.talents)}
        aside={
          <Pill tone="violet">
            {tx(FLEET_UI.honor)} {state.honor}
          </Pill>
        }
        data-fleet-council
      >
        <p className={fine}>
          {desk.councilOpen
            ? tx(FLEET_UI.councilOpen)
            : tx(FLEET_UI.councilNoCouncil)}{" "}
          {tx(FLEET_UI.councilWinner)}
        </p>
        <div className="pm-fleet-branches">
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
                {/* Four steps bought in order: a tick on what the fleet has,
                    the one it may vote for next, and a lock on the rest. */}
                <ol className="pm-fleet-steps">
                  {info.talents.map((name, i) => {
                    const id = talentId(branch, i + 1);
                    const owned = state.talents.includes(id);
                    const step = owned
                      ? "owned"
                      : next === id
                        ? "next"
                        : "later";
                    const votes = votesFor(id);
                    const mine = myVote === id;
                    return (
                      <li key={id} data-step={step}>
                        <span className="pm-fleet-step-mark" aria-hidden>
                          {owned ? (
                            <Check />
                          ) : step === "next" ? (
                            i + 1
                          ) : (
                            <Lock />
                          )}
                        </span>
                        <div className="grid min-w-0 gap-1">
                          <strong className="pm-wrap text-sm">
                            {tx(name)}
                          </strong>
                          <p className={cn(fine, "pm-wrap")}>
                            {tx(FLEET_TALENT_HELP[id])}{" "}
                            {!owned && (
                              <strong className="whitespace-nowrap">
                                {tx(FLEET_UI.councilCost)} {talentCost(id)}
                              </strong>
                            )}
                            {step !== "next" && (
                              <span className="sr-only">
                                {tx(
                                  owned
                                    ? FLEET_UI.councilOwned
                                    : FLEET_UI.councilLocked,
                                )}
                              </span>
                            )}
                          </p>
                          {step === "next" &&
                            (desk.councilOpen || votes.length > 0) && (
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                {desk.councilOpen && (
                                  <Button
                                    size="sm"
                                    variant={mine ? "default" : "outline"}
                                    disabled={talentCost(id) > state.honor}
                                    aria-pressed={mine}
                                    data-fleet-vote={id}
                                    onClick={() => onVote(id)}
                                  >
                                    {mine && <Check />}
                                    {mine
                                      ? tx(FLEET_UI.councilVoted)
                                      : tx(FLEET_UI.councilVote)}
                                  </Button>
                                )}
                                {votes.length > 0 && (
                                  <span className={cn(fine, "pm-wrap")}>
                                    {tx(FLEET_UI.councilVotes)} {votes.length} ·{" "}
                                    {fleetNameList(votes, zh)}
                                  </span>
                                )}
                              </div>
                            )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}
        </div>
      </FleetPart>
    </>
  );
}

// [FLEET 10] The Fleet Tiding: what has happened, the two answers and who
// has voted for each, and the answer the fleet chose once the ballot is
// counted. Diplomacy I turns the odds exact.
function TidingPart({
  state,
  desk,
  locale,
  myUserId,
  onVote,
  onVolunteer,
}: Omit<PageProps, "game"> & {
  onVote: (option: FleetTidingOptionId) => void;
  onVolunteer: () => void;
}) {
  const tx = (entry: Bilingual) => fleetText(entry, locale);
  const zh = locale === "zh";
  const colon = fleetColon(locale);
  const { tiding, tidingOpen, tidingRound } = desk;
  const def = tiding ? FLEET_TIDINGS[tiding.id] : null;
  if (!tiding || !def)
    return (
      <FleetPart icon="📖" title={tx(FLEET_UI.tidings)} data-fleet-tiding>
        <p className={fine}>{tx(FLEET_UI.tidingNoTiding)}</p>
      </FleetPart>
    );
  const outcome = tidingOutcome(tiding);
  const exactOdds = state.talents.includes("diplomacy_1");
  // What an answer gives the fleet, in one short line.
  const effectText = (effect: FleetTidingEffect) => {
    const signed = (n: number) => `${n > 0 ? "+" : ""}${n}`;
    const parts: string[] = [];
    if (effect.treasury)
      parts.push(`${signed(effect.treasury)} ${tx(FLEET_UI.gold)}`);
    if (effect.honor)
      parts.push(`${signed(effect.honor)} ${tx(FLEET_UI.honor)}`);
    if (effect.redSails)
      parts.push(`-${effect.redSails} ${tx(FLEET_UI.redSails)}`);
    return parts.join(zh ? "、" : ", ");
  };
  return (
    <FleetPart
      icon="📖"
      title={
        <>
          {tx(FLEET_UI.tidings)}
          {colon}
          {tx(def.name)}
        </>
      }
      data-fleet-tiding
    >
      <p className="text-sm">{tx(def.story)}</p>
      <p className={fine}>
        {tiding.choice !== null
          ? tx(FLEET_UI.tidingAnswered)
          : tidingRound
            ? tx(FLEET_UI.tidingWinner)
            : tx(FLEET_UI.tidingNoAnswer)}
      </p>
      <Grid min="11rem" className="gap-2.5">
        {(["a", "b"] as const).map((optionId) => {
          const option = def.options[optionId];
          const votes = Object.entries(tiding.votes)
            .filter(([, choice]) => choice === optionId)
            .map(([userId]) => captainName(state, userId));
          const mine = tiding.votes[myUserId] === optionId;
          return (
            <div
              key={optionId}
              className="pm-inset flex min-w-0 flex-col gap-1.5 px-3 py-2.5"
              data-fleet-tiding-option={optionId}
            >
              <div>
                <p className="pm-wrap text-sm font-bold">{tx(option.name)}</p>
                <p className={cn(fine, "pm-wrap")}>{tx(option.help)}</p>
              </div>
              {votes.length > 0 && (
                <p className={cn(fine, "pm-wrap")}>
                  {tx(FLEET_UI.tidingVotes)} {votes.length} ·{" "}
                  {fleetNameList(votes, zh)}
                </p>
              )}
              {/* Last, so the two buttons stand level. */}
              <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1">
                {tidingOpen && (
                  <Button
                    size="sm"
                    variant={mine ? "default" : "outline"}
                    aria-pressed={mine}
                    data-fleet-tiding-vote={optionId}
                    onClick={() => onVote(optionId)}
                  >
                    {mine && <Check />}
                    {mine ? tx(FLEET_UI.tidingVoted) : tx(FLEET_UI.tidingVote)}
                  </Button>
                )}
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
              </div>
            </div>
          );
        })}
      </Grid>
      {tidingAsksVolunteer(tiding.id) && tiding.choice === null && (
        <Act
          title={
            tiding.volunteer
              ? `${tx(FLEET_UI.tidingVolunteerNamed)}${colon}${captainName(state, tiding.volunteer)}`
              : tx(FLEET_UI.tidingVolunteer)
          }
          help={tiding.volunteer ? null : tx(FLEET_UI.tidingVolunteerNone)}
        >
          {tidingOpen &&
            (!tiding.volunteer || tiding.volunteer === myUserId) && (
              <Button
                size="sm"
                variant="outline"
                data-fleet-tiding-volunteer
                onClick={onVolunteer}
              >
                {tiding.volunteer === myUserId
                  ? tx(FLEET_UI.tidingVolunteered)
                  : tx(FLEET_UI.tidingVolunteer)}
              </Button>
            )}
        </Act>
      )}
      {outcome && (
        <Notice
          tone="violet"
          icon="🏳️"
          title={
            <>
              {tx(FLEET_UI.tidingChosen)}
              {colon}
              {tx(outcome.option.name)}
            </>
          }
          className="text-xs"
        >
          {outcome.succeeded !== null && (
            <p>
              {tx(
                outcome.succeeded
                  ? FLEET_UI.tidingSuccess
                  : FLEET_UI.tidingFailure,
              )}
            </p>
          )}
          {effectText(outcome.effect) && <p>{effectText(outcome.effect)}</p>}
          {tiding.volunteer && (
            <p>
              {tx(FLEET_UI.tidingVolunteerNamed)}
              {colon}
              {captainName(state, tiding.volunteer)}
            </p>
          )}
        </Notice>
      )}
    </FleetPart>
  );
}

// ---------- Log: everything that has happened, newest first ----------

export function LogPage({
  state,
  feed,
  locale,
}: {
  state: FleetState;
  feed: FleetEvent[];
  locale: FleetLocale;
}) {
  const tx = (entry: Bilingual) => fleetText(entry, locale);
  return (
    <FleetPart icon="🪶" title={tx(FLEET_UI.feed)} data-fleet-log>
      {feed.length === 0 ? (
        <p className={fine}>{tx(FLEET_UI.noEvents)}</p>
      ) : (
        <ul className="divide-y divide-border text-sm">
          {feed.map((event, i) => (
            <li key={`${event.kind}-${i}`} className="pm-wrap py-1.5">
              {fleetEventText(event, locale, (id) => captainName(state, id))}
            </li>
          ))}
        </ul>
      )}
    </FleetPart>
  );
}
