import type { CaptainLegacySummary } from "@/lib/game/legacy";
import type { RivalStanding } from "@/lib/game/rivalry";
import type { AlmanacEntry } from "@/lib/game/almanac";
import type { CheckInStatus } from "@/lib/game/checkin";
import type { Difficulty, VoyageMode } from "@/lib/game/difficulty";
import type { PublicUser } from "@/lib/publicUser";
import type {
  AdminPlayer,
  BulkOutcome,
  ModerationLogEntry,
} from "@/lib/admin/actions";
import type { BulkAction, Role } from "@/lib/admin/rules";
import type { CaptainFile, ImportReport } from "@/lib/admin/captainFile";
import { currentLocale, type Locale } from "@/lib/i18n";
import type { Words } from "@/lib/i18n/notificationText";
import { localizeServerText } from "@/lib/i18n/serverText";

export type { PublicUser } from "@/lib/publicUser";

export type SelfUser = PublicUser & { role: Role };

export type RoomSummary = {
  id: string;
  code: string;
  name: string;
  isPublic: boolean;
  started: boolean;
  difficulty: Difficulty;
  mode: VoyageMode;
  solo: boolean;
  // A solo room's Captain Origin, null everywhere else.
  origin: string | null;
  // The room's Jade Seal, 0 for none.
  seal: number;
  // Whether every captain shares one Sea Chart, and the UTC day
  // key when this room is a Daily Voyage (null otherwise).
  sharedChart: boolean;
  dailyKey: string | null;
  createdAt: string;
  host: PublicUser;
  memberCount: number;
  members: Array<PublicUser & { joinedAt: string }>;
};

// The status returned by the quick start
// queue endpoints. "waiting" while queued, "matched" with the harbor to enter.
type QuickStartStatus =
  | { status: "idle" }
  | { status: "waiting" }
  | { status: "matched"; room: RoomSummary };

export type AlmanacPageEntry = AlmanacEntry & {
  unlocked: boolean;
  seen: boolean;
  used: boolean;
};

export type AlmanacVoyage = {
  id: string;
  mode: string;
  difficulty: Difficulty;
  seal: number;
  origin: string | null;
  dayKey: string | null;
  rounds: number;
  maxRounds: number;
  legsCleared: number;
  reputation: number;
  gold: number;
  outcome: string | null;
  createdAt: string;
  route: Array<{ round?: number; port?: string }>;
  build: {
    modules?: string[];
    curios?: string[];
    shipLevel?: number;
  };
};

export type AlmanacResponse = {
  renownLevel: number;
  entries: AlmanacPageEntry[];
  counts: { seen: number; used: number; total: number };
  schedule: string[];
  scheduleZh?: string[];
  voyages: AlmanacVoyage[];
};

// Today's Daily Voyage, this captain's one attempt, and the
// board among captains they have sailed with.
type DailyAssessmentPreview = {
  round: number;
  leg: number;
  // One demand, or the two the Uncrowned Emperor chooses from.
  descriptions: string[];
  descriptionsZh: string[];
  edict?: {
    id: string;
    name: string;
    nameZh?: string;
    icon: string;
    desc: string;
    descZh?: string;
  };
  // False for the Uncrowned Emperor, whom no Edict binds.
  edictBinds: boolean;
};

export type DailyBoardRow = {
  userId: string;
  displayName: string;
  username: string;
  avatarHue: number;
  legsCleared: number;
  reputation: number;
  gold: number;
  outcome: string | null;
  completed: boolean;
  rank: number;
  isMe: boolean;
};

export type DailyResponse = {
  dayKey: string;
  label: string;
  difficulty: Difficulty;
  origin: {
    id: string;
    name: string;
    nameZh?: string;
    icon: string;
    loadout: string;
    loadoutZh?: string;
    rule: string;
    ruleZh?: string;
  };
  seedBase: string;
  firstAssessment: DailyAssessmentPreview | null;
  attemptUsed: boolean;
  completed: boolean;
  canStart: boolean;
  canResume: boolean;
  roomId: string | null;
  progress: {
    legsCleared: number;
    reputation: number;
    gold: number;
    outcome: string | null;
    completed: boolean;
  } | null;
  board: DailyBoardRow[];
};

export type ChatMessage = {
  id: string;
  content: string;
  createdAt: string;
  sender: PublicUser;
  recipient?: PublicUser;
};

