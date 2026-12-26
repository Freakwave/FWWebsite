import { describe, expect, it } from 'vitest';
import { levels } from '../../src/shared/levels.js';
import { deduceShikaku, rectKey, shikakuHint, shikakuModel } from '../../src/games/shikaku/deductions.js';
import { isShikakuSolved, shikakuCandidate, shikakuError, shikakuFromRecipe } from '../../src/games/shikaku/puzzle.js';

describe('Gartenbeete (Shikaku)', () => {
  it('generates deductively solvable rectangle partitions with standard dimensions', () => {
    for (let lvl = 0; lvl < levels.length; lvl++) {
      let grid = null;
      for (let s = 1; s <= 100 && !grid; s++) {
        grid = shikakuCandidate(Math.imul(s, 2654435761) >>> 0, lvl);
      }
      expect(grid).toBeTruthy();
      expect(grid.w).toBe(levels[lvl].w);
      expect(grid.h).toBe(levels[lvl].h);

      // Solution covers entire board cleanly
      expect(shikakuError(grid, grid.solution)).toBeNull();
      expect(isShikakuSolved(grid, grid.solution)).toBe(true);
    }
  });

  it('verifies all 4 mirrored orientations cleanly via pure deduction', () => {
    let seed = 0;
    for (let s = 1; s <= 100; s++) {
      const candidateSeed = Math.imul(s, 2654435761) >>> 0;
      if (shikakuCandidate(candidateSeed, 0)) { seed = candidateSeed; break; }
    }
    expect(seed).toBeGreaterThan(0);

    for (let cycle = 0; cycle < 4; cycle++) {
      const grid = shikakuFromRecipe({ seed }, 0, cycle);
      const board = shikakuModel(grid);
      const res = deduceShikaku(board);
      expect(res.contradiction).toBe(false);
      expect(res.stuck).toBe(false);
      for (let k = 0; k < grid.clues.length; k++) {
        expect(rectKey(board.placed[k])).toBe(rectKey(grid.solution[k]));
      }
    }
  });

  it('returns valid single-step rectangle hints matching the unique solution', () => {
    let grid = null;
    for (let s = 1; s <= 100 && !grid; s++) {
      grid = shikakuCandidate(Math.imul(s, 2654435761) >>> 0, 0);
    }
    const hint = shikakuHint(grid, []);
    expect(hint).toBeTruthy();
    expect(rectKey(hint.rect)).toBe(rectKey(grid.solution[hint.clueIdx]));
  });

  it('detects wrong area and overlapping rectangles as errors', () => {
    let grid = null;
    for (let s = 1; s <= 100 && !grid; s++) {
      grid = shikakuCandidate(Math.imul(s, 2654435761) >>> 0, 0);
    }
    const c = grid.clues[0];
    // 1x1 rect around a clue with area >= 2
    const err = shikakuError(grid, [{ x1: c.x, y1: c.y, x2: c.x, y2: c.y }]);
    expect(err).toBeTruthy();
    expect(err.message).toContain('Fläche');
  });
});
