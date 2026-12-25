"use client";

import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  activeChartTrait,
  completePhase1,
  explainCardPrice,
  explainExpectedPrice,
  getCardFinalCost,
  levyGoods,
  lotShort,
  portCheapens,
  rumorQuote,
} from "@/lib/game/engine";
import {
  CHART_TRAIT_INFO,
  type GameState,
  type ResourceCard,
} from "@/lib/game/types";
import {
  ITEM_NAMES_ZH,
  PORT_NAMES_ZH,
  RECIPES,
  workerType,
} from "@/lib/game/constants";
import type { Marks } from "@/lib/useMarks";
import { useLocale, localeName, tn, type Locale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import type { PublicUser } from "@/lib/api";
import { Picto } from "../../Picto";
import { Term } from "../../Term";
import { GoodTile } from "../../shared";
import { PriceBreakdownTooltip } from "../PriceTooltips";
import { purseAfter } from "../Purse";
import { shortPort } from "../SeaChartMap";
import {
  PhaseHeader,
  ReadyFooter,
  RumorBanner,
  Sum,
  type PhaseSync,
} from "./PhaseShared";

/**
 * The port's market. Every lot is one card to press: it goes into the basket,
 * the hold and the purse show at once what that would leave, and nothing is
 * paid until the captain moves on (see useMarks).
 */
export function Purchase({
  game,
  marks,
  phaseSync,
  members,
  onShowRumors,
}: {
  game: GameState;
  marks: Marks;
  phaseSync: PhaseSync;
  members: PublicUser[];
  onShowRumors: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  // A Horizon board is held at the port of call, so every lot is sold there.
  // It is named once above the board instead of on each card.
  const boardPort =
    game.mode === "horizon" && game.portOfCall ? game.portOfCall : null;
  const trait = activeChartTrait(game);
  const traitInfo = trait ? CHART_TRAIT_INFO[trait] : null;
  const { cost } = rumorQuote(game);
  const inBasket = marks.purchase?.ids.length ?? 0;
  const spend = game.money - marks.after.money;
  return (
    <div className="pm-phase">
      <PhaseHeader
        title={
          boardPort
            ? zh
              ? `${localeName(boardPort, PORT_NAMES_ZH, locale)}集市`
              : `${shortPort(boardPort, locale)} market`
            : zh
              ? "港口集市"
              : "The market"
        }
        lead={
          <>
            {traitInfo && (
              <>
                <Term
                  term={traitInfo.name}
                  content={tn(traitInfo, "desc", locale)}
                >
                  {tn(traitInfo, "name", locale)}
                </Term>
                {zh ? "。" : ". "}
              </>
            )}
            {zh
              ? "选中想买的货，继续时一并付款。"
              : "Mark the lots you want. You pay when you continue."}
          </>
        }
      >
        <Button size="tool" variant="ink" onClick={onShowRumors}>
          <Picto glyph="🔮" />
          {uiString("broker_whisper_panel", locale)}
          {cost > 0
            ? zh
              ? `，${cost} 金币`
              : `, ${cost} Gold`
            : zh
              ? "，免费"
              : ", free"}
        </Button>
      </PhaseHeader>
      <RumorBanner
        intel={game.revealedIntel}
        hint={
          zh
            ? "交易阶段一定会出现相应的订单，可以放心备货。"
            : "An order for it is sure to come at Trade Transaction, so buy with that in mind."
        }
      />
      <div className="pm-market">
        <ul className="pm-lots" data-count={game.resourceCards.length}>
          {game.resourceCards.map((card) => (
            <li key={card.id}>
              <Lot
                game={game}
                marks={marks}
                card={card}
                port={card.port === boardPort ? null : card.port}
              />
            </li>
          ))}
        </ul>
        <Basket game={game} marks={marks} />
      </div>
      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        idleLabel={
          inBasket > 0
            ? zh
              ? `买下 ${inBasket} 批货，${spend} 金币`
              : `Buy ${inBasket} ${inBasket === 1 ? "lot" : "lots"}, ${spend} Gold`
            : game.purchasedCards.length > 0
              ? uiString("continue", locale)
              : zh
                ? "不买货，继续"
                : "Continue without buying"
        }
        onConfirm={() =>
          phaseSync.markReady((g, l) => completePhase1(g, l), marks.settle)
        }
      />
    </div>
  );
}

function Lot({
  game,
  marks,
  card,
  port,
}: {
  game: GameState;
  marks: Marks;
  card: ResourceCard;
  // Named on the card where the board gathers lots from several ports.
  port: string | null;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const { after, purchase } = marks;
  const bought = game.purchasedCards.includes(card.id);
  const marked = purchase?.ids.includes(card.id) ?? false;
  const short = marked || bought ? 0 : lotShort(after, card.id);
  const open = purchase !== null && !bought && short === 0;
  // A lot already in the basket costs what it will cost when its turn comes;
  // any other is quoted as if it were added last.
  const cost = marked
    ? purchase!.costs[card.id]
    : getCardFinalCost(after, card);
  return (
    // aria-disabled and not disabled, so that a lot out of reach still
    // explains its price to a pointer and to a keyboard.
    <button
      type="button"
      className="pm-lot"
      aria-pressed={marked}
      aria-disabled={!open || undefined}
      data-state={bought ? "bought" : short > 0 ? "short" : undefined}
      onClick={(e) => {
        // A tap that opened the price's own explanation is spent.
        if (open && !e.defaultPrevented) marks.toggle(card.id);
      }}
    >
      <span className="pm-goods">
        {card.resources.map((r) => (
          <GoodTile key={r.type} item={r.type} />
        ))}
      </span>
      <span className="pm-lot-price">
        {!bought && (
          <Term
            content={
              <PriceBreakdownTooltip
                breakdown={explainCardPrice(marked ? game : after, card)}
              />
            }
          >
            <Picto glyph="💰" />
            <strong className="pm-num">
              {cost}
              <span className="sr-only"> {uiString("gold", locale)}</span>
            </strong>
          </Term>
        )}
      </span>
      <span className="pm-lot-what">
        {port && (
          <span className="pm-lot-port">
            {localeName(port, PORT_NAMES_ZH, locale)}
          </span>
        )}
        <strong className="pm-serif">{lotName(card, locale)}</strong>
        <span className="pm-lot-note">{lotNote(game, card, cost, locale)}</span>
      </span>
      <span className="pm-lot-state">
        {bought ? (
          uiString("already_purchased", locale)
        ) : marked ? (
          <>
            <Check aria-hidden />
            <LotSays
              full={zh ? "已在篮中" : "In your basket"}
              brief={zh ? "已选" : "Added"}
            />
          </>
        ) : short > 0 ? (
          zh ? (
            `差 ${short} 金币`
          ) : (
            `${short} Gold short`
          )
        ) : open ? (
          <>
            <Plus aria-hidden />
            <LotSays
              full={zh ? "放入篮中" : "Add to basket"}
              brief={zh ? "加入" : "Add"}
            />
          </>
        ) : null}
      </span>
    </button>
  );
}

// What a press on a lot does. A narrow card has room for one word of it, and a
// screen reader reads all of it from either.
const LotSays = ({ full, brief }: { full: string; brief: string }) => (
  <>
    <span className="pm-lot-full">{full}</span>
    <span className="pm-lot-brief" aria-hidden>
      {brief}
    </span>
  </>
);

const lotName = (card: ResourceCard, locale: Locale) =>
  card.resources
    .map(
      (r) => `${localeName(r.type, ITEM_NAMES_ZH, locale)}\u00a0×${r.quantity}`,
    )
    .join(locale === "zh" ? "、" : ", ");

// What is in the basket and what paying for it leaves, down to the last coin.
// It needs a column of its own. Where there is none the dock says the same in
// its bar.
function Basket({ game, marks }: { game: GameState; marks: Marks }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const { purchase, after } = marks;
  const ids = purchase?.ids ?? [];
  const purse = purseAfter(game, after);
  const levy = levyGoods(after);
  return (
    <aside
      className="pm-sheet pm-basket pm-scroll"
      aria-label={zh ? "购物篮" : "Your basket"}
    >
      <h3 className="pm-serif">{zh ? "购物篮" : "Your basket"}</h3>
      {ids.length === 0 ? (
        <p className="pm-basket-none">
          {zh
            ? "篮中还没有货物。点选一批货就会放进来。"
            : "Nothing in it yet. Press a lot to put it here."}
        </p>
      ) : (
        <ul>
          {ids.map((id) => {
            const card = game.resourceCards.find((c) => c.id === id)!;
            return (
              <li key={id}>
                <span className="pm-goods">
                  {card.resources.map((r) => (
                    <GoodTile key={r.type} item={r.type} />
                  ))}
                </span>
                <span>{lotName(card, locale)}</span>
                <strong className="pm-num">{purchase!.costs[id]}</strong>
              </li>
            );
          })}
        </ul>
      )}
      <dl className="pm-sums">
        <Sum label={zh ? "钱袋" : "Purse"} value={game.money} />
        {purse.spent > 0 && (
          <Sum label={zh ? "购物篮" : "Basket"} value={-purse.spent} />
        )}
        {purse.due > 0 && (
          <Sum
            label={zh ? "结算时应付" : "Due at Settlement"}
            value={-purse.due}
          />
        )}
        {purse.tribute > 0 && (
          <Sum
            label={zh ? "朝廷考核" : "For the Assessment"}
            value={-purse.tribute}
          />
        )}
        <Sum
          total
          label={
            purse.free >= 0
              ? zh
                ? "可用于周转"
                : "Left to trade with"
              : zh
                ? "须由订单赚回"
                : "To earn from orders"
          }
          value={purse.free}
        />
      </dl>
      {levy && (
        <p className="pm-basket-levy pm-wrap">
          <strong>{zh ? "考核：" : "For the Assessment:"}</strong>{" "}
          {levy
            .map((g) => {
              const name = localeName(g.good, ITEM_NAMES_ZH, locale);
              if (g.short === 0)
                return zh ? `${name}已备足。` : `${name} is covered.`;
              return zh
                ? `${name}还缺 ${g.short} 件。`
                : `${name} is still ${g.short} short.`;
            })
            .join(zh ? "" : " ")}
        </p>
      )}
    </aside>
  );
}

// What a captain weighs a lot by, in a few words: the price of one, whether
// this port sells it cheaper, and for finished goods whether making them would
// cost less.
function lotNote(
  game: GameState,
  card: ResourceCard,
  cost: number,
  locale: Locale,
): string {
  const zh = locale === "zh";
  const stop = zh ? "。" : ". ";
  const notes: string[] = [];
  const [first] = card.resources;
  const each = zh ? `每件 ${first.price}` : `${first.price} each`;
  const { min, max } = explainExpectedPrice(game, first.type);
  const usual = zh ? `平常 ${min} 至 ${max}` : `usually ${min} to ${max}`;
  if (card.isProductCard) {
    const owner = RECIPES[first.type]?.worker_type;
    const aboard =
      (game.workers[owner]?.length ?? 0) > 0 ||
      (owner === "weaver" && (game.workers.master?.length ?? 0) > 0);
    const maker = workerType(owner);
    if (first.quantity! > 1) notes.push(each);
    notes.push(
      aboard || !maker
        ? zh
          ? `自制需 ${first.materialCost}`
          : `${first.materialCost} each to make`
        : zh
          ? `船上没有${maker.labelZh}`
          : `No ${maker.label} aboard`,
    );
  } else {
    if (card.resources.length > 1)
      notes.push(
        card.resources
          .map((r) => `${localeName(r.type, ITEM_NAMES_ZH, locale)} ${r.price}`)
          .join(zh ? "、" : ", "),
      );
    else notes.push(zh ? `${each}，${usual}` : `${each}, ${usual}`);
    const cheap = card.resources.filter((r) => portCheapens(card.port, r.type));
    if (cheap.length > 0)
      notes.push(
        card.resources.length === 1 || cheap.length === card.resources.length
          ? uiString("cheaper_here", locale)
          : zh
            ? `${cheap.map((r) => localeName(r.type, ITEM_NAMES_ZH, locale)).join("、")}在此更便宜`
            : `${cheap.map((r) => r.type).join(", ")} cheaper here`,
      );
  }
  if (cost < card.totalCost)
    notes.push(zh ? `原价 ${card.totalCost}` : `Was ${card.totalCost}`);
  return notes.join(stop);
}
