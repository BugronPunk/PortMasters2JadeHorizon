"use client";

import type { LogLine } from "@/lib/game/logEntry";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import {
  activeChartTrait,
  canPay,
  finalizeModuleSwap,
  handleModuleSelect,
  moduleDraftPool,
  moduleDraftSize,
  moduleSwapFreshCount,
  shipUpgradePrice,
  skipUpgrade,
  startModuleDrafting,
  swapModuleChoices,
  upgradeShip,
} from "@/lib/game/engine";
import type { GameContext, GameState } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { useLocale, tn } from "@/lib/i18n";
import { bracketed, colon, uiString } from "@/lib/i18n/strings";
import { joinPoolLines, modulePoolLines } from "@/lib/i18n/draftPoolText";
import type { PublicUser } from "@/lib/api";
import { Term } from "../../Term";
import { ReadyBar } from "../ReadyBar";
import { TradeLineBadge } from "../TradeLineBadge";
import type { PhaseSync } from "./PhaseShared";

export function Shipyard({
  game,
  ctx,
  act,
  phaseSync,
  members,
}: {
  game: GameState;
  ctx: GameContext;
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
  phaseSync: PhaseSync;
  members: PublicUser[];
}) {
  const { locale } = useLocale();
  const canUpgrade = game.shipLevel < 3;
  // [HORIZON 02] The same helper upgradeShip charges through, so the
  // Shipyard trait's discount shows on the button and in the charge alike.
  const upgCost = canUpgrade ? shipUpgradePrice(game) : 0;
  const affordable = canPay(game, upgCost);
  const canDraft = game.shipLevel > 0;
  const slotsFull =
    game.equippedModules.length >= game.shipLevel && game.shipLevel > 0;
  return (
    <div className="max-w-2xl mx-auto">
      <div className="text-2xl font-bold text-center mb-4">
        🚢 {uiString("phase_shipyard", locale)}
      </div>
      <div className="rounded-xl border-2 border-teal-500/20 bg-teal-500/[0.04] p-5 my-4">
        <div className="text-base font-bold text-teal-700 dark:text-teal-300">
          🚢 {uiString("ship_level", locale)}
          {colon(locale)}
          {game.shipLevel} | ⚓ {locale === "zh" ? "运费减免" : "Discount"}
          {colon(locale)}
          {game.shipLevel * 5} {uiString("gold", locale)}
        </div>
        <div className="text-sm text-teal-600 dark:text-teal-400 mt-1.5">
          🔌 {uiString("module_slots", locale)}
          {colon(locale)}
          {game.equippedModules.length} / {game.shipLevel}
        </div>
        {activeChartTrait(game) === "shipyard" && (
          <div className="text-sm text-teal-600 dark:text-teal-400 mt-1.5">
            🛠️{" "}
            {locale === "zh"
              ? "船坞港口：本回合升级费用减免25%，船只模块抽选给4个选项。"
              : "Shipyard: upgrades cost 25% less this round, and the module draft offers four choices."}
          </div>
        )}
        {game.equippedModules.length ? (
          <div className="mt-3 space-y-1">
            {game.equippedModules.map((m) => (
              <div key={m.id} className="text-xs">
                {m.icon}{" "}
                <strong>
                  <Term term={m.name}>{tn(m, "name", locale)}</Term>
                </strong>
                : {tn(m, "desc", locale)}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-xs text-muted-foreground mt-2">
            {uiString("no_modules", locale)}
            {locale === "zh"
              ? "。升级船只以解锁槽位！"
              : ". Upgrade ship to unlock slots!"}
          </div>
        )}
      </div>
      {phaseSync.waiting ? (
        <div className="text-center space-y-3">
          <div className="text-sm font-medium text-amber-700 dark:text-amber-300">
            ⏳{" "}
            {locale === "zh"
              ? "等待其他船长..."
              : "Waiting for the rest of the crew…"}
          </div>
          <ReadyBar
            ready={phaseSync.ready}
            members={members}
            className="justify-center"
          />
          <Button
            variant="secondary"
            className="rounded-xl"
            onClick={phaseSync.cancelReady}
          >
            ↩️ {locale === "zh" ? "还没准备好" : "Not ready yet"}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {canUpgrade && (
            <Button
              size="lg"
              variant={affordable ? "default" : "secondary"}
              className={cn(
                "rounded-xl h-auto min-h-11 py-2 whitespace-normal",
                affordable && "pm-grad-primary text-white",
              )}
              disabled={!affordable}
              onClick={() => act((g, l) => upgradeShip(g, l))}
            >
              ⚓ {uiString("upgrade_ship", locale)}
              {bracketed(
                `${locale === "zh" ? "等级" : "Lvl"} ${game.shipLevel + 1}`,
                locale,
              )}
              {locale === "zh" ? "，" : ", "}
              {uiString("upgrade_cost", locale)} {upgCost}{" "}
              {uiString("gold", locale)} | +1{" "}
              {locale === "zh" ? "槽位" : "Slot"}
              {locale === "zh" ? "，" : ", "}+5{" "}
              {locale === "zh" ? "减免" : "Discount"}
            </Button>
          )}
          <Button
            size="lg"
            variant={canDraft ? "default" : "secondary"}
            className={cn(
              "rounded-xl",
              canDraft && "pm-grad-gold text-amber-950",
            )}
            disabled={!canDraft}
            onClick={() =>
              act((g) => {
                startModuleDrafting(g);
              })
            }
          >
            {slotsFull
              ? locale === "zh"
                ? "🔄 抽取并替换船只模块（槽位已满）"
                : "🔄 Draft & Swap Module (Slots Full)"
              : locale === "zh"
                ? "🔧 抽取并装备船只模块"
                : "🔧 Draft & Install Module"}
          </Button>
          <Button
            size="lg"
            className="pm-grad-emerald text-white rounded-xl"
            onClick={() =>
              phaseSync.markReady((g, l) => skipUpgrade(g, l, ctx))
            }
          >
            ⏭️ {locale === "zh" ? "继续航程" : "Continue Voyage"}
          </Button>
        </div>
      )}
    </div>
  );
}

export function ModuleDraft({
  game,
  act,
}: {
  game: GameState;
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
}) {
  const { locale } = useLocale();
  const picks = game._draftChoices ?? [];
  // Modules a swap could deal that are not already on the table. With none,
  // the engine refuses the swap, so the button says so instead of offering it.
  const fresh = moduleSwapFreshCount(game);
  const canSwap = !game.moduleSwapUsed && picks.length > 0 && fresh > 0;
  return (
    <div className="max-w-4xl mx-auto text-center">
      <div className="text-2xl font-bold mb-1">
        🔧 {uiString("draft_module", locale)}
      </div>
      <p className="text-sm text-muted-foreground mb-4">
        {locale === "zh"
          ? "选择一个船只模块进行装备或替换。"
          : "Choose a module to install or swap."}
      </p>
      {picks.length === 0 ? (
        <div className="text-center text-muted-foreground text-sm py-8">
          {locale === "zh"
            ? "你已抽取过本回合的船只模块选项，新的选项将在下一回合到来。"
            : "You have already drafted your module choices for this round. New options arrive next round."}
        </div>
      ) : (
        <>
          <div className="flex justify-center mb-4">
            <Button
              size="sm"
              variant="secondary"
              className="rounded-lg"
              disabled={!canSwap}
              onClick={() => act((g, l) => swapModuleChoices(g, l))}
            >
              {game.moduleSwapUsed
                ? locale === "zh"
                  ? "✅ 本回合选项已重抽"
                  : "✅ Choices Swapped This Round"
                : fresh === 0
                  ? locale === "zh"
                    ? "🎲 暂无新船只模块可换"
                    : "🎲 No New Modules to Swap In"
                  : locale === "zh"
                    ? "🎲 重抽选项（每回合一次）"
                    : "🎲 Swap Choices (1 use/round)"}
            </Button>
          </div>
          {/* What this draft can deal and why the rest is missing, so a
              short pool reads as the rule it is rather than a broken swap. */}
          <div className="-mt-2 mb-4 space-y-1 text-xs text-muted-foreground">
            <p className="mx-auto max-w-2xl pm-wrap">
              {joinPoolLines(
                modulePoolLines(moduleDraftPool(game), locale),
                locale,
              )}
            </p>
            {!game.moduleSwapUsed && fresh < moduleDraftSize(game) && (
              <p>
                {fresh === 0
                  ? locale === "zh"
                    ? "其余船只模块都已装备或尚未解锁，暂时没有新的选项可以换入。"
                    : "Every other module is installed or still locked, so there is nothing new to swap in yet."
                  : locale === "zh"
                    ? `目前只有 ${fresh} 个新船只模块可抽，重抽时会保留本批的其余选项。`
                    : `Only ${fresh} new ${fresh === 1 ? "module is" : "modules are"} left to draft, so a swap keeps the rest of this batch.`}
              </p>
            )}
          </div>
          {/* A batch can deal four cards, and a thinning pool can deal
              fewer than three. The row centers every batch instead of
              leaving the last row lopsided. */}
          <motion.div
            className="flex flex-wrap justify-center gap-4"
            initial="hidden"
            animate="visible"
            variants={{
              hidden: {},
              visible: { transition: { staggerChildren: 0.06 } },
            }}
          >
            {picks.map((m, i) => (
              <motion.div
                key={m.id}
                variants={{
                  hidden: { opacity: 0, y: 16 },
                  visible: {
                    opacity: 1,
                    y: 0,
                    transition: { duration: 0.22, ease: "easeOut" },
                  },
                }}
                whileHover={{ y: -6 }}
                className="pm-glass rounded-2xl p-5 flex flex-col items-center text-center border border-teal-500/20 w-full sm:w-[calc((100%_-_2rem)/3)]"
              >
                <div className="text-5xl mb-2">{m.icon}</div>
                <div className="font-semibold mb-2">
                  <Term term={m.name}>{tn(m, "name", locale)}</Term>
                </div>
                <TradeLineBadge game={game} line={m.line} className="mb-2" />
                <div className="text-xs text-muted-foreground leading-relaxed flex-1 mb-4">
                  {tn(m, "desc", locale)}
                </div>
                <Button
                  className="pm-grad-gold text-amber-950 font-semibold rounded-xl w-full"
                  onClick={() => act((g, l) => handleModuleSelect(g, i, l))}
                >
                  {game.equippedModules.length < game.shipLevel
                    ? `✅ ${uiString("equip", locale)}`
                    : `🔄 ${uiString("swap", locale)}`}
                </Button>
              </motion.div>
            ))}
          </motion.div>
        </>
      )}
      <div className="mt-5">
        <Button
          variant="secondary"
          className="rounded-xl"
          onClick={() =>
            act((g, _l) => {
              g.phase = 4;
            })
          }
        >
          {locale === "zh" ? "⬅️ 返回船坞" : "⬅️ Back to Shipyard"}
        </Button>
      </div>
    </div>
  );
}

export function ModuleSwap({
  game,
  act,
}: {
  game: GameState;
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
}) {
  const { locale } = useLocale();
  const newMod = game._newModule;
  return (
    <div className="max-w-2xl mx-auto text-center">
      <div className="text-2xl font-bold mb-1 text-rose-600 dark:text-rose-400">
        🔄{" "}
        {locale === "zh" ? "选择要替换的船只模块" : "Select Module to Replace"}
      </div>
      {newMod && (
        <p className="text-sm text-muted-foreground mb-4">
          {locale === "zh" ? "新" : "New"}: {newMod.icon}{" "}
          <Term term={newMod.name}>{tn(newMod, "name", locale)}</Term>:{" "}
          {tn(newMod, "desc", locale)}
        </p>
      )}
      <div className="rounded-xl border border-teal-500/15 bg-teal-500/[0.03] p-4 my-4 space-y-2 text-left">
        {game.equippedModules.map((m, i) => (
          <div
            key={m.id}
            className="flex justify-between items-center bg-background/60 rounded-md p-2.5 border border-black/5 dark:border-white/10"
          >
            <div>
              <strong>
                {m.icon} <Term term={m.name}>{tn(m, "name", locale)}</Term>
              </strong>
              <TradeLineBadge game={game} line={m.line} className="my-1" />
              <div className="text-[11px] text-muted-foreground">
                {tn(m, "desc", locale)}
              </div>
            </div>
            <Button
              size="sm"
              variant="destructive"
              className="rounded-lg"
              onClick={() => act((g, l) => finalizeModuleSwap(g, i, l))}
            >
              🗑️ {locale === "zh" ? "替换" : "Replace"}
            </Button>
          </div>
        ))}
      </div>
      <Button
        variant="secondary"
        className="rounded-xl"
        onClick={() =>
          act((g, _l) => {
            g.phase = "module_draft";
          })
        }
      >
        {locale === "zh" ? "⬅️ 返回抽选" : "⬅️ Back to Draft"}
      </Button>
    </div>
  );
}
