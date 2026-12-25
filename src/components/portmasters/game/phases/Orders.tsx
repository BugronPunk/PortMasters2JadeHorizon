"use client";

import type { Act } from "@/lib/useGameSession";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { QuantityInput } from "@/components/ui/quantityInput";
import {
  BROKERS_FAVOR_UNLOCK_LEVEL,
  ITEM_NAMES_ZH,
  PORT_NAMES_ZH,
  PRODUCTS,
  RESOURCES,
  countedGood,
} from "@/lib/game/constants";
import {
  AGE_BROKER_COMMISSION_MULTIPLIER,
  currentAgeId,
} from "@/lib/game/ages";
import type { Marks } from "@/lib/useMarks";
import { useLocale, localeName, type Locale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { entityNameZh } from "@/lib/i18n/pricingText";
import {
  assessmentGoldNeeded,
  callBrokersFavor,
  completePhase2,
  explainVAT,
  goodsShort,
  hasModule,
  isGuaranteedOrder,
  levyLossFrom,
  quoteOrder,
  type OrderQuote,
} from "@/lib/game/engine";
import type { GameState, OrderCard } from "@/lib/game/types";
import type { PublicUser } from "@/lib/api";
import { Term } from "../../Term";
import { GoodTile, Notice, Pill } from "../../shared";
import { Forecast } from "../Forecast";
import { PriceBreakdownTooltip } from "../PriceTooltips";
import { roundDues } from "../roundDues";
import {
  PhaseHeader,
  ReadyFooter,
  RumorBanner,
  type PhaseSync,
} from "./PhaseShared";

/**
 * The trade board. An order is one card to press, like a lot at the market:
 * pressing it marks it for delivery, and the hold, the Assessment and the
 * purse show what that would leave. Everything marked goes out together when
 * the captain moves on (see useMarks).
 */
export function Orders({
  game,
  act,
  marks,
  phaseSync,
  members,
}: {
  game: GameState;
  act: Act;
  marks: Marks;
  phaseSync: PhaseSync;
  members: PublicUser[];
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const going = marks.delivery?.ids.length ?? 0;
  return (
    <div className="pm-phase">
      <PhaseHeader
        icon="💰"
        tone="gold"
        title={uiString("phase_trade", locale)}
        lead={
          zh
            ? "利润已扣除运费和增值税。"
            : "Profit shown is after freight and VAT."
        }
      />
      <RumorBanner
        intel={game.revealedIntel}
        hint={
          zh
            ? "相应的订单在下方标有“保底”。"
            : "Its order is marked Guaranteed below."
        }
      />
      <ul className="pm-orders">
        {game.customerCards.map((order) => (
          <li key={order.id}>
            <Order game={game} marks={marks} order={order} />
          </li>
        ))}
      </ul>
      <BrokersFavor game={game} act={act} />
      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        forecast={marks.delivery && <PurseAfter game={game} marks={marks} />}
        idleLabel={
          going > 0
            ? zh
              ? `交付 ${going} 笔订单，继续`
              : `Deliver ${going} ${going === 1 ? "order" : "orders"} and continue`
            : game.completedOrders.length > 0
              ? uiString("continue", locale)
              : zh
                ? "不交易，继续"
                : "Continue without trading"
        }
        onConfirm={() =>
          phaseSync.markReady((g, l) => completePhase2(g, l), marks.settle)
        }
      />
    </div>
  );
}

function Order({
  game,
  marks,
  order: o,
}: {
  game: GameState;
  marks: Marks;
  order: OrderCard;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const { after, delivery } = marks;
  const good = (type: string) => localeName(type, ITEM_NAMES_ZH, locale);
  const done = game.completedOrders.includes(o.id);
  const marked = delivery?.ids.includes(o.id) ?? false;
  // The hold as this order finds it: everything else that is marked has gone.
  const hold = marked
    ? {
        ...after,
        inventory: o.resources.reduce(
          (kept, r) => ({
            ...kept,
            [r.type]: (kept[r.type] || 0) + r.required!,
          }),
          after.inventory,
        ),
      }
    : after;
  const short = done
    ? []
    : o.resources.flatMap((r) => {
        const n = goodsShort(hold, r.type, r.required!);
        return n > 0 ? [amountOf(n, r.type, locale)] : [];
      });
  const open = delivery !== null && !done && short.length === 0;
  // The engine's own quote, the exact numbers completeOrder settles with, so
  // freight and profit include every boon and module in play.
  const quote = marked
    ? delivery!.quotes[o.id]
    : quoteOrder(after, o, currentAgeId());
  const robs = done || short.length > 0 ? [] : levyLossFrom(hold, o.id);
  const says = done
    ? zh
      ? "已交付"
      : "Delivered"
    : short.length > 0
      ? zh
        ? `货舱不足：还缺${listed(short, locale)}`
        : `Not enough aboard: ${listed(short, locale)} short`
      : robs.length > 0
        ? zh
          ? `朝廷考核将缺${listed(
              robs.map((r) => amountOf(r.short, r.good, locale)),
              locale,
            )}`
          : `Assessment would lack ${listed(
              robs.map((r) => amountOf(r.short, r.good, locale)),
              locale,
            )}`
        : marked
          ? zh
            ? "已标记，继续时交付"
            : "Marked for delivery"
          : open
            ? zh
              ? "标记交付"
              : "Mark for delivery"
            : null;
  return (
    // aria-disabled for the same reason as a lot: what it pays can still be
    // looked into.
    <button
      type="button"
      className="pm-order"
      aria-pressed={marked}
      aria-disabled={!open || undefined}
      data-state={
        done
          ? "done"
          : short.length > 0
            ? "short"
            : robs.length > 0
              ? "robs"
              : undefined
      }
      onClick={(e) => {
        if (open && !e.defaultPrevented) marks.toggle(o.id);
      }}
    >
      <span className="pm-order-head">
        <span className="min-w-0 flex-1">
          <OrderBadge game={game} order={o} />
          <strong className="pm-order-port">
            {localeName(o.demandPort, PORT_NAMES_ZH, locale)}
          </strong>
          <span className="pm-order-terms">
            <Terms game={after} order={o} quote={quote} />
          </span>
        </span>
        <span className="pm-order-net">
          <strong className="pm-num">{quote.net}</strong>
          <span>{zh ? "利润" : "profit"}</span>
        </span>
      </span>
      <span className="pm-order-goods">
        {o.resources.map((r) => {
          const held = hold.inventory[r.type] || 0;
          const need = r.required!;
          return (
            <span key={r.type}>
              <GoodTile item={r.type} />
              <span>
                {good(r.type)}{" "}
                <span className="pm-num whitespace-nowrap">
                  {done ? (
                    <strong>×{need}</strong>
                  ) : held < need ? (
                    zh ? (
                      <>
                        需 <strong>{need}</strong>，有 {held}
                      </>
                    ) : (
                      <>
                        <strong>{need}</strong>, have {held}
                      </>
                    )
                  ) : zh ? (
                    <>
                      <strong>{need}</strong> / {held}
                    </>
                  ) : (
                    <>
                      <strong>{need}</strong> of {held}
                    </>
                  )}
                </span>
              </span>
            </span>
          );
        })}
      </span>
      {says && <span className="pm-order-says">{says}</span>}
    </button>
  );
}

// What sets an order apart from the rest, as a filled badge that never
// depends on its color alone.
function OrderBadge({ game, order: o }: { game: GameState; order: OrderCard }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  if (o.isMandate)
    return (
      <Pill tone="gold" data-solid>
        📜{" "}
        <Term term={o.isLevy ? "Levy" : "Emperor's Mandate"}>
          {uiString("emperor_mandate", locale)}
        </Term>
      </Pill>
    );
  if (o.isBrokerFavor)
    return (
      <Pill tone="violet" data-solid>
        🤝{" "}
        <Term term="Broker's Favor">{zh ? "牙行恩惠" : "Broker's Favor"}</Term>
      </Pill>
    );
  if (isGuaranteedOrder(game, o.id))
    return (
      <Pill tone="violet" data-solid>
        🔮 <Term term="Guaranteed">{uiString("guaranteed", locale)}</Term>
      </Pill>
    );
  return null;
}

// How an order comes to its profit, in the order it is settled: "Pays 84,
// freight 3, VAT 2". Each part explains itself.
function Terms({
  game,
  order: o,
  quote,
}: {
  game: GameState;
  order: OrderCard;
  quote: OrderQuote;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const comma = zh ? "，" : ", ";
  const freight = (
    <Term
      content={<PriceBreakdownTooltip breakdown={quote.freightBreakdown} />}
    >
      {quote.freight > 0
        ? zh
          ? `运费 ${quote.freight}`
          : `freight ${quote.freight}`
        : zh
          ? "免运费"
          : "freight free"}
    </Term>
  );
  return (
    <>
      {zh ? `报酬 ${o.reward}` : `Pays ${o.reward}`}
      {comma}
      {freight}
      {o.isProductOrder && quote.vat > 0 && (
        <>
          {comma}
          <Term
            content={
              <div className="space-y-1">
                <div className="font-bold">{zh ? "单件明细" : "Per unit"}</div>
                <PriceBreakdownTooltip
                  breakdown={explainVAT(
                    game,
                    o.resources[0].type,
                    o.reward / o.resources[0].required!,
                  )}
                />
              </div>
            }
          >
            {`${uiString("vat", locale)} ${quote.vat}`}
          </Term>
        </>
      )}
      {o.isBrokerFavor &&
        (zh
          ? `，牙行抽成 ${quote.commission}（${quote.commissionPercent}%）`
          : `, Broker's cut ${quote.commission} (${quote.commissionPercent}%)`)}
      {quote.bonuses.map((b, i) => (
        <span key={`${b.name}:${i}`} className="text-jade-ink">
          {comma}
          <Term term={b.name.replace(/'s Edict$/, "")}>
            {zh ? (entityNameZh(b.name) ?? b.name) : b.name}
          </Term>{" "}
          {b.amount >= 0 ? `+${b.amount}` : `−${-b.amount}`}
        </span>
      ))}
      {quote.extraReputation > 0 && (
        <span className="text-jade-ink">
          {comma}
          <Term term="Chicken Cup">
            {zh ? entityNameZh("Chicken Cup") : "Chicken Cup"}
          </Term>{" "}
          {zh
            ? `+${quote.extraReputation} 声望`
            : `+${quote.extraReputation} Reputation`}
        </span>
      )}
    </>
  );
}

function amountOf(n: number, good: string, locale: Locale) {
  return locale === "zh"
    ? ` ${n} 件${localeName(good, ITEM_NAMES_ZH, locale)}`
    : `${n} ${countedGood(good, n)}`;
}

function listed(parts: string[], locale: Locale) {
  if (parts.length < 2) return parts.join("");
  const last = parts[parts.length - 1];
  const rest = parts.slice(0, -1);
  return locale === "zh"
    ? `${rest.join("、")}和${last}`
    : `${rest.join(", ")} and ${last}`;
}

// The purse once the marked orders are paid for and the round has charged its
// due.
function PurseAfter({ game, marks }: { game: GameState; marks: Marks }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const { after } = marks;
  const due = roundDues(after).total;
  const tribute = assessmentGoldNeeded(after);
  const earned = after.money - game.money;
  const left = after.money - due - tribute;
  const rolls = [
    hasModule(game, "salvage_crane") &&
      (zh ? "沧海沉钩可能退回运费" : "the Salvage Crane may refund freight"),
    hasModule(game, "tax_evasion") &&
      (zh
        ? "避税账本可能招来查账，罚 20 金币"
        : "the Tax Evasion Ledger may cost 20 Gold in an audit"),
  ].filter(Boolean);
  return (
    <Forecast
      parts={[
        {
          // Drawn as what the purse keeps of today's Gold once all is paid.
          fill: "jade",
          amount: Math.max(0, game.money - due - tribute),
          figure: game.money,
          label: zh ? "现有" : "now",
        },
        { fill: "due", amount: due, label: zh ? "应付" : "due" },
        {
          fill: "tribute",
          amount: tribute,
          label: zh ? "考核" : "for the Assessment",
        },
        {
          fill: "gold",
          amount: Math.max(0, earned),
          label: zh ? "订单收入" : "earned",
        },
      ]}
      good={left >= 0}
      result={
        left >= 0
          ? zh
            ? `结算后余 ${left} 金币`
            : `${left} left after Settlement`
          : zh
            ? `结算时将短缺 ${-left} 金币`
            : `${-left} short at Settlement`
      }
      note={
        marks.settle && rolls.length > 0
          ? zh
            ? `${rolls.join("，")}。`
            : `${sentence(rolls.join(", and "))}.`
          : undefined
      }
    />
  );
}

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// The Broker's one favor a voyage: pick a good from the hold, say how much,
// and a buyer is guaranteed for it.
function BrokersFavor({ game, act }: { game: GameState; act: Act }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const age = currentAgeId();
  const discountPct = Math.round((1 - AGE_BROKER_COMMISSION_MULTIPLIER) * 100);
  const [open, setOpen] = useState(false);
  const [item, setItem] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const sellable = [...RESOURCES, ...PRODUCTS].filter(
    (it) => (game.inventory[it] || 0) > 0,
  );
  const held = item ? game.inventory[item] || 0 : 0;
  const close = () => {
    setOpen(false);
    setItem(null);
  };

  if (game.renownLevel < BROKERS_FAVOR_UNLOCK_LEVEL) {
    const toGo = BROKERS_FAVOR_UNLOCK_LEVEL - game.renownLevel;
    return (
      <Notice tone="ink" icon="🔒">
        {zh ? (
          <>
            <strong>牙行恩惠</strong>在名望等级 {BROKERS_FAVOR_UNLOCK_LEVEL}{" "}
            级解锁：每次航程可调用一次，为你舱中已有的货物找来一位保证收购的买家。你目前是名望等级{" "}
            {game.renownLevel} 级，还差 {toGo} 级。
          </>
        ) : (
          <>
            <strong>Broker&apos;s Favor</strong> unlocks at Renown Level{" "}
            {BROKERS_FAVOR_UNLOCK_LEVEL}: call one in once per voyage to summon
            a guaranteed buyer for a good already in your hold. You&apos;re
            Renown Level {game.renownLevel} now, {toGo} to go.
          </>
        )}
      </Notice>
    );
  }
  if (game.brokersFavorUsed) return null;

  return (
    <section className="pm-card" data-tone="violet">
      <h3 className="text-base font-bold">
        🤝{" "}
        {!open
          ? zh
            ? "牙行恩惠"
            : "Broker's Favor"
          : !item
            ? zh
              ? "哪种货物需要买家？"
              : "Which good needs a buyer?"
            : zh
              ? `牙行该替你卖出多少${localeName(item, ITEM_NAMES_ZH, locale)}？`
              : `How much ${item} should the Broker sell?`}
      </h3>
      {!open ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <p className="pm-wrap flex-[1_1_16rem] text-sm text-muted-foreground">
            {zh
              ? "每次航程一次：从舱中任选一种货物与数量，牙行会为你找来保证收购的买家。要价越高，牙行的抽成也越多。"
              : "Once per voyage: summon a guaranteed buyer for as much of a good as you choose from your hold. The bigger the ask, the bigger the Broker's cut."}
          </p>
          <Button className="pm-grad-violet" onClick={() => setOpen(true)}>
            {zh ? "调用恩惠" : "Call in a Favor"}
          </Button>
        </div>
      ) : !item ? (
        <>
          {sellable.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {sellable.map((it) => (
                <Button
                  key={it}
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setItem(it);
                    setQty(game.inventory[it] || 1);
                  }}
                >
                  <GoodTile item={it} size={24} />
                  {localeName(it, ITEM_NAMES_ZH, locale)} ×{game.inventory[it]}
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {zh
                ? "你的货舱空空如也，眼下没有货可托牙行出售。"
                : "Your hold is empty, so there is nothing for the Broker to sell right now."}
            </p>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="self-start"
            onClick={close}
          >
            {zh ? "取消" : "Cancel"}
          </Button>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2.5">
            <QuantityInput
              value={qty}
              onCommit={setQty}
              min={1}
              max={held}
              aria-label={
                zh
                  ? `要卖出多少${localeName(item, ITEM_NAMES_ZH, locale)}`
                  : `How much ${item} to sell`
              }
              className="w-24"
            />
            <span className="text-sm text-muted-foreground">
              {zh ? `舱中共有 ${held} 件` : `of ${held} in your hold`}
            </span>
          </div>
          <p className="pm-wrap text-sm text-muted-foreground">
            {zh
              ? "要价越高收益越多，牙行的抽成也随之增长，因此一次恩惠永远无法左右整段航程。"
              : "A bigger ask pays out more, but the Broker's cut grows with it too, so a single favor can never swing the whole voyage."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              className="pm-grad-violet"
              onClick={() => {
                act((g, l) => callBrokersFavor(g, item, qty, l));
                close();
              }}
            >
              {zh ? "确认调用恩惠" : "Call in the Favor"}
            </Button>
            <Button variant="ghost" onClick={() => setItem(null)}>
              {zh ? "返回" : "Back"}
            </Button>
          </div>
        </>
      )}
      {age === "broker" && (
        <p
          data-age-broker-hint
          className="text-xs font-semibold text-violet-ink"
        >
          {zh
            ? `📜 牙行时代：牙行恩惠的抽成减少 ${discountPct}%。`
            : `📜 Age of the Broker: the Broker's Favor commission is ${discountPct}% lighter.`}
        </p>
      )}
    </section>
  );
}
