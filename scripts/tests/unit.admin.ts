// =====================================================================
// The moderation rules behind the admin console (src/lib/admin/rules.ts):
// the permission matrix every console route enforces, the ban reason
// normalizer, and the throttle that slows down guesses at the admin key.
// Then the captain roster file (src/lib/admin/captainFile.ts): what makes
// a file valid, how an import is planned, and how both read in each
// language. Pure logic only, like every other suite here; the database side
// of the console is exercised end to end in
// scripts/tests/e2e/scenarios/adminConsole.ts.
//
// Run with: npm run test:admin
// =====================================================================
import { suite, test, assert, assertEqual, summary } from "./harness";
import {
  buildCaptainFile,
  CAPTAIN_FILE_FORMAT,
  CAPTAIN_FILE_LIMIT,
  CAPTAIN_FILE_VERSION,
  describeProblem,
  importedRenownXP,
  importReport,
  planCaptainImport,
  PROBLEM_REPORT_LIMIT,
  readCaptainFile,
  RENOWN_LEVEL_MAX,
  rosterExportNote,
  rosterImportNote,
  type CaptainRecord,
  type ExistingCaptain,
  type ImportProblem,
  type ProblemCode,
} from "../../src/lib/admin/captainFile";
import {
  levelForRenownXP,
  xpRequiredForLevel,
} from "../../src/lib/game/legacy";
import {
  BAN_REASON_MAX_LENGTH,
  bulkEligibility,
  canModerate,
  isStaff,
  KeyAttemptThrottle,
  normalizeBanReason,
  normalizeRole,
  type ModerationAction,
  type Role,
} from "../../src/lib/admin/rules";
import { localizeServerText } from "../../src/lib/i18n/serverText";

const admin = { id: "admin", role: "admin" as Role };
const modA = { id: "modA", role: "moderator" as Role };
const modB = { id: "modB", role: "moderator" as Role };
const player = { id: "player", role: "player" as Role };
const other = { id: "other", role: "player" as Role };

const ACTIONS: ModerationAction[] = [
  "ban",
  "unban",
  "delete",
  "promote",
  "demote",
];

suite("roles");

test("normalizeRole reads anything unknown as a player", () => {
  assertEqual(normalizeRole("admin"), "admin", "admin");
  assertEqual(normalizeRole("moderator"), "moderator", "moderator");
  assertEqual(normalizeRole("player"), "player", "player");
  assertEqual(normalizeRole("ADMIN"), "player", "wrong case");
  assertEqual(normalizeRole(undefined), "player", "missing");
  assertEqual(normalizeRole(42), "player", "not a string");
});

test("isStaff is true for the admin and moderators only", () => {
  assert(isStaff("admin"), "admin");
  assert(isStaff("moderator"), "moderator");
  assert(!isStaff("player"), "player");
});

suite("permission matrix :: the admin");

test("the admin may ban, unban, delete, promote and demote a player", () => {
  for (const action of ACTIONS) {
    const verdict = canModerate(admin, action, player);
    if (action === "demote") {
      assert(!verdict.ok, "a player has no moderator badge to remove");
    } else {
      assert(verdict.ok, `admin should be allowed to ${action} a player`);
    }
  }
});

test("the admin may ban, delete and demote a moderator, but not promote one twice", () => {
  assert(canModerate(admin, "ban", modA).ok, "ban a moderator");
  assert(canModerate(admin, "delete", modA).ok, "delete a moderator");
  assert(canModerate(admin, "demote", modA).ok, "demote a moderator");
  assert(!canModerate(admin, "promote", modA).ok, "already a moderator");
});

test("the admin can never act on their own account", () => {
  for (const action of ACTIONS) {
    assert(!canModerate(admin, action, admin).ok, `self ${action}`);
  }
});

suite("permission matrix :: moderators");

test("a moderator may ban and unban a player and nothing else", () => {
  assert(canModerate(modA, "ban", player).ok, "ban");
  assert(canModerate(modA, "unban", player).ok, "unban");
  assert(!canModerate(modA, "delete", player).ok, "delete is admin only");
  assert(!canModerate(modA, "promote", player).ok, "promote is admin only");
  assert(!canModerate(modA, "demote", player).ok, "demote is admin only");
});

test("moderators cannot touch each other", () => {
  for (const action of ACTIONS) {
    assert(!canModerate(modA, action, modB).ok, `mod on mod ${action}`);
  }
});

