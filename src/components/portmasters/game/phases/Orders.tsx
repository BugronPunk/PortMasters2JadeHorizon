"use client";

import type { Act } from "@/lib/useGameSession";
import { useRef, useState } from "react";
import { Check, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  BROKERS_FAVOR_UNLOCK_LEVEL,
  ITEM_NAMES_ZH,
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
import { Picto } from "../../Picto";
import { Term } from "../../Term";
import { GoodTile, Pill } from "../../shared";
import { GoodPicker, Stepper } from "../GoodPicker";
import { unmetDelivery } from "../mateSays";
import { PriceBreakdownTooltip } from "../PriceTooltips";
import { shortPort } from "../SeaChartMap";
import {
  PhaseHeader,
  ReadyFooter,
  RumorBanner,
  StageNote,
  type PhaseSync,
} from "./PhaseShared";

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
  const board = useRef<HTMLUListElement>(null);
  const going = marks.delivery?.ids.length ?? 0;
  const earned = marks.after.money - game.money;
  const cards = game.customerCards.map((order) => ({
    order,
    values: standing(game, marks, order),
  }));
  const rolls = [
    hasModule(game, "salvage_crane") &&
      cards.some(
        ({ values }) => values.marked && (values.quote?.freight ?? 0) > 0,
      ) &&
      (zh ? "沧海沉钩可能退回运费。" : "The Salvage Crane may refund freight."),
    hasModule(game, "tax_evasion") &&
      (zh
        ? "避税账本可能招来查账，罚 20 金币。"
        : "The Tax Evasion Ledger may cost 20 Gold in an audit."),
  ].filter(Boolean);
  return (
    <div className="pm-phase">
      <PhaseHeader
        title={
          zh
            ? `${cards.length} 笔订单`
            : `${cards.length} ${cards.length === 1 ? "order" : "orders"} on the board`
        }
        lead={
          phaseSync.waiting
            ? zh
              ? "正在等待其他船长。选择“暂未就绪”可再交付订单，已交付的订单无法撤回。"
              : "Waiting for the harbor. Choose “Not ready yet” to deliver more. Completed deliveries stand."
            : zh
              ? "利润已扣除运费和增值税。选中要交付的订单。"
              : "Profit is after freight and VAT. Mark the orders to deliver."
        }
      >
        {!phaseSync.waiting && (
          <BrokersFavor game={game} after={marks.after} act={act} />
        )}
      </PhaseHeader>
      <RumorBanner
        intel={game.revealedIntel}
        hint={
          zh
            ? "相应的订单在下方标有“保底”。"
            : game.revealedIntel.length === 1
              ? "Its order is marked Guaranteed below."
              : "Their orders are marked Guaranteed below."
        }
      />
      <div className="pm-order-tabs" aria-hidden>
        {cards.map(({ order, values }, i) => (
          <OrderTab
            key={order.id}
            values={values}
            order={order}
            onOpen={() =>
              board.current?.children[i]?.scrollIntoView({
                block: "nearest",
                inline: "center",
                behavior: "smooth",
              })
            }
          />
        ))}
      </div>
      <ul
        ref={board}
        className="pm-orders"
        data-many={cards.length > 6 || undefined}
      >
        {cards.map(({ order, values }) => (
          <li key={order.id}>
            <Order game={game} marks={marks} order={order} values={values} />
          </li>
        ))}
      </ul>
      {marks.settle && rolls.length > 0 && (
        <StageNote>
          <p>{rolls.join(zh ? "" : " ")}</p>
        </StageNote>
      )}
      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        note={
          unmetDelivery(marks.after)
            ? zh
              ? "现在结束交易将无法通过考核"
              : "Continue and fail the Assessment"
            : undefined
        }
        idleLabel={
          going > 0
            ? zh
              ? `交付 ${going} 笔订单，${signed(earned)}`
              : `Deliver ${going} ${going === 1 ? "order" : "orders"}, ${signed(earned)}`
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

const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

function standing(game: GameState, marks: Marks, o: OrderCard) {
  const { after, delivery } = marks;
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
    ? 0
    : o.resources.reduce(
        (sum, r) => sum + goodsShort(hold, r.type, r.required!),
        0,
      );
  const robs = done || short > 0 || !delivery ? [] : levyLossFrom(hold, o.id);
  // First-order and last-unit bonuses depend on the hold before this
  // delivery. Use its receipt, including both rolls, even after a reload.
  const quote = done
    ? null
    : marked
      ? delivery!.quotes[o.id]
      : quoteOrder(after, o, delivery ? delivery.age : currentAgeId());
  const receipt = done ? o.receipt : undefined;
  const net = receipt
    ? receipt.payout - receipt.freight - receipt.audit
    : quote?.net;
  return {
    done,
    marked,
    hold,
    short,
    robs,
    open: delivery !== null && !done && short === 0,
    quote,
    receipt,
    net,
    state: done
      ? "done"
      : short > 0
        ? "short"
        : robs.length > 0
          ? "robs"
          : undefined,
  };
}

function OrderTab({
  values,
  order,
  onOpen,
}: {
  values: ReturnType<typeof standing>;
  order: OrderCard;
  onOpen: () => void;
}) {
  const { locale } = useLocale();
  const { marked, state, net } = values;
  return (
    <button
      type="button"
      tabIndex={-1}
      data-on={marked || undefined}
      data-state={state}
      onClick={onOpen}
    >
      <strong className="pm-num">
        {net === undefined
          ? locale === "zh"
            ? "已交付"
            : "Done"
          : signed(net)}
      </strong>
      <span>{shortPort(order.demandPort, locale)}</span>
    </button>
  );
}

function Order({
  game,
  marks,
  order: o,
  values,
}: {
  game: GameState;
  marks: Marks;
  order: OrderCard;
  values: ReturnType<typeof standing>;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const { done, marked, hold, short, robs, open, quote, receipt, net, state } =
    values;
  return (
    <button
      type="button"
      className="pm-order"
      aria-pressed={marked}
      aria-disabled={!open || undefined}
      data-state={state}
      onClick={(e) => {
        if (open && !e.defaultPrevented) marks.toggle(o.id);
      }}
    >
      <span className="pm-order-head">
        <OrderBadge game={game} order={o} />
        <strong className="pm-serif pm-order-port">
          {shortPort(o.demandPort, locale)}
        </strong>
        <span className="pm-order-terms">
          {quote && <Terms game={marks.after} order={o} quote={quote} />}
          {receipt &&
            (zh
              ? `实收报酬 ${receipt.payout}，运费 ${receipt.freight}${receipt.audit ? `，查账罚款 ${receipt.audit}` : ""}，声望 ${signed(receipt.reputation)}`
              : `Paid ${receipt.payout}, freight ${receipt.freight}${receipt.audit ? `, audit ${receipt.audit}` : ""}, ${signed(receipt.reputation)} Reputation`)}
        </span>
      </span>
      <span className="pm-order-goods" data-count={o.resources.length}>
        {o.resources.map((r) => {
          const held = hold.inventory[r.type] || 0;
          return (
            <span key={r.type}>
              <GoodTile item={r.type} />
              <span className="pm-order-good">
                <strong>
                  {localeName(r.type, ITEM_NAMES_ZH, locale)} ×{r.required}
                </strong>
                {!done && (
                  <span data-short={held < r.required! || undefined}>
                    {zh ? `舱中 ${held}` : `${held} aboard`}
                  </span>
                )}
              </span>
            </span>
          );
        })}
      </span>
      <span className="pm-order-net">
        {net !== undefined && (
          <>
            <strong className="pm-num">{signed(net)}</strong>
            <span>
              {done
                ? zh
                  ? "金币变动"
                  : "Gold change"
                : zh
                  ? "金币利润"
                  : "Gold profit"}
            </span>
          </>
        )}
      </span>
      <span className="pm-order-says">
        {done ? (
          zh ? (
            "已交付"
          ) : (
            "Delivered"
          )
        ) : short > 0 ? (
          zh ? (
            `还缺 ${short} 件`
          ) : (
            `${short} short`
          )
        ) : (
          <>
            {marked && <Check aria-hidden />}
            {marked && (zh ? "已标记" : "Marked")}
            {open &&
              !marked &&
              robs.length === 0 &&
              (zh ? "标记交付" : "Mark it")}
            {robs.length > 0 && (
              <span>
                {marked && (zh ? "，" : ", ")}
                {zh
                  ? `考核将缺${listed(robs, locale)}`
                  : `${marked ? "leaves" : "Leaves"} the Assessment ${listed(robs, locale)} short`}
              </span>
            )}
          </>
        )}
      </span>
    </button>
  );
}

function OrderBadge({ game, order: o }: { game: GameState; order: OrderCard }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  if (o.isMandate)
    return (
      <Pill tone="gold" data-solid>
        📜{" "}
        <Term term={o.isLevy ? "Levy" : "Emperor's Mandate"}>
          {o.isLevy
            ? zh
              ? "征课"
              : "Levy"
            : uiString("emperor_mandate", locale)}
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
            {zh ? (entityNameZh(b.name) ?? "报酬调整") : b.name}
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

function listed(goods: { good: string; short: number }[], locale: Locale) {
  return goods
    .map(({ good, short }) =>
      locale === "zh"
        ? ` ${short} 件${localeName(good, ITEM_NAMES_ZH, locale)}`
        : `${short} ${countedGood(good, short)}`,
    )
    .join(locale === "zh" ? "和" : " and ");
}

function BrokersFavor({
  game,
  after,
  act,
}: {
  game: GameState;
  after: GameState;
  act: Act;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [open, setOpen] = useState(false);
  const [item, setItem] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const sellable = [...RESOURCES, ...PRODUCTS].filter(
    (it) => (game.inventory[it] || 0) > 0,
  );
  const name = zh ? "牙行恩惠" : "Broker's Favor";
  if (game.renownLevel < BROKERS_FAVOR_UNLOCK_LEVEL)
    return (
      <Term
        content={
          zh
            ? `牙行恩惠在名望等级 ${BROKERS_FAVOR_UNLOCK_LEVEL} 级解锁：每次航程可调用一次，为你舱中已有的货物找来一位保证收购的买家。你目前是名望等级 ${game.renownLevel} 级，还差 ${BROKERS_FAVOR_UNLOCK_LEVEL - game.renownLevel} 级。`
            : `Broker's Favor unlocks at Renown Level ${BROKERS_FAVOR_UNLOCK_LEVEL}: call one in once per voyage to summon a guaranteed buyer for a good already in your hold. You're Renown Level ${game.renownLevel} now, ${BROKERS_FAVOR_UNLOCK_LEVEL - game.renownLevel} to go.`
        }
        whole
      >
        <span className="pm-ink pm-stage-tool" data-locked>
          <Lock aria-hidden />
          {zh
            ? `${name}，名望 ${BROKERS_FAVOR_UNLOCK_LEVEL} 级`
            : `${name}, Renown ${BROKERS_FAVOR_UNLOCK_LEVEL}`}
        </span>
      </Term>
    );
  if (game.brokersFavorUsed) return null;
  const held = item ? game.inventory[item] || 0 : 0;
  const available = item ? after.inventory[item] || 0 : 0;
  const lighter = Math.round((1 - AGE_BROKER_COMMISSION_MULTIPLIER) * 100);
  return (
    <>
      <Button size="tool" variant="ink" onClick={() => setOpen(true)}>
        <Picto glyph="🤝" />
        {name}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setItem(null);
        }}
      >
        <DialogContent>
          <DialogHeader icon="🤝">
            <DialogTitle>{name}</DialogTitle>
            <DialogDescription>
              {zh
                ? "每次航程一次：从舱中任选一种货物与数量，牙行会为你找来保证收购的买家。"
                : "Once per voyage: summon a guaranteed buyer for as much of a good as you choose from your hold."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            {sellable.length === 0 ? (
              <p>
                {zh
                  ? "你的货舱空空如也，眼下没有货可托牙行出售。"
                  : "Your hold is empty, so there is nothing for the Broker to sell right now."}
              </p>
            ) : (
              <GoodPicker
                label={zh ? "哪种货物需要买家？" : "Which good needs a buyer?"}
                goods={sellable}
                value={item}
                onPick={(it) => {
                  setItem(it);
                  setQty(game.inventory[it] || 1);
                }}
              />
            )}
            {item && (
              <div className="flex flex-wrap items-center gap-3">
                <Stepper
                  value={qty}
                  onChange={setQty}
                  min={1}
                  max={held}
                  label={
                    zh
                      ? `要卖出多少${localeName(item, ITEM_NAMES_ZH, locale)}`
                      : `Quantity to sell: ${item}`
                  }
                />
                <span className="text-muted-foreground">
                  {zh
                    ? `舱中共有 ${held} 件${localeName(item, ITEM_NAMES_ZH, locale)}`
                    : `of ${held} ${countedGood(item, held)} in your hold`}
                </span>
              </div>
            )}
            {item && qty <= held && qty > available && (
              <p role="status" className="pm-wrap text-amber-ink">
                {zh
                  ? `已标记的订单只剩下 ${available} 件可用。交付新订单前，需先取消部分标记。`
                  : `Your marked orders leave ${available} available. Unmark a competing order before delivering this one.`}
              </p>
            )}
            <p className="pm-wrap text-muted-foreground">
              {zh
                ? "数量越多，牙行抽成越高，运费可能使利润反而减少。确认后即用掉本次恩惠，记得标记新订单并交付。"
                : "The Broker’s cut grows with the sale. Extra freight can lower your profit. Calling the Favor uses it immediately. Mark the new order to deliver it."}
            </p>
            {currentAgeId() === "broker" && (
              <p data-age-broker-hint className="font-semibold text-violet-ink">
                {zh
                  ? `牙行时代：牙行恩惠的抽成减少 ${lighter}%。`
                  : `Age of the Broker: the Broker's Favor commission is ${lighter}% lighter.`}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {uiString("cancel", locale)}
            </Button>
            <Button
              variant="gold"
              disabled={!item || qty < 1 || qty > held}
              onClick={() => {
                if (!item) return;
                act((g, l) => callBrokersFavor(g, item, qty, l));
                setOpen(false);
                setItem(null);
              }}
            >
              {zh ? "确认调用恩惠" : "Call in the Favor"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
