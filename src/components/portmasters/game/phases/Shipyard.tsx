"use client";

import type { Act } from "@/lib/useGameSession";
import { Wrench } from "lucide-react";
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
import { Term } from "../../Term";
import { EmptyState, Grid, Notice, SectionLabel, StatTile } from "../../shared";
import { TradeLineBadge } from "../TradeLineBadge";
import {
  ActionBar,
  ChoiceCard,
  ChoiceRow,
  PhaseHeader,
  ReadyFooter,
  type PhaseSync,
} from "./PhaseShared";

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
  // [HORIZON 02] The same helper upgradeShip charges through, so the
  // Shipyard trait's discount shows on the button and in the charge alike.
  const upgCost = canUpgrade ? shipUpgradePrice(game) : 0;
  const affordable = canPay(game, upgCost);
  const slots = moduleSlots(game);
  const canDraft = slots > 0;
  const slotsFull = canDraft && game.equippedModules.length >= slots;
  const gold = uiString("gold", locale);
  return (
    <div className="pm-phase">
      <PhaseHeader
        icon="🚢"
        title={uiString("phase_shipyard", locale)}
        hint={
          zh
            ? "升级船只、装备模块，然后继续航程。"
            : "Refit your ship, then sail on to the next round."
        }
      />

      <Grid min="8.5rem" className="gap-2" data-flow>
        <StatTile
          tone="jade"
          icon="🚢"
          label={uiString("ship_level", locale)}
          value={game.shipLevel}
        />
        <StatTile
          tone="teal"
          icon="⚓"
          label={zh ? "运费减免" : "Freight discount"}
          value={`${game.shipLevel * 5} ${gold}`}
        />
        <StatTile
          tone="gold"
          icon="🔌"
          label={uiString("module_slots", locale)}
          value={`${game.equippedModules.length} / ${slots}`}
        />
      </Grid>

      {activeChartTrait(game) === "shipyard" && (
        <Notice tone="teal" icon="🛠️">
          {zh
            ? "船坞港口：本回合升级费用减免25%，船只模块抽选给4个选项。"
            : "Shipyard: upgrades cost 25% less this round, and the module draft offers four choices."}
        </Notice>
      )}

      {!canUpgrade && topLevel < 3 && (
        <Notice tone="teal" icon="🎐">
          {zh
            ? `守风人的船最高只能升至 ${topLevel} 级。`
            : `The Wind Keeper's ship can never pass level ${topLevel}.`}
        </Notice>
      )}

      <Grid min="17rem">
        {canUpgrade && (
          <section className="pm-card" data-tone="jade">
            <h3 className="text-base font-bold">
              ⚓{" "}
              {zh
                ? `${game.shipLevel} 级 → ${game.shipLevel + 1} 级`
                : `Level ${game.shipLevel} → ${game.shipLevel + 1}`}
            </h3>
            <p className="pm-wrap flex-1 text-sm text-muted-foreground">
              {zh
                ? "多一个模块槽位，运费再减 5 金币。"
                : "One more module slot, and 5 Gold more off freight."}
            </p>
            <Button
              className="w-full"
              variant={affordable ? "default" : "secondary"}
              disabled={!affordable || phaseSync.waiting}
              onClick={() => act((g, l) => upgradeShip(g, l))}
            >
              {uiString("upgrade_ship", locale)}
              {zh ? `，${upgCost} ${gold}` : `, ${upgCost} ${gold}`}
            </Button>
          </section>
        )}
        <section className="pm-card" data-tone={canDraft ? "gold" : undefined}>
          <h3 className="text-base font-bold">
            {slotsFull
              ? zh
                ? "🔄 抽取并替换船只模块"
                : "🔄 Draft & Swap Module"
              : zh
                ? "🔧 抽取并装备船只模块"
                : "🔧 Draft & Install Module"}
          </h3>
          <p className="pm-wrap flex-1 text-sm text-muted-foreground">
            {!canDraft
              ? zh
                ? "先升级船只，解锁第一个模块槽位。"
                : "Upgrade the ship first to open a module slot."
              : slotsFull
                ? zh
                  ? "槽位已满，新模块会替换一个旧模块。"
                  : "Your slots are full, so a new module replaces an old one."
                : zh
                  ? "从几个模块中选择一个，装入空槽位。"
                  : "Pick one of several modules for an open slot."}
          </p>
          <Button
            className="w-full"
            variant={canDraft ? "gold" : "secondary"}
            disabled={!canDraft || phaseSync.waiting}
            onClick={() =>
              act((g) => {
                startModuleDrafting(g);
              })
            }
          >
            {uiString("draft_module", locale)}
          </Button>
        </section>
      </Grid>

      <section className="grid gap-1.5">
        <SectionLabel trailing={`${game.equippedModules.length}/${slots}`}>
          {uiString("equipped_modules", locale)}
        </SectionLabel>
        {game.equippedModules.length ? (
          <Grid min="15rem" className="gap-2">
            {game.equippedModules.map((m) => (
              <ModuleRow key={m.id} game={game} module={m} />
            ))}
          </Grid>
        ) : (
          <p className="text-sm text-muted-foreground">
            {uiString("no_modules", locale)}
          </p>
        )}
      </section>

      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        idleLabel={zh ? "继续航程" : "Continue Voyage"}
        onConfirm={() => phaseSync.markReady((g, l) => skipUpgrade(g, l, ctx))}
      />
    </div>
  );
}

