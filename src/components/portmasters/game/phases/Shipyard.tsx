"use client";

import { useState } from "react";
import { Check, Lock, Plus, RefreshCw, Undo2 } from "lucide-react";
import type { Act } from "@/lib/useGameSession";
import { Button } from "@/components/ui/button";
import {
  activeChartTrait,
  calcIncomeTax,
  canPay,
  finalizeModuleSwap,
  handleModuleSelect,
  maxShipLevel,
  moduleDraftPool,
  moduleDraftSize,
  moduleSlots,
  moduleSwapFreshCount,
  shipUpgradePrice,
  skipUpgrade,
  startModuleDrafting,
  swapModuleChoices,
  upgradeShip,
} from "@/lib/game/engine";
import type { GameContext, GameState } from "@/lib/game/types";
import { useLocale, tn } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { joinPoolLines, modulePoolLines } from "@/lib/i18n/draftPoolText";
import type { PublicUser } from "@/lib/api";
import { Picto } from "../../Picto";
import { Term } from "../../Term";
import { TradeLineBadge } from "../TradeLineBadge";
import {
  ActionBar,
  DraftCard,
  DraftRow,
  ForwardButton,
  PhaseHeader,
  PhaseMoment,
  ReadyFooter,
  StageNote,
  type PhaseSync,
} from "./PhaseShared";

const LEVELS = [1, 2, 3];

