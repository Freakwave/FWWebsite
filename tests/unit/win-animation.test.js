import { describe, expect, it } from 'vitest';
import dailyPuzzles from '../../src/js/daily-puzzles.json' with { type: 'json' };
import { puzzle } from '../../src/js/river.js';
import { trackPuzzle } from '../../src/js/tracks.js';
import { fieldsPuzzle } from '../../src/js/fields.js';
import { buildFieldsRegions, buildRiverCycle, buildTrackRoute } from '../../src/js/win-animation.js';

const sampleDate = Object.keys(dailyPuzzles).sort()[0];

describe('win-animation route geometry', () => {
  it('traces a continuous start-to-end track route and SVG path across all levels', () => {
    for (const level of [0, 1, 2]) {
      const grid = trackPuzzle(sampleDate, level);
      const data = buildTrackRoute(grid);
      expect(data).toBeTruthy();
      const expectedCount = grid.solution.filter(Boolean).length;
      expect(data.cells).toHaveLength(expectedCount);
      expect(new Set(data.cells).size).toBe(expectedCount);
      expect(data.pathD.startsWith('M')).toBe(true);
      expect(data.motionD.startsWith('M')).toBe(true);
      // Every consecutive pair in the route must be orthogonally adjacent.
      for (let i = 1; i < data.cells.length; i++) {
        const a = data.cells[i - 1];
        const b = data.cells[i];
        const dist = Math.abs((a % grid.w) - (b % grid.w)) +
          Math.abs(Math.floor(a / grid.w) - Math.floor(b / grid.w));
        expect(dist).toBe(1);
      }
    }
  });

  it('traces a closed river cycle with rounded corners across all levels', () => {
    for (const level of [0, 1, 2]) {
      const grid = puzzle(sampleDate, level);
      const data = buildRiverCycle(grid);
      expect(data).toBeTruthy();
      const activeCount = grid.cells.length - grid.islands.size;
      expect(data.order).toHaveLength(activeCount);
      expect(new Set(data.order).size).toBe(activeCount);
      expect(data.pathD.startsWith('M')).toBe(true);
      expect(data.pathD.endsWith('Z')).toBe(true);
      expect(data.pathD).toContain('Q');
      // Verify wrap-around adjacency from last cell back to first cell.
      for (let i = 0; i < data.order.length; i++) {
        const a = data.order[i];
        const b = data.order[(i + 1) % data.order.length];
        const dist = Math.abs((a % grid.w) - (b % grid.w)) +
          Math.abs(Math.floor(a / grid.w) - Math.floor(b / grid.w));
        expect(dist).toBe(1);
      }
    }
  });

  it('extracts all solved Farbfelder regions, borders, wheat cells, and water cells across all levels', () => {
    for (const level of [0, 1, 2]) {
      const grid = fieldsPuzzle(sampleDate, level);
      const data = buildFieldsRegions(grid);
      expect(data).toBeTruthy();
      expect(data.regions).toHaveLength(grid.clues.length);
      expect(data.cellStep.size).toBe(grid.w * grid.h);
      expect(data.borderPathD.startsWith('M')).toBe(true);
      expect(data.wheatCells.length + data.waterCells.length).toBe(grid.w * grid.h);
      expect(data.wheatCells.length).toBeGreaterThan(0);
      expect(data.waterCells.length).toBeGreaterThan(0);
    }
  });
});
