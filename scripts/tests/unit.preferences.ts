import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { checkInView } from "../../src/components/portmasters/LobbyDialogs";
import { mateAwaits } from "../../src/components/portmasters/game/boarding";
import { ConvoyVenturesSection } from "../../src/components/portmasters/game/ConvoyVentures";
import { checkInStatus } from "../../src/lib/game/checkin";
import { suite, test, assert, assertEqual, summary } from "./harness";
import {
  BOOT_SCRIPT,
  DEFAULTS,
  KEYS,
  readPreferences,
  writeOnPage,
  type Preferences,
} from "../../src/lib/preferences";
import { keepLedger, recallLedger } from "../../src/lib/keptLedger";
import { renderLog, type LogLine } from "../../src/lib/game/logEntry";
import {
  BOONS,
  BURDENS,
  CURIOS,
  EDICTS,
  ITEMS,
  ITEM_NAMES_ZH,
  MERCHANT_RATINGS,
  MODULES,
  ORIGINS,
  PORT_NAMES_ZH,
  PORTS_TIER0,
  PORTS_TIER1,
  PORTS_TIER2,
  TRADE_LINES,
  WORKER_TYPES,
  COLORS,
  COLORS_COLORBLIND_SAFE,
  ICONS,
} from "../../src/lib/game/constants";

import {
  CHART_TRAIT_INFO,
  createInitialGameState,
} from "../../src/lib/game/types";
import { MERITS } from "../../src/lib/game/merits";
import { SEALS } from "../../src/lib/game/seals";
import { DIFFICULTIES } from "../../src/lib/game/difficulty";
import { localeName, tn } from "../../src/lib/i18n";
import { strings, translate, type UIKey } from "../../src/lib/i18n/strings";
import { entityNameZh, priceLabel } from "../../src/lib/i18n/pricingText";

const ROOT = join(import.meta.dirname, "..", "..");
const source = (...path: string[]) =>
  readFileSync(join(ROOT, "src", ...path), "utf8");

// The little of a browser these modules touch

const store = new Map<string, string>();
let marks = new Map<string, string>();
let screenHeight = 900;
let refuses = false;

const refuse = () => {
  if (refuses) throw new Error("storage is switched off");
};
const browser = {
  localStorage: {
    getItem: (key: string) => (refuse(), store.get(key) ?? null),
    setItem: (key: string, value: string) => (refuse(), store.set(key, value)),
  },
  matchMedia: (query: string) => ({
    matches: screenHeight / 16 <= Number(/([\d.]+)em/.exec(query)?.[1]),
  }),
  document: {
    documentElement: {
      setAttribute: (name: string, value: string) => marks.set(name, value),
      removeAttribute: (name: string) => marks.delete(name),
    },
  },
};
Object.assign(globalThis, browser, { window: globalThis });

function save({ textSize, safePalette, still }: Preferences) {
  store.clear();
  store.set(KEYS.textSize, textSize);
  store.set(KEYS.safePalette, safePalette ? "1" : "0");
  store.set(KEYS.still, still ? "1" : "0");
}
function marksAfter(run: () => void): string {
  marks = new Map();
  run();
  return JSON.stringify([...marks].sort());
}
const boot = () => new Function(BOOT_SCRIPT)();

// Preferences

suite("Preferences: the first paint and the settings agree");

test("every choice on every height marks the page the same way", () => {
  for (const textSize of ["normal", "large", "largest"] as const)
    for (const safePalette of [false, true])
      for (const still of [false, true])
        for (screenHeight of [320, 390, 519, 521, 585, 640, 655, 900]) {
          const chosen = { textSize, safePalette, still };
          save(chosen);
          assertEqual(
            marksAfter(boot),
            marksAfter(() => writeOnPage(readPreferences())),
            `${JSON.stringify(chosen)} at ${screenHeight}`,
          );
        }
  screenHeight = 900;
});

test("what was chosen is what is read back", () => {
  const chosen = { textSize: "largest", safePalette: true, still: true };
  save(chosen as Preferences);
  assertEqual(
    JSON.stringify(readPreferences()),
    JSON.stringify(chosen),
    "the three choices",
  );
});

test("a value nobody wrote falls back to the default", () => {
  store.set(KEYS.textSize, "enormous");
  assertEqual(readPreferences().textSize, "normal", "an unknown text size");
  marksAfter(boot);
  assert(!marks.has("data-text"), "the page was marked with an unknown size");
});

