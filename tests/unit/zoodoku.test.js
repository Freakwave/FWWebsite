import { describe, expect, it } from 'vitest';
import {
  zoodokuCandidate,
  zoodokuError,
  zoodokuHint,
  zoodokuLevels,
  zoodokuSolved,
} from '../../src/js/zoodoku.js';

describe('Zoodoku puzzles', () => {
  it('generates valid N-rooks puzzles with obstacles, features, and culprit pair across all levels', () => {
    for (const level of [0, 1, 2]) {
      const seed = Math.imul(level + 7, 2654435761) >>> 0;
      const grid = zoodokuCandidate(seed, level);
      expect(grid).toBeTruthy();
      expect(grid.size).toBe(zoodokuLevels[level].size);
      expect(grid.animals).toHaveLength(grid.size);
      expect(grid.solution).toHaveLength(grid.size);

      // Exactly one animal per row and column, never on an obstacle.
      const rows = new Set();
      const cols = new Set();
      for (const cell of grid.solution) {
        expect(grid.obstacles[cell]).toBeNull();
        rows.add(Math.floor(cell / grid.size));
        cols.add(cell % grid.size);
      }
      expect(rows.size).toBe(grid.size);
      expect(cols.size).toBe(grid.size);

      // Pippa (victim) and culprit share culpritRoom with no third animal.
      const inCulpritRoom = grid.solution
        .map((cell, a) => ({ a, room: grid.rooms[cell] }))
        .filter(x => x.room === grid.culpritRoom)
        .map(x => x.a);
      expect(inCulpritRoom.sort((a, b) => a - b)).toEqual(
        [grid.culprit, grid.victim].sort((a, b) => a - b),
      );
    }
  });

  it('solves every level step-by-step using only pure zoodokuHint() deductions', () => {
    for (const level of [0, 1, 2]) {
      const seed = Math.imul(level + 31, 2654435761) >>> 0;
      const grid = zoodokuCandidate(seed, level);
      expect(grid).toBeTruthy();
      const state = { placements: {}, notes: {}, marks: [] };
      let guard = 0;
      while (!zoodokuSolved(grid, state) && guard < grid.size + 4) {
        const hint = zoodokuHint(grid, state);
        expect(hint).toBeTruthy();
        expect(hint.animal).toBeDefined();
        expect(hint.cell).toBeDefined();
        state.placements[hint.animal] = hint.cell;
        guard++;
      }
      expect(zoodokuSolved(grid, state)).toBe(true);
      expect(zoodokuError(grid, state)).toBeNull();
    }
  });

  it('detects wrong animal placements and wrong exclusion marks via zoodokuError()', () => {
    const grid = zoodokuCandidate(2654435761, 0);
    const correctCell = grid.solution[0];
    const wrongCell = grid.solution[1];

    expect(zoodokuError(grid, { placements: { 0: wrongCell }, marks: [] })?.animal).toBe(0);
    expect(zoodokuError(grid, { placements: {}, marks: [correctCell] })?.cell).toBe(correctCell);
    expect(zoodokuError(grid, { placements: { 0: correctCell }, marks: [] })).toBeNull();
  });
});
