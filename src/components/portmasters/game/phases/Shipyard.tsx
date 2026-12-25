"use client";

import { useState } from "react";
import { Check, Lock, Plus, RefreshCw, Undo2 } from "lucide-react";
import type { Act } from "@/lib/useGameSession";
import { Button } from "@/components/ui/button";
import {
  activeChartTrait,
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

// The levels a hull can be raised to. Some captains stop short of the last.
const LEVELS = [1, 2, 3];

/**
 * The shipyard: the junk herself, by night, and the two things that can be
 * done for her. The harbor painting behind points out what she carries
 * (shipNotes.ts), so the cards only say what comes next.
 */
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
  // The same helper upgradeShip charges through, so the
  // Shipyard trait's discount shows on the button and in the charge alike.
  const upgCost = canUpgrade ? shipUpgradePrice(game) : 0;
  const affordable = canPay(game, upgCost);
  const slots = moduleSlots(game);
  const fitted = game.equippedModules;
  const full = slots > 0 && fitted.length >= slots;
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
              ? "船坞港口：本回合升级费用减免25%，船只模块抽选给4个选项。"
              : "A shipyard port: upgrades cost 25% less this round, and the module draft offers four choices."
            : zh
              ? "升级船只、装备模块，然后继续航程。"
              : "Refit your ship, then sail on to the next round."
        }
      />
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
                        每笔订单<strong>运费再减 5 金币</strong>
                      </>
                    ) : (
                      <>
                        <strong>5 Gold off freight</strong> on every order from
                        now on
                      </>
                    )}
                  </span>
                </li>
                <li>
                  <Check aria-hidden />
                  <span>
                    {zh ? (
                      <>
                        <strong>多一个模块槽位</strong>，可抽取模块装入
                      </>
                    ) : (
                      <>
                        <strong>One module slot</strong>, and a draft to fill it
                      </>
                    )}
                  </span>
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
                  ? `每笔订单的运费已减 ${game.shipLevel * 5} 金币。`
                  : `Every order's freight is ${game.shipLevel * 5} Gold lighter.`}
            </p>
          )}
        </section>

        <section className="pm-ink pm-yard-card" data-sea-block="column">
          <h3 className="pm-serif">
            {uiString("equipped_modules", locale)}
            <small className="pm-num">
              {zh
                ? `已装 ${fitted.length} / ${slots}`
                : `${fitted.length} of ${slots} fitted`}
            </small>
          </h3>
          <ul className="pm-slots">
            {LEVELS.filter((n) => n <= Math.max(topLevel, slots)).map((n) => {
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
                      disabled={phaseSync.waiting}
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
            })}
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
          {slots > 0 ? (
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
        idleLabel={zh ? "继续航程" : "Continue the voyage"}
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
  // Modules a swap could deal that are not already on the table. With none,
  // the engine refuses the swap, so the button says so instead of offering it.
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
          zh ? "新的选项将在下一回合到来。" : "New options arrive next round."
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
      {/* What this draft can deal and why the rest is missing, so a
          short pool reads as the rule it is rather than a broken swap. */}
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
                ? "其余船只模块都已装备或尚未解锁，暂时没有新的选项可以换入。"
                : "Every other module is installed or still locked, so there is nothing new to swap in yet."
              : zh
                ? `目前只有 ${fresh} 个新船只模块可抽，换一批时会保留本批的其余选项。`
                : `Only ${fresh} new ${fresh === 1 ? "module is" : "modules are"} left to draft, so a swap keeps the rest of this batch.`}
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
          onClick={() => act((g, l) => handleModuleSelect(g, at, l))}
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
          onClick={() => act((g, l) => finalizeModuleSwap(g, at, l))}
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
