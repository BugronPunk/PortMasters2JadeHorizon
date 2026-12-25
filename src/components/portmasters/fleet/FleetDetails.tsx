"use client";

// =====================================================================
// [FLEET 13] The Fleet window the dock's Fleet button opens: the fleet at a
// glance, and beside it one page for each kind of fleet business, which live
// in FleetPages.tsx. Where there is no width for both, the glance becomes
// the first page. Split out of FleetLayer.tsx, which keeps the dock, the
// setup window and the hooks that write Fleet onto the save.
// =====================================================================
import { useRef, useState, type ReactNode } from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { BookOpen, Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useWiderThan } from "@/lib/useLayoutMode";
import { Avatar, Pill } from "../shared";
import { CouncilPage, LogPage, OrdersPage, TradePage } from "./FleetPages";
import { difficultyConfig } from "@/lib/game/difficulty";
import type { GameState } from "@/lib/game/types";
import {
  FLEET_MODE_NAME,
  FLEET_ROLES,
  FLEET_UI,
  arrearsText,
  ensignRenownMultiplier,
  ensignStageShift,
  fleetAssessmentText,
  fleetEnsignName,
  fleetEnsignRule,
  fleetEnsignRoman,
  fleetLegRound,
  fleetLegStartRound,
  fleetLegText,
  fleetText,
  fleetTier,
  pardonsLeft,
  redSailsStage,
  rescuePolicyText,
  tributeShortText,
  type Bilingual,
  type FleetDesk,
  type FleetDeskPage,
  type FleetEvent,
  type FleetLocale,
  type FleetState,
  type FleetTalentId,
  type FleetTidingOptionId,
} from "@/lib/game/fleet";

// "No Ensign" or "IV · Empty Coffers", for the picker and the window.
export function ensignLabel(level: number, locale: FleetLocale): string {
  if (level <= 0) return fleetText(FLEET_UI.ensignNone, locale);
  const name = fleetEnsignName(level);
  return `${fleetEnsignRoman(level)} · ${name ? fleetText(name, locale) : ""}`;
}

// The mark on a page, or on the Fleet button, with something this captain
// can do now.
export function WaitingDot() {
  return <span aria-hidden className="pm-fleet-dot" />;
}

type Page = "fleet" | FleetDeskPage | "log";

type BoardProps = {
  state: FleetState;
  desk: FleetDesk;
  feed: FleetEvent[];
  // What the fleet owes at this leg's Assessment.
  due: number;
  locale: FleetLocale;
  myUserId: string;
  game: GameState;
  // The Treasury's deposit form, and what the captain should be told first:
  // a voyage that is over, a ship laid up, this round's Formation.
  deposit: ReactNode;
  notices: ReactNode;
  // A refusal, shown above whichever page is open.
  error: ReactNode;
  onOrder: (target?: string) => void;
  onHunt: () => void;
  onBounty: () => void;
  onDeliver: (commissionId: string, item: string, units: number) => void;
  onVote: (talent: FleetTalentId) => void;
  onVoteTiding: (option: FleetTidingOptionId) => void;
  onVolunteerTiding: () => void;
  onDeliverLevy: (item: string, units: number) => void;
};

export function FleetDetails({
  open,
  onOpenChange,
  onGuide,
  ...board
}: BoardProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onGuide: () => void;
}) {
  const { state, locale } = board;
  const config = difficultyConfig(state.difficulty);
  const guide = fleetText(FLEET_UI.guide, locale);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl" className="pm-fleet-dialog">
        <DialogHeader icon="⚓">
          <DialogTitle>{fleetText(FLEET_MODE_NAME, locale)}</DialogTitle>
          <DialogDescription>
            {locale === "zh" ? (config.nameZh ?? config.name) : config.name}
          </DialogDescription>
        </DialogHeader>
        <Button
          variant="outline"
          size="sm"
          title={guide}
          className="pm-fleet-guide"
          onClick={onGuide}
        >
          <BookOpen /> <span>{guide}</span>
        </Button>
        <FleetBoard {...board} />
      </DialogContent>
    </Dialog>
  );
}

