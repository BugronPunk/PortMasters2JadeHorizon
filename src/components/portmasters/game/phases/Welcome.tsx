"use client";

import { useState } from "react";
import { BookOpen, Check, Lock } from "lucide-react";
import type { PublicUser } from "@/lib/api";
import { ORIGINS, originUnlocked, type OriginId } from "@/lib/game/constants";
import { difficultyConfig } from "@/lib/game/difficulty";
import type { GameState } from "@/lib/game/types";
import { tn, useLocale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import type { Act } from "@/lib/useGameSession";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { OriginPicker } from "../../OriginPicker";
import { Picto } from "../../Picto";
import { Notice } from "../../shared";
import { Term } from "../../Term";
import {
  ActionBar,
  ForwardButton,
  PhaseHeader,
  type PhaseSync,
} from "./PhaseShared";

export function Welcome({
  game,
  act,
  phaseSync,
  members,
  isHost,
  hostName,
  fleet,
  onShowTutorial,
}: {
  game: GameState;
  act: Act;
  phaseSync: PhaseSync;
  members: PublicUser[];
  isHost: boolean;
  hostName: string;
  fleet: boolean;
  onShowTutorial: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const horizon = game.mode === "horizon";
  const aboard = phaseSync.ready?.requiredUserIds.length ?? members.length;
  const canStart = game.solo || aboard >= 2;
  const pilgrim =
    horizon &&
    game.origin === "pilgrim" &&
    (game.dailyKey || originUnlocked(game.origin, game.renownLevel));
  const first = pilgrim
    ? zh
      ? "接下来选择一件玉制珍玩"
      : "Choose a Jade Curio next"
    : horizon
      ? zh
        ? "接下来选择第一座港口"
        : "Choose your first port next"
      : zh
        ? "接下来：福缘罗盘"
        : "The Navigator's Compass comes next";
  return (
    <div className="pm-phase pm-boarding">
      <PhaseHeader
        title={
          game.solo
            ? zh
              ? "整装待发"
              : "Ready to cast off"
            : zh
              ? "船员正在登船"
              : "The crew is coming aboard"
        }
        lead={
          pilgrim
            ? zh
              ? "朝圣香客启航后，先选一件玉制珍玩，再查看海图。"
              : "As the Pilgrim, choose a Jade Curio before opening the Sea Chart."
            : horizon && !game.solo
              ? isHost
                ? zh
                  ? "选择你的出身。启航后，海图上的港口便会显现。"
                  : "Choose who you sail as. The ports appear when you set sail."
                : zh
                  ? "选择你的出身。房主启航后，海图上的港口便会显现。"
                  : "Choose who you sail as. The ports appear when the host sets sail."
              : zh
                ? `前方是 ${game.maxRounds} 回合航程。`
                : `${game.maxRounds} rounds lie ahead.`
        }
      >
        <Button size="tool" variant="ink" onClick={onShowTutorial}>
          <BookOpen aria-hidden />
          {uiString("new_player_tutorial", locale)}
        </Button>
      </PhaseHeader>

      <div className="pm-boarding-side">
        {horizon && !game.solo ? (
          <SailAs
            selected={game.origin}
            onSelect={(id) =>
              act((g) => {
                if (g.phase !== 0) return;
                g.origin = id;
              })
            }
            renownLevel={game.renownLevel}
            funds={game.money}
            fleet={fleet}
          />
        ) : (
          <ThisVoyage game={game} />
        )}
        {phaseSync.startError && (
          <Notice tone="rose">
            <span role="alert">
              {localizeServerText(phaseSync.startError, locale)}
            </span>
          </Notice>
        )}
      </div>

      <ActionBar>
        {!isHost ? (
          <ForwardButton
            disabled
            next={
              zh
                ? `由${hostName}下令启航`
                : `${hostName} gives the word to sail`
            }
          >
            {zh ? "等待房主启航" : "Waiting for the host"}
          </ForwardButton>
        ) : canStart ? (
          <ForwardButton next={first} onClick={() => phaseSync.startGame()}>
            {game.solo
              ? uiString("set_sail", locale)
              : zh
                ? `与 ${aboard} 位船长一同启航`
                : `Set sail with ${aboard} captains`}
          </ForwardButton>
        ) : (
          <ForwardButton
            disabled
            next={
              zh ? "至少两位船长方可启航" : "A harbor sails with two or more"
            }
          >
            {zh ? "还差一位船长" : "One more captain to go"}
          </ForwardButton>
        )}
      </ActionBar>
    </div>
  );
}

const SHORT_LIST = 3;

function SailAs({
  selected,
  onSelect,
  renownLevel,
  funds,
  fleet,
}: {
  selected: OriginId | null;
  onSelect: (id: OriginId) => void;
  renownLevel: number;
  funds: number;
  fleet: boolean;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [open, setOpen] = useState(false);
  const current = selected ?? "free_trader";
  const at = ORIGINS.findIndex((o) => o.id === current);
  const list =
    at < SHORT_LIST
      ? ORIGINS.slice(0, SHORT_LIST)
      : [ORIGINS[at], ...ORIGINS.slice(0, SHORT_LIST - 1)];
  return (
    <section className="pm-sheet pm-sail-as" data-sea-block="column">
      <h3 className="pm-serif">
        <Term term="Captain Origin">{zh ? "以谁之名出航" : "Sail as"}</Term>
      </h3>
      <ul>
        {list.map((o) => {
          const locked = !originUnlocked(o.id, renownLevel);
          const chosen = o.id === current;
          return (
            <li key={o.id}>
              <button
                type="button"
                className="pm-sail-row"
                data-sail-as={o.id}
                aria-pressed={chosen}
                aria-disabled={locked || undefined}
                onClick={() => (locked ? setOpen(true) : onSelect(o.id))}
              >
                <Picto glyph={o.icon} />
                <span>
                  <strong className="pm-serif pm-wrap">
                    {tn(o, "name", locale)}
                  </strong>
                  <span className="pm-wrap">
                    {locked
                      ? zh
                        ? `名望 ${o.unlockLevel} 级解锁`
                        : `Opens at Renown ${o.unlockLevel}`
                      : tn(o, "loadout", locale)}
                  </span>
                </span>
                {chosen ? (
                  <Check aria-hidden />
                ) : (
                  locked && <Lock aria-hidden />
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <Button size="card" variant="ghost" onClick={() => setOpen(true)}>
        {zh ? "查看全部十二位船长" : "See all twelve captains"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="lg">
          <DialogHeader icon="🧳" data-tone="gold">
            <DialogTitle>
              {zh ? "十二位船长" : "The twelve captains"}
            </DialogTitle>
            <DialogDescription>
              {zh
                ? "每位船长都有自己的开局与一条贯穿全程的规则。"
                : "Each has a start of their own, and one rule that holds all voyage."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <OriginPicker
              selected={selected}
              onSelect={onSelect}
              renownLevel={renownLevel}
              funds={funds}
              fleet={fleet}
            />
          </DialogBody>
          <DialogFooter>
            <Button onClick={() => setOpen(false)}>{zh ? "好" : "Done"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function ThisVoyage({ game }: { game: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [early, late] = difficultyConfig(game.difficulty).pirateChance;
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const rises = late !== undefined && late !== early;
  const rows: [icon: string, text: string][] = [
    game.mode === "horizon"
      ? ["⚖️", uiString("assessment_line1", locale)]
      : [
          "👑",
          zh
            ? "完成航程者中声望最高的一位获封海上霸主。"
            : "The highest Reputation at the end takes the Sea Master crown.",
        ],
    [
      "⏱️",
      zh
        ? "匠人本回合动工，成品在结算时上船。"
        : "What the artisans start this round comes aboard at Settlement.",
    ],
    [
      "🔧",
      zh
        ? `每回合基础维护费 ${game.fixedCost} 金币，另付匠人工钱。`
        : `Base maintenance costs ${game.fixedCost} Gold per round, plus artisan wages.`,
    ],
    [
      "🧾",
      `${uiString("vat_explained", locale)}${zh ? "；" : ". "}${uiString("income_tax_explained", locale)}${zh ? "。" : "."}`,
    ],
    [
      "🏴‍☠️",
      zh
        ? `每回合遭遇海盗的基础概率为 ${pct(early)}${rises ? `，后半段升至 ${pct(late)}` : ""}。毫无防备的船只会失去全部金币。`
        : `Base raid risk is ${pct(early)} per round${rises ? `, rising to ${pct(late)} past the midpoint` : ""}. Pirates take all Gold from an unprotected ship.`,
    ],
  ];
  return (
    <section className="pm-sheet pm-sail-as" data-sea-block="column">
      <h3 className="pm-serif">{zh ? "本次航程" : "This voyage"}</h3>
      <ul className="pm-voyage-facts">
        {rows.map(([icon, text]) => (
          <li key={icon}>
            <Picto glyph={icon} />
            <span className="pm-wrap">{text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
