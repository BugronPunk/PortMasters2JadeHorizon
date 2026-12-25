"use client";

import { ArrowRight } from "lucide-react";
import type { Act } from "@/lib/useGameSession";
import { Button } from "@/components/ui/button";
import {
  ITEM_NAMES_ZH,
  RECIPES,
  WAGES,
  countedGood,
} from "@/lib/game/constants";
import {
  assignTask,
  batchSize,
  fireWorker,
  goodsShort,
  hireQuote,
  hireWorker,
  startPhase2,
} from "@/lib/game/engine";
import { unlockedProducts, unlockedWorkerTypes } from "@/lib/game/pools";
import type { GameContext, GameState, Worker } from "@/lib/game/types";
import type { PublicUser } from "@/lib/api";
import { useLocale, tn, localeName, type Locale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { Picto } from "../../Picto";
import { Term } from "../../Term";
import { GoodTile } from "../../shared";
import { PhaseHeader, ReadyFooter, type PhaseSync } from "./PhaseShared";

// "2 Hemp, 1 Silk": what one piece of a good takes to make.
function recipeText(good: string, locale: Locale) {
  return Object.entries(RECIPES[good]?.materials ?? {})
    .map(([m, a]) => `${a} ${localeName(m, ITEM_NAMES_ZH, locale)}`)
    .join(locale === "zh" ? "、" : ", ");
}

/**
 * The workshops. Each trade has one card with everything about it: what it can
 * make out of what, who is aboard, and what they are at. A recipe is the
 * button that gives the next idle artisan that task.
 */
export function WorkerMgmt({
  game,
  ctx,
  act,
  phaseSync,
  members,
}: {
  game: GameState;
  ctx: GameContext;
  act: Act;
  phaseSync: PhaseSync;
  members: PublicUser[];
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  // Driven by the roster rather than three hardcoded artisans, so the
  // Coppersmith and Potter a charter brings are hirable, payable, and
  // assignable the moment they unlock, with no further edits here. Each
  // type's craftable goods are derived from the recipes that name it, which
  // is also what keeps the Master's inherited weaver goods correct.
  const openProducts = unlockedProducts(game, game.currentRound);
  const roster = unlockedWorkerTypes(game, game.currentRound).map((w) => ({
    ...w,
    list: game.workers[w.id] ?? [],
    tasks: openProducts.filter((p) => {
      const owner = RECIPES[p]?.worker_type;
      return owner === w.id || (w.id === "master" && owner === "weaver");
    }),
  }));
  const working = roster.some((r) => r.list.some((w) => w.task));

  // Each step of the round and what it does to an artisan's work.
  const cycle = [
    {
      mark: "🧷",
      when: zh ? "当前" : "Now",
      what: zh ? "分配任务，消耗材料" : "Materials go to the looms",
    },
    {
      mark: "orders",
      when: zh ? "交易" : "Trade",
      what: zh ? "交付舱中已有的货物" : "Sell what is already aboard",
    },
    {
      mark: "💰",
      when: zh ? "结算" : "Settlement",
      what: zh ? "成品产出，支付工钱" : "Goods arrive, wages are paid",
    },
    {
      mark: "⚓",
      when: zh ? "船坞" : "Shipyard",
      what: zh ? "升级船只，添置模块" : "Refit before the next round",
    },
  ];

  return (
    <div className="pm-phase">
      <PhaseHeader
        title={zh ? "工坊" : "The workshops"}
        lead={
          zh
            ? "为每位匠人分配任务。材料立即消耗，成品和工钱都在结算时处理。"
            : "Give each artisan a task. Materials are used now, goods arrive at Settlement."
        }
      />

      <ul className="pm-trades">
        {roster.map((r) => (
          <li key={r.id}>
            <TradeCard
              game={game}
              act={act}
              type={r.id}
              icon={r.icon}
              name={tn(r, "label", locale)}
              label={r.label}
              list={r.list}
              tasks={r.tasks}
            />
          </li>
        ))}
      </ul>

      {/* Known by heart after the first goods have come in, and from then on
          only there where it costs no room. */}
      <ol
        className="pm-cycle pm-ink"
        data-new={game.currentRound <= 2 || undefined}
      >
        {cycle.map((step) => (
          <li key={step.when}>
            <Picto glyph={step.mark} />
            <span>
              <strong>{step.when}</strong>
              <span>{step.what}</span>
            </span>
          </li>
        ))}
      </ol>

      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        idleLabel={
          working
            ? zh
              ? "开工"
              : "Start the looms"
            : zh
              ? "管理完毕，继续"
              : "Continue to trade"
        }
        onConfirm={() => phaseSync.markReady((g, l) => startPhase2(g, ctx, l))}
      />
    </div>
  );
}

function TradeCard({
  game,
  act,
  type,
  icon,
  name,
  label,
  list,
  tasks,
}: {
  game: GameState;
  act: Act;
  type: string;
  icon: string;
  name: string;
  // The English label, which is the glossary's key.
  label: string;
  list: Worker[];
  tasks: string[];
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  // What a hire would draw. A trade already aboard draws the same.
  const cost = hireQuote(game, type as Parameters<typeof hireQuote>[1]);
  const idle = list.filter((w) => !w.task);
  const skilled = list.filter((w) => w.isSkilled).length;
  // The one to let go is idle, and one still learning before a skilled one.
  const spare = list.findIndex((w) => !w.task && !w.isSkilled);
  const leaves = spare >= 0 ? spare : list.findIndex((w) => !w.task);
  const about =
    list.length === 0
      ? [zh ? `每回合 ${cost} 金币` : `${cost} Gold a round`]
      : [
          zh ? `${list.length} 位在船` : `${list.length} aboard`,
          skilled > 0 && (zh ? `${skilled} 位熟练` : `${skilled} skilled`),
          idle.length > 0 &&
            (zh ? `${idle.length} 位空闲` : `${idle.length} idle`),
        ].filter(Boolean);
  return (
    <section
      className={`pm-artisan pm-sheet pm-trade pm-artisan-${type}`}
      aria-label={name}
    >
      <div className="pm-trade-head">
        <span className="pm-trade-mark" aria-hidden>
          <Picto glyph={icon} />
        </span>
        <div>
          <h3 className="pm-serif">
            <Term term={label}>{name}</Term>
          </h3>
          <p>{about.join(zh ? "，" : ", ")}</p>
        </div>
      </div>
      <ul className="pm-recipes">
        {tasks.map((good) => (
          <li key={good}>
            <Recipe
              game={game}
              good={good}
              list={list}
              onStart={() => act((g, l) => assignTask(g, type, good, l))}
            />
          </li>
        ))}
      </ul>
      <div className="pm-trade-act">
        <Button
          size="card"
          variant={list.length > 0 ? "secondary" : "default"}
          onClick={() => act((g, l) => hireWorker(g, type, l))}
        >
          {list.length > 0
            ? zh
              ? `再雇${name}，${cost} 金币`
              : `Hire another, ${cost} Gold`
            : `${uiString("hire", locale)}${zh ? "" : " "}${name}`}
        </Button>
        {leaves >= 0 && (
          <Button
            size="card"
            variant="ghost"
            className="text-vermilion-ink hover:bg-vermilion/10 hover:text-vermilion-ink"
            disabled={game.money < WAGES[type]}
            onClick={() => act((g, l) => fireWorker(g, type, leaves, l))}
          >
            {zh ? `辞退，${WAGES[type]} 金币` : `Dismiss, ${WAGES[type]} Gold`}
          </Button>
        )}
      </div>
    </section>
  );
}

// What goes in, what comes out, and where it stands: at work, ready to start,
// or what is in the way.
function Recipe({
  game,
  good,
  list,
  onStart,
}: {
  game: GameState;
  good: string;
  list: Worker[];
  onStart: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const next = list.find((w) => !w.task);
  const busy = list.filter((w) => w.task === good);
  const made = busy.reduce((n, w) => n + batchSize(game, w), 0);
  const materials = Object.entries(RECIPES[good].materials);
  const short = materials.flatMap(([m, a]) => {
    const n = goodsShort(game, m, a);
    return n > 0 ? [{ m, n }] : [];
  });
  const open = next !== undefined && short.length === 0;
  const name = localeName(good, ITEM_NAMES_ZH, locale);
  const says =
    busy.length > 0
      ? zh
        ? `正在制作 ${made} 件`
        : `${made} on the way`
      : short.length > 0
        ? zh
          ? `还缺${short.map(({ m, n }) => ` ${n} 件${localeName(m, ITEM_NAMES_ZH, locale)}`).join("、")}`
          : `Needs ${short.map(({ m, n }) => `${n} more ${countedGood(m, n)}`).join(" and ")}`
        : list.length === 0
          ? zh
            ? "材料已备齐"
            : "Materials are aboard"
          : next
            ? zh
              ? "开始制作"
              : "Give this task"
            : zh
              ? "人手都在忙"
              : "Everyone is busy";
  return (
    <button
      type="button"
      className="pm-recipe"
      data-busy={busy.length > 0 || undefined}
      data-short={(short.length > 0 && busy.length === 0) || undefined}
      aria-disabled={!open || undefined}
      onClick={() => open && onStart()}
    >
      <span className="pm-recipe-way">
        {materials.map(([m, a]) => (
          <span key={m} className="pm-counted">
            <GoodTile item={m} />
            <span aria-hidden>{a}</span>
          </span>
        ))}
        <ArrowRight aria-hidden />
        <span className="pm-counted">
          <GoodTile item={good} />
          <span aria-hidden>{made || (next ? batchSize(game, next) : 1)}</span>
        </span>
      </span>
      <span className="pm-recipe-what">
        <strong>
          <span className="sr-only">{zh ? "制作" : "Make "}</span>
          {name}
          <span className="sr-only">
            {zh
              ? `，需要${recipeText(good, locale)}`
              : `, takes ${recipeText(good, locale)}`}
          </span>
        </strong>
        <span>{says}</span>
      </span>
    </button>
  );
}
