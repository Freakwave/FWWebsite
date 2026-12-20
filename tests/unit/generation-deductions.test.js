import { expect, it } from 'vitest';
import { riverCandidate } from '../../src/js/river.js';
import { trackCandidate } from '../../src/js/tracks.js';
import { deduce, model, resolved } from '../../src/js/deductions.js';

it('fully certifies 200 generated puzzles with deterministic varied seeds', () => {
  for (let index = 0; index < 200; index++) {
    const level = index % 3;
    const seed = Math.imul(index + 1, 2654435761) >>> 0;
    const candidate = index % 2 ? trackCandidate(seed, level) : riverCandidate(seed, level);
    const values = candidate.given ?? { paths: [], marks: [] };
    const board = model(candidate, values);
    const result = deduce(board);
    expect(result.contradiction).toBeUndefined();
    expect(result.stuck).toBe(false);
    expect(board.masks.every(mask => resolved(mask) !== undefined)).toBe(true);
    expect(Object.values(candidate.rating.rules).reduce((sum, count) => sum + count, 0))
      .toBeGreaterThan(0);
  }
}, 120_000);