// Keep both translations for notices that survive a language change.
type ApiError = Error & Words & { status?: number };

function apiError(en: string, zh: string, status?: number): ApiError {
  return Object.assign(new Error(currentLocale() === "zh" ? zh : en), {
    en,
    zh,
    status,
  });
}

export function isForbidden(err: unknown): boolean {
  return err instanceof Error && (err as Partial<ApiError>).status === 403;
}

export function apiErrorWords(err: unknown, fallback: Words): Words {
  if (
    err &&
    typeof err === "object" &&
    "en" in err &&
    typeof err.en === "string" &&
    "zh" in err &&
    typeof err.zh === "string"
  )
    return { en: err.en, zh: err.zh };
  return fallback;
}

export function apiErrorText(
  err: unknown,
  locale: Locale,
  fallbackEn: string,
  fallbackZh: string,
): string {
  return apiErrorWords(err, { en: fallbackEn, zh: fallbackZh })[locale];
}

async function jfetch<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      credentials: "include",
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw apiError(
      "Cannot reach the server. It may be temporarily offline.",
      "无法连接服务器，它可能暂时离线。",
    );
  }
  let data: { error?: unknown } | null;
  try {
    data = await res.json();
  } catch {
    throw apiError(
      "The server replied in a form this page could not read. Please try again.",
      "服务器返回了无法解析的内容，请再试一次。",
      res.ok ? undefined : res.status,
    );
  }
  if (!res.ok) {
    const message = typeof data?.error === "string" ? data.error : "";
    throw apiError(
      localizeServerText(
        message,
        "en",
        `Server error (${res.status}). Please try again later.`,
      ),
      localizeServerText(
        message,
        "zh",
        `服务器出错了（${res.status}），请稍后再试。`,
      ),
      res.status,
    );
  }
  return data as T;
}

