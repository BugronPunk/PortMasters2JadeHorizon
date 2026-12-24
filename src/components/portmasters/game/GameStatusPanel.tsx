"use client";

import type { LogLine } from "@/lib/game/logEntry";
import { useState } from "react";
import {
  BOONS,
  CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE,
  CONVOY_VENTURE_MAX_ROUNDS_AHEAD,
  CONVOY_VENTURE_MAX_TARGET,
  CONVOY_VENTURE_MIN_ROUNDS_AHEAD,
  CONVOY_VENTURE_MIN_TARGET,
  ITEM_NAMES_ZH,
  TRADE_LINES,
  burdenById,
  curioById,
  edictById,
  originById,
} from "@/lib/game/constants";
import {
  arrearsDue,
  describeArrears,
  describeDemand,
  lineCounts,
  lineThresholds,
  minFreight,
  nextAssessment,
  scaledDemand,
} from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { difficultyConfig } from "@/lib/game/difficulty";
import { sealByLevel, sealRenownMultiplier, sealRoman } from "@/lib/game/seals";
import { unlockedProducts, unlockedResources } from "@/lib/game/pools";
import type { ConvoyVenture } from "@/lib/useConvoy";
import { cn } from "@/lib/utils";
import { useLocale, tn, localeName } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import { itemColorResolver } from "@/lib/useColorPreference";
import { Term } from "../Term";
import { SealTooltipContent } from "../SealPicker";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { priceAwareTermContent } from "./PriceTooltips";
import { GameLogPanel } from "./GameLogPanel";
import { TradeLineBadge } from "./TradeLineBadge";
import { BoardError } from "./phases/PhaseShared";
import { roundDues } from "./roundDues";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Grid, ItemIcon, Notice, Pill, SectionLabel } from "../shared";

/**
 * The captain's own panel.
 *
 * The figures checked every few seconds (round, gold, reputation and what is
 * owed) live in the voyage header, so this panel opens straight on the state
 * of the voyage: which waters, which seal, what the assessor wants next.
 * Everything below that is a tab, and each tab scrolls inside its own box, so
 * the panel itself never grows.
 *
 * The panel measures itself rather than the screen. In a rail beside the
 * stage it is one column; given the whole width of a sideways phone it puts
 * the state of the voyage beside the tabs instead of above them.
 */