// One fitted module: what it is, which Trade Line it counts toward and what
// it does. The swap screen adds a button beside it.
function ModuleRow({
  game,
  module: m,
  children,
}: {
  game: GameState;
  module: GameState["equippedModules"][number];
  children?: React.ReactNode;
}) {
  const { locale } = useLocale();
  return (
    <div className="pm-row content-start">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="pm-icon" aria-hidden>
          {m.icon}
        </span>
        <strong className="pm-wrap min-w-0 flex-1 text-sm leading-tight">
          <Term term={m.name}>{tn(m, "name", locale)}</Term>
        </strong>
      </div>
      {children}
      <p className="pm-wrap basis-full text-xs leading-relaxed text-muted-foreground">
        <TradeLineBadge
          game={game}
          line={m.line}
          className="mr-1.5 align-middle"
        />
        {tn(m, "desc", locale)}
      </p>
    </div>
  );
}

export function ModuleDraft({ game, act }: { game: GameState; act: Act }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const picks = game._draftChoices ?? [];
  // Modules a swap could deal that are not already on the table. With none,
  // the engine refuses the swap, so the button says so instead of offering it.
  const fresh = moduleSwapFreshCount(game);
  const canSwap = !game.moduleSwapUsed && picks.length > 0 && fresh > 0;
  return (
    <div className="pm-phase">
      <PhaseHeader
        icon="🔧"
        tone="gold"
        title={uiString("draft_module", locale)}
        hint={
          zh
            ? "选择一个船只模块进行装备或替换。"
            : "Choose a module to install or swap."
        }
      >
        {picks.length > 0 && (
          <Button
            size="sm"
            variant="secondary"
            disabled={!canSwap}
            onClick={() => act((g, l) => swapModuleChoices(g, l))}
          >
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
        )}
      </PhaseHeader>
      {picks.length === 0 ? (
        <EmptyState
          icon={Wrench}
          className="flex-1"
          title={
            zh
              ? "你已抽取过本回合的船只模块选项"
              : "You have already drafted your module choices for this round"
          }
          hint={
            zh ? "新的选项将在下一回合到来。" : "New options arrive next round."
          }
        />
      ) : (
        <>
          {/* A batch can deal four cards, and a thinning pool can deal fewer
              than three. The row centers every batch instead of leaving the
              last row lopsided. */}
          <ChoiceRow>
            {picks.map((m, i) => (
              <ChoiceCard
                key={m.id}
                icon={m.icon}
                tone="teal"
                title={<Term term={m.name}>{tn(m, "name", locale)}</Term>}
                badge={<TradeLineBadge game={game} line={m.line} />}
                action={
                  <Button
                    variant="gold"
                    className="w-full"
                    onClick={() => act((g, l) => handleModuleSelect(g, i, l))}
                  >
                    {game.equippedModules.length < moduleSlots(game)
                      ? uiString("equip", locale)
                      : uiString("swap", locale)}
                  </Button>
                }
              >
                <p>{tn(m, "desc", locale)}</p>
              </ChoiceCard>
            ))}
          </ChoiceRow>
          {/* What this draft can deal and why the rest is missing, so a
              short pool reads as the rule it is rather than a broken swap. */}
          <div className="pm-wrap space-y-1 text-xs text-muted-foreground">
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
          </div>
        </>
      )}
      <ActionBar>
        <Button
          variant="secondary"
          className="mr-auto"
          onClick={() =>
            act((g) => {
              g.phase = 4;
            })
          }
        >
          {zh ? "返回船坞" : "Back to Shipyard"}
        </Button>
      </ActionBar>
    </div>
  );
}

export function ModuleSwap({ game, act }: { game: GameState; act: Act }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const newMod = game._newModule;
  return (
    <div className="pm-phase">
      <PhaseHeader
        icon="🔄"
        tone="amber"
        title={zh ? "选择要替换的船只模块" : "Select Module to Replace"}
        hint={
          newMod && (
            <>
              {zh ? "新" : "New"}: {newMod.icon}{" "}
              <strong className="text-foreground">
                <Term term={newMod.name}>{tn(newMod, "name", locale)}</Term>
              </strong>
              : {tn(newMod, "desc", locale)}
            </>
          )
        }
      />
      <Grid min="17rem" className="gap-2">
        {game.equippedModules.map((m, i) => (
          <ModuleRow key={m.id} game={game} module={m}>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => act((g, l) => finalizeModuleSwap(g, i, l))}
            >
              {zh ? "替换" : "Replace"}
            </Button>
          </ModuleRow>
        ))}
      </Grid>
      <ActionBar>
        <Button
          variant="secondary"
          className="mr-auto"
          onClick={() =>
            act((g) => {
              g.phase = "module_draft";
            })
          }
        >
          {zh ? "返回抽选" : "Back to Draft"}
        </Button>
      </ActionBar>
    </div>
  );
}
