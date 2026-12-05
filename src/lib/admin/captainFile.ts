// =====================================================================
// PortMasters 2: Jade Horizon: the captain roster file
// What the admin's export writes and the import reads back: every
// account's captain name, display name, password hash and Renown level,
// in one JSON document. Pure functions with no database, React or Next
// import, so the console checks a file the moment it is chosen, the
// import route checks it again before anything is written, and the unit
// tests cover both through the same code (see scripts/tests/unit.admin.ts).
//
// Passwords are only ever stored as salted scrypt hashes (see
// src/lib/auth.ts), so the file carries the hash, never the password.
// Written back as it is, the hash signs the captain in with the password
// they already had, on this server or on any other running this game.
//
// Roles and bans are deliberately not in the file. An import creates
// ordinary captains and corrects names and Renown, but it never hands out
// authority and never imposes or lifts a ban; those stay with the
// console's own buttons, where each one is judged and logged on its own.
// =====================================================================
import { levelForRenownXP, xpRequiredForLevel } from "../game/legacy";

export const CAPTAIN_FILE_FORMAT = "portmasters_captains";
export const CAPTAIN_FILE_VERSION = 1;

// Generous for a game of this size, and small enough that a whole file
// lands in well under a second on one SQLite file.
export const CAPTAIN_FILE_LIMIT = 5000;

// The console refuses a chosen file larger than this before reading it.
// A full roster at the limit above is under 2 MB.
export const CAPTAIN_FILE_MAX_BYTES = 5 * 1024 * 1024;

// No captain comes near it: the last title arrives at level 21, and level
// 999 would take about fifty million Renown XP.
export const RENOWN_LEVEL_MAX = 999;

// A badly broken file can fail on every entry. The report names this many
// problems and counts the rest.
export const PROBLEM_REPORT_LIMIT = 50;

// The rules registration applies (src/app/api/auth/register/route.ts), so
// every account the game can create passes, and nothing else does.
const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;
const DISPLAY_NAME_MAX = 24;
// hashPassword's own output: a 16 byte salt and a 64 byte scrypt hash,
// both in lowercase hex, joined by a colon.
const PASSWORD_HASH_PATTERN = /^[0-9a-f]{32}:[0-9a-f]{128}$/;

export type CaptainRecord = {
  username: string;
  displayName: string;
  passwordHash: string;
  renownLevel: number;
};

export type CaptainFile = {
  format: typeof CAPTAIN_FILE_FORMAT;
  version: typeof CAPTAIN_FILE_VERSION;
  // When the file was written. Informational only; the import never reads it.
  exportedAt: string;
  captains: CaptainRecord[];
};

const FILE_FIELDS: readonly string[] = [
  "format",
  "version",
  "exportedAt",
  "captains",
];
const CAPTAIN_FIELDS: readonly string[] = [
  "username",
  "displayName",
  "passwordHash",
  "renownLevel",
];

// Copies exactly the four fields, so a database row handed in with more on
// it can never write a file its own import would refuse.
export function buildCaptainFile(
  captains: CaptainRecord[],
  now: Date,
): CaptainFile {
  return {
    format: CAPTAIN_FILE_FORMAT,
    version: CAPTAIN_FILE_VERSION,
    exportedAt: now.toISOString(),
    captains: captains.map((c) => ({
      username: c.username,
      displayName: c.displayName,
      passwordHash: c.passwordHash,
      renownLevel: c.renownLevel,
    })),
  };
}

// ========== Reading a file ==========

export type ProblemCode =
  // The console's own checks, made before anything reaches the server.
  | "unreadable"
  | "too_large"
  // The file as a whole.
  | "not_a_roster"
  | "wrong_version"
  | "no_captains"
  | "too_many"
  // One entry, or the file itself for unknown_fields with no row.
  | "unknown_fields"
  | "not_a_record"
  | "username"
  | "display_name"
  | "password_hash"
  | "renown_level"
  | "duplicate";

export type ImportProblem = {
  code: ProblemCode;
  // The entry's position in the captains list, counted from 1, or null when
  // the problem is with the file as a whole.
  row: number | null;
  // The entry's captain name when it has a valid one, so the admin can find
  // the line in the file.
  name?: string;
  // unknown_fields: the fields that do not belong.
  fields?: string[];
  // duplicate: the earlier entry that already used this captain name.
  otherRow?: number;
};

export type CaptainFileCheck =
  | { ok: true; captains: CaptainRecord[] }
  | { ok: false; problems: ImportProblem[]; problemCount: number };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unknownFields(
  value: Record<string, unknown>,
  allowed: readonly string[],
): string[] {
  return Object.keys(value).filter((key) => !allowed.includes(key));
}

