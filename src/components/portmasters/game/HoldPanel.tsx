"use client";

import type { LogLine } from "@/lib/game/logEntry";
import { ITEM_NAMES_ZH } from "@/lib/game/constants";
import {
  cargoChange,
  explainExpectedPrice,
  levyGoods,
} from "@/lib/game/engine";
import { unlockedProducts, unlockedResources } from "@/lib/game/pools";
import type { GameState } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { useLocale, tn, localeName } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Picto } from "../Picto";
import { GoodTile } from "../shared";
import { Term } from "../Term";
import { AssessmentCard } from "./AssessmentCard";
import { ConvoyVenturesSection, type ConvoyBoard } from "./ConvoyVentures";
import { GameLogPanel } from "./GameLogPanel";
import { priceAwareTermContent } from "./PriceTooltips";
import { roundDues } from "./roundDues";

export type HoldTab = "hold" | "dues" | "log";

/**
 * What the captain has: the goods and artisans aboard, what the round will
 * charge, and the ledger of how it came to this. With room to spare all three
 * lie open side by side; otherwise they take turns on one sheet.
 *
 * The figures checked every few seconds (gold, reputation and what is owed)
 * stand in the masthead and the dock, and what the ship can do is in
 * ShipPanel. Each part scrolls inside its own sheet, so none ever moves
 * another.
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
  assessment,
  spread,
}: {
  game: GameState;
  // The voyage as the marked lots and orders will leave it (see useMarks).
  after: GameState;
  logs: LogLine[];
  tab: HoldTab;
  onTab: (tab: HoldTab) => void;
  onRepayLoan: (debtId: string) => void;
  convoy: ConvoyBoard;
  myUserId: string;
  // The next Assessment stands above it, where the frame has no room for it.
  assessment: boolean;
  spread: boolean;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const dues = roundDues(game);
  // A solo voyage has no harbor to lend to or borrow from, so
  // the loan book and the Convoy board are not merely empty, they are not
  // part of the voyage at all.
  const hasLoans =
    !game.solo && (game.debts.length > 0 || game.loansGiven.length > 0);
  const duesAlert = (dues.owed && !dues.safe) || hasLoans;

  const names: Record<HoldTab, string> = {
    hold: uiString("cargo_tab", locale),
    dues: zh ? "费用" : "Dues",
    log: uiString("log_tab", locale),
  };
  const pages: Record<HoldTab, React.ReactNode> = {
    hold: (
      <div className="pm-scroll pm-fades pm-hold-page">
        <Hold game={game} after={after} />
      </div>
    ),
    dues: (
      <div className="pm-scroll pm-fades pm-hold-page grid content-start gap-4">
        <Dues game={game} />
        {hasLoans && <Loans game={game} onRepayLoan={onRepayLoan} />}
        {!game.solo && (
          <ConvoyVenturesSection
            game={game}
            convoy={convoy}
            myUserId={myUserId}
          />
        )}
      </div>
    ),
    log: <GameLogPanel logs={logs} />,
  };

  if (spread)
    return (["hold", "dues", "log"] as const).map((page) => (
      <section key={page} className="pm-sheet pm-hold">
        <SheetTitle glyph={{ hold: "market", dues: "💰", log: "orders" }[page]}>
          {names[page]}
        </SheetTitle>
        {pages[page]}
      </section>
    ));

  return (
    <>
      {assessment && (
        <div className="pm-ink pm-tracker">
          <AssessmentCard after={after} />
        </div>
      )}
      <div className="pm-sheet pm-hold">
        <Tabs
          value={tab}
          onValueChange={(v) => onTab(v as HoldTab)}
          className="h-full min-h-0 gap-0"
        >
          <TabsList>
            {(["hold", "dues", "log"] as const).map((page) => (
              <TabsTrigger key={page} value={page}>
                {names[page]}
                {page === "dues" && duesAlert && (
                  <span
                    className="size-2 rounded-full bg-vermilion"
                    role="status"
                    aria-label={zh ? "需要注意" : "attention needed"}
                  />
                )}
              </TabsTrigger>
            ))}
          </TabsList>
          {(["hold", "dues", "log"] as const).map((page) => (
            <TabsContent key={page} value={page} className="min-h-0">
              {pages[page]}
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </>
  );
}

// The name of a sheet, beside its picture.
export function SheetTitle({
  glyph,
  children,
}: {
  glyph: string;
  children: React.ReactNode;
}) {
  return (
    <h2 className="pm-serif pm-sheet-title">
      <Picto glyph={glyph} />
      {children}
    </h2>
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
  const levy = game.phase === 0 ? undefined : levyGoods(after);
  // What there is to know about a good before parting with it: that the
  // assessor is waiting for it, or else what it usually sells for.
  const worth = (good: string) => {
    const asked = levy?.find((g) => g.good === good);
    if (asked)
      return zh
        ? `考核需要 ${asked.needed} 件`
        : `The Assessment needs ${asked.needed}`;
    const { min, max } = explainExpectedPrice(game, good);
    return zh ? `平常 ${min} 至 ${max}` : `Usually ${min} to ${max}`;
  };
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
              <GoodTile item={good} />
              <span className="pm-hold-name">
                <strong>
                  <Term
                    term={good}
                    content={priceAwareTermContent(game, good, locale)}
                  >
                    {name}
                  </Term>
                </strong>
                <small className="pm-num">{worth(good)}</small>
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
                    <Picto glyph={r.icon} />
                  </span>
                  <span className="pm-hold-name">
                    <strong>
                      <Term term={r.label}>{name}</Term>
                    </strong>
                    <small>
                      {skilled > 0
                        ? zh
                          ? `${skilled} 位熟练，每回合各制 2 件`
                          : `${skilled} skilled, making 2 a round`
                        : zh
                          ? "每回合各制 1 件"
                          : "Making 1 a round each"}
                    </small>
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
  const left = game.money - dues.total;
  return (
    <section className="pm-dues">
      <ul>
        {dues.roster
          .filter((r) => r.due > 0)
          .map((r) => (
            <li key={r.id}>
              <Term term="Wages">
                {zh
                  ? `${tn(r, "label", locale)}工钱 ×${r.list.length}`
                  : `Wages, ${r.list.length} ${r.list.length === 1 ? r.label : r.plural}`}
              </Term>
              <span className="pm-num">{r.due}</span>
            </li>
          ))}
        <li>
          <Term term="Maintenance">{uiString("maintenance", locale)}</Term>
          <span className="pm-num">{dues.maintenance}</span>
        </li>
      </ul>
      <p className="pm-dues-total">
        <strong>{zh ? "结算时应付" : "Due at Settlement"}</strong>
        <span className="pm-num">
          {dues.total}
          <span className="sr-only"> {gold}</span>
        </span>
      </p>
      <p className="pm-dues-word" data-short={left < 0 || undefined}>
        <strong>
          {left < 0
            ? zh
              ? `还差 ${-left} 金币。`
              : `${-left} Gold short.`
            : zh
              ? "付得起。"
              : "You can pay."}
        </strong>{" "}
        {left < 0
          ? zh
            ? "请在结算前卖出货物补足。"
            : "Sell something before Settlement comes."
          : zh
            ? `钱袋里的 ${game.money} 金币付清后还剩 ${left}。`
            : `The ${game.money} Gold in the purse leaves ${left} free.`}
      </p>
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