function post<T>(url: string, body?: unknown): Promise<T> {
  return jfetch<T>(url, {
    method: "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export const api = {
  // Auth
  me: () => jfetch<{ user: SelfUser | null }>("/api/auth/me"),
  register: (body: {
    username: string;
    password: string;
    displayName?: string;
  }) => post<{ user: SelfUser; expiresAt: string }>("/api/auth/register", body),
  login: (body: { username: string; password: string }) =>
    post<{ user: SelfUser; expiresAt: string }>("/api/auth/login", body),
  logout: () => post<{ ok: true }>("/api/auth/logout"),

  // Rooms
  listRooms: () => jfetch<{ rooms: RoomSummary[] }>("/api/rooms"),
  createRoom: (body: {
    name: string;
    isPublic?: boolean;
    difficulty?: Difficulty;
    mode?: VoyageMode;
    solo?: boolean;
    origin?: string;
    // A Horizon room's seal and, for multiplayer, whether
    // every captain shares one Sea Chart.
    seal?: number;
    sharedChart?: boolean;
  }) => post<{ room: RoomSummary }>("/api/rooms", body),
  getRoom: (id: string) =>
    jfetch<{ room: RoomSummary; messages: ChatMessage[] }>(`/api/rooms/${id}`),
  // Restore an existing seat on reload, including any pending ready vote.
  getActiveRoom: () =>
    jfetch<{ room: RoomSummary | null }>("/api/rooms/active"),
  joinRoomById: (id: string) =>
    post<{ room: RoomSummary }>(`/api/rooms/${id}/join`),
  joinRoomByCode: (code: string) =>
    post<{ room: RoomSummary }>("/api/rooms/join", { code }),
  leaveRoom: (id: string) => post<{ ok: true }>(`/api/rooms/${id}/leave`),
  // Queue for an open public harbor.
  quickStartJoin: () => post<QuickStartStatus>("/api/quickstart"),
  quickStartStatus: () => jfetch<QuickStartStatus>("/api/quickstart"),
  quickStartLeave: () =>
    jfetch<{ ok: true }>("/api/quickstart", {
      method: "DELETE",
      keepalive: true,
    }),

  // Game state
  getGameState: (roomId: string) =>
    jfetch<{
      state: string | null;
      renownLevel: number;
      checkpoint: {
        currentRound: number;
        currentPhase: string;
        voyageEpoch: number;
        fleetStartPenalty?: number;
      } | null;
      difficulty: Difficulty;
      mode?: VoyageMode;
      solo?: boolean;
      origin?: string | null;
      seal?: number;
      sharedChart?: boolean;
      fleetActive: boolean;
      dailyKey?: string | null;
    }>(`/api/game/state?roomId=${roomId}`),
  saveGameState: (roomId: string, data: unknown) =>
    jfetch<{ ok: true; updatedAt: string }>("/api/game/state", {
      method: "PUT",
      body: JSON.stringify({ roomId, data }),
    }),

  // Harbor wide lobby chat
  getLobbyChat: () =>
    jfetch<{ messages: ChatMessage[] }>("/api/messages/lobby"),

  // DMs
  getDmHistory: (otherUserId: string) =>
    jfetch<{ other: PublicUser; messages: ChatMessage[] }>(
      `/api/messages/dm/${otherUserId}`,
    ),

  // Captain's Legacy (persistent Renown, across every voyage the account has played).
  // The current user's own legacy also carries their daily check in status.
  getLegacy: () =>
    jfetch<{ legacy: CaptainLegacySummary; checkIn: CheckInStatus }>(
      "/api/legacy",
    ),
  getLegacyFor: (userId: string) =>
    jfetch<{ legacy: CaptainLegacySummary }>(`/api/legacy/${userId}`),
  getLegaciesFor: (userIds: string[]) =>
    post<{ legacies: Record<string, CaptainLegacySummary> }>(
      "/api/legacy/batch",
      { userIds },
    ),
  // Head to head line with another captain,
  // only while both are seated in the same harbor.
  getRival: (roomId: string, userId: string) =>
    jfetch<{ rival: RivalStanding | null }>(
      `/api/rivals/${encodeURIComponent(userId)}?roomId=${encodeURIComponent(roomId)}`,
    ),

  getAlmanac: () => jfetch<AlmanacResponse>("/api/almanac"),
  discoverAlmanac: (seen: string[], used: string[]) =>
    jfetch<{ ok: true }>("/api/almanac", {
      method: "POST",
      body: JSON.stringify({ seen, used }),
      keepalive: true,
    }),

  // The Daily Voyage. GET is safe to poll; POST starts the one
  // attempt and is refused once the day's row exists.
  getDaily: (dayKey?: string) =>
    jfetch<DailyResponse>(
      dayKey ? `/api/daily?dayKey=${encodeURIComponent(dayKey)}` : "/api/daily",
    ),
  startDaily: () => post<{ room: RoomSummary }>("/api/daily"),

  // Daily check in: claim today's reward. Returns claimed:false (not an
  // error) when today was already claimed, so the caller can just rerender.
  checkIn: () =>
    post<{
      claimed: boolean;
      day?: number;
      xpGained?: number;
      leveledUp?: boolean;
      legacy: CaptainLegacySummary;
      checkIn: CheckInStatus;
    }>("/api/checkin"),

  // Admin console
  admin: {
    status: () =>
      jfetch<{ role: Role; configured: boolean; seatTaken: boolean }>(
        "/api/admin/status",
      ),
    claim: (key: string) =>
      post<{ role: "admin" }>("/api/admin/claim", { key }),
    players: (query: string, page: number) =>
      jfetch<{ players: AdminPlayer[]; total: number; page: number }>(
        `/api/admin/players?q=${encodeURIComponent(query)}&page=${page}`,
      ),
    ban: (id: string, reason: string) =>
      post<{ ok: true }>(`/api/admin/players/${id}/ban`, { reason }),
    unban: (id: string) => post<{ ok: true }>(`/api/admin/players/${id}/unban`),
    setRole: (id: string, role: "moderator" | "player") =>
      post<{ ok: true }>(`/api/admin/players/${id}/role`, { role }),
    remove: (id: string) =>
      jfetch<{ ok: true }>(`/api/admin/players/${id}`, { method: "DELETE" }),
    bulk: (action: BulkAction, ids: string[], reason?: string) =>
      post<BulkOutcome>("/api/admin/players/bulk", { action, ids, reason }),
    log: () => jfetch<{ entries: ModerationLogEntry[] }>("/api/admin/log"),
    clearLog: () =>
      jfetch<{ removed: number }>("/api/admin/log", { method: "DELETE" }),
    // The captain roster, admin only. An import without apply is a preview.
    exportCaptains: () => jfetch<CaptainFile>("/api/admin/players/export"),
    importCaptains: (file: unknown, apply: boolean) =>
      post<ImportReport>("/api/admin/players/import", { file, apply }),
  },
};