// All or nothing: one invalid entry refuses the whole file, and the answer
// lists every problem found rather than stopping at the first, so the admin
// can fix the file in one pass.
export function readCaptainFile(input: unknown): CaptainFileCheck {
  const refuse = (problem: ImportProblem): CaptainFileCheck => ({
    ok: false,
    problems: [problem],
    problemCount: 1,
  });
  if (!isPlainObject(input) || input.format !== CAPTAIN_FILE_FORMAT) {
    return refuse({ code: "not_a_roster", row: null });
  }
  if (input.version !== CAPTAIN_FILE_VERSION) {
    return refuse({ code: "wrong_version", row: null });
  }
  const list = input.captains;
  if (!Array.isArray(list) || list.length === 0) {
    return refuse({ code: "no_captains", row: null });
  }
  if (list.length > CAPTAIN_FILE_LIMIT) {
    return refuse({ code: "too_many", row: null });
  }

  const problems: ImportProblem[] = [];
  const extraTop = unknownFields(input, FILE_FIELDS);
  if (extraTop.length) {
    problems.push({ code: "unknown_fields", row: null, fields: extraTop });
  }

  const captains: CaptainRecord[] = [];
  const firstRowFor = new Map<string, number>();
  list.forEach((entry: unknown, index) => {
    const row = index + 1;
    if (!isPlainObject(entry)) {
      problems.push({ code: "not_a_record", row });
      return;
    }
    const before = problems.length;
    const username =
      typeof entry.username === "string" &&
      USERNAME_PATTERN.test(entry.username)
        ? entry.username
        : null;
    const name = username ?? undefined;

    const extra = unknownFields(entry, CAPTAIN_FIELDS);
    if (extra.length) {
      problems.push({ code: "unknown_fields", row, name, fields: extra });
    }
    if (!username) problems.push({ code: "username", row });

    const displayName =
      typeof entry.displayName === "string" ? entry.displayName.trim() : "";
    if (!displayName || displayName.length > DISPLAY_NAME_MAX) {
      problems.push({ code: "display_name", row, name });
    }

    const passwordHash = entry.passwordHash;
    if (
      typeof passwordHash !== "string" ||
      !PASSWORD_HASH_PATTERN.test(passwordHash)
    ) {
      problems.push({ code: "password_hash", row, name });
    }

    const renownLevel = entry.renownLevel;
    if (
      typeof renownLevel !== "number" ||
      !Number.isInteger(renownLevel) ||
      renownLevel < 1 ||
      renownLevel > RENOWN_LEVEL_MAX
    ) {
      problems.push({ code: "renown_level", row, name });
    }

    if (username) {
      const earlier = firstRowFor.get(username);
      if (earlier === undefined) firstRowFor.set(username, row);
      else problems.push({ code: "duplicate", row, name, otherRow: earlier });
    }

    if (problems.length === before) {
      captains.push({
        username: username as string,
        displayName,
        passwordHash: passwordHash as string,
        renownLevel: renownLevel as number,
      });
    }
  });

  if (problems.length) {
    return {
      ok: false,
      problems: problems.slice(0, PROBLEM_REPORT_LIMIT),
      problemCount: problems.length,
    };
  }
  return { ok: true, captains };
}

// The sentence the console shows for one problem. Field names are quoted
// exactly as the file spells them, since that is what the admin searches for.
export function describeProblem(
  problem: ImportProblem,
  locale: "en" | "zh",
): string {
  const { code, row, name, otherRow } = problem;
  const fields = (problem.fields ?? []).slice(0, 5);
  if (locale === "zh") {
    const who = `第 ${row} 位船长${name ? `（${name}）` : ""}`;
    const quoted = fields.map((f) => `「${f}」`).join("、");
    switch (code) {
      case "unreadable":
        return "无法将此文件读取为名册。请选择港务衙门导出的原始文件。";
      case "too_large":
        return "该文件过大，不可能是船长名册。";
      case "not_a_roster":
        return "这不是从港务衙门导出的船长名册。";
      case "wrong_version":
        return "该名册的格式版本无法被本服务器读取。";
      case "no_captains":
        return "文件中没有任何船长。";
      case "too_many":
        return `文件中的船长超过 ${CAPTAIN_FILE_LIMIT} 位。请拆分为较小的文件，逐个导入。`;
      case "unknown_fields":
        return row === null
          ? `文件含有名册不应有的字段：${quoted}。`
          : `${who}含有名册不应有的字段：${quoted}。`;
      case "not_a_record":
        return `${who}不是一条船长记录。`;
      case "username":
        return `${who}：船长名须为 3 到 20 个字母、数字或下划线。`;
      case "display_name":
        return `${who}：显示名称须为 1 到 ${DISPLAY_NAME_MAX} 个字符。`;
      case "password_hash":
        return `${who}：密码哈希缺失，或不是本游戏写入的格式。`;
      case "renown_level":
        return `${who}：名望等级须为 1 到 ${RENOWN_LEVEL_MAX} 之间的整数。`;
      case "duplicate":
        return `${who}与第 ${otherRow} 位船长的船长名重复。`;
    }
  }
  const who = `Captain ${row}${name ? ` (${name})` : ""}`;
  const quoted = fields.map((f) => `"${f}"`).join(", ");
  switch (code) {
    case "unreadable":
      return "This file could not be read as a roster. Choose the file exactly as the Harbor Office exported it.";
    case "too_large":
      return "That file is too large to be a captain roster.";
    case "not_a_roster":
      return "This is not a captain roster exported from a Harbor Office.";
    case "wrong_version":
      return "This roster was written in a format version this server cannot read.";
    case "no_captains":
      return "The file lists no captains.";
    case "too_many":
      return `The file lists more than ${CAPTAIN_FILE_LIMIT} captains. Split it into smaller files and import them one at a time.`;
    case "unknown_fields":
      return row === null
        ? `The file carries fields a roster never has: ${quoted}.`
        : `${who} carries fields a roster never has: ${quoted}.`;
    case "not_a_record":
      return `${who} is not a captain record.`;
    case "username":
      return `${who}: the captain name must be 3 to 20 letters, numbers or underscores.`;
    case "display_name":
      return `${who}: the display name must be 1 to ${DISPLAY_NAME_MAX} characters.`;
    case "password_hash":
      return `${who}: the password hash is missing or is not in the form this game writes.`;
    case "renown_level":
      return `${who}: the Renown level must be a whole number from 1 to ${RENOWN_LEVEL_MAX}.`;
    case "duplicate":
      return `${who} repeats the captain name of captain ${otherRow}.`;
  }
}

