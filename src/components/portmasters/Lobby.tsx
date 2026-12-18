"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  api,
  apiErrorText,
  type ChatMessage,
  type DailyResponse,
  type PublicUser,
  type RoomSummary,
  type SelfUser,
} from "@/lib/api";
import { isStaff } from "@/lib/admin/rules";
import { useRealtime } from "@/lib/useRealtime";
import {
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  difficultyConfig,
  type Difficulty,
  type VoyageMode,
} from "@/lib/game/difficulty";
import {
  Avatar,
  EmptyState,
  HarborCrest,
  OnlineDot,
  PanelHeading,
  Pill,
  SectionLabel,
} from "./shared";
import { HarborBackdrop } from "./HarborBackdrop";
import { ChatPanel } from "./ChatPanel";
import { CaptainLegacyCard } from "./CaptainLegacyCard";
import { AlmanacBook } from "./AlmanacBook";
import { AgeBanner } from "./AgeBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scrollArea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  LogOut,
  Plus,
  Ship,
  Star,
  Users,
  KeyRound,
  Loader2,
  ArrowRight,
  ArrowLeftRight,
  MessageCircle,
  RefreshCw,
  Gift,
  ShieldCheck,
  Anchor,
  Compass,
  CalendarDays,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { cn, normalizeRoomName } from "@/lib/utils";