// Mounted each time the window opens, so it opens on the page where
// something waits, and otherwise on the first.
function FleetBoard(props: BoardProps) {
  const { state, desk, feed, locale, myUserId, game, error } = props;
  const tx = (entry: Bilingual) => fleetText(entry, locale);
  // Room for the glance and a page side by side: a laptop, a tablet, and a
  // phone held sideways, unless the text is set large.
  const paired = useWiderThan(40);
  const first: Page = paired ? "orders" : "fleet";
  const [page, setPage] = useState<Page>(desk.waiting[0] ?? first);
  const open = paired && page === "fleet" ? first : page;
  const pageRef = useRef<HTMLDivElement>(null);
  const pages: [Page, Bilingual][] = [
    ...(paired ? [] : [["fleet", FLEET_UI.openFleet] as [Page, Bilingual]]),
    ["orders", FLEET_UI.ordersPage],
    ["trade", FLEET_UI.tradePage],
    ["council", FLEET_UI.councilPage],
    ["log", FLEET_UI.logPage],
  ];
  const shared = { state, game, desk, locale, myUserId };
  const glance = <FleetGlance {...props} />;
  return (
    <TabsPrimitive.Root
      value={open}
      onValueChange={(value) => {
        setPage(value as Page);
        // Each page opens at its top, wherever the last one was left.
        pageRef.current?.scrollTo({ top: 0 });
      }}
      className="pm-dialog-body pm-fleet"
      data-paired={paired || undefined}
    >
      {paired && <aside className="pm-fleet-side pm-scroll">{glance}</aside>}
      <div className="pm-fleet-main">
        <TabsList className="pm-fleet-tabs">
          {pages.map(([value, label]) => {
            const waits = desk.waiting.some((p) => p === value);
            return (
              // The smallest phone with the largest text still shows all five
              // names at once.
              <TabsTrigger
                key={value}
                value={value}
                data-fleet-page={value}
                className="@max-[22rem]/fleet:gap-1 @max-[22rem]/fleet:px-0.5"
              >
                {tx(label)}
                {waits && (
                  <>
                    <WaitingDot />
                    <span className="sr-only">{tx(FLEET_UI.waiting)}</span>
                  </>
                )}
              </TabsTrigger>
            );
          })}
        </TabsList>
        <div ref={pageRef} className="pm-fleet-page pm-scroll">
          {error}
          {!paired && (
            <TabsPrimitive.Content value="fleet">
              {glance}
            </TabsPrimitive.Content>
          )}
          <TabsPrimitive.Content value="orders">
            <OrdersPage
              {...shared}
              onOrder={props.onOrder}
              onHunt={props.onHunt}
              onBounty={props.onBounty}
            />
          </TabsPrimitive.Content>
          <TabsPrimitive.Content value="trade">
            <TradePage
              state={state}
              game={game}
              desk={desk}
              locale={locale}
              onDeliver={props.onDeliver}
              onDeliverLevy={props.onDeliverLevy}
            />
          </TabsPrimitive.Content>
          <TabsPrimitive.Content value="council">
            <CouncilPage
              state={state}
              desk={desk}
              locale={locale}
              myUserId={myUserId}
              onVote={props.onVote}
              onVoteTiding={props.onVoteTiding}
              onVolunteerTiding={props.onVolunteerTiding}
            />
          </TabsPrimitive.Content>
          <TabsPrimitive.Content value="log">
            <LogPage state={state} feed={feed} locale={locale} />
          </TabsPrimitive.Content>
        </div>
      </div>
    </TabsPrimitive.Root>
  );
}

