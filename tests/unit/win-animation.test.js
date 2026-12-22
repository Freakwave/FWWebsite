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

describe('win-animation force-motion & sprite markup', () => {
  it('adds force-motion class when replaying explicitly and renders train coupler lines', async () => {
    const { startFieldsWinAnimation, startRiverWinAnimation, startTrackWinAnimation } =
      await import('../../src/js/win-animation.js');

    const trackGrid = trackPuzzle(sampleDate, 0);
    const railway = document.createElement('div');
    startTrackWinAnimation(railway, trackGrid, { force: true });
    const trackOverlay = railway.querySelector('.track-win-overlay');
    expect(trackOverlay).toBeTruthy();
    expect(trackOverlay.classList.contains('force-motion')).toBe(true);
    expect(trackOverlay.querySelector('.train-coupler')).toBeTruthy();
    expect(trackOverlay.querySelector('.train-loco')).toBeTruthy();
    expect(trackOverlay.querySelector('.train-car')).toBeTruthy();

    const riverGrid = puzzle(sampleDate, 0);
    const board = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    startRiverWinAnimation(board, riverGrid, { force: true });
    const riverLayer = board.querySelector('.river-win-layer');
    expect(riverLayer).toBeTruthy();
    expect(riverLayer.classList.contains('force-motion')).toBe(true);
    expect(riverLayer.querySelector('.river-boat .boat-sail')).toBeTruthy();

    const fieldGrid = document.createElement('div');
    startFieldsWinAnimation(fieldGrid, fieldsPuzzle(sampleDate, 0), { force: true });
    const fieldsOverlay = fieldGrid.querySelector('.fields-win-overlay');
    expect(fieldsOverlay).toBeTruthy();
    expect(fieldsOverlay.classList.contains('force-motion')).toBe(true);
  });

  it('omits force-motion class on automatic win animation', async () => {
    const { startFieldsWinAnimation, startRiverWinAnimation, startTrackWinAnimation } =
      await import('../../src/js/win-animation.js');

    const railway = document.createElement('div');
    startTrackWinAnimation(railway, trackPuzzle(sampleDate, 0));
    expect(railway.querySelector('.track-win-overlay')?.classList.contains('force-motion')).toBe(false);

    const board = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    startRiverWinAnimation(board, puzzle(sampleDate, 0));
    expect(board.querySelector('.river-win-layer')?.classList.contains('force-motion')).toBe(false);

    const fieldGrid = document.createElement('div');
    startFieldsWinAnimation(fieldGrid, fieldsPuzzle(sampleDate, 0));
    expect(fieldGrid.querySelector('.fields-win-overlay')?.classList.contains('force-motion')).toBe(false);
  });
});
