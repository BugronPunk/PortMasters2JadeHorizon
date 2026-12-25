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

// The crew comes aboard. The voyage has not begun, and everything already
// stands where it will be: the harbor's own card in the tracker's corner
// (HarborCard.tsx), the crew at its edge, the first hold and purse in the
// dock. All that is left to choose is who the captain sails as.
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
  // Whether this harbor may still sail as a fleet.
  fleet: boolean;
  onShowTutorial: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const horizon = game.mode === "horizon";
  const aboard = phaseSync.ready?.requiredUserIds.length ?? members.length;
  // A solo voyage needs only its one captain; the two captain floor is a
  // harbor rule. A solo room also starts itself, so its button is only there
  // for the case that this ever fails.
  const canStart = game.solo || aboard >= 2;
  const first = horizon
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
          horizon && !game.solo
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

// How many origins stand on the sheet itself.
const SHORT_LIST = 3;

// Who the captain sails as: the first few origins, the chosen one always among
// them, and a window with all twelve and what each of them changes. An origin
// that Renown has not opened yet says when it will.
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

// What a voyage without origins sails into, read from the room's own tier so
// that Open Waters and Monsoon Season show their own numbers.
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
        ? `每回合维护费 ${game.fixedCost} 金币，另付匠人工钱。`
        : `Each round costs ${game.fixedCost} Gold in maintenance, and the artisans' wages.`,
    ],
    [
      "🧾",
      `${uiString("vat_explained", locale)}${zh ? "；" : ". "}${uiString("income_tax_explained", locale)}${zh ? "。" : "."}`,
    ],
    [
      "🏴‍☠️",
      zh
        ? `每回合有 ${pct(early)} 概率遇上海盗，失去全部金币${rises ? `，后半段升至 ${pct(late)}` : ""}。`
        : `Pirates find a ship without an escort ${pct(early)} of the time${rises ? `, ${pct(late)} past the midpoint` : ""}, and take all its Gold.`,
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