export function GameStatusPanel({
  game,
  logs,
  onRepayLoan,
  convoy,
  myUserId,
  colorFor,
}: {
  game: GameState;
  logs: LogLine[];
  onRepayLoan?: (debtId: string) => void;
  // [MANIFEST 04: Convoy Ventures] Optional so any other caller of this
  // panel (there is currently only one, GameRoom.tsx) keeps compiling
  // unchanged if it doesn't wire the board through.
  convoy?: ConvoyBoard;
  myUserId?: string;
  // [MANIFEST 16: Colorblind Safe Palette] Optional, like convoy above, so
  // a caller that hasn't wired in useColorPreference yet still compiles
  // unchanged; falls back to the plain COLORS lookup this panel always
  // used before the palette became player selectable.
  colorFor?: (item: string) => string | undefined;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const resolveColor = itemColorResolver(colorFor);
  const dues = roundDues(game);
  // [HORIZON 01] A solo voyage has no harbor to lend to or borrow from, so
  // the loan book and the Convoy board are not merely empty, they are not
  // part of the voyage at all.
  const hasLoans =
    !game.solo && (game.debts.length > 0 || game.loansGiven.length > 0);
  const duesAlert = (dues.owed && !dues.safe) || hasLoans;

  return (
    <div className="pm-ship">
      <VoyageBrief game={game} />

      <Tabs defaultValue="hold" className="min-h-0 flex-1">
        <TabsList>
          <TabsTrigger value="hold">
            {uiString("cargo_tab", locale)}
          </TabsTrigger>
          <TabsTrigger value="ship">{uiString("ship_tab", locale)}</TabsTrigger>
          <TabsTrigger value="dues">
            {zh ? "费用" : "Dues"}
            {duesAlert && (
              <span
                className="size-2 rounded-full bg-vermilion"
                role="status"
                aria-label={zh ? "需要注意" : "attention needed"}
              />
            )}
          </TabsTrigger>
          {/* A solo captain has the ledger as a panel of its own. */}
          {!game.solo && (
            <TabsTrigger value="log">{uiString("log_tab", locale)}</TabsTrigger>
          )}
        </TabsList>

        <TabsContent
          value="hold"
          className="pm-scroll pm-fades min-h-0 space-y-2.5 overflow-y-auto"
        >
          {(
            [
              ["raw_materials", unlockedResources],
              ["finished_goods", unlockedProducts],
            ] as const
          ).map(([label, unlocked]) => (
            <Group key={label} label={uiString(label, locale)}>
              {unlocked(game, game.currentRound).map((r) => (
                <InvItem
                  key={r}
                  icon={<ItemIcon item={r} />}
                  name={localeName(r, ITEM_NAMES_ZH, locale)}
                  term={r}
                  color={resolveColor(r)}
                  count={game.inventory[r] || 0}
                  priceContent={priceAwareTermContent(game, r, locale)}
                />
              ))}
            </Group>
          ))}
          {dues.artisans > 0 && (
            <Group label={uiString("artisans", locale)}>
              {/* Each row reports how many are trained. A skilled artisan
                  produces two items per round instead of one (see
                  processProduction), which was invisible everywhere before. */}
              {dues.roster
                .filter((r) => r.list.length > 0)
                .map((r) => (
                  <InvItem
                    key={r.id}
                    icon={r.icon}
                    name={tn(r, "plural", locale)}
                    term={r.label}
                    count={r.list.length}
                    skilled={r.list.filter((x) => x.isSkilled).length}
                  />
                ))}
            </Group>
          )}
        </TabsContent>

        <TabsContent
          value="ship"
          className="pm-scroll pm-fades min-h-0 space-y-3 overflow-y-auto"
        >
          <ShipTab game={game} />
        </TabsContent>

        <TabsContent
          value="dues"
          className="pm-scroll pm-fades min-h-0 space-y-3 overflow-y-auto"
        >
          {dues.owed ? (
            <section className="grid gap-1.5">
              <div>
                <div className="pm-kv">
                  <Term term="Maintenance">
                    🔧 {uiString("maintenance", locale)}
                  </Term>
                  <span className="pm-num">
                    {dues.maintenance} {uiString("gold", locale)}
                  </span>
                </div>
                <div className="pm-kv">
                  <Term term="Wages">
                    👥 {uiString("wages", locale)}
                    {dues.artisans > 0
                      ? zh
                        ? `（${dues.artisans} 名匠人）`
                        : ` (${dues.artisans} ${dues.artisans === 1 ? "Artisan" : "Artisans"})`
                      : ""}
                  </Term>
                  <span className="pm-num">
                    {dues.artisans > 0
                      ? `${dues.wages} ${uiString("gold", locale)}`
                      : "…"}
                  </span>
                </div>
                {dues.roster
                  .filter((r) => r.due > 0)
                  .map((r) => (
                    <div key={r.id} className="pm-kv py-0.5 pl-4 text-xs">
                      <span>
                        {r.list.length}× {tn(r, "label", locale)}
                      </span>
                      <span className="pm-num font-semibold">
                        {r.due} {uiString("gold", locale)}
                      </span>
                    </div>
                  ))}
                <div className="pm-kv text-base">
                  <strong className="text-foreground">
                    💸 {zh ? "应付合计" : "Total Due"}
                  </strong>
                  <span
                    className={cn(
                      "pm-num",
                      dues.safe ? "text-jade-ink" : "text-vermilion-ink",
                    )}
                  >
                    {dues.total} {uiString("gold", locale)}
                  </span>
                </div>
              </div>
              <Notice tone={dues.safe ? "jade" : "rose"} className="text-xs">
                {dues.safe
                  ? zh
                    ? "资金充足"
                    : "Funds sufficient for round end"
                  : zh
                    ? "警告：资金可能不足！"
                    : "Risk: Funds may fall short at round end!"}
              </Notice>
            </section>
          ) : (
            <p className="text-sm text-muted-foreground">
              {zh
                ? "航程启航前无需缴费。"
                : "Nothing is owed until the voyage is under way."}
            </p>
          )}

          {hasLoans && (
            <Group label={zh ? "未偿借款" : "Outstanding Loans"}>
              {game.debts.map((d) => (
                <div key={d.id} className="pm-kv items-center">
                  <span className="pm-wrap">
                    {zh ? "欠" : "You owe"}{" "}
                    <b className="text-foreground">{d.counterpartyName}</b>
                  </span>
                  <span className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    <span className="pm-num text-vermilion-ink">
                      {d.amount} {uiString("gold", locale)}
                    </span>
                    {onRepayLoan && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={game.money < d.amount}
                        onClick={() => onRepayLoan(d.id)}
                      >
                        {zh ? "偿还" : "Repay"}
                      </Button>
                    )}
                  </span>
                </div>
              ))}
              {game.loansGiven.map((l) => (
                <div key={l.id} className="pm-kv">
                  <span className="pm-wrap">
                    {zh ? "应收" : "Owed by"}{" "}
                    <b className="text-foreground">{l.counterpartyName}</b>
                  </span>
                  <span className="pm-num shrink-0 text-jade-ink">
                    {l.amount} {uiString("gold", locale)}
                  </span>
                </div>
              ))}
              <p className="pt-1.5 text-xs text-muted-foreground">
                {zh
                  ? `未偿借款将在第${game.maxRounds}回合结束时自动清算。`
                  : `Unpaid loans settle automatically at the end of Round ${game.maxRounds}.`}
              </p>
            </Group>
          )}

          {!game.solo && convoy && myUserId && (
            <ConvoyVenturesSection
              game={game}
              convoy={convoy}
              myUserId={myUserId}
            />
          )}
        </TabsContent>

        {!game.solo && (
          <TabsContent value="log" className="min-h-0">
            <GameLogPanel logs={logs} embedded />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

// Which waters, which seal, what the assessor wants next and whatever is
// following the ship. Each is one line until there is something to explain.
function VoyageBrief({ game }: { game: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const cfg = difficultyConfig(game.difficulty);
  const [raidStart, raidLate] = cfg.pirateChance;
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const odds =
    raidLate !== undefined && raidLate !== raidStart
      ? zh
        ? `${pct(raidStart)} 至 ${pct(raidLate)}`
        : `${pct(raidStart)} to ${pct(raidLate)}`
      : pct(raidStart);
  const seal = game.seal > 0 ? sealByLevel(game.seal) : undefined;
  // [HORIZON 03] The next Imperial Assessment, every adjustment already
  // applied: the figure here is the figure the assessor will hold the
  // captain to, since both read scaledDemand.
  const upcoming = game.mode === "horizon" ? nextAssessment(game) : undefined;
  const demand = upcoming ? scaledDemand(game, upcoming) : undefined;
  const edict = upcoming ? edictById(upcoming.edict) : undefined;
  const watch = game.burdens.includes("under_watch")
    ? burdenById("under_watch")
    : undefined;

  return (
    <div className="pm-ship-brief pm-scroll">
      <div className="flex flex-wrap gap-1.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="pm-chip cursor-help" data-tone="teal">
              {cfg.icon}
              <span className="pm-chip-text">{tn(cfg, "name", locale)}</span>
            </span>
          </TooltipTrigger>
          <TooltipContent>
            <div className="font-bold">
              {cfg.icon} {tn(cfg, "name", locale)}
            </div>
            <div>{tn(cfg, "tagline", locale)}</div>
            <div className="text-muted-foreground">
              {zh
                ? `${cfg.rounds} 回合 · 基础袭扰概率 ${odds}`
                : `${cfg.rounds} rounds · Base raid odds ${odds}`}
            </div>
          </TooltipContent>
        </Tooltip>
        {game.mode === "horizon" && seal && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                data-seal-status
                data-tone="gold"
                className="pm-chip cursor-help"
              >
                🪙
                <span className="pm-chip-text">
                  {uiString("seal", locale)} {sealRoman(game.seal)} ·{" "}
                  {tn(seal, "name", locale)}
                </span>
                <span className="pm-num">
                  ×{sealRenownMultiplier(game.seal).toFixed(1)}
                </span>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              <SealTooltipContent seal={game.seal} />
            </TooltipContent>
          </Tooltip>
        )}
      </div>
      {upcoming && demand && (
        <Notice
          tone="gold"
          icon="⚖️"
          className="text-xs"
          title={
            <span className="flex flex-wrap justify-between gap-x-2">
              <span>
                {upcoming.round === game.currentRound
                  ? zh
                    ? "本回合朝廷考核"
                    : "Assessment due now"
                  : zh
                    ? `第${upcoming.round}回合朝廷考核`
                    : `Assessment in Round ${upcoming.round}`}
              </span>
              <span className="font-semibold text-muted-foreground">
                {zh
                  ? `第 ${upcoming.leg} 航段`
                  : `${uiString("leg", locale)} ${upcoming.leg}`}
              </span>
            </span>
          }
        >
          <p>{describeDemand(demand, locale)}</p>
          {arrearsDue(game) > 0 && (
            <p className="font-semibold text-vermilion-ink">
              {describeArrears(arrearsDue(game), locale)}
            </p>
          )}
          {edict && (
            <p className="text-muted-foreground">
              {edict.icon}{" "}
              <Term term={edict.name}>{tn(edict, "name", locale)}</Term>:{" "}
              {tn(edict, "desc", locale)}
            </p>
          )}
        </Notice>
      )}
      {watch && (
        <Notice tone="amber" icon={watch.icon} className="text-xs">
          <Term term={watch.name}>
            <strong>{tn(watch, "name", locale)}</strong>
          </Term>
          : {tn(watch, "desc", locale)}
        </Notice>
      )}
    </div>
  );
}

// The ship itself: who sails it, what is fitted to it, and what follows it.
function ShipTab({ game }: { game: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const horizon = game.mode === "horizon";
  const discount = game.shipLevel * 5;
  const origin = horizon && game.origin ? originById(game.origin) : null;
  const boon = game.activeBoonId
    ? BOONS.find((b) => b.id === game.activeBoonId)
    : undefined;
  // [HORIZON 05] Every line's piece count, computed once for the tab.
  const lines = horizon ? lineCounts(game) : null;
  const lit = lines
    ? TRADE_LINES.filter(
        (l) => (lines[l.id] ?? 0) >= lineThresholds(game, l.id).first,
      ).length
    : 0;
  const curios = game.curios
    .map((id) => curioById(id))
    .filter((c) => c !== undefined);
  const burdens = game.burdens
    .map((id) => burdenById(id))
    .filter((b) => b !== undefined);

  return (
    <>
      <div>
        {/* [HORIZON 07] Who this captain is, and the one rule the voyage is
            under because of it. */}
        {origin && game.origin && (
          <div className="pm-kv">
            <Term term="Captain Origin">{uiString("origin", locale)}</Term>
            <span data-origin={game.origin}>
              {origin.icon}{" "}
              <Term term={origin.name}>{tn(origin, "name", locale)}</Term>
            </span>
          </div>
        )}
        <div className="pm-kv">
          <Term term="Ship Level">{uiString("ship_level", locale)}</Term>
          <span>{zh ? `${game.shipLevel}级` : `Level ${game.shipLevel}`}</span>
        </div>
        <div className="pm-kv">
          <Term term="Freight">{zh ? "运费" : "Freight"}</Term>
          <span className="pm-num text-xs font-semibold">
            {zh
              ? `取 ${minFreight(game)} 与 n×2 − ${discount} 中较大者`
              : `max(${minFreight(game)}, n×2 − ${discount})`}
          </span>
        </div>
      </div>

      {boon && (
        <Group
          label={<Term term="Boon">{zh ? "当回合福缘" : "Active Boon"}</Term>}
        >
          <Fitting
            icon={boon.icon}
            name={<Term term={boon.name}>{tn(boon, "name", locale)}</Term>}
            desc={tn(boon, "desc", locale)}
          />
        </Group>
      )}

      <Group
        label={uiString("equipped_modules", locale)}
        trailing={`${game.equippedModules.length}/${game.shipLevel}`}
      >
        {game.equippedModules.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {uiString("no_modules", locale)}
          </p>
        ) : (
          game.equippedModules.map((m) => (
            <Fitting
              key={m.id}
              icon={m.icon}
              name={<Term term={m.name}>{tn(m, "name", locale)}</Term>}
              desc={tn(m, "desc", locale)}
            />
          ))
        )}
      </Group>

      {horizon && (
        <>
          {/* [HORIZON 04] The curio shelf sits directly under the modules:
              both are permanent fittings the captain sails with, and a spent
              curio stays visible so its loss is never a mystery. */}
          <Group
            label={
              <Term term="Jade Curios">
                {uiString("jade_curios_held", locale)}
              </Term>
            }
            trailing={game.curios.length}
          >
            {curios.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {uiString("no_curios", locale)}
              </p>
            ) : (
              curios.map((c) => {
                const spent = game.curiosSpent.includes(c.id);
                return (
                  <Fitting
                    key={c.id}
                    icon={c.icon}
                    name={
                      <>
                        <Term term={c.name}>{tn(c, "name", locale)}</Term>
                        {spent && (
                          <Pill className="ml-1.5">
                            {zh ? "已消耗" : "spent"}
                          </Pill>
                        )}
                      </>
                    }
                    desc={tn(c, "desc", locale)}
                    faded={spent}
                  />
                );
              })
            )}
          </Group>

          {/* [HORIZON 06] Burdens are the other side of the ledger: a
              Tiding's price or a failed Assessment's weight, listed beside
              the curios until something lifts it. */}
          {burdens.length > 0 && (
            <Group
              label={<Term term="Burden">{uiString("burden", locale)}</Term>}
              trailing={game.burdens.length}
            >
              {burdens.map((b) => (
                <Fitting
                  key={b.id}
                  icon={b.icon}
                  name={<Term term={b.name}>{tn(b, "name", locale)}</Term>}
                  desc={tn(b, "desc", locale)}
                />
              ))}
            </Group>
          )}

          {/* [HORIZON 05] The captain's Trade Lines: every line, lit at two
              pieces and again at three, with the bonus each threshold is
              actually applying named underneath. */}
          <Group
            label={
              <Term term="Trade Line">{uiString("trade_line", locale)}</Term>
            }
            trailing={`${lit}/7 ${zh ? "已点亮" : "lit"}`}
          >
            <div className="flex flex-wrap gap-1.5">
              {TRADE_LINES.map((l) => (
                <TradeLineBadge key={l.id} game={game} line={l.id} />
              ))}
            </div>
            {TRADE_LINES.filter(
              (l) => (lines?.[l.id] ?? 0) >= lineThresholds(game, l.id).first,
            ).map((l) => (
              <p
                key={l.id}
                className="pm-wrap pt-1 text-xs text-muted-foreground"
              >
                {l.icon} {tn(l, "light", locale)}
                {(lines?.[l.id] ?? 0) >= lineThresholds(game, l.id).capstone &&
                  ` ${zh ? "封顶：" : "Capstone: "}${tn(l, "capstone", locale)}`}
              </p>
            ))}
          </Group>
        </>
      )}
    </>
  );
}

// A captioned run of rows, the unit every tab is built from.
function Group({
  label,
  trailing,
  children,
}: {
  label: React.ReactNode;
  trailing?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section>
      <SectionLabel className="pb-0.5" trailing={trailing}>
        {label}
      </SectionLabel>
      {children}
    </section>
  );
}

// Something the ship carries for its effect: a boon, a module, a curio.
function Fitting({
  icon,
  name,
  desc,
  faded,
}: {
  icon: React.ReactNode;
  name: React.ReactNode;
  desc: React.ReactNode;
  faded?: boolean;
}) {
  return (
    <div className={cn("flex gap-2 py-1", faded && "text-muted-foreground")}>
      <span
        className={cn("w-[1.4em] shrink-0 text-center", faded && "opacity-60")}
        aria-hidden
      >
        {icon}
      </span>
      <div className="min-w-0">
        <div className="pm-wrap text-sm font-bold">{name}</div>
        <div className="pm-wrap text-xs text-muted-foreground">{desc}</div>
      </div>
    </div>
  );
}

type ConvoyBoard = {
  ventures: ConvoyVenture[];
  // [MANIFEST 04 fix] True once this room has already used its one
  // Convoy Venture chance for the current voyage; posting is disabled
  // until a fresh voyage, since a second fill is never allowed.
  locked: boolean;
  error: string | null;
  clearError: () => void;
  post: (targetGold: number, deadlineRound: number) => void;
  contribute: (ventureId: string, amount: number) => void;
};

// [MANIFEST 04: Convoy Ventures] Lives in the Dues tab, right beside
// Outstanding Loans, since both are peer to peer Gold commitments a captain
// is tracking against the rest of the harbor. Deliberately compact: a two
// field post form, then one card per open venture with its own progress bar
// and a one field contribute control, matching the density the rest of this
// tab already keeps to.
function ConvoyVenturesSection({
  game,
  convoy,
  myUserId,
}: {
  game: GameState;
  convoy: ConvoyBoard;
  myUserId: string;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [target, setTarget] = useState("");
  const [roundsAhead, setRoundsAhead] = useState(
    String(CONVOY_VENTURE_MIN_ROUNDS_AHEAD),
  );
  const [contributions, setContributions] = useState<Record<string, string>>(
    {},
  );

  // [MANIFEST 04 fix] Mirrors the server's own cap (see venture:post in
  // src/server/realtime/ventures.ts): the deadline can never land on, or past, this
  // voyage's actual final round, so whoever contributes always has at
  // least one full round left to spend whatever they're paid. Computed
  // client side purely so the form can't even offer an option the server
  // would reject; the server enforces this for real regardless.
  const maxRoundsAhead = Math.min(
    CONVOY_VENTURE_MAX_ROUNDS_AHEAD,
    game.maxRounds - 1 - game.currentRound,
  );
  const tooLateToPost = maxRoundsAhead < CONVOY_VENTURE_MIN_ROUNDS_AHEAD;

  function submitPost() {
    const t = Math.floor(Number(target));
    const r = Math.floor(Number(roundsAhead));
    if (!Number.isFinite(t) || t <= 0 || !Number.isFinite(r) || r <= 0) return;
    convoy.clearError();
    convoy.post(t, game.currentRound + r);
    if (
      t >= CONVOY_VENTURE_MIN_TARGET &&
      t <= CONVOY_VENTURE_MAX_TARGET &&
      r >= CONVOY_VENTURE_MIN_ROUNDS_AHEAD &&
      r <= maxRoundsAhead
    ) {
      setTarget("");
      setRoundsAhead(String(CONVOY_VENTURE_MIN_ROUNDS_AHEAD));
    }
  }

  function submitContribute(ventureId: string) {
    const raw = contributions[ventureId];
    const amount = Math.floor(Number(raw));
    if (!Number.isFinite(amount) || amount <= 0) return;
    // The server records a contribution without seeing the purse, so one this
    // captain cannot pay must never leave here.
    if (amount > game.money) return;
    convoy.clearError();
    convoy.contribute(ventureId, amount);
    setContributions((c) => ({ ...c, [ventureId]: "" }));
  }

  const deadline = game.currentRound + (Math.floor(Number(roundsAhead)) || 0);

  return (
    <section className="grid gap-2">
      <SectionLabel>{zh ? "同舟投资" : "Convoy Ventures"}</SectionLabel>

      {convoy.error && (
        <BoardError
          text={localizeServerText(convoy.error, locale)}
          onClear={convoy.clearError}
        />
      )}

      {convoy.locked ? (
        // [MANIFEST 04 fix] This harbor's one Convoy Venture chance for
        // this voyage is already spent (a venture somewhere in this room
        // has already filled). Explaining why, rather than just hiding the
        // form, is what actually stops a captain from wondering why
        // posting silently does nothing.
        <p className="text-xs text-muted-foreground">
          {zh
            ? "此港本航程的同舟投资机会已用尽，重新开始航程后方可再次发起。"
            : "This harbor has already used its one Convoy Venture for this voyage. It opens again on a fresh voyage or a restart."}
        </p>
      ) : tooLateToPost ? (
        // [MANIFEST 04 fix] Too close to the voyage's own final round for
        // any deadline to leave a full round free to spend the reward in.
        <p className="text-xs text-muted-foreground">
          {zh
            ? "航程尾声已至，无法再发起同舟投资：没有剩余回合来使用收益。"
            : "Too late in this voyage to post a new Convoy Venture: there's no round left that would leave time to spend the reward."}
        </p>
      ) : (
        <div className="pm-inset grid gap-2 p-2.5">
          <Grid min="6.5rem" className="items-end gap-2">
            <Field label={zh ? "目标金额" : "Target Gold"}>
              <Input
                type="number"
                min={CONVOY_VENTURE_MIN_TARGET}
                max={CONVOY_VENTURE_MAX_TARGET}
                value={target}
                onChange={(e) => {
                  convoy.clearError();
                  setTarget(e.target.value);
                }}
                placeholder={`${CONVOY_VENTURE_MIN_TARGET}+`}
              />
            </Field>
            <Field label={zh ? "填满期限" : "Rounds to fill"}>
              <Input
                type="number"
                min={CONVOY_VENTURE_MIN_ROUNDS_AHEAD}
                max={maxRoundsAhead}
                value={roundsAhead}
                onChange={(e) => setRoundsAhead(e.target.value)}
              />
            </Field>
            <Button onClick={submitPost}>{zh ? "发起" : "Post"}</Button>
          </Grid>
          {deadline > 0 && (
            <p className="text-xs text-muted-foreground">
              {zh
                ? `须在第${deadline}回合前填满。若未达标，所有出资人仅获部分退还。此港每航程仅有一次同舟机会，务必慎重。`
                : `Fills by Round ${deadline}. Miss it and every contributor only gets back a partial refund. This harbor only gets one venture per voyage, so make it count.`}
            </p>
          )}
        </div>
      )}

      {convoy.ventures.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {convoy.locked
            ? zh
              ? "暂无同舟。本航程的机会已被使用。"
              : "No ventures open. This voyage's one chance has already been used."
            : zh
              ? "暂无同舟。可自行发起，或等待其他船长。"
              : "No ventures open right now. Post one, or wait for another captain to."}
        </p>
      ) : (
        convoy.ventures.map((v) => {
          const pct = Math.min(100, Math.round((v.total / v.targetGold) * 100));
          const mine = v.contributions.find((c) => c.userId === myUserId);
          // [MANIFEST 04 fix] Mirrors the server's own per contributor cap
          // (see computeAcceptedContribution in src/lib/game/convoy.ts):
          // no single captain may ever hold more than
          // CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE of a venture's target, so
          // it can never fill from one captain's own Gold alone.
          const myShareCap = Math.ceil(
            v.targetGold * CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE,
          );
          const myRemainingShare = myShareCap - (mine?.amount ?? 0);
          const atMyShareCap = myRemainingShare <= 0;
          const short =
            Math.floor(Number(contributions[v.id] ?? 0)) > game.money;
          return (
            <div key={v.id} className="pm-inset grid gap-1.5 p-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <strong className="pm-wrap">
                  {v.posterId === myUserId
                    ? zh
                      ? "你的同舟"
                      : "Your venture"
                    : v.posterName}
                </strong>
                <span className="pm-num font-bold">
                  {v.total} / {v.targetGold} {uiString("gold", locale)}
                </span>
              </div>
              <Progress value={pct} data-tone="tide" />
              <div className="flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground">
                <span>
                  {zh
                    ? `第${v.deadlineRound}回合截止`
                    : `By Round ${v.deadlineRound}`}
                </span>
                {mine && (
                  <span>
                    {zh
                      ? `已投入 ${mine.amount} 金币`
                      : `You've backed ${mine.amount} Gold`}
                  </span>
                )}
              </div>
              {atMyShareCap ? (
                <p className="text-xs text-muted-foreground">
                  {zh
                    ? "你的出资已达单人上限，需要其他船长共同出资。"
                    : "You've backed this as much as any single captain can. It needs another captain to fund the rest."}
                </p>
              ) : (
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={1}
                    max={Math.min(myRemainingShare, Math.max(1, game.money))}
                    value={contributions[v.id] ?? ""}
                    onChange={(e) =>
                      setContributions((c) => ({
                        ...c,
                        [v.id]: e.target.value,
                      }))
                    }
                    placeholder={uiString("gold", locale)}
                    aria-label={zh ? "出资金额" : "Gold to back it with"}
                  />
                  <Button
                    variant="secondary"
                    disabled={short}
                    onClick={() => submitContribute(v.id)}
                  >
                    {zh ? "出资" : "Back it"}
                  </Button>
                </div>
              )}
              {short && !atMyShareCap && (
                <p className="text-xs font-semibold text-vermilion-ink">
                  {zh
                    ? `你只有 ${game.money} 金币。`
                    : `You only have ${game.money} Gold.`}
                </p>
              )}
            </div>
          );
        })
      )}
    </section>
  );
}

function InvItem({
  icon,
  name,
  term,
  color,
  count,
  skilled,
  priceContent,
}: {
  icon: React.ReactNode;
  name: string;
  term?: string;
  color?: string;
  count: number;
  // Artisan rows only: how many of this type have been promoted. Rendered as
  // a star tally beside the head count rather than a second row, so the
  // hold stays scannable.
  skilled?: number;
  priceContent?: React.ReactNode;
}) {
  const { locale } = useLocale();
  return (
    <div
      data-item={name}
      data-count={count}
      className={cn("pm-kv", count === 0 && "text-muted-foreground")}
    >
      <span className="flex min-w-0 items-center gap-2 font-semibold">
        {/* An empty berth fades its picture and never its words. */}
        <span
          className={cn(
            "w-[1.4em] shrink-0 text-center text-[1.15em]",
            count === 0 && "opacity-55",
          )}
          style={{ color }}
        >
          {icon}
        </span>
        <span className="pm-wrap">
          <Term term={term ?? name} content={priceContent}>
            {name}
          </Term>
        </span>
      </span>
      <span className="pm-num flex shrink-0 items-baseline gap-2">
        {skilled !== undefined && skilled > 0 && (
          <span
            className="text-xs text-gold-ink"
            title={
              locale === "zh"
                ? `${count} 位中有 ${skilled} 位熟练：每回合各制作 2 件`
                : `${skilled} of ${count} trained: each produces 2 per round`
            }
          >
            ⭐{skilled}
          </span>
        )}
        <span>{count}</span>
      </span>
    </div>
  );
}
