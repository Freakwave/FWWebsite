import { describe, expect, it } from 'vitest';
import { levels } from '../../src/shared/levels.js';
import { deduceTents, tentsHint, tentsModel } from '../../src/games/tents/deductions.js';
import { isTentsSolved, tentsCandidate, tentsError, tentsFromRecipe } from '../../src/games/tents/puzzle.js';

describe('Zeltplatz (Tents & Trees)', () => {
  it('generates deductively solvable puzzles with standard dimensions and no empty rows/columns', () => {
    for (let lvl = 0; lvl < levels.length; lvl++) {
      let grid = null;
      for (let s = 1; s <= 100 && !grid; s++) {
        grid = tentsCandidate(Math.imul(s, 2654435761) >>> 0, lvl);
      }
      expect(grid).toBeTruthy();
      expect(grid.w).toBe(levels[lvl].w);
      expect(grid.h).toBe(levels[lvl].h);

      // No empty row or column (every row/col has at least one tree or tent)
      for (let y = 0; y < grid.h; y++) {
        let hasFeature = false;
        for (let x = 0; x < grid.w; x++) {
          const i = y * grid.w + x;
          if (grid.treeSet.has(i) || grid.solution[i] === 1) hasFeature = true;
        }
        expect(hasFeature).toBe(true);
      }
      for (let x = 0; x < grid.w; x++) {
        let hasFeature = false;
        for (let y = 0; y < grid.h; y++) {
          const i = y * grid.w + x;
          if (grid.treeSet.has(i) || grid.solution[i] === 1) hasFeature = true;
        }
        expect(hasFeature).toBe(true);
      }

      // Solved state passes isTentsSolved and has no error
      const solvedCells = {};
      for (let i = 0; i < grid.n; i++) {
        if (grid.solution[i] === 1) solvedCells[i] = 'T';
      }
      expect(tentsError(grid, solvedCells)).toBeNull();
      expect(isTentsSolved(grid, solvedCells)).toBe(true);
    }
  });

  it('verifies all 4 mirrored orientations cleanly via pure deduction', () => {
    let seed = 0;
    for (let s = 1; s <= 100; s++) {
      const candidateSeed = Math.imul(s, 2654435761) >>> 0;
      if (tentsCandidate(candidateSeed, 0)) { seed = candidateSeed; break; }
    }
    expect(seed).toBeGreaterThan(0);

    for (let cycle = 0; cycle < 4; cycle++) {
      const grid = tentsFromRecipe({ seed }, 0, cycle);
      const board = tentsModel(grid);
      const res = deduceTents(board);
      expect(res.contradiction).toBe(false);
      expect(res.stuck).toBe(false);
      for (let i = 0; i < grid.n; i++) {
        if (grid.treeSet.has(i)) continue;
        expect(board.cells[i] === 1 ? 1 : 0).toBe(grid.solution[i]);
      }
    }
  });

  it('returns single-step hints and ignores mistaken player X marks safely', () => {
    let grid = null;
    for (let s = 1; s <= 100 && !grid; s++) {
      grid = tentsCandidate(Math.imul(s, 2654435761) >>> 0, 0);
    }
    const hint = tentsHint(grid, {});
    expect(hint).toBeTruthy();
    expect(['T', 'X']).toContain(hint.value);
    expect(hint.value === 'T' ? 1 : 0).toBe(grid.solution[hint.cell]);

    // Mistaken X mark on a true tent should not cause a false hint
    const firstTent = grid.solution.findIndex(v => v === 1);
    const safeHint = tentsHint(grid, { [firstTent]: 'X' });
    expect(safeHint).toBeTruthy();
    expect(safeHint.value === 'T' ? 1 : 0).toBe(grid.solution[safeHint.cell]);
  });

  it('detects touching tents as an error', () => {
    let grid = null;
    for (let s = 1; s <= 100 && !grid; s++) {
      grid = tentsCandidate(Math.imul(s, 2654435761) >>> 0, 0);
    }
    // Find two diagonally or orthogonally adjacent non-tree cells
    let a = -1, b = -1;
    for (let i = 0; i < grid.n && a === -1; i++) {
      if (grid.treeSet.has(i)) continue;
      if (i % grid.w < grid.w - 1 && !grid.treeSet.has(i + 1)) {
        a = i;
        b = i + 1;
      }
    }
    const err = tentsError(grid, { [a]: 'T', [b]: 'T' });
    expect(err).toBeTruthy();
    expect(err.message).toContain('berühren');
  });
});