export function Shipyard({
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
  const topLevel = maxShipLevel(game);
  const canUpgrade = game.shipLevel < topLevel;
  const upgCost = canUpgrade ? shipUpgradePrice(game) : 0;
  const affordable = canPay(game, upgCost);
  const slots = moduleSlots(game);
  const fitted = game.equippedModules;
  // The Fallen Prince keeps installed modules after giving up Luban's
  // Rule, even at level zero. Those fittings can still be replaced.
  const overCapacity = fitted.length > slots;
  const full = fitted.length >= slots;
  const exhausted = game._draftChoices?.length === 0;
  const lastRound = game.currentRound === game.maxRounds;
  const profit = game.roundRevenue - game.roundCosts;
  const tax = calcIncomeTax(game, profit);
  const loans = lastRound
    ? game.debts.reduce((sum, debt) => sum + debt.amount, 0)
    : 0;
  const portTrait = activeChartTrait(game) === "shipyard";
  const draft = () =>
    act((g) => {
      startModuleDrafting(g);
    });
  return (
    <div className="pm-phase">
      <PhaseHeader
        title={zh ? "船坞" : "The shipyard"}
        lead={
          portTrait
            ? zh
              ? "船坞港口：本回合升级费用减免25%，船只模块抽选最多有4个选项。"
              : "A shipyard port: upgrades cost 25% less this round, and the module draft offers up to four choices."
            : lastRound
              ? zh
                ? "这是最后一次整修，离开船坞后航程结束。"
                : "This is the last refit. Leaving the shipyard ends the voyage."
              : zh
                ? "升级船只、装备模块，然后继续航程。"
                : "Refit your ship, then sail on to the next round."
        }
      >
        {(profit > 0 || loans > 0) && (
          <StageNote>
            <p>
              {zh
                ? `离开船坞时扣除所得税 ${tax} 金币，税后剩余 ${game.money - tax} 金币。`
                : `Income tax on departure is ${tax} Gold. You’ll have ${game.money - tax} Gold after tax.`}
            </p>
            {loans > 0 && (
              <p>
                {zh
                  ? `最后还需偿还 ${loans} 金币借款。`
                  : `You then owe ${loans} Gold in loans.`}
                {game.money - tax < loans && (
                  <strong>
                    {zh
                      ? "余额不足，离开将导致违约。"
                      : " Leaving now will cause a default."}
                  </strong>
                )}
              </p>
            )}
          </StageNote>
        )}
      </PhaseHeader>
      <div className="pm-yard">
        <section className="pm-sheet pm-yard-card" data-sea-block="column">
          <h3 className="pm-serif">
            {canUpgrade
              ? zh
                ? "加高船身"
                : "Raise the hull"
              : zh
                ? "船身已升至最高"
                : "The hull stands at its height"}
          </h3>
          <div className="pm-levels">
            <div aria-hidden>
              {LEVELS.map((level) => (
                <span
                  key={level}
                  data-level={
                    level <= game.shipLevel
                      ? "built"
                      : level === game.shipLevel + 1 && canUpgrade
                        ? "next"
                        : level > topLevel
                          ? "never"
                          : undefined
                  }
                />
              ))}
            </div>
            <p>
              <span>
                {zh
                  ? `当前 ${game.shipLevel} 级`
                  : `Level ${game.shipLevel} now`}
              </span>
              {canUpgrade && (
                <span>
                  {zh
                    ? `下一级 ${game.shipLevel + 1}`
                    : `Level ${game.shipLevel + 1} next`}
                </span>
              )}
            </p>
          </div>
          {canUpgrade ? (
            <>
              <ul className="pm-ticks">
                <li>
                  <Check aria-hidden />
                  <span>
                    {zh ? (
                      <>
                        每笔订单<strong>运费再减至多 5 金币</strong>
                        ，最低运费仍适用
                      </>
                    ) : (
                      <>
                        <strong>Up to 5 Gold off freight</strong> per order,
                        subject to the minimum
                      </>
                    )}
                  </span>
                </li>
                <li>
                  <Check aria-hidden />
                  <strong>
                    {overCapacity
                      ? zh
                        ? "为保留的模块补回一个槽位"
                        : "Restore the slot for your retained module"
                      : zh
                        ? "多一个模块槽位"
                        : "One more module slot"}
                  </strong>
                </li>
              </ul>
              <Button
                size="card"
                disabled={!affordable || phaseSync.waiting}
                onClick={() => act((g, l) => upgradeShip(g, l))}
              >
                {affordable
                  ? zh
                    ? `升级，${upgCost} 金币`
                    : `Upgrade for ${upgCost} Gold`
                  : zh
                    ? `升级需 ${upgCost} 金币`
                    : `Upgrading takes ${upgCost} Gold`}
              </Button>
            </>
          ) : (
            <p className="text-muted-foreground">
              {topLevel < 3
                ? zh
                  ? `守风人的船最高只能升至 ${topLevel} 级。`
                  : `The Wind Keeper's ship can never pass level ${topLevel}.`
                : zh
                  ? `每笔订单的运费最多减 ${game.shipLevel * 5} 金币，最低运费仍适用。`
                  : `The hull saves up to ${game.shipLevel * 5} Gold per order, subject to the freight minimum.`}
            </p>
          )}
        </section>

        <section className="pm-ink pm-yard-card" data-sea-block="column">
          <h3 className="pm-serif">
            {uiString("equipped_modules", locale)}
            <small className="pm-num">
              {overCapacity
                ? zh
                  ? `已装 ${fitted.length} 件`
                  : `${fitted.length} fitted`
                : zh
                  ? `已装 ${fitted.length} / ${slots}`
                  : `${fitted.length} of ${slots} fitted`}
            </small>
          </h3>
          <ul className="pm-slots">
            {Array.from(
              { length: Math.max(topLevel, slots, fitted.length) },
              (_, i) => {
                const n = i + 1;
                const m = fitted[n - 1];
                return (
                  <li key={n}>
                    {m ? (
                      <span className="pm-slot" title={tn(m, "name", locale)}>
                        <Picto glyph={m.icon} />
                      </span>
                    ) : n <= slots ? (
                      <button
                        type="button"
                        className="pm-slot"
                        data-open
                        disabled={phaseSync.waiting || exhausted}
                        aria-label={
                          zh ? "为空槽位抽取模块" : "Fill the open slot"
                        }
                        onClick={draft}
                      >
                        <Plus aria-hidden />
                      </button>
                    ) : (
                      <span className="pm-slot" data-locked>
                        <Lock aria-hidden />
                      </span>
                    )}
                  </li>
                );
              },
            )}
          </ul>
          {fitted.length > 0 && (
            <ul className="pm-fitted">
              {fitted.map((m) => (
                <li key={m.id}>
                  <strong>
                    <Term term={m.name}>{tn(m, "name", locale)}</Term>
                    {zh ? "。" : "."}
                  </strong>{" "}
                  {tn(m, "desc", locale)}{" "}
                  <TradeLineBadge game={game} line={m.line} />
                </li>
              ))}
            </ul>
          )}
          {overCapacity && (
            <p>
              {zh
                ? "交出鲁班尺后，已装备的模块仍可使用或替换。"
                : "You gave up Luban's Rule. Your fitted modules still work and can be replaced."}
            </p>
          )}
          {exhausted ? (
            <p>
              {zh
                ? "本回合的模块选项已用完。"
                : "No module choices remain this round."}
            </p>
          ) : slots > 0 || fitted.length > 0 ? (
            <Button size="card" disabled={phaseSync.waiting} onClick={draft}>
              {uiString("draft_module", locale)}
              {full && (zh ? "并替换" : " and swap")}
            </Button>
          ) : (
            <p>
              {zh
                ? "船身每升一级，便多开一个槽位。"
                : "Each level of the hull opens one more slot."}
            </p>
          )}
        </section>
      </div>

      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        idleLabel={
          lastRound
            ? zh
              ? "结束航程"
              : "Finish the voyage"
            : zh
              ? "继续航程"
              : "Continue the voyage"
        }
        onConfirm={() => phaseSync.markReady((g, l) => skipUpgrade(g, l, ctx))}
      />
    </div>
  );
}

export function ModuleDraft({ game, act }: { game: GameState; act: Act }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const picks = game._draftChoices ?? [];
  const [picked, setPicked] = useState<string | null>(null);
  const at = picks.findIndex((m) => m.id === picked);
  const chosen = picks[at];
  const fresh = moduleSwapFreshCount(game);
  const canSwap = !game.moduleSwapUsed && picks.length > 0 && fresh > 0;
  const room = game.equippedModules.length < moduleSlots(game);
  const back = () =>
    act((g) => {
      g.phase = 4;
    });
  if (picks.length === 0)
    return (
      <PhaseMoment
        icon="🔧"
        title={
          zh
            ? "你已抽取过本回合的船只模块选项"
            : "You have already drafted your module choices for this round"
        }
        lead={
          game.currentRound === game.maxRounds
            ? zh
              ? "这是本次航程的最后一回合。"
              : "This is the last round of the voyage."
            : zh
              ? "新的选项将在下一回合到来。"
              : "New options arrive next round."
        }
      >
        <ForwardButton next={null} onClick={back}>
          {zh ? "返回船坞" : "Back to Shipyard"}
        </ForwardButton>
      </PhaseMoment>
    );
  return (
    <div className="pm-phase">
      <PhaseHeader
        title={uiString("draft_module", locale)}
        lead={
          room
            ? zh
              ? "选择一个船只模块，装入空槽位。"
              : "Choose a module for the open slot."
            : zh
              ? "槽位已满，新模块会替换一个旧模块。"
              : "Your slots are full, so a new module replaces an old one."
        }
      >
        <Button size="tool" variant="ink" onClick={back}>
          <Undo2 aria-hidden />
          {zh ? "返回船坞" : "Back to Shipyard"}
        </Button>
        <Button
          size="tool"
          variant="ink"
          disabled={!canSwap}
          onClick={() => act((g, l) => swapModuleChoices(g, l))}
        >
          <RefreshCw aria-hidden />
          {game.moduleSwapUsed
            ? zh
              ? "本回合已换过一批"
              : "Choices swapped this round"
            : fresh === 0
              ? zh
                ? "暂无新船只模块可换"
                : "No new modules to swap in"
              : zh
                ? "换一批（每回合一次）"
                : "Swap choices, once a round"}
        </Button>
      </PhaseHeader>
      <DraftRow>
        {picks.map((m) => (
          <DraftCard
            key={m.id}
            icon={m.icon}
            title={<Term term={m.name}>{tn(m, "name", locale)}</Term>}
            badge={<TradeLineBadge game={game} line={m.line} />}
            selected={m.id === chosen?.id}
            onSelect={() => setPicked(m.id)}
          >
            {tn(m, "desc", locale)}
          </DraftCard>
        ))}
      </DraftRow>
      <StageNote>
        <p>
          {joinPoolLines(
            modulePoolLines(moduleDraftPool(game), locale),
            locale,
          )}
        </p>
        {!game.moduleSwapUsed && fresh < moduleDraftSize(game) && (
          <p>
            {fresh === 0
              ? zh
                ? "本回合可抽取的模块都已经出现过了。"
                : "You’ve seen every module available to draft this round."
              : zh
                ? `目前还有 ${fresh} 个新船只模块可抽。换一批时会优先抽出全部新模块，再用本批中仍可抽取的模块补足。`
                : `A swap deals ${fresh} unseen ${fresh === 1 ? "module" : "modules"} first, then fills any gaps with eligible repeats.`}
          </p>
        )}
      </StageNote>
      <ActionBar
        note={chosen ? undefined : zh ? "请先选择一个" : "Choose one module"}
      >
        <ForwardButton
          disabled={!chosen}
          next={
            room
              ? zh
                ? "装好后返回船坞"
                : "Then back to the Shipyard"
              : zh
                ? "接着选择替换哪一个"
                : "Then choose which one it replaces"
          }
          onClick={() =>
            act((g, l) => {
              if (g._draftChoices?.[at]?.id === picked)
                handleModuleSelect(g, at, l);
            })
          }
        >
          {chosen
            ? zh
              ? `装备${tn(chosen, "name", locale)}`
              : `Fit ${chosen.name}`
            : zh
              ? "装备模块"
              : "Fit a module"}
        </ForwardButton>
      </ActionBar>
    </div>
  );
}

export function ModuleSwap({ game, act }: { game: GameState; act: Act }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const newMod = game._newModule;
  const [picked, setPicked] = useState<string | null>(null);
  const at = game.equippedModules.findIndex((m) => m.id === picked);
  const leaving = game.equippedModules[at];
  return (
    <div className="pm-phase">
      <PhaseHeader
        title={zh ? "选择要替换的船只模块" : "Select Module to Replace"}
        lead={
          newMod && (
            <>
              {zh ? "新模块" : "The new one,"}{" "}
              <strong>
                <Term term={newMod.name}>{tn(newMod, "name", locale)}</Term>
              </strong>
              {zh ? "：" : ": "}
              {tn(newMod, "desc", locale)}
            </>
          )
        }
      >
        <Button
          size="tool"
          variant="ink"
          onClick={() =>
            act((g) => {
              if (g.phase !== "module_swap") return;
              g._newModule = undefined;
              g.phase = "module_draft";
            })
          }
        >
          <Undo2 aria-hidden />
          {zh ? "返回抽选" : "Back to Draft"}
        </Button>
      </PhaseHeader>
      <DraftRow>
        {game.equippedModules.map((m) => (
          <DraftCard
            key={m.id}
            icon={m.icon}
            title={<Term term={m.name}>{tn(m, "name", locale)}</Term>}
            badge={<TradeLineBadge game={game} line={m.line} />}
            selected={m.id === leaving?.id}
            onSelect={() => setPicked(m.id)}
          >
            {tn(m, "desc", locale)}
          </DraftCard>
        ))}
      </DraftRow>
      <ActionBar
        note={
          leaving ? undefined : zh ? "请先选择一个" : "Choose the one to leave"
        }
      >
        <ForwardButton
          disabled={!leaving}
          next={zh ? "装好后返回船坞" : "Then back to the Shipyard"}
          onClick={() =>
            act((g, l) => {
              if (
                g._newModule?.id === newMod?.id &&
                g.equippedModules[at]?.id === picked
              )
                finalizeModuleSwap(g, at, l);
            })
          }
        >
          {leaving
            ? zh
              ? `替换${tn(leaving, "name", locale)}`
              : `Replace ${leaving.name}`
            : zh
              ? "替换"
              : "Replace"}
        </ForwardButton>
      </ActionBar>
    </div>
  );
}
