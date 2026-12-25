// =====================================================================
// PortMasters 2: Jade Horizon: REST API helpers (typed fetch wrappers)
// =====================================================================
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
import { localizeServerText } from "@/lib/i18n/serverText";

export type { PublicUser } from "@/lib/publicUser";

// The signed in captain's own record: what other captains see, plus the
// role only they and the admin console are ever told about.
export type SelfUser = PublicUser & { role: Role };

export type RoomSummary = {
  id: string;
  code: string;
  name: string;
  isPublic: boolean;
  started: boolean;
  difficulty: Difficulty;
  // [HORIZON 01] The voyage mode, and whether this is a solo voyage.
  mode: VoyageMode;
  solo: boolean;
  // [HORIZON 07] A solo room's Captain Origin, null everywhere else.
  origin: string | null;
  // [HORIZON 08] The room's Jade Seal, 0 for none.
  seal: number;
  // [HORIZON 10] Whether every captain shares one Sea Chart, and the UTC day
  // key when this room is a Daily Voyage (null otherwise).
  sharedChart: boolean;
  dailyKey: string | null;
  createdAt: string;
  host: PublicUser;
  memberCount: number;
  members: Array<PublicUser & { joinedAt: string }>;
};

// [MANIFEST 17: Quick Start Match] The status returned by the quick start
// queue endpoints. "waiting" while queued, "matched" with the harbor to enter.
type QuickStartStatus =
  | { status: "idle" }
  | { status: "waiting" }
  | { status: "matched"; room: RoomSummary };

// [HORIZON 09] The Almanac's voyage page and its progress counts. The
// catalogue shape itself comes from the shared almanac module, so the client
// and the server can never disagree about an entry's name or unlock level.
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
  // [BILINGUAL] The same schedule lines in Chinese.
  scheduleZh?: string[];
  voyages: AlmanacVoyage[];
};

// [HORIZON 10] Today's Daily Voyage, this captain's one attempt, and the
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

// An API failure carries both tongues. The message field is localized once,
// for a toast that fires and fades, but a form that stays on screen when the
// locale changes redraws the same error through apiErrorText instead.
// status is the HTTP status the server refused with, absent when it never
// answered or answered with something unreadable.
type ApiError = Error & { en: string; zh: string; status?: number };

function apiError(en: string, zh: string, status?: number): ApiError {
  return Object.assign(new Error(currentLocale() === "zh" ? zh : en), {
    en,
    zh,
    status,
  });
}

// The server refused on grounds of authority.
export function isForbidden(err: unknown): boolean {
  return err instanceof Error && (err as Partial<ApiError>).status === 403;
}

export function apiErrorText(
  err: unknown,
  locale: Locale,
  fallbackEn: string,
  fallbackZh: string,
): string {
  if (err && typeof err === "object" && "en" in err && "zh" in err) {
    const e = err as { en: unknown; zh: unknown };
    if (typeof e.en === "string" && typeof e.zh === "string")
      return locale === "zh" ? e.zh : e.en;
  }
  if (err instanceof Error) return err.message;
  return locale === "zh" ? fallbackZh : fallbackEn;
}

async function jfetch<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      credentials: "include",
      headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
      ...init,
    });
  } catch {
    throw apiError(
      "Cannot reach the server. It may be temporarily offline.",
      "无法连接服务器，它可能暂时离线。",
    );
  }
  const text = await res.text();
  let data: { error?: string } | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as { error?: string };
    } catch {
      throw apiError(
        "The server replied in a form this page could not read. Please try again.",
        "服务器返回了无法解析的内容，请再试一次。",
      );
    }
  }
  if (!res.ok) {
    const en = data?.error
      ? data.error
      : `Server error (${res.status}). Please try again later.`;
    const zh = data?.error
      ? localizeServerText(data.error, "zh")
      : `服务器出错了（${res.status}），请稍后再试。`;
    throw apiError(en, zh, res.status);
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
    // [HORIZON 08, 10] A Horizon room's seal and, for multiplayer, whether
    // every captain shares one Sea Chart.
    seal?: number;
    sharedChart?: boolean;
  }) => post<{ room: RoomSummary }>("/api/rooms", body),
  getRoom: (id: string) =>
    jfetch<{ room: RoomSummary; messages: ChatMessage[] }>(`/api/rooms/${id}`),
  // The room this captain is still seated in, or null. Used on page load to
  // put a captain who merely reloaded back aboard instead of stranding them
  // in the Lobby while the harbor waits on their ready vote; see
  // src/app/api/rooms/active/route.ts for why membership, not client state,
  // is the thing asked.
  getActiveRoom: () =>
    jfetch<{ room: RoomSummary | null }>("/api/rooms/active"),
  joinRoomById: (id: string) =>
    post<{ room: RoomSummary }>(`/api/rooms/${id}/join`),
  joinRoomByCode: (code: string) =>
    post<{ room: RoomSummary }>("/api/rooms/join", { code }),
  leaveRoom: (id: string) => post<{ ok: true }>(`/api/rooms/${id}/leave`),
  // [MANIFEST 17: Quick Start Match] Queue for an open public harbor.
  quickStartJoin: () => post<QuickStartStatus>("/api/quickstart"),
  quickStartStatus: () => jfetch<QuickStartStatus>("/api/quickstart"),
  quickStartLeave: () =>
    jfetch<{ ok: true }>("/api/quickstart", { method: "DELETE" }),

  // Game state
  getGameState: (roomId: string) =>
    jfetch<{
      state: string | null;
      checkpoint: {
        currentRound: number;
        currentPhase: string;
        voyageEpoch: number;
      } | null;
      difficulty: Difficulty;
      mode?: VoyageMode;
      solo?: boolean;
      origin?: string | null;
      seal?: number;
      sharedChart?: boolean;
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
  // [MANIFEST 11: Captain's Rival] Head to head line with another captain,
  // only while both are seated in the same harbor.
  getRival: (roomId: string, userId: string) =>
    jfetch<{ rival: RivalStanding | null }>(
      `/api/rivals/${encodeURIComponent(userId)}?roomId=${encodeURIComponent(roomId)}`,
    ),

  // [HORIZON 09] The Almanac: read the whole book, then post the
  // discoveries a game state produced. The server merges them into the
  // account's stored book.
  getAlmanac: () => jfetch<AlmanacResponse>("/api/almanac"),
  discoverAlmanac: (seen: string[], used: string[]) =>
    post<{ ok: true }>("/api/almanac", { seen, used }),

  // [HORIZON 10] The Daily Voyage. GET is safe to poll; POST starts the one
  // attempt and is refused once the day's row exists.
  getDaily: () => jfetch<DailyResponse>("/api/daily"),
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

  // Admin console (see src/lib/admin and the README's admin section).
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
