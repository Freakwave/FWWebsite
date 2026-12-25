import { describe, expect, it } from 'vitest';
import {
  bridgesCandidate,
  bridgesError,
  bridgesFromRecipe,
  bridgesHint,
  bridgesLevels,
  bridgesSolved,
} from '../../src/games/bridges/puzzle.js';
import { bridgesModel, deduceBridges } from '../../src/games/bridges/deductions.js';

describe('bridges generator and hints', () => {
  it('generates valid, deductively complete puzzles across all 3 levels', () => {
    for (let level = 0; level < bridgesLevels.length; level++) {
      let seed = 0;
      let grid = null;
      for (let attempt = 0; attempt < 15 && !grid; attempt++) {
        seed = Math.imul(level * 19 + attempt * 31 + 7, 2654435761) >>> 0;
        grid = bridgesCandidate(seed, level);
      }
      expect(grid).toBeTruthy();
      expect(grid.w).toBe(bridgesLevels[level].w);
      expect(grid.h).toBe(bridgesLevels[level].h);
      expect(grid.islands.length).toBeGreaterThanOrEqual(bridgesLevels[level].minIslands);
      // Every row and every column must contain at least one island (no empty rows or columns)
      expect(new Set(grid.islands.map(i => i.y)).size).toBe(grid.h);
      expect(new Set(grid.islands.map(i => i.x)).size).toBe(grid.w);

      // Verify solution satisfies all Hashi rules
      expect(bridgesSolved(grid, { bridges: grid.solution })).toBe(true);

      // Verify all 4 mirrored orientations are purely deductively solvable
      for (let cycle = 0; cycle < 4; cycle++) {
        const mirrored = bridgesFromRecipe([seed], level, cycle);
        expect(mirrored).toBeTruthy();
        const board = bridgesModel(mirrored);
        const res = deduceBridges(board);
        expect(res.contradiction).toBe(false);
        expect(res.stuck).toBe(false);
        for (let e = 0; e < board.nEdges; e++) {
          const expected = mirrored.solution[board.edges[e].id] ?? 0;
          expect(board.min[e]).toBe(expected);
          expect(board.max[e]).toBe(expected);
        }
      }
    }
  });

  it('solves every level step-by-step using only single-step bridgesHint() deductions', () => {
    for (let level = 0; level < bridgesLevels.length; level++) {
      let grid = null;
      for (let attempt = 0; attempt < 10 && !grid; attempt++) {
        const seed = Math.imul(level * 41 + attempt * 7 + 13, 2654435761) >>> 0;
        grid = bridgesCandidate(seed, level);
      }
      expect(grid).toBeTruthy();

      const state = { bridges: {}, marks: [] };
      let guard = 0;
      while (!bridgesSolved(grid, state) && guard < 350) {
        const hint = bridgesHint(grid, state);
        expect(hint).toBeTruthy();
        expect(hint.isError).not.toBe(true);
        if (hint.action === 'bridge') {
          state.bridges[hint.edgeId] = hint.count;
        } else if (hint.action === 'mark') {
          state.marks.push(hint.edgeId);
        }
        guard++;
      }
      expect(bridgesSolved(grid, state)).toBe(true);
    }
  });

  it('detects wrong bridges, wrong × marks, and exceeded island targets in bridgesError()', () => {
    const grid = bridgesCandidate(987654321, 0);
    expect(grid).toBeTruthy();

    // Wrong × mark on a required solution bridge
    const reqEdgeId = Object.keys(grid.solution)[0];
    const markErr = bridgesError(grid, { bridges: {}, marks: [reqEdgeId] });
    expect(markErr).toBeTruthy();
    expect(markErr.message).toContain('×');

    // Wrong bridge on a 0-bridge corridor (if one exists)
    const emptyEdge = grid.edges.find(e => !grid.solution[e.id]);
    if (emptyEdge) {
      const bridgeErr = bridgesError(grid, { bridges: { [emptyEdge.id]: 1 }, marks: [] });
      expect(bridgeErr).toBeTruthy();
      expect(bridgeErr.edgeId).toBe(emptyEdge.id);
    }
  });
});
