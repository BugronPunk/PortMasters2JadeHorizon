// Hash an arbitrary string into a 32 bit unsigned integer (xfnv1a).
function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

// mulberry32: returns a function producing floats in [0, 1).
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Rng = () => number;

export function createRng(seedStr: string): Rng {
  return mulberry32(hashSeed(seedStr));
}

// Seeded integer in [min, max] inclusive.
export function randInt(rng: Rng, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function pick<T>(rng: Rng, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

// Match the generator's [0, 1) range. A boundary belongs to the next
// interval, and a zero weight has no interval even when the roll is zero.
export function weightedPick<T>(
  rng: Rng,
  items: readonly (readonly [T, number])[],
): T {
  let total = 0;
  for (const [, weight] of items) {
    if (weight < 0) throw new RangeError("Weights must be nonnegative");
    total += weight;
  }
  if (!Number.isFinite(total) || total <= 0)
    throw new RangeError("Expected a positive finite total weight");

  const roll = rng() * total;
  let end = 0;
  for (const [item, weight] of items) {
    end += weight;
    if (roll < end) return item;
  }
  throw new RangeError("Roll outside the weighted pool");
}

// A seeded Fisher Yates shuffle, so the order depends only on the stream.
export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
