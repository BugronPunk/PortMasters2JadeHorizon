"use client";

import { Button } from "@/components/ui/button";
import { unlockedProducts, unlockedResources } from "@/lib/game/pools";
import {
  activeChartTrait,
  assessmentGoldNeeded,
  completePhase1,
  explainCardPrice,
  explainExpectedPrice,
  getCardFinalCost,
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
import { Term } from "../../Term";
import { GoodTile } from "../../shared";
import { Forecast } from "../Forecast";
import { PriceBreakdownTooltip, priceAwareTermContent } from "../PriceTooltips";
import { roundDues } from "../roundDues";
import {
  PhaseHeader,
  ReadyFooter,
  RumorBanner,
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
  return (
    <div className="pm-phase">
      <PhaseHeader
        icon="⚓"
        title={uiString("phase_purchase", locale)}
        lead={
          boardPort ? (
            <>
              <Term term={boardPort}>
                {localeName(boardPort, PORT_NAMES_ZH, locale)}
              </Term>
              {zh ? "。" : ". "}
              {traitInfo && (
                <Term
                  term={traitInfo.name}
                  content={tn(traitInfo, "desc", locale)}
                >
                  {tn(traitInfo, "name", locale)}
                </Term>
              )}
            </>
          ) : zh ? (
            "选中想买的货，继续时一并付款。"
          ) : (
            "Mark the lots you want. You pay when you continue."
          )
        }
      >
        <Button variant="outline" onClick={onShowRumors}>
          <span aria-hidden>🔮</span>
          {uiString("broker_whisper_panel", locale)}
          <span className="text-muted-foreground">
            {cost > 0
              ? zh
                ? `${cost} 金币`
                : `${cost} Gold`
              : zh
                ? "免费"
                : "free"}
          </span>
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
      <ul className="pm-lots">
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
      <UsualPrices game={game} />
      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        forecast={marks.purchase && <PurseAfter game={game} marks={marks} />}
        idleLabel={
          inBasket > 0
            ? zh
              ? `买下 ${inBasket} 批货，继续`
              : `Buy ${inBasket} ${inBasket === 1 ? "lot" : "lots"} and continue`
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
      <span className="pm-lot-what">
        {port && (
          <span className="pm-lot-port">
            {localeName(port, PORT_NAMES_ZH, locale)}
          </span>
        )}
        <strong>
          {card.resources
            .map(
              (r) =>
                `${localeName(r.type, ITEM_NAMES_ZH, locale)} ×${r.quantity}`,
            )
            .join(zh ? "、" : ", ")}
        </strong>
        <span className="pm-lot-note">{lotNote(game, card, cost, locale)}</span>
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
            <strong className="pm-num">
              {cost}
              <span className="sr-only"> {uiString("gold", locale)}</span>
            </strong>
          </Term>
        )}
        <span className="pm-lot-state">
          {bought
            ? uiString("already_purchased", locale)
            : marked
              ? zh
                ? "已选"
                : "In basket"
              : short > 0
                ? zh
                  ? `差 ${short} 金币`
                  : `${short} short`
                : open
                  ? zh
                    ? "选购"
                    : "Add"
                  : null}
        </span>
      </span>
    </button>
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
    else if (first.quantity! > 1) notes.push(each);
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

// Every raw material and product this voyage has opened gets a price here,
// not just the ones that happened to roll onto this round's market cards. A
// captain planning ahead for Tea or Brocade should be able to check the going
// rate even when nobody's currently selling it. Goods no charter has opened
// yet are left out, the same rule priceAwareTermContent follows, since quoting
// a price for something the captain cannot buy only misleads.
function UsualPrices({ game }: { game: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const goods = [
    ...unlockedResources(game, game.currentRound),
    ...unlockedProducts(game, game.currentRound),
  ];
  return (
    <section className="pm-usual">
      <h3>{zh ? "各种货物的平常价格" : "What each good usually costs"}</h3>
      <ul className="pm-strip">
        {goods.map((item) => {
          const { min, max } = explainExpectedPrice(game, item);
          return (
            <li key={item}>
              <GoodTile item={item} />
              <span>
                <Term
                  term={item}
                  content={priceAwareTermContent(game, item, locale)}
                >
                  {localeName(item, ITEM_NAMES_ZH, locale)}
                </Term>
                <strong className="pm-num">
                  {zh ? `${min} 至 ${max}` : `${min} to ${max}`}
                </strong>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// The purse once the basket is paid for and the round has charged its due.
function PurseAfter({ game, marks }: { game: GameState; marks: Marks }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const { after } = marks;
  const spend = game.money - after.money;
  const due = roundDues(after).total;
  const levy = assessmentGoldNeeded(after);
  const left = after.money - due - levy;
  return (
    <Forecast
      parts={[
        { fill: "gold", amount: spend, label: zh ? "买货" : "for lots" },
        { fill: "due", amount: due, label: zh ? "应付" : "due" },
        {
          fill: "tribute",
          amount: levy,
          label: zh ? "考核" : "for the Assessment",
        },
        { fill: "jade", amount: Math.max(0, left) },
      ]}
      good={left >= 0}
      result={
        left >= 0
          ? zh
            ? `余 ${left} 金币可周转`
            : `${left} left to trade with`
          : zh
            ? `订单须带来 ${-left} 金币`
            : `Orders must bring in ${-left}`
      }
    />
  );
}
