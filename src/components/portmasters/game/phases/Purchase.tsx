"use client";

import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  activeChartTrait,
  canPay,
  completePhase1,
  explainCardPrice,
  fleetSkipPurchase,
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
  COMMODITIES,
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
import { GoodTile, Notice } from "../../shared";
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
  const boardPort =
    game.mode === "horizon" && game.portOfCall ? game.portOfCall : null;
  const trait = activeChartTrait(game);
  const traitInfo = trait ? CHART_TRAIT_INFO[trait] : null;
  const { cost } = rumorQuote(game);
  const volunteer = fleetSkipPurchase(game);
  const canMark =
    !volunteer &&
    !phaseSync.waiting &&
    game.resourceCards.some(
      (card) =>
        !game.purchasedCards.includes(card.id) && lotShort(game, card.id) === 0,
    );
  const inBasket = marks.purchase?.ids.length ?? 0;
  const spend = game.money - marks.after.money;
  let guidance;
  if (phaseSync.waiting)
    guidance = zh
      ? "选择「暂未就绪」可返回集市。"
      : "Choose “Not ready yet” to return to the market.";
  else if (canMark)
    guidance = zh
      ? "选中想买的货，继续时一并付款。"
      : "Mark the lots you want. You pay when you continue.";
  else if (!volunteer)
    guidance = zh
      ? "没有可购入的货物了，可以直接继续。"
      : "No lots are within reach. You can continue without buying more.";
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
            {guidance}
          </>
        }
      >
        <Button
          size="tool"
          variant="ink"
          onClick={onShowRumors}
          disabled={phaseSync.waiting}
        >
          <Picto glyph="🔮" />
          {uiString("broker_whisper_panel", locale)}
          {game.phase2DemandTags.length > 0 &&
            (cost > 0
              ? zh
                ? `，${cost} 金币`
                : `, ${cost} Gold`
              : zh
                ? "，免费"
                : ", free")}
        </Button>
      </PhaseHeader>
      <RumorBanner
        intel={game.revealedIntel}
        hint={
          zh
            ? "交易阶段一定会出现相应的订单。"
            : "A matching order is guaranteed at Trade Transaction."
        }
      />
      {volunteer ? (
        <Notice>
          {zh
            ? "船队见闻指定本船为志愿船，本回合跳过港口采购。"
            : "Your ship is the volunteer for the Fleet Tiding. You skip Port Purchase this round."}
        </Notice>
      ) : (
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
          <Basket game={game} marks={marks} canMark={canMark} />
        </div>
      )}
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
  port: string | null;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const { after, purchase } = marks;
  const bought = game.purchasedCards.includes(card.id);
  const marked = purchase?.ids.includes(card.id) ?? false;
  const breakdown = explainCardPrice(marked ? game : after, card);
  const cost = marked ? purchase!.costs[card.id] : breakdown.final;
  const short =
    marked || bought || canPay(after, cost) ? 0 : cost - after.money;
  const open = purchase !== null && !bought && short === 0;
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
        if (open && !e.defaultPrevented) marks.toggle(card.id);
      }}
    >
      <span className="pm-goods">
        {card.resources.map((r) => (
          <GoodTile key={r.type} item={r.type} />
        ))}
      </span>
      <span className="pm-lot-price">
        <Term content={<PriceBreakdownTooltip breakdown={breakdown} />}>
          <Picto glyph="💰" />
          <strong className="pm-num">
            {cost}
            <span className="sr-only"> {uiString("gold", locale)}</span>
          </strong>
        </Term>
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
          <LotSays
            full={uiString("already_purchased", locale)}
            brief={zh ? "已购" : "Paid"}
          />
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

function Basket({
  game,
  marks,
  canMark,
}: {
  game: GameState;
  marks: Marks;
  canMark: boolean;
}) {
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
          {canMark
            ? zh
              ? "篮中还没有货物。点选一批货就会放进来。"
              : "Nothing in it yet. Press a lot to put it here."
            : zh
              ? `本回合已买下 ${game.purchaseCount} 批货物。`
              : `Lots bought this round · ${game.purchaseCount}`}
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
  // A percentage discount rounds on the whole lot. Compare list prices
  // here, since a rounded total need not split into whole Gold per item.
  const list = cost < card.totalCost ? (zh ? "原价" : "List price ") : "";
  const each = list + (zh ? `每件 ${first.price}` : `${first.price} each`);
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
          ? `每批材料均价 ${first.materialCost}`
          : `Materials average ${first.materialCost} per batch`
        : zh
          ? `船上没有${maker.labelZh}`
          : `No ${maker.label} aboard`,
    );
  } else {
    if (card.resources.length > 1) {
      notes.push(
        list +
          card.resources
            .map(
              (r) => `${localeName(r.type, ITEM_NAMES_ZH, locale)} ${r.price}`,
            )
            .join(zh ? "、" : ", "),
      );
    } else {
      const [min, max] = COMMODITIES[first.type].basePrice;
      notes.push(
        zh
          ? `${each}，基础价 ${min} 至 ${max}`
          : `${each}, base ${min} to ${max}`,
      );
    }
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