test("larger text counts as a lower screen sooner", () => {
  screenHeight = 600;
  save(DEFAULTS);
  marksAfter(boot);
  assert(!marks.has("data-short"), "600 pixels is not low at normal size");
  save({ ...DEFAULTS, textSize: "largest" });
  marksAfter(boot);
  assert(marks.has("data-short"), "600 pixels is low at the largest size");
  screenHeight = 900;
});

test("a browser that refuses storage gets the defaults", () => {
  refuses = true;
  assertEqual(
    JSON.stringify(readPreferences()),
    JSON.stringify(DEFAULTS),
    "the defaults",
  );
  assertEqual(marksAfter(boot), "[]", "marks on the page");
  refuses = false;
});

// The ledger

suite("Captain's Ledger: kept through a reload");

const voyage = { roomId: "harbor", userId: "captain", epoch: 2 };
const lines: LogLine[] = Array.from({ length: 130 }, (_, n) => ({
  key: "orders.count",
  params: { n },
}));

test("the last hundred lines come back in order", () => {
  store.clear();
  keepLedger(voyage, lines);
  const back = recallLedger(voyage);
  assertEqual(back.length, 100, "lines kept");
  assertEqual(
    back.map((l) => renderLog(l, "en")).join("|"),
    lines
      .slice(-100)
      .map((l) => renderLog(l, "en"))
      .join("|"),
    "the lines themselves",
  );
});

test("another harbor, captain or restarted voyage starts a new page", () => {
  keepLedger(voyage, lines);
  for (const other of [
    { ...voyage, roomId: "another" },
    { ...voyage, userId: "another" },
    { ...voyage, epoch: 3 },
  ])
    assertEqual(recallLedger(other).length, 0, JSON.stringify(other));
});

test("a damaged or foreign entry is left out and never breaks a page", () => {
  keepLedger(voyage, [
    lines[0],
    { key: "no.such.line" } as unknown as LogLine,
    null as unknown as LogLine,
    lines[1],
  ]);
  assertEqual(recallLedger(voyage).length, 2, "readable lines");
  for (const rubbish of ["{", "null", "[]", "7", '{"roomId":"harbor"}']) {
    for (const key of store.keys()) store.set(key, rubbish);
    assertEqual(recallLedger(voyage).length, 0, `kept value ${rubbish}`);
  }
});

test("a browser that refuses storage starts the ledger anew", () => {
  refuses = true;
  keepLedger(voyage, lines);
  assertEqual(recallLedger(voyage).length, 0, "nothing to recall");
  refuses = false;
});

// Goods

suite("Goods: a tile for each, in both sets of colors");

type Color = [number, number, number];
const linear = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const rgb = (hex: string) =>
  [1, 3, 5].map((i) =>
    linear(parseInt(hex.slice(i, i + 2), 16) / 255),
  ) as Color;
