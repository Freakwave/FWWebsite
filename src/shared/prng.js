/**
 * Deterministic PRNG shared across puzzle generators.
 * Uses a 32-bit Murmur3-style avalanche seed mix followed by an LCG.
 */
export function makeRng(seed) {
  let state = seed >>> 0;
  state = Math.imul(state ^ (state >>> 16), 2246822519) >>> 0;
  state = Math.imul(state ^ (state >>> 13), 3266489917) >>> 0;
  state ^= state >>> 16;

  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const int = (min, max) => min + Math.floor(next() * (max - min + 1));
  const pick = items => items[Math.floor(next() * items.length)];
  const shuffleInPlace = arr => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  const shuffle = items => shuffleInPlace(items.slice());

  return { next, int, pick, shuffle, shuffleInPlace };
}