test("nobody can moderate the admin", () => {
  for (const action of ACTIONS) {
    assert(!canModerate(modA, action, admin).ok, `mod on admin ${action}`);
    assert(!canModerate(player, action, admin).ok, `player on admin ${action}`);
  }
});

test("a moderator cannot act on their own account", () => {
  for (const action of ACTIONS) {
    assert(!canModerate(modA, action, modA).ok, `self ${action}`);
  }
});

suite("permission matrix :: players");

test("a player has no authority over anyone", () => {
  for (const action of ACTIONS) {
    assert(!canModerate(player, action, other).ok, `player ${action}`);
  }
});

test("every refusal carries a reason a person can read", () => {
  const refused = [
    canModerate(player, "ban", other),
    canModerate(modA, "delete", player),
    canModerate(modA, "ban", modB),
    canModerate(admin, "ban", admin),
    canModerate(modA, "ban", admin),
  ];
  for (const verdict of refused) {
    assert(!verdict.ok && verdict.reason.length > 10, "reason present");
  }
});

suite("acting on a selection");

const BANNED_AT = "2026-09-01T00:00:00.000Z";
const crew = [
  { id: "p1", role: "player" as Role, bannedAt: null },
  { id: "p2", role: "player" as Role, bannedAt: BANNED_AT },
  { id: "modA", role: "moderator" as Role, bannedAt: null },
  { id: "admin", role: "admin" as Role, bannedAt: null },
];

test("a ban reaches the players who are not banned yet and names why the rest are skipped", () => {
  const { eligible, skipped } = bulkEligibility(admin, "ban", crew);
  assertEqual(
    eligible.map((t) => t.id).join(","),
    "p1,modA",
    "the admin can ban a player and a moderator",
  );
  const reasons = Object.fromEntries(
    skipped.map((s) => [s.target.id, s.reason]),
  );
  assertEqual(reasons.p2, "Already banned.", "an existing ban is skipped");
  assert(!!reasons.admin, "the admin themselves is skipped with a reason");
});

test("lifting bans reaches only the banned, and a moderator's reach stops at other staff", () => {
  const { eligible, skipped } = bulkEligibility(modA, "unban", crew);
  assertEqual(
    eligible.map((t) => t.id).join(","),
    "p2",
    "only the banned player",
  );
  const reasons = Object.fromEntries(
    skipped.map((s) => [s.target.id, s.reason]),
  );
  assertEqual(reasons.p1, "Not banned.", "nothing to lift");
  assert(!!reasons.modA, "a moderator cannot act on themselves");
  assert(!!reasons.admin, "a moderator cannot act on the admin");
});

test("a moderator's delete reaches nobody, and the admin's reaches everyone but themselves", () => {
  assertEqual(
    bulkEligibility(modA, "delete", crew).eligible.length,
    0,
    "deletion is admin only",
  );
  assertEqual(
    bulkEligibility(admin, "delete", crew)
      .eligible.map((t) => t.id)
      .join(","),
    "p1,p2,modA",
    "banned or not, everyone but the admin can be deleted",
  );
});

test("an empty selection is simply empty", () => {
  const { eligible, skipped } = bulkEligibility(admin, "ban", []);
  assertEqual(eligible.length + skipped.length, 0, "nothing in, nothing out");
});

suite("ban reasons");

test("a reason is trimmed and its whitespace collapsed", () => {
  assertEqual(
    normalizeBanReason("  spamming   the   chat \n"),
    "spamming the chat",
    "collapsed",
  );
});

test("an empty, missing or overlong reason is refused", () => {
  assertEqual(normalizeBanReason(""), null, "empty");
  assertEqual(normalizeBanReason("   "), null, "blank");
  assertEqual(normalizeBanReason(undefined), null, "missing");
  assertEqual(normalizeBanReason(7), null, "not a string");
  assertEqual(
    normalizeBanReason("x".repeat(BAN_REASON_MAX_LENGTH + 1)),
    null,
    "too long",
  );
  assertEqual(
    normalizeBanReason("x".repeat(BAN_REASON_MAX_LENGTH)),
    "x".repeat(BAN_REASON_MAX_LENGTH),
    "exactly the limit is fine",
  );
});

suite("admin key throttle");

