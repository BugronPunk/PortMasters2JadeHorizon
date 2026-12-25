"use client";

import { useState } from "react";
import {
  Anchor,
  Compass,
  Gift,
  KeyRound,
  Loader2,
  Plus,
  Ship,
  Star,
  Trophy,
} from "lucide-react";
import {
  api,
  apiErrorText,
  type DailyResponse,
  type RoomSummary,
  type SelfUser,
} from "@/lib/api";
import {
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  difficultyConfig,
  type Difficulty,
  type VoyageMode,
} from "@/lib/game/difficulty";
import type { OriginId } from "@/lib/game/constants";
import type { CheckInStatus } from "@/lib/game/checkin";
import { dailyDateLabel } from "@/lib/game/daily";
import { sealsUnlockedFor, type CaptainLegacySummary } from "@/lib/game/legacy";
import { sealStartingGoldPenalty } from "@/lib/game/seals";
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
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useLocale, tn } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { cn } from "@/lib/utils";
import { CaptainLegacyCard } from "./CaptainLegacyCard";
import { DailyBoard } from "./DailyBoard";
import { OriginPicker } from "./OriginPicker";
import { OneOf, Pick, Picks, Setting } from "./Picks";
import { SealPicker } from "./SealPicker";
import { Notice } from "./shared";

/**
 * The windows that open over the lobby. Each form keeps its own fields and
 * its own error, so a failed join never reads like a failed harbor behind a
 * closed window, and what was typed is still there when it opens again.
 */
type WindowProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

// The error sits with the buttons in the footer, which never scrolls, so it
// is on screen wherever in the form the captain happens to be.
function FormError({
  error,
  fallback,
}: {
  error: unknown;
  // A key in strings.ts for when the server gave no reason.
  fallback: string;
}) {
  const { locale } = useLocale();
  if (error == null) return null;
  return (
    <Notice tone="rose" className="w-full">
      {apiErrorText(
        error,
        locale,
        uiString(fallback, "en"),
        uiString(fallback, "zh"),
      )}
    </Notice>
  );
}

function Waters({
  difficulty,
  onSelect,
}: {
  difficulty: Difficulty;
  onSelect: (key: Difficulty) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <Setting
      label={zh ? "水域" : "Waters"}
      note={
        <OneOf shown={DIFFICULTY_ORDER.indexOf(difficulty)}>
          {DIFFICULTY_ORDER.map((key) =>
            tn(DIFFICULTIES[key], "tagline", locale),
          )}
        </OneOf>
      }
    >
      <Picks kind="waters">
        {DIFFICULTY_ORDER.map((key) => {
          const cfg = DIFFICULTIES[key];
          return (
            <Pick
              key={key}
              icon={cfg.icon}
              name={tn(cfg, "badge", locale)}
              detail={`${cfg.rounds} ${zh ? "回合" : "rounds"}`}
              chosen={difficulty === key}
              onClick={() => onSelect(key)}
            />
          );
        })}
      </Picks>
    </Setting>
  );
}

// A question with two answers, each with its own word of explanation.
function Either({
  label,
  answers,
  second,
  onChange,
}: {
  label: string;
  answers: readonly [Answer, Answer];
  // Whether the second answer is the one that stands.
  second: boolean;
  onChange: (second: boolean) => void;
}) {
  return (
    <Setting
      label={label}
      note={<OneOf shown={second ? 1 : 0}>{answers.map((a) => a.note)}</OneOf>}
    >
      <Picks kind="pair">
        {answers.map((a, i) => (
          <Pick
            key={a.name}
            name={a.name}
            chosen={second === (i === 1)}
            onClick={() => onChange(i === 1)}
          />
        ))}
      </Picks>
    </Setting>
  );
}
type Answer = { name: string; note: string };

