import { describe, expect, it } from 'vitest';
import { levels } from '../../src/shared/levels.js';
import { akariHint, akariModel, akariOrtho, deduceAkari } from '../../src/games/akari/deductions.js';
import { akariCandidate, akariError, akariFromRecipe, isAkariSolved } from '../../src/games/akari/puzzle.js';

describe('Laternenhof (Akari)', () => {
  it('generates deductively solvable puzzles with standard dimensions, connected courtyards, and no empty rows/columns', () => {
    for (let lvl = 0; lvl < levels.length; lvl++) {
      let grid = null;
      for (let s = 1; s <= 100 && !grid; s++) {
        grid = akariCandidate(Math.imul(s, 2654435761) >>> 0, lvl);
      }
      expect(grid).toBeTruthy();
      expect(grid.w).toBe(levels[lvl].w);
      expect(grid.h).toBe(levels[lvl].h);

      // Every row and column has at least one lantern
      for (let y = 0; y < grid.h; y++) {
        let count = 0;
        for (let x = 0; x < grid.w; x++) if (grid.solution[y * grid.w + x] === 1) count++;
        expect(count).toBeGreaterThan(0);
      }
      for (let x = 0; x < grid.w; x++) {
        let count = 0;
        for (let y = 0; y < grid.h; y++) if (grid.solution[y * grid.w + x] === 1) count++;
        expect(count).toBeGreaterThan(0);
      }

      // All white courtyard cells form a single orthogonally connected component (no isolated enclosures)
      const whiteIndices = [];
      for (let i = 0; i < grid.n; i++) if (grid.walls[i] === -2) whiteIndices.push(i);
      const seen = new Uint8Array(grid.n);
      const queue = [whiteIndices[0]];
      seen[whiteIndices[0]] = 1;
      for (let head = 0; head < queue.length; head++) {
        for (const nb of akariOrtho(grid.w, grid.h, queue[head])) {
          if (grid.walls[nb] === -2 && !seen[nb]) {
            seen[nb] = 1;
            queue.push(nb);
          }
        }
      }
      expect(queue.length).toBe(whiteIndices.length);

      // Difficulty separation: Mittel requires at least 2 advanced deductions
      if (lvl === 1) {
        const res = deduceAkari(akariModel(grid));
        const adv = (res.rules.wall_diagonal_block ?? 0) +
          (res.rules.unlit_common_blocker ?? 0) +
          (res.rules.wall_subset_diff ?? 0);
        expect(adv).toBeGreaterThanOrEqual(2);
      }

      const solvedCells = {};
      for (let i = 0; i < grid.n; i++) {
        if (grid.solution[i] === 1) solvedCells[i] = 'L';
      }
      expect(akariError(grid, solvedCells)).toBeNull();
      expect(isAkariSolved(grid, solvedCells)).toBe(true);
    }
  });

  it('verifies all 4 mirrored orientations cleanly via pure deduction', () => {
    let seed = 0;
    for (let s = 1; s <= 100; s++) {
      const candidateSeed = Math.imul(s, 2654435761) >>> 0;
      if (akariCandidate(candidateSeed, 0)) { seed = candidateSeed; break; }
    }
    expect(seed).toBeGreaterThan(0);

    for (let cycle = 0; cycle < 4; cycle++) {
      const grid = akariFromRecipe({ seed }, 0, cycle);
      const board = akariModel(grid);
      const res = deduceAkari(board);
      expect(res.contradiction).toBe(false);
      expect(res.stuck).toBe(false);
      for (let i = 0; i < grid.n; i++) {
        if (grid.walls[i] !== -2) continue;
        expect(board.cells[i] === 1 ? 1 : 0).toBe(grid.solution[i]);
      }
    }
  });

  it('returns single-step hints and safely ignores mistaken player X marks', () => {
    let grid = null;
    for (let s = 1; s <= 100 && !grid; s++) {
      grid = akariCandidate(Math.imul(s, 2654435761) >>> 0, 0);
    }
    const hint = akariHint(grid, {});
    expect(hint).toBeTruthy();
    expect(['L', 'X']).toContain(hint.value);
    expect(hint.value === 'L' ? 1 : 0).toBe(grid.solution[hint.cell]);

    const firstLantern = grid.solution.findIndex(v => v === 1);
    const safeHint = akariHint(grid, { [firstLantern]: 'X' });
    expect(safeHint).toBeTruthy();
    expect(safeHint.value === 'L' ? 1 : 0).toBe(grid.solution[safeHint.cell]);

    // Placing a real lantern without marking yellow lit cells must never trigger a trivial × hint
    const placed = { [firstLantern]: 'L' };
    const nextHint = akariHint(grid, placed);
    expect(nextHint).toBeTruthy();
    expect(['lantern_ray_block', 'wall_full']).not.toContain(nextHint.rule);
  });

  it('detects two mutually illuminating lanterns as an error', () => {
    let grid = null;
    for (let s = 1; s <= 100 && !grid; s++) {
      grid = akariCandidate(Math.imul(s, 2654435761) >>> 0, 0);
    }
    let a = -1, b = -1;
    for (let i = 0; i < grid.n && a === -1; i++) {
      if (grid.walls[i] === -2 && i % grid.w < grid.w - 1 && grid.walls[i + 1] === -2) {
        a = i;
        b = i + 1;
      }
    }
    const err = akariError(grid, { [a]: 'L', [b]: 'L' });
    expect(err).toBeTruthy();
    expect(err.message).toContain('gegenseitig');
  });
});
