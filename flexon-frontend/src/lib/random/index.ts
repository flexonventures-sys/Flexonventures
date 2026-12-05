/**
 * Seeded randomness for the engines (CLAUDE.md rule 4: no randomness without a
 * passed seed). Integer maths only, so every device gives the same sequence.
 */

/** A generator of numbers in [0, 1) that depends only on `seed` (mulberry32). */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A shuffled copy of `items` (Fisher-Yates) that depends only on `seed`. */
export function shuffle<T>(items: readonly T[], seed: number): T[] {
  const next = createRandom(seed);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    const a = out[i] as T;
    out[i] = out[j] as T;
    out[j] = a;
  }
  return out;
}
