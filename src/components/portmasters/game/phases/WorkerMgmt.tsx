"use client";

import type { LogLine } from "@/lib/game/logEntry";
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
import { useLocale, tn, localeName } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { itemColorResolver } from "@/lib/useColorPreference";
import { Term } from "../../Term";
import { ItemIcon } from "../../shared";
import { ReadyFooter, type PhaseSync } from "./PhaseShared";

// The wrapper that carries an artisan type's own hue to everything nested
// inside it (see the .pm-artisan-* rules in globals.css). Composed from the
// worker id rather than mapped here, so adding an artisan means adding one
// hue in the stylesheet and nothing at all in this file.
function artisanTint(id: string) {
  return `pm-artisan pm-artisan-${id}`;
}

function WorkerList({
  type,
  icon,
  list,
  name,
  tasks,
  act,
}: {
  type: string;
  icon: string;
  list: Worker[];
  name: string;
  tasks: string[];
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
}) {
  const { locale } = useLocale();
  if (!list.length) return null;
  return (
    <div
      className={cn(
        artisanTint(type),
        "pm-artisan-wash pm-artisan-edge my-2.5 rounded-lg border-l-[3px] px-3 py-2.5",
      )}
    >
      <div className="pm-artisan-ink text-xs font-semibold">
        {icon} {name} ×{list.length}
      </div>
      {list.map((w, i) => (
        <div
          key={i}
          className="flex items-center justify-between bg-background/70 rounded-md px-3 py-1.5 my-1 text-xs border border-black/5 dark:border-white/10"
        >
          <span>
            {name} {i + 1}
            {locale === "zh" ? "：" : ": "}
            {w.task
              ? locale === "zh"
                ? `生产中：${localeName(w.task, ITEM_NAMES_ZH, locale)}${w.isSkilled ? "（熟练）" : ""}`
                : `Working on: ${localeName(w.task, ITEM_NAMES_ZH, locale)}${w.isSkilled ? " (Skilled)" : ""}`
              : locale === "zh"
                ? `空闲${w.isSkilled ? " ⭐ 熟练" : ""}`
                : `Idle${w.isSkilled ? " ⭐ Skilled" : ""}`}
          </span>
          {!w.task && (
            // Quiet until you reach for it, but still edged so it reads as a
            // button. Every artisan row used to end in a solid red block,
            // which made dismissal the loudest thing on a screen that is
            // otherwise about hiring and assigning.
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[10px] rounded border border-rose-500/25 bg-rose-500/5 text-rose-600/90 hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-600 dark:text-rose-400/90 dark:hover:text-rose-300"
              onClick={() => act((g, l) => fireWorker(g, type, i, l))}
            >
              {locale === "zh" ? "辞退" : "Dismiss"} ({WAGES[type]}💰)
            </Button>
          )}
        </div>
      ))}
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {tasks.map((t) => {
          const recipe = RECIPES[t];
          const mats = Object.entries(recipe.materials)
            .map(
              ([m, a]) =>
                `${ICONS[m]}${localeName(m, ITEM_NAMES_ZH, locale)}×${a}`,
            )
            .join("+");
          return (
            <Button
              key={t}
              size="sm"
              variant="secondary"
              className="pm-artisan-chip h-7 px-2.5 text-[10px] rounded border"
              onClick={() => act((g, l) => assignTask(g, type, t, l))}
            >
              {locale === "zh"
                ? `制作${localeName(t, ITEM_NAMES_ZH, locale)}（需 ${mats}）`
                : `Make ${localeName(t, ITEM_NAMES_ZH, locale)} (Need ${mats})`}
            </Button>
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
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
  phaseSync: PhaseSync;
  members: PublicUser[];
  // [MANIFEST 16: Colorblind Safe Palette] Optional, falls back to the
  // plain COLORS lookup when a caller hasn't wired useColorPreference in.
  colorFor?: (item: string) => string | undefined;
}) {
  const { locale } = useLocale();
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
  const nW = roster.reduce((sum, r) => sum + r.list.length, 0);

  return (
    <div className="max-w-3xl mx-auto">
      <div className="text-2xl font-bold text-center mb-1">
        👥 {uiString("phase_worker", locale)}
      </div>
      <p className="text-center text-sm text-muted-foreground mb-4">
        💰{" "}
        {locale === "zh"
          ? `当前资金：${game.money} 金币`
          : `Current Funds: ${game.money} Gold`}{" "}
        | 📦 {locale === "zh" ? "库存见船只栏" : "See Inventory under Ship"}
      </p>

      <div className="rounded-xl bg-emerald-500/[0.06] border border-emerald-500/20 p-3.5 mb-4 text-xs">
        <strong>
          ⏱️{" "}
          {locale === "zh"
            ? "生产周期：各阶段流程"
            : "Production Cycle: What Happens When"}
        </strong>
        {/* Now and Phase 2 used to be two jades two degrees apart. Phase 2
            sails in sea blue instead, on the same ramp as the jade beside
            it, so the first two steps read as two. */}
        <div className="grid grid-cols-4 gap-1.5 mt-2 text-center">
          <div className="pm-grad-emerald text-white rounded-md py-1.5">
            <div>📋 {locale === "zh" ? "当前" : "Now"}</div>
            <div className="text-[9px] opacity-90">
              {locale === "zh" ? "分配任务" : "Assign task"}
              <br />
              {locale === "zh" ? "消耗材料" : "consume materials"}
            </div>
          </div>
          <div className="pm-grad-tide text-white rounded-md py-1.5">
            <div>🤝 {locale === "zh" ? "第二阶段" : "Phase 2"}</div>
            <div className="text-[9px] opacity-90">
              {uiString("phase_trade", locale)}
            </div>
          </div>
          <div className="pm-grad-amber text-white rounded-md py-1.5">
            <div>✅ {locale === "zh" ? "第三阶段" : "Phase 3"}</div>
            <div className="text-[9px] opacity-90">
              {locale === "zh" ? "成品产出" : "Items produced"}
              <br />
              {locale === "zh" ? "+ 支付工钱" : "+ wages paid"}
            </div>
          </div>
          <div className="bg-fuchsia-600 text-white rounded-md py-1.5">
            <div>🚢 {locale === "zh" ? "第四阶段" : "Phase 4"}</div>
            <div className="text-[9px] opacity-90">
              {uiString("phase_shipyard", locale)}
            </div>
          </div>
        </div>
        <div className="mt-2 text-emerald-700 dark:text-emerald-300">
          {locale === "zh" ? (
            <>
              💡 材料<strong>立即</strong>消耗。成品产出和工钱扣除在
              <strong>第三阶段</strong>结算。
            </>
          ) : (
            <>
              💡 Materials consumed <strong>now</strong>. Finished goods and
              wage deductions happen at <strong>Phase 3</strong>, not instantly.
            </>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-teal-500/15 bg-teal-500/[0.03] p-4 mb-4">
        <h3 className="text-center font-semibold mb-2">
          📦 {locale === "zh" ? "当前库存" : "Current Inventory"}
        </h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <strong className="text-xs text-teal-700 dark:text-teal-300">
              {uiString("raw_materials", locale)}
              {locale === "zh" ? "：" : ":"}
            </strong>
            {unlockedResources(game, game.currentRound).map((r) => (
              <div key={r} className="flex items-center text-[11px] py-0.5">
                <ItemIcon item={r} className="mr-1.5 h-3.5 w-3.5" />
                <span className="flex-1" style={{ color: resolveColor(r) }}>
                  <Term term={r}>{localeName(r, ITEM_NAMES_ZH, locale)}</Term>
                </span>
                <b style={{ color: resolveColor(r) }}>
                  {game.inventory[r] || 0}
                </b>
              </div>
            ))}
          </div>
          <div>
            <strong className="text-xs text-teal-700 dark:text-teal-300">
              {uiString("finished_goods", locale)}
              {locale === "zh" ? "：" : ":"}
            </strong>
            {openProducts.map((r) => (
              <div key={r} className="flex items-center text-[11px] py-0.5">
                <ItemIcon item={r} className="mr-1.5 h-3.5 w-3.5" />
                <span className="flex-1" style={{ color: resolveColor(r) }}>
                  <Term term={r}>{localeName(r, ITEM_NAMES_ZH, locale)}</Term>
                </span>
                <b style={{ color: resolveColor(r) }}>
                  {game.inventory[r] || 0}
                </b>
              </div>
            ))}
          </div>
        </div>
      </div>

      {nW > 0 && (
        <div className="rounded-xl bg-orange-500/[0.06] border border-orange-500/20 p-3.5 mb-4">
          <h3 className="text-center font-semibold mb-2 text-orange-700 dark:text-orange-300">
            💰{" "}
            {locale === "zh"
              ? "待付工钱：第三阶段扣除"
              : "Pending Payroll: Deducted at Phase 3"}
          </h3>
          <div className="text-xs space-y-0.5">
            {roster
              .filter((r) => r.due > 0)
              .map((r) => (
                <div
                  key={r.id}
                  className={cn(artisanTint(r.id), "flex justify-between")}
                >
                  <span>
                    {r.icon}{" "}
                    <span className="pm-artisan-ink font-medium">
                      {r.list.length}× {tn(r, "label", locale)}
                    </span>{" "}
                    @ {r.cost} {uiString("gold", locale)}
                  </span>
                  <b>
                    {r.due} {uiString("gold", locale)}
                  </b>
                </div>
              ))}
            <div className="flex justify-between border-t border-orange-500/20 pt-1 mt-1 font-bold">
              <span>💸 {locale === "zh" ? "工钱合计" : "Total Wages Due"}</span>
              <span className="text-rose-600 dark:text-rose-400">
                {totalWages} {uiString("gold", locale)}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl bg-amber-500/[0.05] border border-teal-500/15 p-4 mb-4">
        <h3 className="text-center font-semibold mb-2">
          🔨 {uiString("hire_artisan", locale)}
        </h3>
        <div className="text-xs space-y-1 mb-3">
          {roster.map((r) => (
            <div key={r.id} className={artisanTint(r.id)}>
              <strong className="pm-artisan-ink">
                {r.icon} <Term term={r.label}>{tn(r, "label", locale)}</Term>
              </strong>
              {locale === "zh" ? "：" : ": "}
              {r.tasks
                .map((t) => {
                  const mats = Object.entries(RECIPES[t]?.materials ?? {})
                    .map(
                      ([m, a]) =>
                        `${a} ${localeName(m, ITEM_NAMES_ZH, locale)}`,
                    )
                    .join("+");
                  const name = localeName(t, ITEM_NAMES_ZH, locale);
                  return locale === "zh"
                    ? `${name}（${mats}）`
                    : `${name}(${mats})`;
                })
                .join(locale === "zh" ? " 或 " : " or ")}
              {locale === "zh" ? "，" : ", "}
              <span className="text-orange-600 dark:text-orange-400">
                {r.cost} {locale === "zh" ? "金币/回合" : "Gold/round"}
              </span>
            </div>
          ))}
        </div>
        {/* Each hire button wears its own craft's hue. The old three color
            cycle put the same saturated green on the first, fourth and
            seventh artisan, so a row of seven read as one repeating stripe
            and the color told you nothing about which artisan you were
            about to hire. */}
        <div className="flex flex-wrap justify-center gap-2">
          {roster.map((r) => (
            <Button
              key={r.id}
              size="sm"
              variant="secondary"
              className={cn(
                artisanTint(r.id),
                "pm-artisan-chip rounded-lg border font-medium",
              )}
              onClick={() => act((g, l) => hireWorker(g, r.id, l))}
            >
              {r.icon} {uiString("hire", locale)}
              {locale === "zh" ? "" : " "}
              {tn(r, "label", locale)}
              {locale === "zh"
                ? `（${r.cost}💰/${uiString("round", locale)}）`
                : ` (${r.cost}💰/${uiString("round", locale)})`}
            </Button>
          ))}
        </div>
      </div>

      {nW > 0 ? (
        <div className="rounded-xl border border-teal-500/15 bg-teal-500/[0.03] p-4 mb-4">
          <h3 className="text-center font-semibold mb-2">
            👥 {locale === "zh" ? "匠人状态与任务" : "Artisan Status & Tasks"}
          </h3>
          {roster.map((r) => (
            <WorkerList
              key={r.id}
              type={r.id}
              icon={r.icon}
              list={r.list}
              name={tn(r, "label", locale)}
              tasks={r.tasks}
              act={act}
            />
          ))}
        </div>
      ) : null}

      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        idleLabel={
          locale === "zh"
            ? "✅ 管理完毕，起航"
            : "✅ Complete Management, Set Sail"
        }
        onConfirm={() => phaseSync.markReady((g, l) => startPhase2(g, ctx, l))}
      />
    </div>
  );
}
