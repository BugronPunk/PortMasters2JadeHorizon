"use client";

import type { LogLine } from "@/lib/game/logEntry";
import { ITEM_NAMES_ZH } from "@/lib/game/constants";
import { cargoChange } from "@/lib/game/engine";
import { unlockedProducts, unlockedResources } from "@/lib/game/pools";
import type { GameState } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { useLocale, tn, localeName } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GoodTile, Notice } from "../shared";
import { Term } from "../Term";
import { AssessmentCard } from "./AssessmentCard";
import { ConvoyVenturesSection, type ConvoyBoard } from "./ConvoyVentures";
import { GameLogPanel } from "./GameLogPanel";
import { priceAwareTermContent } from "./PriceTooltips";
import { roundDues } from "./roundDues";

export type HoldTab = "hold" | "dues" | "log";

/**
 * What the captain has: the goods and artisans aboard, what the round will
 * charge, and the ledger of how it came to this. Above it stands what the
 * Emperor wants next, since that decides what is worth keeping.
 *
 * The figures checked every few seconds (round, gold, reputation and what is
 * owed) live in the voyage header, and what the ship can do is in ShipPanel.
 * Each tab scrolls inside its own box, so the panel itself never grows.
 */
export function HoldPanel({
  game,
  after,
  logs,
  tab,
  onTab,
  onRepayLoan,
  convoy,
  myUserId,
}: {
  game: GameState;
  // The voyage as the marked lots and orders will leave it (see useMarks).
  after: GameState;
  logs: LogLine[];
  tab: HoldTab;
  onTab: (tab: HoldTab) => void;
  onRepayLoan: (debtId: string) => void;
  // [MANIFEST 04: Convoy Ventures]
  convoy: ConvoyBoard;
  myUserId: string;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const dues = roundDues(game);
  // [HORIZON 01] A solo voyage has no harbor to lend to or borrow from, so
  // the loan book and the Convoy board are not merely empty, they are not
  // part of the voyage at all.
  const hasLoans =
    !game.solo && (game.debts.length > 0 || game.loansGiven.length > 0);
  const duesAlert = (dues.owed && !dues.safe) || hasLoans;

  return (
    <>
      <AssessmentCard after={after} />
      <div className="pm-panel pm-hold">
        <Tabs
          value={tab}
          onValueChange={(v) => onTab(v as HoldTab)}
          className="h-full min-h-0 gap-0"
        >
          <TabsList>
            <TabsTrigger value="hold">
              {uiString("cargo_tab", locale)}
            </TabsTrigger>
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
            <TabsTrigger value="log">{uiString("log_tab", locale)}</TabsTrigger>
          </TabsList>

          <TabsContent
            value="hold"
            className="pm-scroll pm-fades pm-hold-page overflow-y-auto"
          >
            <Hold game={game} after={after} />
          </TabsContent>

          <TabsContent
            value="dues"
            className="pm-scroll pm-fades pm-hold-page grid content-start gap-4 overflow-y-auto"
          >
            <Dues game={game} />
            {hasLoans && <Loans game={game} onRepayLoan={onRepayLoan} />}
            {!game.solo && (
              <ConvoyVenturesSection
                game={game}
                convoy={convoy}
                myUserId={myUserId}
              />
            )}
          </TabsContent>

          <TabsContent value="log" className="min-h-0">
            <GameLogPanel logs={logs} />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}

// Every good this voyage has opened, then the artisans who work them. A good
// that a mark will bring in or send out shows by how much, and the count
// beside it is what will be left.
function Hold({ game, after }: { game: GameState; after: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const change = cargoChange(game, after);
  const goods = [
    ...unlockedResources(game, game.currentRound),
    ...unlockedProducts(game, game.currentRound),
  ];
  const artisans = roundDues(game).roster.filter((r) => r.list.length > 0);
  return (
    <>
      <ul>
        {goods.map((good) => {
          const name = localeName(good, ITEM_NAMES_ZH, locale);
          const count = after.inventory[good] || 0;
          const by = change[good];
          return (
            <li
              key={good}
              data-item={name}
              data-count={game.inventory[good] || 0}
              data-empty={count === 0 && !by ? "" : undefined}
              className="pm-hold-row"
            >
              <GoodTile item={good} size={30} />
              <span className="pm-hold-name">
                <Term
                  term={good}
                  content={priceAwareTermContent(game, good, locale)}
                >
                  {name}
                </Term>
              </span>
              {by !== undefined && (
                <span
                  className={cn(
                    "pm-num font-bold",
                    by > 0 ? "text-jade-ink" : "text-gold-ink",
                  )}
                >
                  {by > 0 ? `+${by}` : `−${-by}`}
                  <span className="sr-only">{zh ? "，之后" : ", then"}</span>
                </span>
              )}
              <strong className="pm-num pm-hold-count">{count}</strong>
            </li>
          );
        })}
      </ul>
      {artisans.length > 0 && (
        <>
          <h3 className="pm-serif pm-hold-title">
            {uiString("artisans", locale)}
          </h3>
          <ul>
            {/* How many are trained matters as much as how many there are: a
                skilled artisan makes two items a round instead of one. */}
            {artisans.map((r) => {
              const skilled = r.list.filter((x) => x.isSkilled).length;
              const name = tn(r, "plural", locale);
              return (
                <li
                  key={r.id}
                  data-item={name}
                  data-count={r.list.length}
                  className="pm-hold-row"
                >
                  <span className="pm-hold-mark" aria-hidden>
                    {r.icon}
                  </span>
                  <span className="pm-hold-name">
                    <Term term={r.label}>{name}</Term>
                    {skilled > 0 && (
                      <span
                        className="text-muted-foreground"
                        title={
                          zh
                            ? `${r.list.length} 位中有 ${skilled} 位熟练：每回合各制作 2 件`
                            : `${skilled} of ${r.list.length} trained: each produces 2 per round`
                        }
                      >
                        {zh ? `，${skilled} 位熟练` : `, ${skilled} skilled`}
                      </span>
                    )}
                  </span>
                  <strong className="pm-num pm-hold-count">
                    {r.list.length}
                  </strong>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}

// The bill the round ends with, line by line, and whether the purse covers it.
function Dues({ game }: { game: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const gold = uiString("gold", locale);
  const dues = roundDues(game);
  if (!dues.owed)
    return (
      <p className="text-sm text-muted-foreground">
        {zh
          ? "航程启航前无需缴费。"
          : "Nothing is owed until the voyage is under way."}
      </p>
    );
  return (
    <section className="grid gap-2">
      <div>
        <div className="pm-kv">
          <Term term="Maintenance">🔧 {uiString("maintenance", locale)}</Term>
          <span className="pm-num">
            {dues.maintenance} {gold}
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
            {dues.artisans > 0 ? `${dues.wages} ${gold}` : "…"}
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
                {r.due} {gold}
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
            {dues.total} {gold}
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
  );
}

function Loans({
  game,
  onRepayLoan,
}: {
  game: GameState;
  onRepayLoan: (debtId: string) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const gold = uiString("gold", locale);
  return (
    <section>
      <h3 className="pm-serif pm-hold-title">
        {zh ? "未偿借款" : "Outstanding Loans"}
      </h3>
      {game.debts.map((d) => (
        <div key={d.id} className="pm-kv items-center">
          <span className="pm-wrap">
            {zh ? "欠" : "You owe"}{" "}
            <b className="text-foreground">{d.counterpartyName}</b>
          </span>
          <span className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            <span className="pm-num text-vermilion-ink">
              {d.amount} {gold}
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={game.money < d.amount}
              onClick={() => onRepayLoan(d.id)}
            >
              {zh ? "偿还" : "Repay"}
            </Button>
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
            {l.amount} {gold}
          </span>
        </div>
      ))}
      <p className="pt-1.5 text-xs text-muted-foreground">
        {zh
          ? `未偿借款将在第${game.maxRounds}回合结束时自动清算。`
          : `Unpaid loans settle automatically at the end of Round ${game.maxRounds}.`}
      </p>
    </section>
  );
}
