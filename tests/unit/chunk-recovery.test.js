import { describe, expect, it } from 'vitest';
import { isChunkLoadError, shouldAttemptChunkReload } from '../../src/shell/chunk-recovery.js';

function createMemoryStorage() {
  const data = new Map();
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
  };
}

describe('chunk recovery', () => {
  it('recognizes dynamic import and CSS preload failures across browsers', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://giemsa.eu/assets/index-abc123.js'))).toBe(true);
    expect(isChunkLoadError(new TypeError('error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/index-abc123.css'))).toBe(true);
    expect(isChunkLoadError(new Error('Loading chunk 42 failed.'))).toBe(true);
  });

  it('ignores unrelated runtime errors', () => {
    expect(isChunkLoadError(new TypeError('Cannot read properties of undefined'))).toBe(false);
    expect(isChunkLoadError(new Error('Unknown game: foo'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });

  it('reloads once and enforces a cooldown to prevent reload loops', () => {
    const storage = createMemoryStorage();
    expect(shouldAttemptChunkReload(storage, 1_000)).toBe(true);
    expect(shouldAttemptChunkReload(storage, 10_000)).toBe(false);
    expect(shouldAttemptChunkReload(storage, 30_999)).toBe(false);
    expect(shouldAttemptChunkReload(storage, 31_000)).toBe(true);
  });

  it('fails safe without reloading when storage is unavailable or throws', () => {
    expect(shouldAttemptChunkReload(null, 1_000)).toBe(false);
    const throwingStorage = {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('SecurityError');
      },
    };
    expect(shouldAttemptChunkReload(throwingStorage, 1_000)).toBe(false);
  });
});
