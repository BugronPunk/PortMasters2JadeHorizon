// =====================================================================
// Minimal assert based test harness for the game logic test scripts in
// this directory. No framework dependency (jest/vitest aren't installed
// in this project), just enough structure to group assertions, report
// failures with context, and exit nonzero on the first regression a CI
// or a developer needs to notice.
// =====================================================================

import { renderLog, type LogLine } from "../../src/lib/game/logEntry";
import { createRng } from "../../src/lib/game/rng";

type Result = { name: string; error?: string };

const results: Result[] = [];
let currentSuite = "";

export function suite(name: string) {
  currentSuite = name;
  console.log(`\n=== ${name} ===`);
}

export function test(name: string, fn: () => void) {
  const label = `${currentSuite} :: ${name}`;
  try {
    fn();
    results.push({ name: label });
  } catch (e) {
    results.push({ name: label, error: (e as Error).message });
  }
}

// The English of every ledger line, for tests that look for words in it.
export function english(logs: LogLine[]): string[] {
  return logs.map((line) => renderLog(line, "en"));
}

export function assert(cond: boolean, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

export function assertEqual<T>(actual: T, expected: T, msg: string) {
  if (actual !== expected) {
    throw new Error(
      `${msg}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

export function assertClose(
  actual: number,
  expected: number,
  eps: number,
  msg: string,
) {
  if (Math.abs(actual - expected) > eps) {
    throw new Error(`${msg}: expected ~${expected} (±${eps}), got ${actual}`);
  }
}

// Compares as multisets: order is ignored, so only reach for it where order
// carries no meaning. A sequence that must stay in order (a draw queue, a
// phase list) needs its own ordered assertion.
export function assertArrayEqual<T>(actual: T[], expected: T[], msg: string) {
  const a = [...actual].sort();
  const b = [...expected].sort();
  if (a.length !== b.length || a.some((v, i) => v !== b[i])) {
    throw new Error(
      `${msg}: expected [${b.join(", ")}], got [${a.join(", ")}]`,
    );
  }
}

// A named engine stream to pin, and the draw within it the case cares about.
// `round` and `epoch` override the state's own values, so one search can pin
// the same stream across every round of a voyage.
type SeedProbe = {
  stream: string;
  draw?: number;
  round?: number;
  epoch?: number;
  predicate: (roll: number) => boolean;
};

// The engine's chance effects draw from streams keyed by seedBase, voyage
// epoch and round (see streamRng in engine/core). A test pins a branch by
// finding a seedBase whose named stream lands where the case needs it. The
// search is pure and always starts at zero, so the chosen seed is stable run
// to run, and one call can satisfy several probes at once: the same seed can
// pin the broker's corruption roll and the raid roll that follows it.
export function seedBaseWhere(
  state: { voyageEpoch: number; currentRound: number },
  probes: SeedProbe[],
): string {
  for (let i = 0; i < 50000; i++) {
    const seedBase = `pinned-${i}`;
    let ok = true;
    for (const probe of probes) {
      const rng = createRng(
        `${seedBase}:V${probe.epoch ?? state.voyageEpoch}:R${
          probe.round ?? state.currentRound
        }:${probe.stream}`,
      );
      let roll = rng();
      for (let d = 0; d < (probe.draw ?? 0); d++) roll = rng();
      if (!probe.predicate(roll)) {
        ok = false;
        break;
      }
    }
    if (ok) return seedBase;
  }
  throw new Error(
    `No seedBase found for ${probes.map((p) => p.stream).join(", ")}`,
  );
}

// The common case: one stream, one draw, one side of a threshold.
export function seedBaseForRoll(
  state: { voyageEpoch: number; currentRound: number },
  stream: string,
  predicate: (roll: number) => boolean,
  draw = 0,
): string {
  return seedBaseWhere(state, [{ stream, draw, predicate }]);
}

export function reportResults(results: Result[]): boolean {
  const failed = results.filter((r) => r.error);
  const passed = results.length - failed.length;
  console.log(`\n${"=".repeat(60)}`);
  console.log(`${passed}/${results.length} passed`);
  if (failed.length) {
    console.log(`\n${failed.length} FAILURE(S):`);
    for (const f of failed) {
      console.log(`  ✗ ${f.name}`);
      console.log(`      ${f.error}`);
    }
  }
  console.log("=".repeat(60));
  return failed.length === 0;
}

export function summary(): boolean {
  return reportResults(results);
}
