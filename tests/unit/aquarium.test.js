import { describe, expect, it } from 'vitest';
import {
  aquariumCandidate,
  aquariumError,
  aquariumFromRecipe,
  aquariumHint,
  aquariumSolved,
} from '../../src/games/aquarium/puzzle.js';
import { orient } from '../../src/shared/calendar.js';
import aquariumGame, { isWaterBlocked } from '../../src/games/aquarium/index.js';

describe('aquarium generator and game helpers', () => {
  it('generates valid gravity-compliant Aquarium puzzles across all levels', () => {
    for (let level = 0; level < 3; level++) {
      let grid = null;
      for (let i = 0; i < 20 && !grid; i++) {
        grid = aquariumCandidate(Math.imul(i + 50, 2654435761) >>> 0, level);
      }
      expect(grid).toBeTruthy();
      const { w, h, tanks, tankCells, rowTargets, colTargets, solution } = grid;
      expect(tanks).toHaveLength(w * h);
      expect(solution).toHaveLength(w * h);

      // Every tank must have >= 2 cells and satisfy gravity (all cells at same row equal, water below water).
      for (let t = 0; t < tankCells.length; t++) {
        expect(tankCells[t].length).toBeGreaterThanOrEqual(2);
        const byRow = new Map();
        for (const c of tankCells[t]) {
          const y = Math.floor(c / w);
          if (!byRow.has(y)) byRow.set(y, []);
          byRow.get(y).push(solution[c]);
        }
        const rows = [...byRow.keys()].sort((a, b) => a - b);
        let seenWater = false;
        for (const y of rows) {
          const vals = byRow.get(y);
          expect(vals.every(v => v === vals[0])).toBe(true);
          if (vals[0] === 1) seenWater = true;
          else expect(seenWater).toBe(false);
        }
      }

      // Row and column targets match the solution exactly and leave no row or column empty or full.
      for (let y = 0; y < h; y++) {
        let sum = 0;
        for (let x = 0; x < w; x++) sum += solution[y * w + x];
        expect(sum).toBe(rowTargets[y]);
        expect(rowTargets[y]).toBeGreaterThan(0);
        expect(rowTargets[y]).toBeLessThan(w);
      }
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let y = 0; y < h; y++) sum += solution[y * w + x];
        expect(sum).toBe(colTargets[x]);
        expect(colTargets[x]).toBeGreaterThan(0);
        expect(colTargets[x]).toBeLessThan(h);
      }
    }
  });

  it('solves a generated puzzle step by step using only pure deductive hints', () => {
    const grid = aquariumCandidate(Math.imul(11, 2654435761) >>> 0, 0);
    expect(grid).toBeTruthy();
    const entries = {};
    for (let step = 0; step < grid.w * grid.h; step++) {
      if (aquariumSolved(grid, entries)) break;
      const hint = aquariumHint(grid, entries);
      expect(hint).toBeTruthy();
      expect(['W', 'X']).toContain(hint.value);
      entries[hint.cell] = hint.value;
    }
    expect(aquariumSolved(grid, entries)).toBe(true);
    expect(aquariumError(grid, entries)).toBeNull();
  });

  it('reports errors accurately and preserves gravity under horizontal mirroring', () => {
    const seed = Math.imul(17, 2654435761) >>> 0;
    const base = aquariumFromRecipe(orient([seed], 0, 0), 0);
    const mirrored = aquariumFromRecipe(orient([seed], 0, 1), 0);
    expect(base).toBeTruthy();
    expect(mirrored).toBeTruthy();
    expect(mirrored.rowTargets).toEqual(base.rowTargets);
    expect(mirrored.colTargets).toEqual([...base.colTargets].reverse());

    const waterCell = base.solution.findIndex(v => v === 1);
    const emptyCell = base.solution.findIndex(v => v === 0);
    expect(aquariumError(base, { [waterCell]: 'X' })?.cell).toBe(waterCell);
    expect(aquariumError(base, { [emptyCell]: 'W' })?.cell).toBe(emptyCell);
    expect(aquariumError(base, { [waterCell]: 'W', [emptyCell]: 'X' })).toBeNull();
  });

  it('places × directly on forward tap when a row or column water target is already reached', () => {
    const grid = aquariumCandidate(Math.imul(11, 2654435761) >>> 0, 0);
    expect(grid).toBeTruthy();

    const waterCell = grid.solution.findIndex(v => v === 1);
    expect(isWaterBlocked(grid, {}, waterCell)).toBe(false);
    expect(aquariumGame.applyAction(grid, { cells: {}, solved: false }, waterCell, 1)?.next.cells[waterCell]).toBe('W');

    // Fill row 0 up to rowTargets[0] with water; any remaining empty cell in row 0 should jump straight to 'X'.
    const cells = {};
    let placed = 0;
    let emptyInRow = -1;
    for (let x = 0; x < grid.w; x++) {
      if (placed < grid.rowTargets[0]) {
        cells[x] = 'W';
        placed++;
      } else {
        emptyInRow = x;
      }
    }
    expect(emptyInRow).toBeGreaterThanOrEqual(0);
    expect(isWaterBlocked(grid, cells, emptyInRow)).toBe(true);
    expect(aquariumGame.applyAction(grid, { cells, solved: false }, emptyInRow, 1)?.next.cells[emptyInRow]).toBe('X');
  });
});
