// Seeded RNG (mulberry32) — every random choice in the game comes from here
// so a run with the same seed draws the same world: same bushes, same tyre
// stacks, same AI jitter. Determinism is what makes screenshots reproducible.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Roll a value in [min, max) from a seeded rng.
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// Pick one element of an array from a seeded rng.
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}