// What a kind of voyage brings, a picture and a line to each.
function Facts({ rows }: { rows: [icon: string, text: string][] }) {
  return (
    <ul className="pm-facts">
      {rows.map(([icon, text]) => (
        <li key={icon}>
          <span aria-hidden>{icon}</span>
          <span className="pm-wrap min-w-0">{text}</span>
        </li>
      ))}
    </ul>
  );
}

// The waters and the Jade Seal a new voyage sails under. A seal is opened tier
// by tier, so choosing other waters brings it down to what they have open.
function useWaters(legacy: CaptainLegacySummary) {
  const [difficulty, setDifficulty] = useState<Difficulty>("fair_winds");
  const [seal, setSeal] = useState(0);
  const chooseWaters = (key: Difficulty) => {
    setDifficulty(key);
    setSeal((s) =>
      Math.min(s, sealsUnlockedFor(legacy.statsByDifficulty, key)),
    );
  };
  return { difficulty, chooseWaters, seal, setSeal };
}

const NAME_LENGTH = 40;

// A name that starts as the captain's own, and follows the language until
// they type one of their choosing. Clearing the field and closing the window
// brings it back.
function useVoyageName(own: { en: string; zh: string }) {
  const { locale } = useLocale();
  const [typed, setTyped] = useState<string | null>(null);
  return {
    name: typed ?? own[locale].slice(0, NAME_LENGTH),
    setName: setTyped,
    restore: () => setTyped((n) => (n?.trim() ? n : null)),
  };
}