// ========== Planning an import ==========

// What the server already holds for a captain name, read in the same
// transaction the import writes in.
export type ExistingCaptain = {
  id: string;
  displayName: string;
  passwordHash: string;
  renownLevel: number;
  renownXP: number;
};

export type CaptainUpdate = {
  id: string;
  record: CaptainRecord;
  before: { displayName: string; renownLevel: number };
  // What to store alongside the new level so it holds (see importedRenownXP).
  renownXP: number;
};

export type ImportPlan = {
  create: CaptainRecord[];
  update: CaptainUpdate[];
  unchanged: CaptainRecord[];
  // The captain name already belongs to an account here with a different
  // password hash. That is either someone else who chose the same name on
  // this server or a password the file does not know, and in both cases
  // writing the file over it would hand that account to whoever holds the
  // file's password. So it is left exactly as it is.
  skipped: CaptainRecord[];
};

// Renown level is not stored on its own terms: every voyage conclusion and
// every check in recomputes it from Renown XP (see levelForRenownXP), and
// the Lobby reads the level off the XP too. An imported level therefore
// needs XP that maps to it, or the next voyage would quietly undo it. XP
// that already sits inside the level's band is kept, so correcting a
// captain's name never costs them progress; anything else starts at the
// first point of the new level.
export function importedRenownXP(
  level: number,
  currentXP: number | null,
): number {
  if (currentXP !== null && levelForRenownXP(currentXP) === level) {
    return currentXP;
  }
  return xpRequiredForLevel(level);
}

export function planCaptainImport(
  captains: CaptainRecord[],
  existing: ReadonlyMap<string, ExistingCaptain>,
): ImportPlan {
  const plan: ImportPlan = {
    create: [],
    update: [],
    unchanged: [],
    skipped: [],
  };
  for (const record of captains) {
    const current = existing.get(record.username);
    if (!current) {
      plan.create.push(record);
    } else if (current.passwordHash !== record.passwordHash) {
      plan.skipped.push(record);
    } else if (
      current.displayName === record.displayName &&
      current.renownLevel === record.renownLevel
    ) {
      plan.unchanged.push(record);
    } else {
      plan.update.push({
        id: current.id,
        record,
        before: {
          displayName: current.displayName,
          renownLevel: current.renownLevel,
        },
        renownXP: importedRenownXP(record.renownLevel, current.renownXP),
      });
    }
  }
  return plan;
}

// ========== What the console is told ==========

export type CaptainSummary = {
  username: string;
  displayName: string;
  renownLevel: number;
};

export type ImportReport = {
  // False for a preview, where nothing has been written.
  applied: boolean;
  created: CaptainSummary[];
  updated: (CaptainSummary & {
    before: { displayName: string; renownLevel: number };
  })[];
  unchanged: number;
  skipped: CaptainSummary[];
};

function summary(record: CaptainRecord): CaptainSummary {
  return {
    username: record.username,
    displayName: record.displayName,
    renownLevel: record.renownLevel,
  };
}

export function importReport(plan: ImportPlan, applied: boolean): ImportReport {
  return {
    applied,
    created: plan.create.map(summary),
    updated: plan.update.map((u) => ({
      ...summary(u.record),
      before: u.before,
    })),
    unchanged: plan.unchanged.length,
    skipped: plan.skipped.map(summary),
  };
}

// The notes the moderation log keeps for an export and an import. English
// like every server note; the console reads them in Chinese through
// localizeServerText, which matches these exact shapes.
export function rosterExportNote(count: number): string {
  return `${count} ${count === 1 ? "captain" : "captains"}`;
}

export function rosterImportNote(report: ImportReport): string {
  return `${report.created.length} created, ${report.updated.length} updated, ${report.unchanged} unchanged, ${report.skipped.length} skipped`;
}
