import { renderEntry, type LogLine } from "./game/logEntry";

const KEY = "portmasters_ledger";
const KEPT_LINES = 100;

// One voyage of one captain. Only the latest is kept, so an old harbor never
// leaves anything behind.
type Voyage = { roomId: string; userId: string; epoch: number };

export function keepLedger(
  { roomId, userId, epoch }: Voyage,
  lines: readonly LogLine[],
) {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        roomId,
        userId,
        epoch,
        lines: lines.slice(-KEPT_LINES),
      }),
    );
  } catch {
    // Storage is full or refused. The ledger still holds until the page goes.
  }
}

export function recallLedger({ roomId, userId, epoch }: Voyage): LogLine[] {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (
      kept?.roomId !== roomId ||
      kept.userId !== userId ||
      kept.epoch !== epoch ||
      !Array.isArray(kept.lines)
    )
      return [];
    // A line written by another build, or by hand, is left out.
    return kept.lines.filter(
      (line: unknown): line is LogLine => renderEntry(line, "en") !== null,
    );
  } catch {
    return [];
  }
}
