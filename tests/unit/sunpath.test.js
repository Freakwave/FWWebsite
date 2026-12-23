import { describe, expect, it } from 'vitest';
import {
  mirrorSunpath,
  sunpathCandidate,
  sunpathError,
  sunpathHint,
  sunpathLevels,
  sunpathSolved,
} from '../../src/js/sunpath.js';
import { bitToObj, deduceSunpath, sunpathModel } from '../../src/js/sunpath-deductions.js';

describe('sunpath generator and gameplay helpers', () => {
  it('generates valid, deductively complete puzzles across all 3 levels', () => {
    for (let level = 0; level < sunpathLevels.length; level++) {
      const cfg = sunpathLevels[level];
      let grid = null;
      for (let attempt = 1; attempt <= 20 && !grid; attempt++) {
        const seed = Math.imul(attempt * 37 + level * 113 + 7, 2654435761) >>> 0;
        grid = sunpathCandidate(seed, level);
      }
      expect(grid).toBeTruthy();
      expect(grid.w).toBe(cfg.w);
      expect(grid.h).toBe(cfg.h);

      const cloudCount = grid.clouds.filter(Boolean).length;
      expect(cloudCount).toBeGreaterThanOrEqual(cfg.minClouds);
      expect(cloudCount).toBeLessThanOrEqual(cfg.maxClouds);

      const emptyCount = grid.w * grid.h - cloudCount;
      expect(grid.inventory.S + grid.inventory.K + grid.inventory.T).toBe(emptyCount);
      expect(grid.inventory.S).toBeGreaterThanOrEqual(2);
      expect(grid.inventory.K).toBeGreaterThanOrEqual(2);
      expect(grid.inventory.T).toBeGreaterThanOrEqual(2);

      expect(sunpathSolved(grid, grid.solution)).toBe(true);
      expect(sunpathError(grid, grid.solution)).toBeNull();

      // Verify all 4 mirrored orientations remain deductively solvable
      for (let cycle = 0; cycle < 4; cycle++) {
        const mirrored = mirrorSunpath(grid, cycle);
        const board = sunpathModel(mirrored);
        const res = deduceSunpath(board);
        expect(res.contradiction).toBe(false);
        expect(res.stuck).toBe(false);
        for (const cell of board.emptyCells) {
          expect(bitToObj(board.masks[cell])).toBe(mirrored.solution[cell]);
        }
      }
    }
  });

  it('detects wrong placements via sunpathError and rejects incomplete boards in sunpathSolved', () => {
    const grid = sunpathCandidate(2654435761, 0);
    expect(grid).toBeTruthy();
    const firstEmpty = grid.clouds.findIndex(c => !c);
    expect(sunpathSolved(grid, {})).toBe(false);

    const wrongObj = grid.solution[firstEmpty] === 'S' ? 'K' : 'S';
    const err = sunpathError(grid, { [firstEmpty]: wrongObj });
    expect(err).toBeTruthy();
    expect(err.cell).toBe(firstEmpty);
  });

  it('solves an entire puzzle step-by-step using only pure deductive hints', () => {
    const grid = sunpathCandidate(Math.imul(5, 2654435761) >>> 0, 0);
    expect(grid).toBeTruthy();

    const entries = {};
    const emptyCount = grid.clouds.filter(c => !c).length;
    for (let step = 0; step < emptyCount; step++) {
      const hint = sunpathHint(grid, entries);
      expect(hint).toBeTruthy();
      expect(hint.value).toBe(grid.solution[hint.cell]);
      expect(hint.reason.length).toBeGreaterThan(10);
      entries[hint.cell] = hint.value;
    }

    expect(sunpathSolved(grid, entries)).toBe(true);
  });
});
