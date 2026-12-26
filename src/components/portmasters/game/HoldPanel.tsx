"use client";

import type { LogLine } from "@/lib/game/logEntry";
import { ITEM_NAMES_ZH } from "@/lib/game/constants";
import {
  assessmentDues,
  batchSize,
  cargoChange,
  currentAssessment,
  explainExpectedPrice,
  levyGoods,
} from "@/lib/game/engine";
import { unlockedProducts, unlockedResources } from "@/lib/game/pools";
import type { GameState, Worker } from "@/lib/game/types";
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
import { purseAfter } from "./Purse";
import { roundDues } from "./roundDues";

export type HoldTab = "hold" | "dues" | "log";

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
  after: GameState;
  logs: LogLine[];
  tab: HoldTab;
  onTab: (tab: HoldTab) => void;
  onRepayLoan: (debtId: string) => void;
  convoy: ConvoyBoard;
  myUserId: string;
  assessment: boolean;
  spread: boolean;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const purse = purseAfter(game, after);
  const hasLoans =
    !game.solo && (game.debts.length > 0 || game.loansGiven.length > 0);
  const duesAlert = (purse.bills.owed && purse.free < 0) || hasLoans;

  const names: Record<HoldTab, string> = {
    hold: uiString("cargo_tab", locale),
    dues: zh ? "费用" : "Dues",
    log: uiString("log_tab", locale),
  };
  const pages: Record<HoldTab, React.ReactNode> = {
    hold: (
      <div className="pm-scroll pm-fades pm-hold-page">
        <Hold game={game} after={after} roster={purse.bills.roster} />
      </div>
    ),
    dues: (
      <div className="pm-scroll pm-fades pm-hold-page grid content-start gap-4">
        <Dues game={after} purse={purse} />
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

function batchSummary(game: GameState, list: Worker[], zh: boolean) {
  const skilled = list.filter((w) => w.isSkilled);
  const regular = list.find((w) => !w.isSkilled);
  const output = (worker: Worker) => {
    const n = batchSize(game, worker);
    return zh ? `每批各制 ${n} 件` : `${n} per batch each`;
  };
  if (!skilled.length) return output(list[0]);
  const trained = zh
    ? `${skilled.length} 位熟练，${output(skilled[0])}`
    : `${skilled.length} skilled, ${output(skilled[0])}`;
  if (!regular) return trained;
  const count = list.length - skilled.length;
  return zh
    ? `${trained}。其余 ${count} 位${output(regular)}`
    : `${trained}. ${count} unskilled, ${output(regular)}`;
}

function Hold({
  game,
  after,
  roster,
}: {
  game: GameState;
  after: GameState;
  roster: ReturnType<typeof roundDues>["roster"];
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const change = cargoChange(game, after);
  const goods = [
    ...unlockedResources(game, game.currentRound),
    ...unlockedProducts(game, game.currentRound),
  ];
  const artisans = roster.filter((r) => r.list.length > 0);
  const levy = game.phase === 0 ? undefined : levyGoods(after);
  const worth = (good: string) => {
    const asked = levy?.find((g) => g.good === good);
    if (asked)
      return zh
        ? `考核需要 ${asked.needed} 件`
        : `The Assessment needs ${asked.needed}`;
    const { min, max } = explainExpectedPrice(game, good);
    const range =
      min === max ? min : zh ? `${min} 至 ${max}` : `${min} to ${max}`;
    return zh ? `参考买价 ${range}` : `Typical buy price ${range}`;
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
            {artisans.map((r) => {
              const name = tn(
                r,
                r.list.length === 1 ? "label" : "plural",
                locale,
              );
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
                    <small>{batchSummary(game, r.list, zh)}</small>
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

function Dues({
  game,
  purse,
}: {
  game: GameState;
  purse: ReturnType<typeof purseAfter>;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const gold = uiString("gold", locale);
  const { bills: dues, tribute, free: left } = purse;
  if (!dues.owed)
    return (
      <p className="text-sm text-muted-foreground">
        {zh
          ? "本回合没有待缴的工钱或维护费。"
          : "No wages or maintenance are due this round."}
      </p>
    );
  // A Feat checks the balance after the arrears and toll are paid.
  // Gold merely held for it is unavailable to spend but is never charged.
  const demand = currentAssessment(game)?.demand;
  const held =
    tribute > 0 && demand?.kind === "feat" && demand.feat === "hold_gold"
      ? tribute - assessmentDues(game)
      : 0;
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
        {tribute > held && (
          <li>
            <span>{zh ? "考核应付" : "Assessment payment"}</span>
            <span className="pm-num">{tribute - held}</span>
          </li>
        )}
        {held > 0 && (
          <li>
            <span>{zh ? "功业考核须留存" : "Hold for the Feat"}</span>
            <span className="pm-num">{held}</span>
          </li>
        )}
      </ul>
      <p className="pm-dues-total">
        <strong>
          {tribute > 0
            ? zh
              ? "结算时所需"
              : "Needed at Settlement"
            : zh
              ? "结算时应付"
              : "Due at Settlement"}
        </strong>
        <span className="pm-num">
          {dues.total + tribute}
          <span className="sr-only"> {gold}</span>
        </span>
      </p>
      <p className="pm-dues-word" data-short={left < 0 || undefined}>
        {purse.spent > 0 || purse.earned > 0
          ? zh
            ? `计入已选交易后有 ${game.money} 金币。`
            : `Your selections leave ${game.money} Gold. `
          : zh
            ? `钱袋中有 ${game.money} 金币。`
            : `You have ${game.money} Gold. `}
        <strong>
          {left < 0
            ? zh
              ? `还差 ${-left} 金币。`
              : `${-left} Gold short.`
            : zh
              ? `其中 ${left} 金币可用。`
              : `${left} free to spend.`}
        </strong>{" "}
        {left < 0 &&
          game.phase !== 3 &&
          (zh
            ? "请在结算前卖出货物补足。"
            : "Sell something before Settlement comes.")}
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
          ? "借款人的航程结束时，即使提前结束，也会自动以其剩余金币偿还未清借款。"
          : "Unpaid loans settle from the borrower’s remaining Gold when their voyage ends, even if it ends early."}
      </p>
    </section>
  );
}