import { type OriginId } from "@/lib/game/constants";
import {
  DEFAULT_LEGACY_SUMMARY,
  renownProgress,
  sealsUnlockedFor,
  type CaptainLegacySummary,
} from "@/lib/game/legacy";
import { checkInStatus, type CheckInStatus } from "@/lib/game/checkin";
import { OriginPicker } from "./OriginPicker";
import { SealPicker } from "./SealPicker";
import { sealRoman, sealStartingGoldPenalty } from "@/lib/game/seals";
import { useLocale, tn, type Locale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { dailyDateLabel } from "@/lib/game/daily";
import { uiString } from "@/lib/i18n/strings";
import { LocaleToggle } from "./LocaleToggle";
import { DailyBoard } from "./DailyBoard";

export function Lobby({
  me,
  onEnterRoom,
  onLogout,
}: {
  me: SelfUser;
  onEnterRoom: (room: RoomSummary) => void;
  onLogout: () => void;
}) {
  const { locale } = useLocale();
  const t = (k: string) => uiString(k, locale);
  const { socket, connected, authed, onlineUsers } = useRealtime(me);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [legacy, setLegacy] = useState(DEFAULT_LEGACY_SUMMARY);
  const [legacyOpen, setLegacyOpen] = useState(false);
  // [HORIZON 09] The Almanac opens from the Captain's Legacy card.
  const [almanacOpen, setAlmanacOpen] = useState(false);
  const [checkIn, setCheckIn] = useState<CheckInStatus>(() =>
    checkInStatus({ checkInCount: 0, lastCheckInDate: null }),
  );
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [newName, setNewName] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  // The host picks one tier for the whole harbor (see src/lib/game/difficulty.ts).
  // It is fixed for the life of the room; a different tier means a new room.
  const [difficulty, setDifficulty] = useState<Difficulty>("fair_winds");
  // [HORIZON 01] A harbor can be charted as a Horizon Voyage, which keeps the
  // multiplayer rules but adds Imperial Assessments and Jade Curios. The mode
  // is fixed for the life of the room, exactly like the waters.
  const [mode, setMode] = useState<VoyageMode>("classic");
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState<string | null>(null);
  // [MANIFEST 17: Quick Start Match] Whether this captain is idle, waiting in
  // the queue, or sending the join request.
  const [quickStart, setQuickStart] = useState<"idle" | "waiting" | "busy">(
    "idle",
  );
  const [busy, setBusy] = useState(false);

  // Each window owns its own error line, so a failed join never reads like a
  // failed harbor creation sitting behind a closed dialog.
  const [createError, setCreateError] = useState<unknown>(null);
  const [joinError, setJoinError] = useState<unknown>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  // [HORIZON 01] A solo voyage is its own dialog: private, always Horizon,
  // and it opens at the tier the captain picks here.
  const [soloOpen, setSoloOpen] = useState(false);
  const [soloName, setSoloName] = useState("");
  const [soloDifficulty, setSoloDifficulty] =
    useState<Difficulty>("fair_winds");
  // [HORIZON 07] The origin the Solo Voyage sets sail with. The Free Trader
  // is the one origin that changes nothing, so it is the safe default and
  // the guided first voyage's fixed choice.
  const [soloOrigin, setSoloOrigin] = useState<OriginId>("free_trader");
  // [HORIZON 08] The Jade Seal for each room flow. Only a Horizon Voyage
  // carries one, and the host's own record on the chosen tier is the ceiling.
  const [createSeal, setCreateSeal] = useState(0);
  const [soloSeal, setSoloSeal] = useState(0);
  // [HORIZON 10] A multiplayer Horizon room may share one Sea Chart.
  const [createSharedChart, setCreateSharedChart] = useState(false);
  const [soloError, setSoloError] = useState<unknown>(null);
  // [HORIZON 10] Today's Daily Voyage and this captain's attempt at it.
  const [daily, setDaily] = useState<DailyResponse | null>(null);
  const [dailyBusy, setDailyBusy] = useState(false);
  const [dailyBoardOpen, setDailyBoardOpen] = useState(false);

  // DM state
  const [dmTarget, setDmTarget] = useState<PublicUser | null>(null);
  const [dmHistory, setDmHistory] = useState<ChatMessage[]>([]);
  const [dmLoading, setDmLoading] = useState(false);

  // Harbor wide lobby chat, alongside the direct messages above.
  const [chatTab, setChatTab] = useState<"harbor" | "direct">("harbor");
  const [lobbyMessages, setLobbyMessages] = useState<ChatMessage[]>([]);
  const [lobbyLoading, setLobbyLoading] = useState(true);
  const [roomsError, setRoomsError] = useState(false);

  const refreshRooms = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const { rooms } = await api.listRooms();
      setRooms(rooms);
      setRoomsError(false);
    } catch {
      setRoomsError(true);
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    // Kicked off on a timer rather than called straight from the effect body,
    // so the first refresh's setLoadingRooms(true) isn't a synchronous setState
    // inside an effect (react-hooks/set-state-in-effect). Nothing changes
    // visually: loadingRooms already starts true, so that first set changed nothing
    // anyway, and the interval's later calls were never inside an effect body.
    const kickoff = setTimeout(refreshRooms, 0);
    const t = setInterval(refreshRooms, 8000);
    return () => {
      clearTimeout(kickoff);
      clearInterval(t);
    };
  }, [refreshRooms]);

  // A captain's Renown only ever changes when a voyage concludes (see
  // maybeConcludeVoyage in src/server/realtime/conclusion.ts), which never happens
  // while sitting in the lobby, so a plain fetch on mount is enough; no
  // polling needed like the room list above.
  useEffect(() => {
    let alive = true;
    api
      .getLegacy()
      .then(({ legacy, checkIn }) => {
        if (alive) {
          setLegacy(legacy);
          setCheckIn(checkIn);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // [HORIZON 10] Today's Daily Voyage card. The day is fixed by the server's
  // UTC clock, so one fetch on mount is the whole truth until tomorrow; a
  // failed fetch simply leaves the card out rather than blocking the Lobby.
  useEffect(() => {
    let alive = true;
    api
      .getDaily()
      .then((data) => {
        if (alive) setDaily(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Seed the lobby wide harbor chat with its recent history. Live messages
  // arrive over the socket from here on.
  useEffect(() => {
    let alive = true;
    api
      .getLobbyChat()
      .then(({ messages }) => {
        if (alive) setLobbyMessages(messages);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLobbyLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Claim today's Daily Check In. The server is the source of truth for the
  // day math and the guard against a second claim, so we just render whatever
  // state it returns, claimed or not, and surface the reward as a toast.
  const claimCheckIn = useCallback(async () => {
    setClaiming(true);
    try {
      const res = await api.checkIn();
      setLegacy(res.legacy);
      setCheckIn(res.checkIn);
      if (res.claimed) {
        toast.success(
          locale === "zh"
            ? `第 ${res.day} 天已领取：名望经验 +${res.xpGained}`
            : `Day ${res.day} claimed: +${res.xpGained} Renown XP`,
          {
            description: res.leveledUp
              ? t("level_up")
              : t("fair_winds_greeting"),
          },
        );
      } else {
        toast(t("already_checked_in"), {
          description: t("come_back_tomorrow"),
        });
      }
    } catch {
      toast.error(t("check_in_failed"), {
        description: t("check_in_failed_desc"),
      });
    } finally {
      setClaiming(false);
    }
  }, [locale, t]);

  // Renown for every other captain currently shown in "Captains Online"
  // below, fetched as one batch rather than one request per captain (see
  // POST /api/legacy/batch). Keyed on the *set* of online ids, not the
  // onlineUsers array itself, since that array gets a new reference on
  // every presence:update broadcast (anyone, anywhere, connecting or
  // switching rooms), most of which don't actually add or remove anyone
  // from this list.
  const [otherLegacies, setOtherLegacies] = useState<
    Record<string, CaptainLegacySummary>
  >({});
  const onlineIdsKey = useMemo(
    () =>
      onlineUsers
        .map((u) => u.id)
        .sort()
        .join(","),
    [onlineUsers],
  );
  useEffect(() => {
    const ids = onlineIdsKey ? onlineIdsKey.split(",") : [];
    if (ids.length === 0) return;
    let alive = true;
    api
      .getLegaciesFor(ids)
      .then(({ legacies }) => {
        if (alive) setOtherLegacies(legacies);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [onlineIdsKey]);

  async function createRoom() {
    if (busy || !newName.trim()) return;
    setBusy(true);
    setCreateError(null);
    try {
      const { room } = await api.createRoom({
        name: newName.trim(),
        isPublic,
        difficulty,
        mode,
        // [HORIZON 08, 10] A classic room carries neither setting; the server
        // normalizes them away in any case.
        seal: mode === "horizon" ? createSeal : 0,
        sharedChart: mode === "horizon" && createSharedChart,
      });
      setNewName("");
      setCreateOpen(false);
      onEnterRoom(room);
    } catch (e) {
      setCreateError(e);
    } finally {
      setBusy(false);
    }
  }

  // [HORIZON 01] A solo voyage: a private Horizon room with one seat. The
  // server forces both flags itself; they are sent anyway so the request
  // says plainly what it is asking for.
  async function createSoloRoom() {
    if (busy || !soloName.trim()) return;
    setBusy(true);
    setSoloError(null);
    try {
      const { room } = await api.createRoom({
        name: soloName.trim(),
        isPublic: false,
        difficulty: soloDifficulty,
        mode: "horizon",
        solo: true,
        origin: soloOrigin,
        seal: soloSeal,
      });
      setSoloOpen(false);
      onEnterRoom(room);
    } catch (e) {
      setSoloError(e);
    } finally {
      setBusy(false);
    }
  }

  // [HORIZON 10] Sailing the day's voyage starts its one attempt. A refusal
  // refreshes the card so the reason (already sailed, already under way)
  // lands with the current truth rather than a stale button.
  async function startDaily() {
    if (!daily || dailyBusy) return;
    setDailyBusy(true);
    try {
      const { room } = await api.startDaily();
      onEnterRoom(room);
    } catch (e) {
      toast.error(t("today_failed"), {
        description:
          e instanceof Error
            ? localizeServerText(e.message, locale)
            : t("harbor_master_silent"),
      });
      const fresh = await api.getDaily().catch(() => null);
      if (fresh) setDaily(fresh);
    } finally {
      setDailyBusy(false);
    }
  }

  async function resumeDaily() {
    if (!daily?.roomId || dailyBusy) return;
    setDailyBusy(true);
    try {
      const { room } = await api.getRoom(daily.roomId);
      onEnterRoom(room);
    } catch (e) {
      toast.error(t("resume_failed"), {
        description:
          e instanceof Error
            ? localizeServerText(e.message, locale)
            : t("harbor_master_silent"),
      });
    } finally {
      setDailyBusy(false);
    }
  }

  async function joinByCode() {
    if (busy) return;
    if (joinCode.trim().length !== 6) {
      setJoinError({
        en: uiString("harbor_code_hint", "en"),
        zh: uiString("harbor_code_hint", "zh"),
      });
      return;
    }
    setBusy(true);
    setJoinError(null);
    try {
      const { room } = await api.joinRoomByCode(joinCode.trim().toUpperCase());
      setJoinCode("");
      setJoinOpen(false);
      onEnterRoom(room);
    } catch (e) {
      setJoinError(e);
    } finally {
      setBusy(false);
    }
  }

  async function enterRoom(room: RoomSummary) {
    setJoining(room.id);
    try {
      // Ensure membership (idempotent) then enter.
      const { room: joined } = await api.joinRoomById(room.id);
      onEnterRoom(joined);
    } catch (e) {
      toast.error(
        locale === "zh" ? "无法进入那座港口" : "Could not enter that harbor",
        {
          description: apiErrorText(
            e,
            locale,
            "The harbor master did not answer.",
            "港务官没有回应。",
          ),
        },
      );
    } finally {
      setJoining(null);
    }
  }

  // [MANIFEST 17: Quick Start Match] Queue for the next open public harbor.
  // A match comes back at once when an eligible harbor has room; otherwise
  // the captain waits and the polling effect below checks back until paired
  // or cancelled.
  async function startQuickStart() {
    if (quickStart !== "idle") return;
    setQuickStart("busy");
    try {
      const res = await api.quickStartJoin();
      if (res.status === "matched") {
        setQuickStart("idle");
        await enterRoom(res.room);
      } else if (res.status === "waiting") {
        setQuickStart("waiting");
      } else {
        setQuickStart("idle");
      }
    } catch (e) {
      setQuickStart("idle");
      toast.error(t("quick_start_failed"), {
        description: apiErrorText(
          e,
          locale,
          "The harbor master did not answer.",
          "港务官没有回应。",
        ),
      });
    }
  }

  function cancelQuickStart() {
    // The cleanup below drops this captain from the queue when the status
    // leaves "waiting", so cancelling only has to change the status.
    setQuickStart("idle");
  }

  // Poll while waiting. A matched result enters the harbor through the same
  // join by id route every other harbor entry uses.
  useEffect(() => {
    if (quickStart !== "waiting") return;
    let alive = true;
    let timer: ReturnType<typeof setInterval> | null = null;
    const enterMatched = async (room: RoomSummary) => {
      if (!alive) return;
      alive = false;
      if (timer) clearInterval(timer);
      setQuickStart("idle");
      await enterRoom(room);
    };
    const poll = async () => {
      try {
        const res = await api.quickStartStatus();
        if (!alive) return;
        if (res.status === "matched") {
          await enterMatched(res.room);
        } else if (res.status === "idle") {
          alive = false;
          if (timer) clearInterval(timer);
          setQuickStart("idle");
        }
      } catch {
        // A brief network error should not drop the queue spot; keep polling.
      }
    };
    timer = setInterval(() => void poll(), 1500);
    void poll();
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
  }, [quickStart, locale, onEnterRoom]);

  // Leaving the Lobby or cancelling drops this captain from the queue so a
  // closed tab never holds a spot someone else could take.
  useEffect(() => {
    if (quickStart !== "waiting") return;
    return () => {
      void api.quickStartLeave().catch(() => {});
    };
  }, [quickStart]);

  // Picking a captain only switches the conversation; the effect below
  // fetches its history. Fetching here as well sent every request twice,
  // and this copy had no guard against a slow answer arriving after the
  // captain had already moved on to someone else, which could leave one
  // captain's messages showing under another's name.
  function openDm(user: PublicUser) {
    if (user.id === me.id) return;
    setChatTab("direct");
    if (user.id === dmTarget?.id) return;
    setDmTarget(user);
    setDmLoading(true);
    setDmHistory([]);
  }

  // Fetch DM history when switching targets (initial seed for ChatPanel).
  useEffect(() => {
    if (!dmTarget) return;
    let alive = true;
    // No setDmLoading(true) here: the only thing that ever sets a target is
    // openDm, which raises the flag before this effect can run. Setting it
    // again synchronously in the effect body only cost a cascading render
    // (react-hooks/set-state-in-effect).
    api
      .getDmHistory(dmTarget.id)
      .then(({ messages }) => {
        if (alive) {
          setDmHistory(messages);
          setDmLoading(false);
        }
      })
      .catch(() => alive && setDmLoading(false));
    return () => {
      alive = false;
    };
  }, [dmTarget?.id]);

  const totalOnline = onlineUsers.length;
  const otherOnline = onlineUsers.filter((u) => u.id !== me.id);
  // [HORIZON 08] Each flow's ceiling follows the tier currently selected.
  const createSealUnlocked = sealsUnlockedFor(
    legacy.statsByDifficulty,
    difficulty,
  );
  const soloSealUnlocked = sealsUnlockedFor(
    legacy.statsByDifficulty,
    soloDifficulty,
  );
  const dailyCfg = daily ? difficultyConfig(daily.difficulty) : null;

  return (
    <div className="pm-canvas flex h-[100dvh] min-h-0 w-full flex-col overflow-hidden">
      <HarborBackdrop variant="quiet" />

      {/* Top bar */}
      <header className="relative z-30 shrink-0 px-3 pt-3 sm:px-5 lg:static">
        <div className="pm-paper mx-auto flex min-h-[58px] w-full max-w-[1400px] flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-2xl px-3 py-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <HarborCrest className="h-9 w-9" />
            <div className="min-w-0">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                <h1 className="pm-serif min-w-0 text-[15px] leading-tight font-semibold tracking-tight">
                  <span className="pm-text-sea">{t("app_name")}</span>
                </h1>
                <span className="pm-seal hidden rounded px-1.5 py-0.5 text-[9px] sm:inline-flex">
                  {t("app_edition")}
                </span>
              </div>
              <p className="text-[11px] leading-tight text-muted-foreground">
                {t("lobby_title")}
              </p>
            </div>
          </div>

          <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
            <Pill tone="emerald" className="hidden md:inline-flex">
              <OnlineDot online={connected && authed} size={8} />
              {connected && authed ? t("online") : t("connecting")}
            </Pill>

            <button
              onClick={() => setCheckInOpen(true)}
              className="pm-pressable relative rounded-full"
              title={t("daily_check_in")}
              aria-label={t("daily_check_in")}
            >
              <Pill tone="amber">
                <Gift className="h-3 w-3" />
                <span className="hidden sm:inline">{t("daily_check_in")}</span>
              </Pill>
              {checkIn.canClaimToday && (
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-card" />
              )}
            </button>

            <button
              onClick={() => setLegacyOpen(true)}
              className="pm-pressable rounded-full"
              title={t("captains_legacy")}
              aria-label={t("captains_legacy")}
            >
              <Pill tone="gold">
                <Star className="h-3 w-3" />{" "}
                {locale === "zh" ? "名望" : "Renown"}{" "}
                {renownProgress(legacy.renownXP).level}
              </Pill>
            </button>

            {isStaff(me.role) && (
              <Link
                href="/admin"
                className="pm-pressable rounded-full"
                title={t("harbor_office")}
                aria-label={t("harbor_office")}
              >
                <Pill tone="rose">
                  <ShieldCheck className="h-3 w-3" />
                  <span className="hidden md:inline">{t("harbor_office")}</span>
                </Pill>
              </Link>
            )}

            <div className="flex min-w-0 items-center gap-1.5 border-l border-foreground/10 pl-2">
              {/* The language lives with the captain's own controls rather
                  than in the row of harbor actions, where it interrupted
                  the run of shared pills. */}
              <LocaleToggle />
              <Avatar hue={me.avatarHue} name={me.displayName} size={30} ring />
              <div className="hidden min-w-0 leading-tight sm:block">
                <div className="max-w-[9rem] text-[12.5px] font-semibold pm-wrap">
                  {me.displayName}
                </div>
                <div className="max-w-[9rem] text-[11px] text-muted-foreground pm-wrap">
                  @{me.username}
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-full"
                onClick={onLogout}
                title={t("sign_out")}
                aria-label={t("sign_out")}
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Body */}
      <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1400px] flex-1 flex-col gap-2 overflow-hidden px-3 pt-2 pb-3 sm:gap-3 sm:px-5 sm:pt-3 sm:pb-4">
        {/* A short spoken welcome, with the two things a captain actually came
            here to do kept together and always visible. */}
        <div className="flex shrink-0 flex-wrap items-end justify-between gap-x-3 gap-y-2 px-1">
          <div className="min-w-0">
            <p className="pm-kicker hidden sm:block">{t("lobby_title")}</p>
            <h2 className="pm-serif mt-0.5 text-[1.25rem] leading-tight font-semibold tracking-tight text-foreground pm-balance sm:text-[1.5rem] lg:text-[1.7rem]">
              {locale === "zh"
                ? `一帆风顺，${me.displayName}。`
                : `Fair winds, ${me.displayName}.`}
            </h2>
            <p className="mt-1 hidden max-w-[42rem] text-[13px] leading-relaxed text-muted-foreground lg:block">
              {locale === "zh"
                ? "选择一个开放的港口，或自己开设一个并邀请船队。"
                : "Pick an open harbor, or chart one of your own and invite the crew."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setSoloError(null);
                setSoloName(
                  (n) =>
                    n ||
                    (locale === "zh"
                      ? `${me.displayName}的航程`
                      : `${me.displayName}'s Voyage`),
                );
                setSoloOpen(true);
              }}
              className="h-8 rounded-xl border-amber-600/30 px-2.5 text-[12px] text-amber-800 hover:bg-amber-500/[0.08] dark:text-amber-200 sm:h-9 sm:px-3.5 sm:text-sm"
              title={t("solo_horizon")}
            >
              <Compass className="size-4" /> {t("sail_alone")}
            </Button>
            <Button
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
              className="h-8 rounded-xl px-2.5 text-[12px] sm:h-9 sm:px-3.5 sm:text-sm"
            >
              <Plus className="size-4" /> {t("chart_harbor")}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setJoinError(null);
                setJoinOpen(true);
              }}
              className="h-8 rounded-xl px-2.5 text-[12px] sm:h-9 sm:px-3.5 sm:text-sm"
            >
              <KeyRound className="size-4" /> {t("join_harbor")}
            </Button>
          </div>
        </div>

        <AgeBanner />

        <Tabs
          defaultValue="harbors"
          className="pm-fit flex min-h-0 flex-1 flex-col gap-2.5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] lg:grid-rows-[minmax(180px,34%)_minmax(0,1fr)] lg:gap-3 lg:overflow-hidden"
        >
          <TabsList className="grid h-9 w-full shrink-0 grid-cols-3 border-border bg-card/65 text-muted-foreground shadow-[0_2px_10px_-8px_oklch(0.3_0.04_80/0.25)] backdrop-blur-sm lg:hidden">
            <TabsTrigger
              value="harbors"
              className="data-[state=active]:text-primary"
            >
              <Ship className="size-3.5" /> {t("open_harbors")}
            </TabsTrigger>
            <TabsTrigger
              value="crew"
              className="data-[state=active]:text-primary"
            >
              <Users className="size-3.5" /> {t("captains")}
            </TabsTrigger>
            <TabsTrigger
              value="chat"
              className="data-[state=active]:text-primary"
            >
              <MessageCircle className="size-3.5" /> {t("chat")}
            </TabsTrigger>
          </TabsList>

          {/* Open harbors */}
          <TabsContent
            value="harbors"
            forceMount
            className="min-h-0 flex-1 data-[state=inactive]:hidden lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:block! lg:h-full"
          >
            <section className="pm-paper relative flex h-full min-h-0 flex-col overflow-hidden rounded-[1.35rem] p-3 sm:p-4">
              <PanelHeading
                className="relative z-10"
                icon={Ship}
                title={t("open_harbors")}
                subtitle={t("every_berth")}
                action={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-full"
                    onClick={refreshRooms}
                    disabled={loadingRooms}
                    title={t("refresh_harbors")}
                    aria-label={t("refresh_harbors")}
                  >
                    <RefreshCw
                      className={cn("h-4 w-4", loadingRooms && "animate-spin")}
                    />
                  </Button>
                }
              />

              {/* [HORIZON 10] The day's voyage, kept at the head of the
                  harbor list: one attempt, the same waters for everyone. */}
              {daily && dailyCfg && (
                <div
                  data-daily-card
                  className="relative z-10 mt-2.5 shrink-0 rounded-2xl border border-amber-600/25 bg-amber-500/[0.06] p-2.5 dark:bg-amber-500/[0.05]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[9.5px] font-semibold tracking-wide text-amber-800 uppercase dark:text-amber-300">
                        <CalendarDays className="h-3 w-3" /> {t("daily_voyage")}
                      </div>
                      <div className="mt-0.5 text-[13px] leading-tight font-semibold pm-wrap">
                        {dailyDateLabel(daily.dayKey, locale)} · {dailyCfg.icon}{" "}
                        {tn(dailyCfg, "name", locale)}
                      </div>
                      <div className="mt-0.5 text-[11px] leading-snug text-muted-foreground pm-wrap">
                        {daily.origin.icon} {tn(daily.origin, "name", locale)} ·{" "}
                        {tn(daily.origin, "rule", locale)}
                      </div>
                    </div>
                    <Pill tone="gold">
                      {locale === "zh" ? "仅此一次" : "One attempt"}
                    </Pill>
                  </div>
                  {daily.firstAssessment && (
                    <div className="mt-1.5 rounded-lg bg-card/45 px-2 py-1.5 text-[10.5px] leading-snug text-foreground/85 pm-wrap">
                      <b className="font-semibold">
                        ⚖️{" "}
                        {locale === "zh"
                          ? `首次朝廷考核，第 ${daily.firstAssessment.round} 回合：`
                          : `First Assessment, Round ${daily.firstAssessment.round}:`}
                      </b>{" "}
                      {locale === "zh"
                        ? (daily.firstAssessment.descriptionZh ??
                          daily.firstAssessment.description)
                        : daily.firstAssessment.description}
                      <span className="text-muted-foreground">
                        {" "}
                        · {daily.firstAssessment.edict.icon}{" "}
                        {tn(daily.firstAssessment.edict, "name", locale)}
                      </span>
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {daily.canStart ? (
                      <Button
                        size="sm"
                        variant="amber"
                        onClick={startDaily}
                        disabled={dailyBusy}
                        className="h-7 rounded-lg px-2.5 text-[11px]"
                      >
                        {dailyBusy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <>
                            <Compass className="h-3 w-3" />{" "}
                            {locale === "zh"
                              ? "驶向今日航程"
                              : "Sail Today's Voyage"}
                          </>
                        )}
                      </Button>
                    ) : daily.canResume ? (
                      <Button
                        size="sm"
                        variant="amber"
                        onClick={resumeDaily}
                        disabled={dailyBusy}
                        className="h-7 rounded-lg px-2.5 text-[11px]"
                      >
                        {dailyBusy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <>
                            <Compass className="h-3 w-3" />{" "}
                            {daily.completed
                              ? t("review_ending")
                              : t("resume_voyage")}
                          </>
                        )}
                      </Button>
                    ) : (
                      <span className="text-[10.5px] leading-snug text-muted-foreground pm-wrap">
                        {locale === "zh"
                          ? "今日航程已经驶完，新的一段会在世界标准时间零点到来。"
                          : "Today's voyage has been sailed. A new one comes at the next UTC day."}
                      </span>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDailyBoardOpen(true)}
                      className="h-7 rounded-lg px-2 text-[11px]"
                    >
                      <Trophy className="h-3 w-3" />{" "}
                      {locale === "zh" ? "榜单" : "Board"}
                    </Button>
                    {daily.progress && (
                      <span className="text-[10px] text-muted-foreground">
                        {locale === "zh"
                          ? `已过 ${daily.progress.legsCleared} 个航段 · ${daily.progress.reputation} 声望`
                          : `${daily.progress.legsCleared} leg${daily.progress.legsCleared === 1 ? "" : "s"} · ${daily.progress.reputation} Reputation`}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <SectionLabel
                className="relative z-10 mt-3.5 mb-2 shrink-0 border-b border-foreground/[0.07] pb-2"
                trailing={
                  <span>
                    {locale === "zh"
                      ? `${rooms.length} 座开放`
                      : `${rooms.length} open`}
                  </span>
                }
              >
                {locale === "zh" ? "潮上港口" : "Harbors on the tide"}
              </SectionLabel>

              {/* [MANIFEST 17: Quick Start Match] An opt in queue beside the
                  public harbor list, never replacing it. */}
              <div
                data-quick-start={quickStart}
                className="relative z-10 mb-2 flex min-w-0 shrink-0 flex-wrap items-center gap-2 rounded-xl border border-tide/20 bg-tide/[0.05] px-2.5 py-2"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-tide/10 text-tide">
                  <Compass className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1 basis-[10rem]">
                  <p className="text-[12px] leading-tight font-semibold">
                    {t("quick_start")}
                  </p>
                  <p
                    aria-live="polite"
                    className="mt-0.5 text-[10.5px] leading-snug text-muted-foreground pm-wrap"
                  >
                    {quickStart === "waiting"
                      ? t("quick_start_waiting")
                      : t("quick_start_hint")}
                  </p>
                </div>
                {quickStart === "waiting" ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => cancelQuickStart()}
                    className="h-7 shrink-0 rounded-lg px-2.5 text-[11px]"
                  >
                    {t("cancel")}
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="tide"
                    onClick={() => void startQuickStart()}
                    disabled={quickStart === "busy" || joining !== null}
                    className="h-7 shrink-0 rounded-lg px-2.5 text-[11px]"
                  >
                    {quickStart === "busy" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <>
                        <Users className="h-3 w-3" /> {t("quick_start")}
                      </>
                    )}
                  </Button>
                )}
              </div>

              <div
                className={cn(
                  "pm-scroll relative z-10 -mx-1 min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-1 pb-1",
                  rooms.length === 0
                    ? "flex items-center justify-center"
                    : "space-y-2",
                )}
              >
                {loadingRooms && rooms.length === 0 ? (
                  <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />{" "}
                    {locale === "zh"
                      ? "正在眺望海平线…"
                      : "Scanning the horizon…"}
                  </div>
                ) : rooms.length === 0 ? (
                  <div className="flex w-full flex-col items-center gap-3 px-2 py-2 text-center sm:flex-row sm:items-center sm:px-3 sm:text-left lg:flex-col lg:px-4 lg:py-10 lg:text-center">
                    <span className="pm-grad-primary grid size-10 shrink-0 place-items-center rounded-xl text-primary-foreground shadow-[0_3px_10px_-6px_oklch(0.33_0.07_168/0.4)] lg:size-12 lg:rounded-2xl">
                      <Anchor className="size-5 lg:size-6" />
                    </span>
                    <div className="min-w-0 flex-1 lg:flex-none">
                      <p className="pm-serif text-base font-semibold">
                        {roomsError
                          ? locale === "zh"
                            ? "暂时无法联络港务清单"
                            : "Could not reach harbor listings"
                          : locale === "zh"
                            ? "潮上暂无港口"
                            : "No harbors on the tide"}
                      </p>
                      <p className="mt-0.5 max-w-xs text-[12px] leading-relaxed text-muted-foreground pm-balance sm:max-w-none lg:max-w-xs">
                        {roomsError
                          ? locale === "zh"
                            ? "请检查网络连接后点击刷新重试。"
                            : "Check your connection and press Refresh to try again."
                          : locale === "zh"
                            ? "率先开设一座港口，下一位船长到来时便会看见它泊在这里。"
                            : "Be the first to chart one, and the next captain to arrive will see it waiting here."}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      className="shrink-0"
                      onClick={() => {
                        if (roomsError) {
                          void refreshRooms();
                        } else {
                          setCreateError(null);
                          setCreateOpen(true);
                        }
                      }}
                    >
                      {roomsError ? (
                        <>
                          <RefreshCw className="size-3.5" />{" "}
                          {locale === "zh" ? "重试" : "Retry"}
                        </>
                      ) : (
                        <>
                          <Plus className="size-3.5" /> {t("chart_harbor")}
                        </>
                      )}
                    </Button>
                  </div>
                ) : (
                  rooms.map((room) => {
                    const isMember = room.members.some((m) => m.id === me.id);
                    const locked = room.started && !isMember;
                    const roomTide = difficultyConfig(room.difficulty);
                    return (
                      <motion.div
                        key={room.id}
                        layout
                        className="group flex min-w-0 flex-wrap items-center gap-2.5 rounded-2xl border border-foreground/[0.07] bg-card/55 p-2.5 transition-[background-color,border-color,box-shadow] hover:border-foreground/[0.12] hover:bg-card/90 hover:shadow-[0_10px_24px_-18px_oklch(0.2_0.04_215/0.5)] sm:p-3"
                      >
                        <div className="pm-grad-primary grid size-10 shrink-0 place-items-center rounded-xl text-primary-foreground shadow-[0_3px_9px_-6px_oklch(0.33_0.07_168/0.4)]">
                          <Ship className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1 basis-[min(100%,13rem)]">
                          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                            <span className="min-w-0 text-[14px] leading-tight font-semibold pm-wrap">
                              {localizeServerText(
                                normalizeRoomName(room.name),
                                locale,
                              )}
                            </span>
                            <Pill tone="sea">
                              {roomTide.icon} {tn(roomTide, "badge", locale)}
                            </Pill>
                            {room.host.id === me.id && (
                              <Pill tone="gold">{t("host_badge")}</Pill>
                            )}
                            {!room.isPublic && (
                              <Pill tone="amber">
                                {locale === "zh" ? "私密" : "Private"}
                              </Pill>
                            )}
                            {room.mode === "horizon" && (
                              <Pill tone="gold">
                                <Compass className="h-3 w-3" />{" "}
                                {locale === "zh" ? "远洋" : "Horizon"}
                              </Pill>
                            )}
                            {room.seal > 0 && (
                              <Pill tone="amber">
                                {locale === "zh" ? "玉印" : "Seal"}{" "}
                                {sealRoman(room.seal)}
                              </Pill>
                            )}
                            {room.sharedChart && (
                              <Pill tone="sea">
                                {locale === "zh"
                                  ? "共享海图"
                                  : "Shared Sea Chart"}
                              </Pill>
                            )}
                            {room.dailyKey && (
                              <Pill tone="gold">
                                <CalendarDays className="h-3 w-3" />{" "}
                                {locale === "zh" ? "每日" : "Daily"}
                              </Pill>
                            )}
                            {room.started && (
                              <Pill tone="sea">
                                {locale === "zh" ? "航行中" : "Sailing"}
                              </Pill>
                            )}
                          </div>
                          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] leading-snug text-muted-foreground">
                            <span className="pm-wrap">
                              {locale === "zh"
                                ? `房主：${room.host.displayName}`
                                : `Hosted by ${room.host.displayName}`}
                            </span>
                            <span aria-hidden>·</span>
                            <span className="rounded bg-foreground/[0.045] px-1 py-0.5 font-mono tracking-[0.08em]">
                              {room.code}
                            </span>
                            <span aria-hidden>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3 w-3" /> {room.memberCount}
                            </span>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => enterRoom(room)}
                          disabled={joining === room.id || locked}
                          title={
                            locked ? t("already_sailed") : t("enter_harbor")
                          }
                          className="ml-auto h-8 shrink-0 rounded-lg px-3"
                        >
                          {joining === room.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : locked ? (
                            t("locked")
                          ) : (
                            <>
                              {t("enter_harbor")}{" "}
                              <ArrowRight className="h-3.5 w-3.5" />
                            </>
                          )}
                        </Button>
                      </motion.div>
                    );
                  })
                )}
              </div>
            </section>
          </TabsContent>

          {/* The crew rail: who is about, and the two ways to talk to them. */}
          <TabsContent
            value="crew"
            forceMount
            className="min-h-0 flex-1 data-[state=inactive]:hidden lg:col-start-2 lg:row-start-1 lg:block! lg:h-full"
          >
            <div className="pm-paper flex h-full min-h-0 flex-col overflow-hidden rounded-[1.35rem] p-2.5">
              <div className="mb-2 flex min-w-0 items-center justify-between gap-2 px-1 pt-0.5">
                <h3 className="flex min-w-0 items-center gap-2 text-[13px] font-semibold">
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-primary/15 bg-primary/[0.08] text-primary">
                    <Users className="h-3.5 w-3.5" />
                  </span>
                  <span className="pm-wrap">{t("captains_online")}</span>
                </h3>
                <Pill tone="emerald">
                  <OnlineDot online size={8} /> {totalOnline}
                </Pill>
              </div>
              <ScrollArea className="min-h-0 flex-1">
                {onlineUsers.length === 0 ? (
                  <EmptyState
                    title={
                      connected
                        ? t("no_captains_about")
                        : t("connecting_harbor")
                    }
                    hint={
                      connected
                        ? t("open_browser_hint")
                        : t("harbor_master_checking")
                    }
                    className="h-full"
                  />
                ) : (
                  <div className="space-y-1 px-0.5 pb-1">
                    {onlineUsers.map((u) => {
                      const isMe = u.id === me.id;
                      const otherLegacy = otherLegacies[u.id];
                      return (
                        <button
                          key={u.id}
                          onClick={() => !isMe && openDm(u)}
                          disabled={isMe}
                          className={cn(
                            "flex w-full min-w-0 items-center gap-2.5 rounded-xl border p-2 text-left transition-colors",
                            isMe
                              ? "cursor-default border-transparent opacity-65"
                              : "border-transparent hover:border-foreground/[0.07] hover:bg-card/70",
                          )}
                        >
                          <div className="relative shrink-0">
                            <Avatar
                              hue={u.avatarHue}
                              name={u.displayName}
                              size={28}
                            />
                            <OnlineDot
                              online
                              size={8}
                              className="absolute -right-0.5 -bottom-0.5 rounded-full ring-2 ring-card"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[12.5px] leading-tight font-semibold pm-wrap">
                              {u.displayName}{" "}
                              {isMe && (
                                <span className="text-[10px] font-normal text-muted-foreground">
                                  {locale === "zh" ? "（你）" : "(you)"}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] leading-snug text-muted-foreground pm-wrap">
                              {u.roomId ? t("in_harbor") : t("in_lobby")}
                            </div>
                          </div>
                          {otherLegacy && (
                            <Pill tone="gold" className="shrink-0">
                              <Star className="h-3 w-3" />{" "}
                              {renownProgress(otherLegacy.renownXP).level}
                            </Pill>
                          )}
                          {!isMe && (
                            <MessageCircle className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </ScrollArea>
            </div>
          </TabsContent>

          <TabsContent
            value="chat"
            forceMount
            className="min-h-0 flex-1 data-[state=inactive]:hidden lg:col-start-2 lg:row-start-2 lg:block! lg:h-full"
          >
            {/* Harbor and direct channels */}
            <Tabs
              value={chatTab}
              onValueChange={(v) => setChatTab(v as "harbor" | "direct")}
              className="pm-paper flex h-full min-h-0 flex-col overflow-hidden rounded-[1.35rem]"
            >
              <TabsList className="m-2 mb-0 grid grid-cols-2">
                <TabsTrigger value="harbor">
                  <MessageCircle className="mr-1.5 h-3.5 w-3.5" />{" "}
                  {locale === "zh" ? "港口" : "Harbor"}
                </TabsTrigger>
                <TabsTrigger value="direct">
                  <MessageCircle className="mr-1.5 h-3.5 w-3.5" />{" "}
                  {locale === "zh" ? "私信" : "Direct"}
                </TabsTrigger>
              </TabsList>
              <TabsContent
                value="harbor"
                className="mt-0 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
              >
                {lobbyLoading ? (
                  <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />{" "}
                    {locale === "zh" ? "加载中…" : "Loading…"}
                  </div>
                ) : (
                  <div className="flex min-h-0 flex-1 flex-col">
                    <ChatPanel
                      socket={socket}
                      me={me}
                      mode="lobby"
                      initialMessages={lobbyMessages}
                      className="flex-1"
                    />
                  </div>
                )}
              </TabsContent>
              <TabsContent
                value="direct"
                className="mt-0 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
              >
                {dmTarget ? (
                  <>
                    <div className="flex min-w-0 shrink-0 items-center gap-2 border-b border-foreground/[0.08] px-3 py-2">
                      <Avatar
                        hue={dmTarget.avatarHue}
                        name={dmTarget.displayName}
                        size={24}
                      />
                      <span className="min-w-0 flex-1 text-[11.5px] leading-snug text-muted-foreground pm-wrap">
                        {locale === "zh" ? "私信" : "Direct"} /{" "}
                        {dmTarget.displayName}
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 shrink-0 rounded-lg px-2 text-[11px]"
                        onClick={() => setDmTarget(null)}
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" />{" "}
                        {locale === "zh" ? "更换" : "Change"}
                      </Button>
                    </div>
                    {dmLoading ? (
                      <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />{" "}
                        {locale === "zh" ? "加载中…" : "Loading…"}
                      </div>
                    ) : (
                      <div className="flex min-h-0 flex-1 flex-col">
                        <ChatPanel
                          socket={socket}
                          me={me}
                          mode="dm"
                          other={dmTarget}
                          initialMessages={dmHistory}
                          className="flex-1"
                        />
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex min-h-0 flex-1 flex-col">
                    <div className="border-b border-foreground/[0.08] px-3 py-2 text-[11.5px] leading-snug text-muted-foreground">
                      {locale === "zh"
                        ? "选择一位船长私下交谈"
                        : "Pick a captain to message privately"}
                    </div>
                    <ScrollArea className="min-h-0 flex-1">
                      {otherOnline.length === 0 ? (
                        <EmptyState
                          title={
                            locale === "zh"
                              ? "暂无其他船长"
                              : "No other captains about"
                          }
                          hint={
                            locale === "zh"
                              ? "他们上线后会出现在这里。"
                              : "They will appear here as soon as they come online."
                          }
                          className="h-full"
                        />
                      ) : (
                        <div className="space-y-1 p-2">
                          {otherOnline.map((u) => (
                            <button
                              key={u.id}
                              onClick={() => openDm(u)}
                              className="pm-pressable flex w-full min-w-0 items-center gap-2.5 rounded-xl border border-transparent p-2 text-left hover:border-foreground/[0.07] hover:bg-card/70"
                            >
                              <Avatar
                                hue={u.avatarHue}
                                name={u.displayName}
                                size={28}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-[12.5px] font-semibold pm-wrap">
                                  {u.displayName}
                                </div>
                                <div className="text-[11px] text-muted-foreground pm-wrap">
                                  {u.roomId ? t("in_harbor") : t("in_lobby")}
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </ScrollArea>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </TabsContent>
        </Tabs>
      </main>

      {/* Chart a harbor */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setCreateError(null);
        }}
      >
        <DialogContent className="pm-chart-dialog sm:max-w-[40rem]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5">
              <span className="pm-grad-primary grid size-8 place-items-center rounded-lg text-primary-foreground">
                <Compass className="h-4 w-4" />
              </span>
              {locale === "zh" ? "开设新港口" : "Chart a New Harbor"}
            </DialogTitle>
            <DialogDescription>
              {locale === "zh"
                ? "为港口取名、选择水域，并决定谁可登船。"
                : "Name the harbor, choose its waters, and decide who may come aboard."}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              createRoom();
            }}
            className="pm-chart-form flex flex-col gap-3.5"
          >
            <div className="pm-chart-name">
              <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
                <Label
                  className="text-[13px] font-semibold"
                  htmlFor="harbor-name"
                >
                  {locale === "zh" ? "港口名称" : "Harbor Name"}
                </Label>
                <span className="text-[11px] text-muted-foreground">
                  {locale === "zh" ? "最多40个字符" : "Up to 40 characters"}
                </span>
              </div>
              <Input
                id="harbor-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={
                  locale === "zh" ? "例如：丝路首航" : "e.g. Silk Run, Voyage 1"
                }
                maxLength={40}
                autoFocus
              />
            </div>

            <div className="pm-chart-public pm-inner flex items-start justify-between gap-3 rounded-xl p-2.5">
              <div className="min-w-0">
                <Label
                  htmlFor="harbor-public"
                  className="cursor-pointer text-[13px] font-semibold"
                >
                  {locale === "zh" ? "公开港口" : "Public harbor"}
                </Label>
                <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                  {locale === "zh"
                    ? "公开港口对所有船长可见；私密港口需凭六位代码进入。"
                    : "Listed for every captain; private harbors need a six character code."}
                </p>
              </div>
              <Switch
                checked={isPublic}
                onCheckedChange={setIsPublic}
                id="harbor-public"
                className="mt-0.5"
              />
            </div>

            {/* [HORIZON 01] Which voyage this harbor sails. */}
            <div className="pm-chart-mode">
              <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
                <Label className="text-[13px] font-semibold">
                  {locale === "zh" ? "航程" : "Voyage"}
                </Label>
                <span className="text-[11px] text-muted-foreground">
                  {locale === "zh" ? "本次航程固定" : "Fixed for this voyage"}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {[
                  {
                    id: "classic" as const,
                    icon: "⚓",
                    name: t("classic_name"),
                    desc: t("classic_desc"),
                  },
                  {
                    id: "horizon" as const,
                    icon: "⚖️",
                    name: t("horizon_name"),
                    desc: t("horizon_desc"),
                  },
                ].map((m) => {
                  const active = mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMode(m.id)}
                      aria-pressed={active}
                      className={cn(
                        "min-w-0 cursor-pointer rounded-xl border p-2.5 text-left transition-[border-color,background-color,box-shadow,transform] hover:-translate-y-0.5",
                        active
                          ? "border-primary/45 bg-primary/[0.09] shadow-[0_0_0_1px_oklch(0.55_0.1_172_/_0.2)]"
                          : "border-foreground/[0.09] bg-card/50 hover:border-foreground/20",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span>{m.icon}</span>
                        <span className="min-w-0 text-[12px] font-semibold pm-wrap">
                          {m.name}
                        </span>
                      </div>
                      <p className="pm-create-tagline mt-1 text-[11px] leading-snug text-muted-foreground pm-wrap">
                        {m.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <WatersSelector
              className="pm-chart-waters"
              difficulty={difficulty}
              locale={locale}
              onSelect={(key) => {
                setDifficulty(key);
                setCreateSeal((s) =>
                  Math.min(s, sealsUnlockedFor(legacy.statsByDifficulty, key)),
                );
              }}
            />

            {/* [HORIZON 08] A Jade Seal is a Horizon Voyage setting, so it
                appears only once that voyage is chosen. */}
            {mode === "horizon" && (
              <>
                <SealPicker
                  className="pm-chart-seal pm-seal-split"
                  selected={createSeal}
                  onSelect={setCreateSeal}
                  unlocked={createSealUnlocked}
                  disabled={busy}
                />
                {/* [HORIZON 10] One Sea Chart for the whole harbor. */}
                <div className="pm-chart-shared pm-inner flex items-start justify-between gap-3 rounded-xl p-2.5">
                  <div className="min-w-0">
                    <Label
                      htmlFor="harbor-shared-chart"
                      className="cursor-pointer text-[13px] font-semibold"
                    >
                      {locale === "zh" ? "共享海图" : "Shared Sea Chart"}
                    </Label>
                    <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                      {locale === "zh"
                        ? "所有船长勘测相同的港口与见闻；市场与订单仍各自独立。"
                        : "Every captain charts the same ports and Tidings; markets stay personal."}
                    </p>
                  </div>
                  <Switch
                    checked={createSharedChart}
                    onCheckedChange={setCreateSharedChart}
                    id="harbor-shared-chart"
                    className="mt-0.5"
                  />
                </div>
              </>
            )}

            <AnimatePresence initial={false}>
              {createError != null && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="pm-chart-error overflow-hidden"
                >
                  <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.07] px-3 py-2 text-[12px] leading-relaxed text-rose-700 dark:text-rose-300 pm-wrap">
                    {apiErrorText(
                      createError,
                      locale,
                      uiString("failed_chart", "en"),
                      uiString("failed_chart", "zh"),
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="pm-chart-actions flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setCreateOpen(false)}
              >
                {t("cancel")}
              </Button>
              <Button type="submit" disabled={busy || !newName.trim()}>
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Plus className="h-4 w-4" /> {t("chart_harbor")}
                  </>
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* [HORIZON 01] Sail Alone: a private, one seat Horizon Voyage. */}
      <Dialog
        open={soloOpen}
        onOpenChange={(open) => {
          setSoloOpen(open);
          if (!open) setSoloError(null);
        }}
      >
        <DialogContent className="pm-solo-dialog sm:max-w-[52rem]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5">
              <span className="pm-grad-gold grid size-8 place-items-center rounded-lg text-[oklch(0.25_0.05_72)]">
                <Compass className="h-4 w-4" />
              </span>
              {locale === "zh" ? "独自启航" : "Sail Alone"}
            </DialogTitle>
            <DialogDescription>
              {locale === "zh"
                ? "一位船长的私密远洋航程：没有其他船长，无需等待，也没有海上霸主头衔。"
                : "A private Horizon Voyage for one captain, with no waiting and no Sea Master crown."}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              createSoloRoom();
            }}
            className="pm-solo-form flex flex-col gap-3.5"
          >
            <div className="pm-solo-name">
              <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
                <Label
                  className="text-[13px] font-semibold"
                  htmlFor="solo-name"
                >
                  {locale === "zh" ? "航程名称" : "Voyage Name"}
                </Label>
                <span className="text-[11px] text-muted-foreground">
                  {locale === "zh" ? "最多40个字符" : "Up to 40 characters"}
                </span>
              </div>
              <Input
                id="solo-name"
                value={soloName}
                onChange={(e) => setSoloName(e.target.value)}
                placeholder={
                  locale === "zh" ? "例如：漫漫丝路" : "e.g. The Long Silk Road"
                }
                maxLength={40}
                autoFocus
              />
            </div>

            <div className="pm-solo-note pm-inner rounded-xl px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
              {locale === "zh" ? (
                <>
                  ⚖️ <b className="text-foreground">朝廷考核</b>
                  在每段航程末结算。 🏺{" "}
                  <b className="text-foreground">玉制珍玩</b>持续整段航程。
                  独行船长无借贷、资助或同舟投资。
                </>
              ) : (
                <>
                  ⚖️ <b className="text-foreground">Imperial Assessments</b>{" "}
                  fall due each leg. 🏺{" "}
                  <b className="text-foreground">Jade Curios</b> last the whole
                  voyage. No loans, backing, or Convoy Ventures.
                </>
              )}
            </div>

            <WatersSelector
              className="pm-solo-waters"
              difficulty={soloDifficulty}
              locale={locale}
              onSelect={(key) => {
                setSoloDifficulty(key);
                setSoloSeal((s) =>
                  Math.min(s, sealsUnlockedFor(legacy.statsByDifficulty, key)),
                );
              }}
            />

            {/* [HORIZON 09] A Horizon Voyage starts without the Renown Gold
                bonus; Renown unlocks content instead. The preview has to
                match the purse the engine actually opens with. */}
            <OriginPicker
              className="pm-solo-origin"
              selected={soloOrigin}
              onSelect={setSoloOrigin}
              renownLevel={legacy.renownLevel}
              funds={
                difficultyConfig(soloDifficulty).startingGold -
                sealStartingGoldPenalty(soloSeal)
              }
            />

            {/* [HORIZON 08] A solo captain can add a Jade Seal to the chosen
                tier. Seal VI's lighter purse is already reflected in the
                origin preview above. */}
            <SealPicker
              className="pm-solo-seal"
              selected={soloSeal}
              onSelect={setSoloSeal}
              unlocked={soloSealUnlocked}
              disabled={busy}
            />

            <AnimatePresence initial={false}>
              {soloError != null && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="pm-solo-error overflow-hidden"
                >
                  <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.07] px-3 py-2 text-[12px] leading-relaxed text-rose-700 dark:text-rose-300 pm-wrap">
                    {apiErrorText(
                      soloError,
                      locale,
                      uiString("failed_solo", "en"),
                      uiString("failed_solo", "zh"),
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="pm-solo-actions flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSoloOpen(false)}
              >
                {t("cancel")}
              </Button>
              <Button
                type="submit"
                disabled={busy || !soloName.trim()}
                className="pm-grad-gold text-[oklch(0.25_0.05_72)]"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Ship className="h-4 w-4" />{" "}
                    {locale === "zh" ? "启航" : "Begin Voyage"}
                  </>
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* [HORIZON 10] The day's board: captains this account has sailed
          with, ranked on the same voyage. */}
      <Dialog open={dailyBoardOpen} onOpenChange={setDailyBoardOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-lg border border-amber-600/30 bg-amber-500/[0.12] text-amber-800 dark:text-amber-300">
                <Trophy className="h-4 w-4" />
              </span>
              {locale === "zh" ? "每日榜单" : "The Daily Board"}
            </DialogTitle>
            <DialogDescription>
              {daily
                ? locale === "zh"
                  ? `${dailyDateLabel(daily.dayKey, locale)} · ${dailyCfg ? tn(dailyCfg, "name", locale) : ""} · ${tn(daily.origin, "name", locale)}。按通过航段、声望、金币依次排名。`
                  : `${dailyDateLabel(daily.dayKey, locale)} · ${dailyCfg?.name ?? ""} · ${daily.origin.name}. Ranked by legs cleared, then Reputation, then Gold.`
                : locale === "zh"
                  ? "今日的每日航程。"
                  : "Today's Daily Voyage."}
            </DialogDescription>
          </DialogHeader>
          {daily && (
            <>
              <DailyBoard
                rows={daily.board}
                emptyHint={
                  locale === "zh"
                    ? "今日与你同航过的船长尚未发布成绩。他们在同一天航行后，名字便会出现在这里。"
                    : "No captains you have sailed with have posted a result today. Their names appear here once they sail the same day."
                }
              />
              <p className="text-[10px] leading-snug text-muted-foreground">
                {locale === "zh"
                  ? "当前榜单列出与你同航过的船长，取自你的航程记录。公开榜单将在服务器支持回放后开放。"
                  : "At launch this board names the captains you have sailed with, read from your voyage records. A public board waits for server replay."}
              </p>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Join with a code */}
      <Dialog
        open={joinOpen}
        onOpenChange={(open) => {
          setJoinOpen(open);
          if (!open) setJoinError(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5">
              <span className="pm-grad-gold grid size-8 place-items-center rounded-lg text-[oklch(0.25_0.05_72)]">
                <KeyRound className="h-4 w-4" />
              </span>
              {t("join_harbor")}
            </DialogTitle>
            <DialogDescription>{t("harbor_code_hint")}</DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              joinByCode();
            }}
            className="space-y-4"
          >
            <div>
              <Label
                htmlFor="harbor-code"
                className="mb-1.5 text-[13px] font-semibold"
              >
                {t("harbor_code")}
              </Label>
              <Input
                id="harbor-code"
                value={joinCode}
                onChange={(e) =>
                  setJoinCode(e.target.value.toUpperCase().slice(0, 6))
                }
                placeholder="ABCDEF"
                autoFocus
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                className="h-12 text-center font-mono text-lg tracking-[0.38em] uppercase"
                maxLength={6}
              />
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
                {locale === "zh"
                  ? "代码由六位字母与数字组成，不含空格。"
                  : "Codes use six letters and numbers. Spaces are not part of a code."}
              </p>
            </div>

            <AnimatePresence initial={false}>
              {joinError != null && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.07] px-3 py-2 text-[12px] leading-relaxed text-rose-700 dark:text-rose-300 pm-wrap">
                    {apiErrorText(
                      joinError,
                      locale,
                      uiString("failed_join", "en"),
                      uiString("failed_join", "zh"),
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <Button
              type="submit"
              disabled={busy || joinCode.trim().length !== 6}
              className="h-11 w-full"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Anchor className="h-4 w-4" /> {t("join_it")}
                </>
              )}
            </Button>

            <p className="pm-hand text-center text-[1.05rem] leading-tight text-muted-foreground">
              {locale === "zh"
                ? "好风在船长之间传得很快。"
                : "Good winds travel fast between captains."}
            </p>
          </form>
        </DialogContent>
      </Dialog>

      {/* Captain's Legacy */}
      <Dialog open={legacyOpen} onOpenChange={setLegacyOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-lg border border-amber-600/20 bg-amber-500/[0.12] text-amber-700 dark:text-amber-300">
                <Star className="h-4 w-4" />
              </span>
              {t("captains_legacy")}
            </DialogTitle>
            <DialogDescription>
              {locale === "zh"
                ? "名望伴随此账号在每一座港口、每一段航程中累积。"
                : "Renown carries across every voyage this account ever sails, in any harbor."}
            </DialogDescription>
          </DialogHeader>
          <CaptainLegacyCard
            legacy={legacy}
            className="p-4"
            onOpenAlmanac={() => {
              setLegacyOpen(false);
              setAlmanacOpen(true);
            }}
          />
          <p className="text-[12px] leading-relaxed text-muted-foreground pm-wrap">
            {locale === "zh"
              ? "在经典航程中，名望每高出一级，下一段全新航程启航时便会多得一小笔金币，最多 +60。在远洋航程中，名望改为解锁航海宝鉴的页面与更多船长出身，玉印则沿自己的阶梯逐一开启。无论如何，名望都来自你驶向终局途中积攒的声望，因此只会增长，即使航程以破产告终也不例外。"
              : "In a Classic voyage, each Renown level above the first grants a small Gold bonus at the start of your next fresh voyage, up to +60. In a Horizon Voyage, Renown opens the Almanac's pages and more Captain Origins instead, while the Jade Seals open on their own ladder as you clear each one. Either way it grows from the Reputation you bank on the way to the final round, so it only ever goes up, even on a voyage that ends in bankruptcy."}
          </p>
        </DialogContent>
      </Dialog>

      {/* [HORIZON 09] The Almanac */}
      <AlmanacBook open={almanacOpen} onOpenChange={setAlmanacOpen} />

      {/* Daily Check In */}
      <Dialog open={checkInOpen} onOpenChange={setCheckInOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5">
              <span className="pm-grad-gold grid size-8 place-items-center rounded-lg text-[oklch(0.25_0.05_72)]">
                <Gift className="h-4 w-4" />
              </span>
              {t("daily_check_in")}
            </DialogTitle>
            <DialogDescription>
              {locale === "zh"
                ? "每天领取一份名望奖励。七日周期会从上次离开处继续，即使漏签一天也不重置；领完第七天后重新开始。"
                : "Claim a Renown reward each day. The seven day cycle picks up where you left off, even after a missed day, and restarts once Day 7 is claimed."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
            {checkIn.rewards.map((xp, i) => {
              const day = i + 1;
              const claimed = day <= checkIn.claimedThisCycle;
              const isCurrent = day === checkIn.currentDay;
              return (
                <div
                  key={day}
                  className={cn(
                    "min-w-0 rounded-xl border px-1 py-2 text-center",
                    // A claimed day is spent: it steps back to plain paper
                    // with a gold tick, so today's tile is the one that
                    // stands out.
                    claimed
                      ? "border-foreground/[0.06] bg-foreground/[0.035]"
                      : isCurrent
                        ? "border-amber-600/40 bg-amber-500/[0.12]"
                        : "border-foreground/[0.08] bg-card/45",
                  )}
                >
                  <div className="text-[10.5px] leading-tight text-muted-foreground">
                    {locale === "zh" ? `第${day}天` : `Day ${day}`}
                  </div>
                  <div
                    className={cn(
                      "text-[13.5px] leading-tight font-bold",
                      claimed && "text-muted-foreground",
                    )}
                  >
                    +{xp}
                  </div>
                  <div
                    className={cn(
                      "text-[9.5px] leading-tight",
                      claimed
                        ? "font-semibold text-amber-700 dark:text-amber-300"
                        : "text-muted-foreground",
                    )}
                  >
                    {claimed
                      ? locale === "zh"
                        ? "✓ 已领"
                        : "✓ claimed"
                      : locale === "zh"
                        ? "名望经验"
                        : "XP"}
                  </div>
                </div>
              );
            })}
          </div>

          <Button
            variant="gold"
            className="h-auto min-h-11 w-full rounded-xl px-3 py-2 text-center whitespace-normal"
            disabled={!checkIn.canClaimToday || claiming}
            onClick={claimCheckIn}
          >
            {claiming
              ? locale === "zh"
                ? "领取中…"
                : "Claiming…"
              : checkIn.canClaimToday
                ? locale === "zh"
                  ? `领取第 ${checkIn.currentDay} 天：名望经验 +${checkIn.rewards[checkIn.currentDay - 1]}`
                  : `Claim Day ${checkIn.currentDay}: +${checkIn.rewards[checkIn.currentDay - 1]} Renown XP`
                : locale === "zh"
                  ? "今日已签到，明天再来"
                  : "Checked in today, come back tomorrow"}
          </Button>

          <p className="pm-hand text-center text-[1.05rem] leading-tight text-muted-foreground">
            {locale === "zh"
              ? "港口记得每一位归来的船长。"
              : "The harbor remembers every captain who returns."}
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function WatersSelector({
  difficulty,
  onSelect,
  locale,
  className,
}: {
  difficulty: Difficulty;
  onSelect: (key: Difficulty) => void;
  locale: Locale;
  className?: string;
}) {
  return (
    <div className={className}>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
        <Label className="text-[13px] font-semibold">
          {locale === "zh" ? "水域" : "Waters"}
        </Label>
        <span className="text-[11px] text-muted-foreground">
          {locale === "zh" ? "本次航程固定" : "Fixed for this voyage"}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {DIFFICULTY_ORDER.map((key) => {
          const cfg = DIFFICULTIES[key];
          const active = difficulty === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              aria-pressed={active}
              className={cn(
                "min-w-0 cursor-pointer rounded-xl border p-2.5 text-left transition-[border-color,background-color,box-shadow,transform] hover:-translate-y-0.5",
                active
                  ? "border-primary/45 bg-primary/[0.09] shadow-[0_0_0_1px_oklch(0.55_0.1_172_/_0.2)]"
                  : "border-foreground/[0.09] bg-card/50 hover:border-foreground/20",
              )}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span>{cfg.icon}</span>
                <span className="min-w-0 text-[12px] font-semibold pm-wrap">
                  {tn(cfg, "badge", locale)}
                </span>
              </div>
              <p className="pm-create-tagline mt-1 text-[11px] leading-snug text-muted-foreground pm-wrap">
                {tn(cfg, "tagline", locale)}
              </p>
              <p className="pm-create-rounds mt-1 text-[10.5px] font-semibold tracking-wide text-foreground/65 uppercase">
                {cfg.rounds} {locale === "zh" ? "回合" : "Rounds"}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
