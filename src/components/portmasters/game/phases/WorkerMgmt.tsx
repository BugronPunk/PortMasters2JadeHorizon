"use client";

import type { Act } from "@/lib/useGameSession";
import { Button } from "@/components/ui/button";
import { ICONS, ITEM_NAMES_ZH, RECIPES, WAGES } from "@/lib/game/constants";
import {
  assignTask,
  fireWorker,
  getHireCost,
  hireWorker,
  startPhase2,
} from "@/lib/game/engine";
import {
  unlockedProducts,
  unlockedResources,
  unlockedWorkerTypes,
} from "@/lib/game/pools";
import type { GameContext, GameState, Worker } from "@/lib/game/types";
import type { PublicUser } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useLocale, tn, localeName, type Locale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { itemColorResolver } from "@/lib/useColorPreference";
import { Term } from "../../Term";
import { Grid, ItemIcon, Pill, SectionLabel } from "../../shared";
import { PhaseHeader, ReadyFooter, type PhaseSync } from "./PhaseShared";

// "Hemp ×2, Silk ×1": what one piece of a good takes to make.
function recipeText(good: string, locale: Locale) {
  return Object.entries(RECIPES[good]?.materials ?? {})
    .map(([m, a]) => `${ICONS[m]}${localeName(m, ITEM_NAMES_ZH, locale)}×${a}`)
    .join("+");
}