export function ChartHarborDialog({
  open,
  onOpenChange,
  me,
  legacy,
  onEnterRoom,
}: WindowProps & {
  me: SelfUser;
  legacy: CaptainLegacySummary;
  onEnterRoom: (room: RoomSummary) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const t = (k: string) => uiString(k, locale);
  const { name, setName, restore } = useVoyageName({
    en: `${me.displayName}'s Harbor`,
    zh: `${me.displayName}的港口`,
  });
  const [isPublic, setIsPublic] = useState(true);
  // The host picks one tier for the whole harbor (see src/lib/game/difficulty.ts).
  // It is fixed for the life of the room; a different tier means a new room.
  const { difficulty, chooseWaters, seal, setSeal } = useWaters(legacy);
  // [HORIZON 01] A harbor can be charted as a Horizon Voyage, which keeps the
  // multiplayer rules but adds Imperial Assessments and Jade Curios. The mode
  // is fixed for the life of the room, exactly like the waters.
  const [mode, setMode] = useState<VoyageMode>("classic");
  // [HORIZON 10] A multiplayer Horizon room may share one Sea Chart.
  const [sharedChart, setSharedChart] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  function show(next: boolean) {
    if (!next) {
      setError(null);
      restore();
    }
    onOpenChange(next);
  }

  async function chart() {
    if (busy || !name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const { room } = await api.createRoom({
        name: name.trim(),
        isPublic,
        difficulty,
        mode,
        // [HORIZON 08, 10] A classic room carries neither setting; the server
        // normalizes them away in any case.
        seal: mode === "horizon" ? seal : 0,
        sharedChart: mode === "horizon" && sharedChart,
      });
      onOpenChange(false);
      onEnterRoom(room);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogContent size="xl">
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            void chart();
          }}
        >
          <DialogHeader icon={<Compass />}>
            <DialogTitle>
              {zh ? "开设新港口" : "Chart a New Harbor"}
            </DialogTitle>
            <DialogDescription>
              {zh
                ? "与其他船长同行。以下设定在整段航程中不变。"
                : "Sail with other captains. These settings hold for the whole voyage."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="pm-setup-body">
            <div className="pm-setup">
              <div className="pm-setup-form">
                <Field
                  id="harbor-name"
                  label={zh ? "港口名称" : "Harbor Name"}
                  hint={zh ? "最多40个字符" : "Up to 40 characters"}
                >
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      zh ? "例如：丝路首航" : "e.g. Silk Run, Voyage 1"
                    }
                    maxLength={NAME_LENGTH}
                  />
                </Field>
                <Waters difficulty={difficulty} onSelect={chooseWaters} />
                <Either
                  label={zh ? "谁可登船" : "Who May Board"}
                  answers={[
                    {
                      name: zh ? "公开" : "Public",
                      note: zh
                        ? "港口列于大厅，所有船长皆可登船。"
                        : "Listed in the lobby for every captain.",
                    },
                    {
                      name: zh ? "私密" : "Private",
                      note: zh
                        ? "不列于大厅，须凭六位代码登船。"
                        : "Not listed. Captains board with a six character code.",
                    },
                  ]}
                  second={!isPublic}
                  onChange={(second) => setIsPublic(!second)}
                />
              </div>
              {/* [HORIZON 01] Which voyage this harbor sails, and what comes
                  with it. A Jade Seal and a shared chart are Horizon
                  settings, so they stand under that voyage alone. */}
              <div className="pm-setup-side">
                <Setting label={zh ? "航程" : "Voyage"}>
                  <Picks kind="pair">
                    <Pick
                      icon="⚓"
                      name={t("classic_name")}
                      chosen={mode === "classic"}
                      onClick={() => setMode("classic")}
                    />
                    <Pick
                      icon="⚖️"
                      name={t("horizon_name")}
                      chosen={mode === "horizon"}
                      onClick={() => setMode("horizon")}
                    />
                  </Picks>
                </Setting>
                <OneOf
                  shown={mode === "classic" ? 0 : 1}
                  className="pm-setup-mode"
                >
                  <div className="pm-setup-classic">
                    <Facts
                      rows={
                        zh
                          ? [
                              [
                                "👑",
                                "完成航程者中声望最高的一位获封海上霸主。",
                              ],
                              ["💰", "你的名望会为启航资金添上一笔。"],
                              ["🤝", "可与其他船长易物、借贷、同舟投资。"],
                            ]
                          : [
                              [
                                "👑",
                                "The highest Reputation among those who finish takes the Sea Master crown.",
                              ],
                              [
                                "💰",
                                "Your Renown adds Gold to your first purse.",
                              ],
                              [
                                "🤝",
                                "Barter, lend and invest with the other captains.",
                              ],
                            ]
                      }
                    />
                    {/* The painting takes the room Horizon's settings need. */}
                    <div className="pm-setup-view" aria-hidden />
                  </div>
                  <div className="grid min-w-0 gap-4">
                    <Facts
                      rows={
                        zh
                          ? [
                              ["🧭", "每回合在海图上选择下一座港口。"],
                              [
                                "⚖️",
                                "每个航段结束时有一次朝廷考核，之后可得一件玉制珍玩。",
                              ],
                            ]
                          : [
                              [
                                "🧭",
                                "Choose each round's port on the Sea Chart.",
                              ],
                              [
                                "⚖️",
                                "Every leg ends with an Imperial Assessment, then a Jade Curio.",
                              ],
                            ]
                      }
                    />
                    <SealPicker
                      selected={seal}
                      onSelect={setSeal}
                      unlocked={sealsUnlockedFor(
                        legacy.statsByDifficulty,
                        difficulty,
                      )}
                      disabled={busy}
                    />
                    {/* [HORIZON 10] One Sea Chart for the whole harbor. */}
                    <Either
                      label={zh ? "海图" : "Sea Chart"}
                      answers={[
                        {
                          name: zh ? "各自海图" : "One each",
                          note: zh
                            ? "每位船长勘测自己的港口与见闻。"
                            : "Every captain charts their own ports and Tidings.",
                        },
                        {
                          name: zh ? "共享海图" : "Shared",
                          note: zh
                            ? "所有船长共用同样的港口与见闻，市场与订单仍各自独立。"
                            : "The same ports and Tidings for all. Markets and orders stay personal.",
                        },
                      ]}
                      second={sharedChart}
                      onChange={setSharedChart}
                    />
                  </div>
                </OneOf>
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <FormError error={error} fallback="failed_chart" />
            <Button
              type="button"
              variant="secondary"
              onClick={() => show(false)}
            >
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={busy || !name.trim()}>
              {busy ? <Loader2 className="animate-spin" /> : <Plus />}
              {t("chart_harbor")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// [HORIZON 01] Sail Alone: a private, one seat Horizon Voyage.
export function SailAloneDialog({
  open,
  onOpenChange,
  me,
  legacy,
  onEnterRoom,
}: WindowProps & {
  me: SelfUser;
  legacy: CaptainLegacySummary;
  onEnterRoom: (room: RoomSummary) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const t = (k: string) => uiString(k, locale);
  const { name, setName, restore } = useVoyageName({
    en: `${me.displayName}'s Voyage`,
    zh: `${me.displayName}的航程`,
  });
  const { difficulty, chooseWaters, seal, setSeal } = useWaters(legacy);
  // [HORIZON 07] The Free Trader is the one origin that changes nothing, so
  // it is the safe default and the guided first voyage's fixed choice.
  const [origin, setOrigin] = useState<OriginId>("free_trader");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  function show(next: boolean) {
    if (!next) {
      setError(null);
      restore();
    }
    onOpenChange(next);
  }

  // The server forces both flags itself; they are sent anyway so the request
  // says plainly what it is asking for.
  async function begin() {
    if (busy || !name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const { room } = await api.createRoom({
        name: name.trim(),
        isPublic: false,
        difficulty,
        mode: "horizon",
        solo: true,
        origin,
        seal,
      });
      onOpenChange(false);
      onEnterRoom(room);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogContent size="xl">
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            void begin();
          }}
        >
          <DialogHeader icon={<Compass />} data-tone="gold">
            <DialogTitle>{zh ? "独自启航" : "Sail Alone"}</DialogTitle>
            <DialogDescription>
              {zh
                ? "只属于你的远洋航程：朝廷考核、玉制珍玩，无需等待他人。"
                : "A Horizon Voyage of your own: Imperial Assessments, Jade Curios, and nobody to wait for."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="pm-setup-body">
            <div className="pm-setup">
              <div className="pm-setup-form">
                <Field
                  id="solo-name"
                  label={zh ? "航程名称" : "Voyage Name"}
                  hint={zh ? "最多40个字符" : "Up to 40 characters"}
                >
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      zh ? "例如：漫漫丝路" : "e.g. The Long Silk Road"
                    }
                    maxLength={NAME_LENGTH}
                  />
                </Field>
                <Waters difficulty={difficulty} onSelect={chooseWaters} />
                {/* [HORIZON 08] Seal VI's lighter purse is already counted on
                    the captain's card. */}
                <SealPicker
                  selected={seal}
                  onSelect={setSeal}
                  unlocked={sealsUnlockedFor(
                    legacy.statsByDifficulty,
                    difficulty,
                  )}
                  disabled={busy}
                />
              </div>
              {/* [HORIZON 09] A Horizon Voyage starts without the Renown Gold
                  bonus; Renown unlocks content instead. The card has to match
                  the purse the engine actually opens with. */}
              <div className="pm-setup-side">
                <OriginPicker
                  selected={origin}
                  onSelect={setOrigin}
                  renownLevel={legacy.renownLevel}
                  funds={
                    difficultyConfig(difficulty).startingGold -
                    sealStartingGoldPenalty(seal)
                  }
                />
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <FormError error={error} fallback="failed_solo" />
            <Button
              type="button"
              variant="secondary"
              onClick={() => show(false)}
            >
              {t("cancel")}
            </Button>
            <Button
              type="submit"
              variant="gold"
              disabled={busy || !name.trim()}
            >
              {busy ? <Loader2 className="animate-spin" /> : <Ship />}
              {zh ? "启航" : "Begin Voyage"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const CODE_LENGTH = 6;

export function JoinHarborDialog({
  open,
  onOpenChange,
  onEnterRoom,
}: WindowProps & { onEnterRoom: (room: RoomSummary) => void }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const t = (k: string) => uiString(k, locale);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const ready = code.length === CODE_LENGTH;

  function show(next: boolean) {
    if (!next) setError(null);
    onOpenChange(next);
  }

  async function join() {
    if (busy || !ready) return;
    setBusy(true);
    setError(null);
    try {
      const { room } = await api.joinRoomByCode(code);
      setCode("");
      onOpenChange(false);
      onEnterRoom(room);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogContent size="sm">
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            void join();
          }}
        >
          <DialogHeader icon={<KeyRound />} data-tone="gold">
            <DialogTitle>{t("join_harbor")}</DialogTitle>
            <DialogDescription>{t("harbor_code_hint")}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field
              id="harbor-code"
              label={t("harbor_code")}
              hint={zh ? "六位字母与数字" : "Six letters and numbers"}
            >
              <Input
                value={code}
                // A code pasted with spaces, a dash or a full stop still works.
                onChange={(e) =>
                  setCode(
                    e.target.value
                      .replace(/[^a-z0-9]/gi, "")
                      .toUpperCase()
                      .slice(0, CODE_LENGTH),
                  )
                }
                placeholder="ABCDEF"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                className="h-(--control-h-lg) text-center font-mono text-xl tracking-[0.36em] uppercase"
              />
            </Field>
          </DialogBody>
          <DialogFooter>
            <FormError error={error} fallback="failed_join" />
            <Button
              type="button"
              variant="secondary"
              onClick={() => show(false)}
            >
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={busy || !ready}>
              {busy ? <Loader2 className="animate-spin" /> : <Anchor />}
              {t("join_it")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// [HORIZON 10] The day's board: captains this account has sailed with,
// ranked on the same voyage.
export function DailyBoardDialog({
  open,
  onOpenChange,
  daily,
}: WindowProps & { daily: DailyResponse | null }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const cfg = daily ? difficultyConfig(daily.difficulty) : null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader icon={<Trophy />} data-tone="gold">
          <DialogTitle>{zh ? "每日榜单" : "The Daily Board"}</DialogTitle>
          <DialogDescription>
            {daily && cfg
              ? `${dailyDateLabel(daily.dayKey, locale)} · ${tn(cfg, "name", locale)} · ${tn(daily.origin, "name", locale)}`
              : zh
                ? "今日的每日航程。"
                : "Today's Daily Voyage."}
          </DialogDescription>
        </DialogHeader>
        {daily && (
          <DialogBody>
            <DailyBoard
              rows={daily.board}
              emptyHint={
                zh
                  ? "今日与你同航过的船长尚未发布成绩。他们在同一天航行后，名字便会出现在这里。"
                  : "No captains you have sailed with have posted a result today. Their names appear here once they sail the same day."
              }
            />
            <p className="text-xs text-muted-foreground">
              {zh
                ? "按通过航段、声望、金币依次排名。榜单列出与你同航过的船长。"
                : "Ranked by legs cleared, then Reputation, then Gold. The board names captains you have sailed with."}
            </p>
          </DialogBody>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {uiString("close", locale)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function LegacyDialog({
  open,
  onOpenChange,
  legacy,
  onOpenAlmanac,
}: WindowProps & {
  legacy: CaptainLegacySummary;
  onOpenAlmanac: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader icon={<Star />} data-tone="gold">
          <DialogTitle>{uiString("captains_legacy", locale)}</DialogTitle>
          <DialogDescription>
            {zh
              ? "名望伴随此账号在每一座港口、每一段航程中累积。"
              : "Renown carries across every voyage this account ever sails, in any harbor."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <CaptainLegacyCard legacy={legacy} onOpenAlmanac={onOpenAlmanac} />
          <p className="pm-wrap text-xs leading-relaxed text-muted-foreground">
            {zh
              ? "在经典航程中，名望每高出一级，下一段全新航程启航时便会多得一小笔金币，最多 +60。在远洋航程中，名望改为解锁航海宝鉴的页面与更多船长出身，玉印则沿自己的阶梯逐一开启。无论如何，名望都来自你驶向终局途中积攒的声望，因此只会增长，即使航程以破产告终也不例外。"
              : "In a Classic voyage, each Renown level above the first grants a small Gold bonus at the start of your next fresh voyage, up to +60. In a Horizon Voyage, Renown opens the Almanac's pages and more Captain Origins instead, while the Jade Seals open on their own ladder as you clear each one. Either way it grows from the Reputation you bank on the way to the final round, so it only ever goes up, even on a voyage that ends in bankruptcy."}
          </p>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

// How the claim went. It is told inside the window rather than as a toast,
// which on a phone would lie across the window it was speaking about.
export type CheckInResult = {
  tone: "gold" | "rose";
  title: string;
  text: string;
};

export function CheckInDialog({
  open,
  onOpenChange,
  checkIn,
  claiming,
  result,
  onClaim,
}: WindowProps & {
  checkIn: CheckInStatus;
  claiming: boolean;
  result: CheckInResult | null;
  onClaim: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const today = checkIn.currentDay;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader icon={<Gift />} data-tone="gold">
          <DialogTitle>{uiString("daily_check_in", locale)}</DialogTitle>
          <DialogDescription>
            {zh
              ? "每天领取一份名望奖励。七日周期会从上次离开处继续，即使漏签一天也不重置；领完第七天后重新开始。"
              : "Claim a Renown reward each day. The seven day cycle picks up where you left off, even after a missed day, and restarts once Day 7 is claimed."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <ol className="pm-week">
            {checkIn.rewards.map((xp, i) => {
              const day = i + 1;
              const claimed = day <= checkIn.claimedThisCycle;
              const isToday = day === today && !claimed;
              return (
                // A claimed day is spent: it steps back to a plain recess
                // with a tick, so today's tile is the one that stands out.
                <li
                  key={day}
                  data-tone={isToday ? "gold" : undefined}
                  data-selected={isToday}
                  className={cn(
                    "pm-card items-center gap-0 px-1 py-2 text-center",
                    claimed && "bg-inset shadow-none",
                  )}
                >
                  <span className="text-xs text-muted-foreground">
                    {zh ? `第${day}天` : `Day ${day}`}
                  </span>
                  <span
                    className={cn(
                      "pm-num text-lg font-extrabold",
                      claimed ? "text-muted-foreground" : "text-gold-ink",
                    )}
                  >
                    +{xp}
                  </span>
                  <span
                    className={cn(
                      "text-2xs",
                      claimed
                        ? "font-bold text-jade-ink"
                        : "text-muted-foreground",
                    )}
                  >
                    {claimed
                      ? zh
                        ? "✓ 已领"
                        : "✓ claimed"
                      : zh
                        ? "经验"
                        : "XP"}
                  </span>
                </li>
              );
            })}
          </ol>
          <div aria-live="polite">
            {result ? (
              <Notice tone={result.tone} title={result.title}>
                {result.text}
              </Notice>
            ) : (
              <p className="pm-serif text-center text-base text-muted-foreground short:hidden">
                {zh
                  ? "港口记得每一位归来的船长。"
                  : "The harbor remembers every captain who returns."}
              </p>
            )}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button
            variant="gold"
            className="w-full"
            disabled={!checkIn.canClaimToday || claiming}
            onClick={onClaim}
          >
            {claiming
              ? zh
                ? "领取中…"
                : "Claiming…"
              : checkIn.canClaimToday
                ? zh
                  ? `领取第 ${today} 天：名望经验 +${checkIn.rewards[today - 1]}`
                  : `Claim Day ${today}: +${checkIn.rewards[today - 1]} Renown XP`
                : zh
                  ? "今日已签到，明天再来"
                  : "Checked in today, come back tomorrow"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
