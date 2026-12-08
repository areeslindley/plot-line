/**
 * Deterministic randomness for the daily chart.
 * Pure functions only: no Date.now(), no Math.random().
 */

export type Rng = () => number;

/** FNV-1a 32-bit hash of a string. */
export const hashString = (input: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

/** mulberry32: small, fast, good-enough PRNG returning floats in [0, 1). */
export const mulberry32 = (seed: number): Rng => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const rngFor = (key: string): Rng => mulberry32(hashString(key));

export const uniform = (rng: Rng, lo: number, hi: number): number =>
  lo + (hi - lo) * rng();

export const randInt = (rng: Rng, lo: number, hiInclusive: number): number =>
  lo + Math.floor(rng() * (hiInclusive - lo + 1));

/** Standard normal via Box-Muller. */
export const gaussian = (rng: Rng): number => {
  const u = Math.max(rng(), 1e-12);
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

export const pick = <T>(rng: Rng, items: readonly T[]): T => {
  const item = items[Math.floor(rng() * items.length)];
  if (item === undefined) throw new Error('pick() from empty list');
  return item;
};

/** Fisher-Yates shuffle returning a new array. */
export const shuffle = <T>(rng: Rng, items: readonly T[]): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = out[i];
    const b = out[j];
    if (a === undefined || b === undefined) continue;
    out[i] = b;
    out[j] = a;
  }
  return out;
};