// How the fleet stands: the voyage's legs, the Treasury against this leg's
// Tribute, the figures that decide the voyage, and who is sailing.
function FleetGlance({
  state,
  due,
  locale,
  game,
  deposit,
  notices,
}: BoardProps) {
  const tx = (entry: Bilingual) => fleetText(entry, locale);
  const fine = "text-xs text-muted-foreground";
  const tier = fleetTier(state.difficulty);
  const over = state.outcome !== null;
  const left = pardonsLeft(state);
  const short = Math.max(0, due - state.treasury);
  const ensignRule = fleetEnsignRule(state.ensign);
  const assessment = fleetLegRound(state.difficulty, state.leg);
  // How far into a leg the fleet has come, this round and all, for its part
  // of the line.
  const sailed = (leg: number, rounds: number) => {
    if (over || leg < state.leg) return 100;
    if (leg > state.leg) return 0;
    const done =
      game.currentRound - fleetLegStartRound(state.difficulty, leg) + 1;
    return (Math.min(Math.max(done, 0), rounds) / rounds) * 100;
  };
  return (
    <div className="pm-fleet-glance" data-fleet-status>
      {notices}
      <section>
        <div className="pm-fleet-part-head">
          <h3 className="text-sm font-bold">
            {fleetLegText(state.leg, tier.legs.length, locale)}
          </h3>
          {!over && assessment !== null && (
            <span className={fine}>
              {fleetAssessmentText(assessment, locale)}
            </span>
          )}
        </div>
        {/* A leg is as long as its rounds, with one captain's part of its
            Tribute under it. */}
        <ol className="pm-fleet-legs">
          {tier.legs.map((rounds, i) => (
            <li
              key={i}
              style={{ flexGrow: rounds }}
              aria-current={i + 1 === state.leg ? "step" : undefined}
            >
              <span className="pm-meter">
                <span style={{ width: `${sailed(i + 1, rounds)}%` }} />
              </span>
              <span className="pm-num">{tier.tributePerCaptain[i]}</span>
            </li>
          ))}
        </ol>
        <p className={fine}>{tx(FLEET_UI.tributeByLeg)}</p>
      </section>

      <section className="pm-fleet-treasury" data-tone="gold">
        <div className="pm-fleet-part-head">
          <h3 className="flex items-center gap-1.5 text-sm font-bold">
            <Landmark aria-hidden className="size-[1.1em]" />
            {tx(FLEET_UI.treasury)}
          </h3>
          <strong className="pm-fleet-gold">{state.treasury}</strong>
        </div>
        {!over && (
          <>
            <Progress
              aria-label={tx(FLEET_UI.tributeDue)}
              data-tone={short > 0 ? "gold" : "jade"}
              value={due ? (state.treasury / due) * 100 : 100}
            />
            <div className="pm-kv">
              <span>{tx(FLEET_UI.tributeDue)}</span>
              <span className="pm-num">{due}</span>
            </div>
            <p className={fine}>
              {short > 0
                ? tributeShortText(short, locale)
                : tx(FLEET_UI.tributeCovered)}{" "}
              {state.arrears > 0 && arrearsText(state.arrears, locale)}
            </p>
            {deposit}
          </>
        )}
      </section>

      <dl>
        <div className="pm-kv">
          <dt>{tx(FLEET_UI.pardonsLeft)}</dt>
          <dd>{left === "unlimited" ? tx(FLEET_UI.unlimited) : left}</dd>
        </div>
        <div className="pm-kv">
          <dt>{tx(FLEET_UI.rescues)}</dt>
          <dd>{rescuePolicyText(tier.rescues, locale)}</dd>
        </div>
        <div className="pm-kv">
          <dt>{tx(FLEET_UI.redSails)}</dt>
          <dd>
            {tx(redSailsStage(state.redSails, ensignStageShift(state.ensign)))}{" "}
            · {state.redSails}
          </dd>
        </div>
        <div className="pm-kv">
          <dt>{tx(FLEET_UI.honor)}</dt>
          <dd>{state.honor}</dd>
        </div>
        <div className="pm-kv">
          <dt>{tx(FLEET_UI.ensignCurrent)}</dt>
          <dd data-fleet-ensign-state={state.ensign}>
            {ensignLabel(state.ensign, locale)}
          </dd>
        </div>
        {ensignRule && (
          <p className={fine}>
            {tx(ensignRule)} {tx(FLEET_UI.ensignRenown)} +
            {Math.round((ensignRenownMultiplier(state.ensign) - 1) * 100)}%
          </p>
        )}
      </dl>

      <section>
        <h3 className="text-sm font-bold">{tx(FLEET_UI.captains)}</h3>
        <ul className="divide-y divide-border">
          {state.captains.map((c, i) => (
            <li key={c.userId} className="flex items-center gap-2.5 py-1.5">
              {/* The fleet record keeps no avatar hue, so each berth wears
                  its own. */}
              <Avatar hue={(i * 95 + 170) % 360} name={c.name} size={28} />
              <span className="min-w-0 flex-1">
                <span className="pm-wrap block text-sm leading-tight font-bold">
                  {c.name}
                </span>
                <span className={cn(fine, "block")}>
                  {c.role ? tx(FLEET_ROLES[c.role]) : tx(FLEET_UI.noRole)} ·{" "}
                  <span className="pm-num">
                    {c.deposited} {tx(FLEET_UI.gold)}
                  </span>
                </span>
              </span>
              <Pill
                tone={c.status === "sailing" ? "jade" : "amber"}
                className="shrink-0"
              >
                {tx(
                  c.departedLeg !== null
                    ? FLEET_UI.departed
                    : c.status === "sailing"
                      ? FLEET_UI.sailing
                      : FLEET_UI.laidUp,
                )}
              </Pill>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