const toLab = ([r, g, b]: Color): Color => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};
const luminance = ([L, a, b]: Color) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const [r, g, bl] = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) => Math.min(1, Math.max(0, v)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
};
const mix = (a: string, share: number, b: string) => {
  const [p, q] = [toLab(rgb(a)), toLab(rgb(b))];
  return p.map((v, i) => v * share + q[i] * (1 - share)) as Color;
};
const contrast = (a: Color, b: Color) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// The papers and inks of day and night, and how much of a good's own color
// its outline keeps, read from the stylesheets that draw them.
const [dayPaper, nightPaper] = [
  ...source("app", "globals.css").matchAll(/--paper-solid: (#\w{6})/g),
].map((m) => m[1]);
const [dayInk, nightInk] = [
  ...source("app", "globals.css").matchAll(/\n {2}--foreground: (#\w{6})/g),
].map((m) => m[1]);
const shares = [
  ...source("app", "styles", "surfaces.css").matchAll(/--share: (\d+)%/g),
].map((m) => Number(m[1]) / 100);
const [dayNatural, nightNatural, daySafe, nightSafe] = shares;

test("the stylesheets still say what this suite reads from them", () => {
  assertEqual(shares.length, 4, "outline shares");
  for (const color of [dayPaper, nightPaper, dayInk, nightInk])
    assert(/^#\w{6}$/.test(color ?? ""), `a paper or an ink: ${color}`);
});

test("every good has a color in both sets", () => {
  for (const good of Object.keys(ICONS))
    for (const [name, set] of [
      ["natural", COLORS],
      ["colorblind safe", COLORS_COLORBLIND_SAFE],
    ] as const)
      assert(good in set, `${good} has no ${name} color`);
});

test("every outline stands at three to one on its paper", () => {
  for (const [name, set, share, ink, paper] of [
    ["day", COLORS, dayNatural, dayInk, dayPaper],
    ["night", COLORS, nightNatural, nightInk, nightPaper],
    ["safe day", COLORS_COLORBLIND_SAFE, daySafe, dayInk, dayPaper],
    ["safe night", COLORS_COLORBLIND_SAFE, nightSafe, nightInk, nightPaper],
  ] as const)
    for (const good of Object.keys(ICONS)) {
      const ratio = contrast(mix(set[good], share, ink), toLab(rgb(paper)));
      assert(ratio >= 3, `${good} by ${name}: ${ratio.toFixed(2)}`);
    }
});

// The founding goods lie side by side on nearly every order.
test("no two founding goods look alike to a captain who confuses red and green", () => {
  // Machado's matrices for a full deficiency, on linear light.
  const SIGHT = {
    protan: [
      [0.152286, 1.052583, -0.204868],
      [0.114503, 0.786281, 0.099216],
      [-0.003882, -0.048116, 1.051998],
    ],
    deutan: [
      [0.367322, 0.860646, -0.227968],
      [0.280085, 0.672501, 0.047413],
      [-0.01182, 0.04294, 0.968881],
    ],
  };
  const seen = (hex: string, sight: number[][]) =>
    toLab(
      sight.map((row) =>
        Math.min(
          1,
          Math.max(
            0,
            row.reduce((sum, k, i) => sum + k * rgb(hex)[i], 0),
          ),
        ),
      ) as Color,
    );
  const founding = [
    "Hemp",
    "Silk",
    "Tea",
    "Linen Clothes",
    "Cotton Clothes",
    "Brocade",
    "Sachet",
  ];
  for (const [sight, matrix] of Object.entries(SIGHT))
    for (const a of founding)
      for (const b of founding)
        if (a < b) {
          const [p, q] = [a, b].map((good) =>
            seen(COLORS_COLORBLIND_SAFE[good], matrix),
          );
          const apart = Math.hypot(...p.map((v, i) => v - q[i])) * 100;
          assert(apart >= 8, `${a} and ${b}, ${sight}: ${apart.toFixed(1)}`);
        }
});

suite("Interface languages");

test("only shared harbors invite another captain while boarding", () => {
  for (const locale of ["en", "zh"] as const) {
    const invite = locale === "zh" ? "港口代码" : "harbor code";
    assert(mateAwaits(1, true, locale, false).includes(invite), "shared");
    assert(!mateAwaits(1, true, locale, true).includes(invite), "solo");
  }
});

test("claimed rewards stay on the day paid until midnight in either language", () => {
  const date = "2026-12-26";
  for (const day of [1, 2, 3, 4, 5, 6, 7]) {
    const record = { checkInCount: day % 7, lastCheckInDate: date };
    const paid = checkInStatus(record, date);
    const en = checkInView(paid, "claimed", "en");
    const zh = checkInView(paid, "claimed", "zh");
    assertEqual(en.claimed, day, "claimed tile count");
    assertEqual(zh.today, null, "no unclaimed tile highlighted");
    const xp = paid.rewards[day - 1];
    assertEqual(
      en.title,
      `Day ${day} claimed: +${xp} Renown XP`,
      "English receipt",
    );
    assertEqual(
      zh.title,
      `第 ${day} 天已领取：名望经验 +${xp}`,
      "Chinese receipt",
    );
    const next = checkInView(
      checkInStatus(record, "2026-12-27"),
      undefined,
      "zh",
    );
    assertEqual(next.today, (day % 7) + 1, "tomorrow's reward");
    assertEqual(next.title, undefined, "no stale receipt");
  }
});

test("an open Convoy does not promise a completed payout one Gold early", () => {
  const game = createInitialGameState();
  game.phase = 1;
  const noop = () => {};
  const html = renderToStaticMarkup(
    createElement(ConvoyVenturesSection, {
      game,
      myUserId: "other",
      convoy: {
        ventures: [
          {
            id: "one",
            posterId: "pilot",
            posterName: "Lin",
            targetGold: 200,
            deadlineRound: 3,
            payoutMultiplier: 1.5,
            status: "open",
            total: 199,
            contributions: [],
          },
        ],
        locked: false,
        error: null,
        clearError: noop,
        post: noop,
        contribute: noop,
      },
    }),
  );
  assert(html.includes('aria-valuenow="99"'), "199 out of 200 still open");
  assert(
    html.includes("half their stake back") && html.includes("rounded up"),
    "refund rule",
  );
});

function checkPair(key: string, en: string, zh: string) {
  assert(/[a-z]/i.test(en) && !/\p{Script=Han}/u.test(en), `${key}: ${en}`);
  assert(/\p{Script=Han}/u.test(zh) && !/[a-z]/i.test(zh), `${key}: ${zh}`);
  assert(en !== "Unavailable" && zh !== "暂无资料", key);
}

test("all interface keys and game terms have text in both languages", () => {
  const en = translate("en");
  const zh = translate("zh");
  for (const key of Object.keys(strings) as UIKey[])
    checkPair(key, en(key), zh(key));
  for (const good of [...ITEMS, "Gold"])
    checkPair(good, good, ITEM_NAMES_ZH[good]);
  for (const port of [...PORTS_TIER0, ...PORTS_TIER1, ...PORTS_TIER2])
    checkPair(port, port, PORT_NAMES_ZH[port]);

  function checkFields<T extends object>(
    rows: readonly T[],
    ...keys: (keyof T & string)[]
  ) {
    for (const row of rows)
      for (const key of keys)
        checkPair(key, tn(row, key, "en"), tn(row, key, "zh"));
  }
  checkFields(TRADE_LINES, "name", "light", "capstone");
  checkFields(ORIGINS, "name", "rule", "loadout");
  checkFields(
    ORIGINS.filter((o) => o.fleetRule),
    "fleetRule",
  );
  checkFields(WORKER_TYPES, "label", "plural");
  checkFields(MERCHANT_RATINGS, "label");
  checkFields(SEALS, "name", "rule");
  checkFields(MERITS, "name", "desc");
  checkFields(
    Object.values(DIFFICULTIES),
    "name",
    "badge",
    "tagline",
    "summary",
  );
  checkFields(Object.values(CHART_TRAIT_INFO), "name", "desc");
});

test("price breakdowns keep every named source, amount and unit", () => {
  for (const entry of [
    ...BOONS,
    ...MODULES,
    ...CURIOS,
    ...ORIGINS,
    ...EDICTS,
    ...BURDENS,
    ...TRADE_LINES,
    ...Object.values(CHART_TRAIT_INFO),
  ]) {
    assert(Boolean(entry.nameZh), entry.name);
    assertEqual(entityNameZh(entry.name), entry.nameZh, entry.name);
  }
  for (const w of WORKER_TYPES)
    assertEqual(priceLabel(`${w.label} wage`, "zh"), `${w.labelZh}工钱`, w.id);
  for (const [en, zh] of [
    ["Hemp Monopoly (2 Gold off per Hemp)", "麻布专营（每份麻布减免2金币）"],
    [
      "Kiln Cellar module (2 Gold off per unit)",
      "窑火地窖船只模块（每份减免2金币）",
    ],
    ["Freight line (2 Gold off)", "航运商路（减免2金币）"],
    ["Smuggler's Hold module (15% off)", "走私暗舱船只模块（减免15%）"],
    [
      "Silk Winds on Silk, Cotton Clothes, Brocade and Sachet",
      "丝路顺风（丝绸、布衣、绫罗绸缎和香囊）",
    ],
  ]) {
    assertEqual(priceLabel(en, "en"), en, "English label");
    assertEqual(priceLabel(en, "zh"), zh, en);
  }
});

test("missing translations cannot expose a key or the opposite language", () => {
  assertEqual(tn({ name: "Old name" }, "name", "zh"), "暂无资料", "old save");
  assertEqual(
    localeName("toString", ITEM_NAMES_ZH, "zh"),
    "未知",
    "prototype key",
  );
  assertEqual(
    localeName("未知", ITEM_NAMES_ZH, "en"),
    "Unknown",
    "unknown item",
  );
  assertEqual(
    priceLabel("Old discount (1 Gold off)", "zh"),
    "其他价格调整",
    "old price",
  );
});

suite("Steps of a round: names, never numbers");

test("no screen, rule or ledger line counts the phases", () => {
  const files = [
    ...readdirSync(join(ROOT, "src"), { recursive: true, encoding: "utf8" }),
  ].filter(
    (f) =>
      /\.tsx?$/.test(f) &&
      /^(components|lib\/i18n|lib\/game\/(glossary|manual|logCatalog))/.test(f),
  );
  assert(files.length > 40, `only ${files.length} files to read`);
  const numbered: string[] = [];
  for (const file of files)
    source(file)
      .split("\n")
      .forEach((line, i) => {
        // A comment may still speak of the engine's own numbers.
        if (/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(line)) return;
        if (/\bPhase \d|第\s*[一二三四五六\d]\s*阶段/.test(line))
          numbered.push(`${file}:${i + 1}`);
      });
  assertEqual(numbered.join(", "), "", "lines that number a step");
});

summary();