// Everything about one trade in one card: what it makes, what it costs, who
// is aboard and what they are working on. Hiring used to sit in a block of
// its own under the roster, so each new artisan pushed the button away from
// the captain's finger. Here the card only ever grows below the button.
function TradeCard({
  type,
  icon,
  name,
  label,
  cost,
  list,
  tasks,
  inventory,
  act,
}: {
  type: string;
  icon: string;
  name: string;
  // The English label, which is the glossary's key.
  label: string;
  cost: number;
  list: Worker[];
  tasks: string[];
  inventory: Record<string, number>;
  act: Act;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    // Each trade wears its own hue (the .pm-artisan-* rules in surfaces.css).
    // The class is composed from the worker id, so adding an artisan means
    // adding one hue in the stylesheet and nothing at all in this file. The
    // empty data-tone asks for a tinted card without naming another hue.
    <section
      className={cn("pm-artisan pm-card", `pm-artisan-${type}`)}
      data-tone=""
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="pm-icon" aria-hidden>
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-base leading-snug font-bold text-[var(--tone-ink)]">
            <Term term={label}>{name}</Term>
            {list.length > 0 && <span className="pm-num"> ×{list.length}</span>}
          </h3>
          <p className="pm-wrap text-xs text-muted-foreground">
            {tasks
              .map((t) => {
                const good = localeName(t, ITEM_NAMES_ZH, locale);
                const mats = recipeText(t, locale);
                return zh ? `${good}（${mats}）` : `${good} (${mats})`;
              })
              .join(zh ? "、" : ", ")}
          </p>
        </div>
      </div>
      <Button
        size="sm"
        variant="outline"
        className="w-full border-[color-mix(in_oklab,var(--tone)_45%,transparent)] text-[var(--tone-ink)]"
        onClick={() => act((g, l) => hireWorker(g, type, l))}
      >
        {uiString("hire", locale)}
        {zh ? "" : " "}
        {name}
        {zh
          ? `（${cost}💰/${uiString("round", locale)}）`
          : ` (${cost}💰/${uiString("round", locale)})`}
      </Button>

      {list.length > 0 && (
        <>
          <ul className="grid gap-1.5">
            {/* A row is as tall at work as it is idle, so handing out one task
                never slides the task buttons out from under the next tap. */}
            {list.map((w, i) => (
              <li
                key={i}
                className="pm-row min-h-[calc(var(--control-h-sm)+0.5rem+2px)] py-1 pr-1 [--row-min:4rem]"
              >
                <span className="text-sm">
                  <span className="text-muted-foreground">
                    <span className="short:hidden">{name} </span>
                    {i + 1}
                    {zh ? "：" : ": "}
                  </span>
                  <strong>
                    {w.task
                      ? zh
                        ? `生产中：${localeName(w.task, ITEM_NAMES_ZH, locale)}${w.isSkilled ? "（熟练）" : ""}`
                        : `Working on: ${localeName(w.task, ITEM_NAMES_ZH, locale)}${w.isSkilled ? " (Skilled)" : ""}`
                      : zh
                        ? `空闲${w.isSkilled ? " ⭐ 熟练" : ""}`
                        : `Idle${w.isSkilled ? " ⭐ Skilled" : ""}`}
                  </strong>
                </span>
                {!w.task && (
                  // Quiet until you reach for it. Every artisan row used to
                  // end in a solid red block, which made dismissal the
                  // loudest thing on a screen about hiring and assigning.
                  <Button
                    size="sm"
                    variant="ghost"
                    className="px-2 text-vermilion-ink hover:bg-vermilion/10 hover:text-vermilion-ink"
                    onClick={() => act((g, l) => fireWorker(g, type, i, l))}
                  >
                    {zh ? "辞退" : "Dismiss"} ({WAGES[type]}💰)
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <div className="grid gap-1.5">
            {tasks.map((t) => {
              const short = Object.entries(RECIPES[t].materials).some(
                ([m, a]) => (inventory[m] || 0) < a,
              );
              const good = localeName(t, ITEM_NAMES_ZH, locale);
              return (
                <Button
                  key={t}
                  size="sm"
                  variant="secondary"
                  className="w-full flex-wrap justify-between gap-y-0 text-left"
                  onClick={() => act((g, l) => assignTask(g, type, t, l))}
                >
                  <span>
                    <ItemIcon item={t} /> {zh ? `制作${good}` : `Make ${good}`}
                  </span>{" "}
                  <span
                    className={cn(
                      "text-2xs",
                      short ? "text-vermilion-ink" : "text-muted-foreground",
                    )}
                  >
                    {zh
                      ? `（需 ${recipeText(t, locale)}）`
                      : `(Need ${recipeText(t, locale)})`}
                  </span>
                </Button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

// What the hold has to work with, on one line, so a captain can weigh a task
// without leaving for the Ship panel.
function HoldStrip({
  title,
  items,
  inventory,
  colorFor,
}: {
  title: string;
  items: string[];
  inventory: Record<string, number>;
  colorFor: (item: string) => string | undefined;
}) {
  const { locale } = useLocale();
  return (
    <div className="grid content-start gap-1.5 short:flex short:items-center short:gap-2.5">
      <SectionLabel className="shrink-0">{title}</SectionLabel>
      <div className="pm-strip short:flex-1">
        {items.map((r) => {
          const held = inventory[r] || 0;
          return (
            <Pill
              key={r}
              className={cn(
                "border-border bg-inset text-xs",
                held === 0 &&
                  "text-muted-foreground [&>:first-child]:opacity-55",
              )}
            >
              <ItemIcon item={r} />
              <span style={held > 0 ? { color: colorFor(r) } : undefined}>
                <Term term={r}>{localeName(r, ITEM_NAMES_ZH, locale)}</Term>
              </span>
              <b className="pm-num">{held}</b>
            </Pill>
          );
        })}
      </div>
    </div>
  );
}

export function WorkerMgmt({
  game,
  ctx,
  act,
  phaseSync,
  members,
  colorFor,
}: {
  game: GameState;
  ctx: GameContext;
  act: Act;
  phaseSync: PhaseSync;
  members: PublicUser[];
  // [MANIFEST 16: Colorblind Safe Palette] Optional, falls back to the
  // plain COLORS lookup when a caller hasn't wired useColorPreference in.
  colorFor?: (item: string) => string | undefined;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const resolveColor = itemColorResolver(colorFor);
  // Driven by the roster rather than three hardcoded artisans, so the
  // Coppersmith and Potter a charter brings are hirable, payable, and
  // assignable the moment they unlock, with no further edits here. Each
  // type's craftable goods are derived from the recipes that name it, which
  // is also what keeps the Master's inherited weaver goods correct.
  const openProducts = unlockedProducts(game, game.currentRound);
  const roster = unlockedWorkerTypes(game, game.currentRound).map((w) => {
    const list = game.workers[w.id] ?? [];
    const cost = getHireCost(game, w.id);
    return {
      ...w,
      list,
      cost,
      due: list.length * cost,
      tasks: openProducts.filter((p) => {
        const owner = RECIPES[p]?.worker_type;
        return owner === w.id || (w.id === "master" && owner === "weaver");
      }),
    };
  });
  const totalWages = roster.reduce((sum, r) => sum + r.due, 0);
  const gold = uiString("gold", locale);

  // Each step of the round and what it does to an artisan's work.
  const cycle = [
    {
      tone: "jade",
      when: zh ? "📋 当前" : "📋 Now",
      what: zh ? "分配任务，消耗材料" : "Assign a task, materials are used",
    },
    {
      tone: "tide",
      when: zh ? "🤝 第二阶段" : "🤝 Phase 2",
      what: uiString("phase_trade", locale),
    },
    {
      tone: "amber",
      when: zh ? "✅ 第三阶段" : "✅ Phase 3",
      what: zh ? "成品产出，支付工钱" : "Goods are produced, wages are paid",
    },
    {
      tone: "violet",
      when: zh ? "🚢 第四阶段" : "🚢 Phase 4",
      what: uiString("phase_shipyard", locale),
    },
  ];

  return (
    <div className="pm-phase">
      <PhaseHeader
        icon="👥"
        title={uiString("phase_worker", locale)}
        hint={
          zh ? (
            <>
              材料<strong>立即</strong>消耗。成品产出和工钱扣除在
              <strong>第三阶段</strong>结算。
            </>
          ) : (
            <>
              Materials are used <strong>now</strong>. Finished goods and wages
              come at <strong>Phase 3</strong>.
            </>
          )
        }
      />

      <Grid min="17rem" className="pm-strips">
        <HoldStrip
          title={uiString("raw_materials", locale)}
          items={unlockedResources(game, game.currentRound)}
          inventory={game.inventory}
          colorFor={resolveColor}
        />
        <HoldStrip
          title={uiString("finished_goods", locale)}
          items={openProducts}
          inventory={game.inventory}
          colorFor={resolveColor}
        />
      </Grid>

      {/* Two columns that each keep their own height, so a busy workshop
          never leaves a hole beside it and a hire never moves a card from one
          column to the other. */}
      <Grid min="16.5rem" className="items-start">
        {[0, 1].map((side) => (
          <div key={side} className="grid min-w-0 gap-[inherit]">
            {roster
              .filter((_, i) => i % 2 === side)
              .map((r) => (
                <TradeCard
                  key={r.id}
                  type={r.id}
                  icon={r.icon}
                  name={tn(r, "label", locale)}
                  label={r.label}
                  cost={r.cost}
                  list={r.list}
                  tasks={r.tasks}
                  inventory={game.inventory}
                  act={act}
                />
              ))}
          </div>
        ))}
      </Grid>

      <section className="grid gap-1.5">
        <SectionLabel>
          {zh ? "生产周期：各阶段流程" : "Production Cycle: What Happens When"}
        </SectionLabel>
        <Grid min="8.5rem" className="gap-2">
          {cycle.map((step) => (
            <div key={step.when} className="pm-tile" data-tone={step.tone}>
              <strong className="text-sm text-[var(--tone-ink)]">
                {step.when}
              </strong>
              <span className="text-xs text-muted-foreground">{step.what}</span>
            </div>
          ))}
        </Grid>
      </section>

      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        idleLabel={
          zh ? "✅ 管理完毕，启航" : "✅ Complete Management, Set Sail"
        }
        note={
          totalWages > 0 && (
            <>
              {zh ? "💸 第三阶段应付工钱：" : "💸 Wages due at Phase 3: "}
              <span className="short:hidden">
                {roster
                  .filter((r) => r.due > 0)
                  .map(
                    (r) =>
                      `${r.list.length}× ${tn(r, "label", locale)} ${r.due}`,
                  )
                  .join(zh ? "、" : ", ")}
                {zh ? "，合计 " : ", total "}
              </span>
              <strong className="text-foreground">
                {totalWages} {gold}
              </strong>
            </>
          )
        }
        onConfirm={() => phaseSync.markReady((g, l) => startPhase2(g, ctx, l))}
      />
    </div>
  );
}
