import { describe, expect, it } from 'vitest';
import {
  mirrorSunpath,
  sunpathCandidate,
  sunpathError,
  sunpathHint,
  sunpathLevels,
  sunpathSolved,
} from '../../src/games/sunpath/puzzle.js';
import { bitToObj, deduceSunpath, sunpathModel } from '../../src/games/sunpath/deductions.js';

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

  it('solves an entire puzzle step-by-step using only single-step deductive hints', () => {
    const grid = sunpathCandidate(Math.imul(5, 2654435761) >>> 0, 0);
    expect(grid).toBeTruthy();

    const entries = {};
    const notes = {};
    const emptyCount = grid.clouds.filter(c => !c).length;
    const maxSteps = emptyCount * 3;
    let steps = 0;

    while (!sunpathSolved(grid, entries) && steps < maxSteps) {
      const hint = sunpathHint(grid, entries, notes);
      expect(hint).toBeTruthy();
      expect(hint.steps).toEqual([]);
      expect(hint.reason.length).toBeGreaterThan(10);

      if (hint.value) {
        expect(hint.value).toBe(grid.solution[hint.cell]);
        entries[hint.cell] = hint.value;
        delete notes[hint.cell];
      } else {
        expect(hint.removed).toBeTruthy();
        expect(hint.removed).not.toBe(grid.solution[hint.cell]);
        const current = notes[hint.cell] ?? ['S', 'K', 'T'];
        const next = current.filter(obj => obj !== hint.removed);
        expect(next.length).toBeLessThan(current.length);
        notes[hint.cell] = next;
      }
      steps++;
    }

    expect(sunpathSolved(grid, entries)).toBe(true);
  });

  it('returns a single-step elimination when no direct placement exists and promotes it to a placement with player notes', () => {
    // 2x2 grid without clouds: cell 2 is placed as 'K'.
    // Every remaining ray excludes 'K' on cells 0, 1, 3 (leaving S|T), so no 1-step placement exists without notes.
    const elimGrid = {
      w: 2,
      h: 2,
      clouds: ['', '', '', ''],
      solution: ['T', 'S', 'K', 'T'],
      inventory: { S: 1, K: 1, T: 2 },
      targets: { 'N:0': 1, 'N:1': 2, 'E:0': 2, 'E:1': 1, 'S:0': 1, 'S:1': 2, 'W:0': 2, 'W:1': 1 },
    };
    const entries = { 2: 'K' };

    // Without notes: returns a crisp 1-step elimination (never a multi-step chain).
    const elimHint = sunpathHint(elimGrid, entries);
    expect(elimHint).toBeTruthy();
    expect(elimHint.value).toBe('');
    expect(elimHint.removed).toBe('K');
    expect(elimHint.steps).toEqual([]);

    // With a valid 2-candidate note ['K', 'T'] on cell 0: eliminating K immediately resolves cell 0 to 'T' in 1 step.
    const noteHint = sunpathHint(elimGrid, entries, { 0: ['K', 'T'] });
    expect(noteHint).toBeTruthy();
    expect(noteHint.cell).toBe(0);
    expect(noteHint.value).toBe('T');
    expect(noteHint.removed).toBe('');
    expect(noteHint.steps).toEqual([]);

    // With a mistaken note ['S', 'K'] on cell 0 (excluding the true solution 'T'): ignored safely.
    const wrongNoteHint = sunpathHint(elimGrid, entries, { 0: ['S', 'K'] });
    expect(wrongNoteHint).toBeTruthy();
    expect(wrongNoteHint.value).toBe('');
    expect(wrongNoteHint.removed).toBe('K');
  });
});
