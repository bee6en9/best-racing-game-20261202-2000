// Seeded RNG (mulberry32) so a ?seed= run is deterministic: the same seed
// always deals the same rivals, the same wobble and the same decorations.
export function createRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] from a seeded random. */
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** Pick one entry from a list with a seeded random. */
export function randomPick(random, list) {
  return list[Math.floor(random() * list.length)];
}