function clock(start = 1_000_000) {
  let now = start;
  return {
    now: () => now,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

test("allows attempts until the limit, then refuses with a wait", () => {
  const c = clock();
  const t = new KeyAttemptThrottle(3, 60_000, c.now);
  assert(t.check("u").allowed, "first");
  t.recordFailure("u");
  t.recordFailure("u");
  assert(t.check("u").allowed, "two failures is still under a limit of three");
  t.recordFailure("u");
  const verdict = t.check("u");
  assert(!verdict.allowed, "third failure trips the limit");
  assert(
    !verdict.allowed && verdict.retryAfterMs === 60_000,
    "wait is the whole window when the failures were just now",
  );
});

test("failures expire out of the window and the account is allowed again", () => {
  const c = clock();
  const t = new KeyAttemptThrottle(2, 10_000, c.now);
  t.recordFailure("u");
  c.advance(4_000);
  t.recordFailure("u");
  assert(!t.check("u").allowed, "tripped");
  c.advance(6_001);
  const verdict = t.check("u");
  assert(verdict.allowed, "the first failure aged out, one remains");
  c.advance(4_000);
  assert(t.check("u").allowed, "both aged out");
});

test("accounts are throttled independently and a success clears the slate", () => {
  const c = clock();
  const t = new KeyAttemptThrottle(1, 10_000, c.now);
  t.recordFailure("a");
  assert(!t.check("a").allowed, "a is blocked");
  assert(t.check("b").allowed, "b is untouched");
  t.clear("a");
  assert(t.check("a").allowed, "a is clear after a correct key");
});

// [BILINGUAL] The moderation log stores the server's own English note on a
// clear ("removed 1 entry", "removed 3 entries"), and the console translates
// it for a Chinese reader. The singular once slipped past a plural pattern.
suite("moderation log notes in Chinese");

test("a clear of one entry and of several both read in Chinese", () => {
  assertEqual(
    localizeServerText("removed 1 entry", "zh"),
    "移除了 1 条记录",
    "one entry",
  );
  assertEqual(
    localizeServerText("removed 3 entries", "zh"),
    "移除了 3 条记录",
    "several entries",
  );
  assertEqual(
    localizeServerText("removed 1 entry", "en"),
    "removed 1 entry",
    "English passes through untouched",
  );
});

// The account, harbor and daily refusals a captain can actually meet. Each
// English line is the server's exact wording, so a reworded reply that loses
// its Chinese rule fails here instead of reaching a Chinese reader in English.
suite("server replies in Chinese");

test("sign up, harbor and Daily Voyage refusals all read in Chinese", () => {
  const cases: Array<[string, string]> = [
    ["Captain names need 3 to 20 characters.", "船长名须为 3 到 20 个字符。"],
    [
      "Captain names may only contain letters, numbers and underscores.",
      "船长名只能包含字母、数字与下划线。",
    ],
    ["Passwords need 6 to 72 characters.", "密码须为 6 到 72 个字符。"],
    ["Display names need 1 to 24 characters.", "显示名称须为 1 到 24 个字符。"],
    ["Harbor name must not be blank.", "港口名称不能为空。"],
    ["Harbor names can be at most 40 characters.", "港口名称至多 40 个字符。"],
    [
      "The Pilgrim unlocks at Renown Level 8.",
      "朝圣香客需达到名望等级 8 才能解锁。",
    ],
    [
      "Today's Daily Voyage could not set sail. Try again.",
      "今日的每日航程未能起航，请再试一次。",
    ],
    // Any other default validation message falls back to one plain line.
    ["Too big: expected number to be <=8", "输入内容有误。"],
    ['Invalid option: expected one of "ban"|"unban"', "输入内容有误。"],
  ];
  for (const [en, zh] of cases) {
    assertEqual(localizeServerText(en, "zh"), zh, en);
  }
});

// ========== The captain roster file ==========
// A real hashPassword output has this shape: 32 hex characters of salt and
// 128 of hash. Two different ones stand in for two different passwords.
const HASH = "0123456789abcdef".repeat(2) + ":" + "fedcba9876543210".repeat(8);
const OTHER_HASH = "a".repeat(32) + ":" + "b".repeat(128);

function captain(overrides: Record<string, unknown> = {}) {
  return {
    username: "alice",
    displayName: "Alice",
    passwordHash: HASH,
    renownLevel: 3,
    ...overrides,
  } as CaptainRecord;
}

function roster(captains: unknown[], extra: Record<string, unknown> = {}) {
  return {
    format: CAPTAIN_FILE_FORMAT,
    version: CAPTAIN_FILE_VERSION,
    exportedAt: "2026-12-04T08:00:00.000Z",
    captains,
    ...extra,
  };
}

// "row:code" for every problem, "file" standing in for a null row.
function problemsOf(input: unknown): string {
  const check = readCaptainFile(input);
  return check.ok
    ? ""
    : check.problems.map((p) => `${p.row ?? "file"}:${p.code}`).join(",");
}

suite("captain roster :: reading a file");

test("a file the export builds reads back to the very same captains", () => {
  const captains = [
    captain(),
    captain({ username: "bob_2", displayName: "鲍勃", renownLevel: 999 }),
  ];
  const built = buildCaptainFile(captains, new Date("2026-12-04T08:00:00Z"));
  // Through JSON, the way the file actually travels.
  const check = readCaptainFile(JSON.parse(JSON.stringify(built)));
  assert(check.ok, "the export's own output is valid");
  assertEqual(
    JSON.stringify(check.captains),
    JSON.stringify(captains),
    "every field survives",
  );
  assertEqual(built.exportedAt, "2026-12-04T08:00:00.000Z", "stamped");
});

test("the export copies exactly four fields, whatever the row carried", () => {
  const row = { ...captain(), id: "u1", legacy: { renownLevel: 3 } };
  const built = buildCaptainFile([row], new Date(0));
  assertEqual(
    Object.keys(built.captains[0]).join(","),
    "username,displayName,passwordHash,renownLevel",
    "the four fields, in order",
  );
  assert(readCaptainFile(built).ok, "and its own import accepts it");
});

test("anything that is not a roster is refused before any entry is read", () => {
  assertEqual(problemsOf(null), "file:not_a_roster", "nothing at all");
  assertEqual(problemsOf([captain()]), "file:not_a_roster", "a bare list");
  assertEqual(
    problemsOf({ captains: [captain()] }),
    "file:not_a_roster",
    "no format marker",
  );
  assertEqual(
    problemsOf(roster([captain()], { format: "game_save" })),
    "file:not_a_roster",
    "some other file",
  );
  assertEqual(
    problemsOf(roster([captain()], { version: 2 })),
    "file:wrong_version",
    "a version this server does not read",
  );
  assertEqual(problemsOf(roster([])), "file:no_captains", "an empty list");
  assertEqual(
    problemsOf(roster([], { captains: "alice" })),
    "file:no_captains",
    "captains that are not a list",
  );
});

test("a file may hold up to the limit and no more", () => {
  const many = (n: number) =>
    Array.from({ length: n }, (_, i) => captain({ username: `cap${i}` }));
  assert(readCaptainFile(roster(many(CAPTAIN_FILE_LIMIT))).ok, "the limit");
  assertEqual(
    problemsOf(roster(many(CAPTAIN_FILE_LIMIT + 1))),
    "file:too_many",
    "one over",
  );
});

test("every field is held to the rules registration uses", () => {
  const bad: Array<[Record<string, unknown>, ProblemCode]> = [
    [{ username: "ab" }, "username"],
    [{ username: "a".repeat(21) }, "username"],
    [{ username: "has space" }, "username"],
    [{ username: "dash-name" }, "username"],
    [{ username: 42 }, "username"],
    [{ displayName: "   " }, "display_name"],
    [{ displayName: "x".repeat(25) }, "display_name"],
    [{ displayName: null }, "display_name"],
    [{ passwordHash: "hunter2" }, "password_hash"],
    [{ passwordHash: HASH.toUpperCase() }, "password_hash"],
    [{ passwordHash: HASH.slice(0, -1) }, "password_hash"],
    [{ passwordHash: undefined }, "password_hash"],
    [{ renownLevel: 0 }, "renown_level"],
    [{ renownLevel: RENOWN_LEVEL_MAX + 1 }, "renown_level"],
    [{ renownLevel: 2.5 }, "renown_level"],
    [{ renownLevel: "3" }, "renown_level"],
  ];
  for (const [override, code] of bad) {
    assertEqual(
      problemsOf(roster([captain(override)])),
      `1:${code}`,
      JSON.stringify(override),
    );
  }
});

test("a display name is trimmed exactly as registration trims it", () => {
  const check = readCaptainFile(
    roster([captain({ displayName: "  Alice  " })]),
  );
  assert(check.ok && check.captains[0].displayName === "Alice", "trimmed");
  assert(
    readCaptainFile(roster([captain({ displayName: "x".repeat(24) })])).ok,
    "24 characters is the limit",
  );
});

test("fields a roster never has are refused, so a typo cannot pass quietly", () => {
  // A plain password where the hash belongs is the likeliest mistake there is.
  const plain: Record<string, unknown> = { ...captain(), password: "hunter2" };
  delete plain.passwordHash;
  assertEqual(
    problemsOf(roster([plain])),
    "1:unknown_fields,1:password_hash",
    "a plain password",
  );
  assertEqual(
    problemsOf(roster([captain()], { note: "hi" })),
    "file:unknown_fields",
    "on the file itself",
  );
  const check = readCaptainFile(roster([captain({ renownXP: 300 })]));
  assert(
    !check.ok &&
      check.problems[0].fields?.join() === "renownXP" &&
      check.problems[0].name === "alice",
    "names the field and the captain",
  );
});

test("a captain name used twice is refused, pointing back at its first use", () => {
  const check = readCaptainFile(
    roster([
      captain(),
      captain({ username: "bob" }),
      captain({ displayName: "Alice Again" }),
    ]),
  );
  assert(
    !check.ok &&
      check.problems.length === 1 &&
      check.problems[0].code === "duplicate" &&
      check.problems[0].row === 3 &&
      check.problems[0].otherRow === 1,
    "entry 3 repeats entry 1",
  );
});

test("one bad entry refuses the whole file, and every problem is counted", () => {
  assert(
    !readCaptainFile(
      roster([captain(), captain({ username: "bob", renownLevel: 0 })]),
    ).ok,
    "a good entry does not carry a bad one through",
  );
  assertEqual(problemsOf(roster(["alice"])), "1:not_a_record", "not an object");
  const broken = Array.from({ length: 30 }, (_, i) =>
    captain({ username: `cap${i}`, displayName: "", renownLevel: 0 }),
  );
  const check = readCaptainFile(roster(broken));
  assert(!check.ok && check.problemCount === 60, "two problems on each of 30");
  assert(
    !check.ok && check.problems.length === PROBLEM_REPORT_LIMIT,
    "but only the report limit is listed",
  );
});

suite("captain roster :: planning an import");

function existing(overrides: Partial<ExistingCaptain> = {}): ExistingCaptain {
  return {
    id: "u1",
    displayName: "Alice",
    passwordHash: HASH,
    renownLevel: 3,
    renownXP: 350,
    ...overrides,
  };
}

test("a new name is created, an identical one is left alone, a changed one is updated", () => {
  const here = new Map([
    ["alice", existing()],
    ["bob", existing({ id: "u2", displayName: "Bob" })],
  ]);
  const plan = planCaptainImport(
    [
      captain(),
      captain({ username: "bob", displayName: "Robert", renownLevel: 5 }),
      captain({ username: "carol" }),
    ],
    here,
  );
  assertEqual(plan.unchanged.map((c) => c.username).join(), "alice", "same");
  assertEqual(plan.create.map((c) => c.username).join(), "carol", "new");
  assertEqual(plan.update.length, 1, "one update");
  const [u] = plan.update;
  assertEqual(u.id, "u2", "the existing account is the one updated");
  assertEqual(u.before.displayName, "Bob", "name before");
  assertEqual(u.before.renownLevel, 3, "level before");
  assertEqual(
    u.renownXP,
    xpRequiredForLevel(5),
    "a new level starts at its floor",
  );
});

test("a captain name held here under a different password is skipped, never overwritten", () => {
  const here = new Map([["alice", existing({ passwordHash: OTHER_HASH })]]);
  const plan = planCaptainImport(
    [captain({ displayName: "Mallory", renownLevel: 99 })],
    here,
  );
  assertEqual(plan.skipped.length, 1, "skipped");
  assertEqual(
    plan.create.length + plan.update.length + plan.unchanged.length,
    0,
    "and nothing else",
  );
});

test("an imported level survives the next voyage, which reads the level back off XP", () => {
  for (let level = 1; level <= RENOWN_LEVEL_MAX; level++) {
    assertEqual(
      levelForRenownXP(importedRenownXP(level, null)),
      level,
      `new at ${level}`,
    );
    assertEqual(
      levelForRenownXP(importedRenownXP(level, 12345)),
      level,
      `moved to ${level}`,
    );
  }
  assertEqual(importedRenownXP(3, 350), 350, "XP inside the band is kept");
  assertEqual(importedRenownXP(3, 50), xpRequiredForLevel(3), "below the band");
  assertEqual(
    importedRenownXP(2, 5000),
    xpRequiredForLevel(2),
    "above the band",
  );
  assert(
    xpRequiredForLevel(RENOWN_LEVEL_MAX) <= 2 ** 31 - 1,
    "the top level's XP still fits the database column",
  );
});

test("the report matches the plan and never echoes a password hash", () => {
  const here = new Map([
    ["bob", existing({ id: "u2", displayName: "Bob" })],
    ["eve", existing({ id: "u3", passwordHash: OTHER_HASH })],
  ]);
  const report = importReport(
    planCaptainImport(
      [
        captain(),
        captain({ username: "bob", displayName: "Bob", renownLevel: 2 }),
        captain({ username: "eve" }),
      ],
      here,
    ),
    false,
  );
  assertEqual(report.applied, false, "a preview");
  assertEqual(report.created.map((c) => c.username).join(), "alice", "new");
  assertEqual(report.updated[0]?.before.renownLevel, 3, "level before");
  assertEqual(report.updated[0]?.renownLevel, 2, "level after");
  assertEqual(report.skipped.map((c) => c.username).join(), "eve", "skipped");
  assertEqual(report.unchanged, 0, "unchanged");
  assert(!JSON.stringify(report).includes(HASH.slice(0, 33)), "no hash in it");
  assertEqual(
    rosterImportNote(report),
    "1 created, 1 updated, 0 unchanged, 1 skipped",
    "the log note counts the same",
  );
});

suite("captain roster :: wording in both languages");

// Typed as a record so a new problem code cannot be added without a sample.
const SAMPLE_PROBLEMS: Record<ProblemCode, ImportProblem> = {
  unreadable: { code: "unreadable", row: null },
  too_large: { code: "too_large", row: null },
  not_a_roster: { code: "not_a_roster", row: null },
  wrong_version: { code: "wrong_version", row: null },
  no_captains: { code: "no_captains", row: null },
  too_many: { code: "too_many", row: null },
  unknown_fields: { code: "unknown_fields", row: 2, fields: ["renownXP"] },
  not_a_record: { code: "not_a_record", row: 4 },
  username: { code: "username", row: 5 },
  display_name: { code: "display_name", row: 6 },
  password_hash: { code: "password_hash", row: 7 },
  renown_level: { code: "renown_level", row: 8 },
  duplicate: { code: "duplicate", row: 9, otherRow: 1 },
};

test("every problem reads in English with no Chinese, and in Chinese with no English", () => {
  const all = [
    ...Object.values(SAMPLE_PROBLEMS),
    { code: "unknown_fields", row: null, fields: ["note"] } as ImportProblem,
  ];
  for (const p of all) {
    const en = describeProblem(p, "en");
    const zh = describeProblem(p, "zh");
    assert(en.length > 0 && !/[\u4e00-\u9fff]/.test(en), `${p.code}: ${en}`);
    // The only Latin letters Chinese may carry are the file's own field names.
    const prose = zh.replace(/「[^」]*」/g, "");
    assert(zh.length > 0 && !/[A-Za-z]/.test(prose), `${p.code}: ${zh}`);
    assert(!/[\u2013\u2014]/.test(en + zh), `${p.code} carries no dash`);
  }
});

test("a problem names the entry and its captain, so the line can be found", () => {
  const p: ImportProblem = { code: "renown_level", row: 12, name: "alice" };
  assertEqual(
    describeProblem(p, "en"),
    `Captain 12 (alice): the Renown level must be a whole number from 1 to ${RENOWN_LEVEL_MAX}.`,
    "English",
  );
  assertEqual(
    describeProblem(p, "zh"),
    `第 12 位船长（alice）：名望等级须为 1 到 ${RENOWN_LEVEL_MAX} 之间的整数。`,
    "Chinese",
  );
});

test("the log notes and refusals of an export or import read in Chinese", () => {
  const report = importReport(
    {
      create: [captain()],
      update: [],
      unchanged: [captain(), captain()],
      skipped: [captain()],
    },
    true,
  );
  const cases: Array<[string, string]> = [
    [rosterExportNote(1), "1 位船长"],
    [rosterExportNote(42), "42 位船长"],
    [rosterImportNote(report), "新建 1 位，更新 0 位，未变 2 位，跳过 1 位"],
    [
      "That file is not a valid captain roster, so nothing was imported.",
      "该文件不是有效的船长名册，因此没有导入任何内容。",
    ],
    [
      "The import request was not in the expected form.",
      "导入请求的格式不正确。",
    ],
    [
      "The roster changed while the import was running, so nothing was written. Please try again.",
      "导入进行期间名册发生了变化，因此没有写入任何内容。请再试一次。",
    ],
  ];
  assertEqual(rosterExportNote(1), "1 captain", "singular in English");
  for (const [en, zh] of cases) {
    assertEqual(localizeServerText(en, "zh"), zh, en);
  }
});

process.exit(summary() ? 0 : 1);
