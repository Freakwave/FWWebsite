import { describe, expect, it } from 'vitest';
import {
  ZOODOKU_CLUE_META,
  zoodokuCandidate,
  zoodokuError,
  zoodokuHint,
  zoodokuLevels,
  zoodokuSolved,
} from '../../src/games/zoodoku/puzzle.js';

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

  it('solves every level step-by-step using only single-step zoodokuHint() deductions', () => {
    for (const level of [0, 1, 2]) {
      const seed = Math.imul(level + 31, 2654435761) >>> 0;
      const grid = zoodokuCandidate(seed, level);
      expect(grid).toBeTruthy();
      const state = { placements: {}, notes: {}, marks: [] };
      const markSet = new Set();
      let guard = 0;
      while (!zoodokuSolved(grid, state) && guard < grid.size * 8) {
        const hint = zoodokuHint(grid, state);
        expect(hint).toBeTruthy();
        expect(hint.steps).toEqual([]);
        expect(hint.reason.length).toBeGreaterThan(10);
        expect(hint.message).not.toContain('Deshalb passen die übrigen Felder nicht mehr.');
        if (
          !hint.placement &&
          hint.rule !== 'rowHiddenSingle' &&
          hint.rule !== 'colHiddenSingle' &&
          hint.cell === undefined &&
          hint.markCells?.length
        ) {
          expect(hint.message).toContain('ausgeschlossenen Felder');
        }

        if (hint.placement) {
          expect(hint.animal).toBeDefined();
          expect(hint.cell).toBe(grid.solution[hint.animal]);
          state.placements[hint.animal] = hint.cell;
          for (const [cStr, list] of Object.entries(state.notes)) {
            const next = list.filter(a => a !== hint.animal);
            if (next.length) state.notes[cStr] = next;
            else delete state.notes[cStr];
          }
        } else {
          for (const c of hint.markCells ?? []) {
            if (!markSet.has(c)) {
              markSet.add(c);
              state.marks.push(c);
            }
          }
          for (const { animal: a, remainingCells } of hint.narrowed ?? []) {
            expect(remainingCells).toContain(grid.solution[a]);
            if (remainingCells.length === 1) {
              state.placements[a] = remainingCells[0];
              continue;
            }
            for (const [cStr, list] of Object.entries(state.notes)) {
              const next = list.filter(x => x !== a);
              if (next.length) state.notes[cStr] = next;
              else delete state.notes[cStr];
            }
            for (const c of remainingCells) {
              const list = state.notes[c] ?? [];
              if (!list.includes(a)) state.notes[c] = [...list, a];
            }
          }
        }
        guard++;
      }
      expect(zoodokuSolved(grid, state)).toBe(true);
      expect(zoodokuError(grid, state)).toBeNull();
    }
  });

  it('respects player × marks and consistent candidate notes in zoodokuHint()', () => {
    const grid = zoodokuCandidate(Math.imul(31, 2654435761) >>> 0, 0);
    expect(grid).toBeTruthy();

    // Pick animal 0: note it on its true cell + one other valid cell, then mark that other cell with ×.
    const solCell = grid.solution[0];
    const otherCell = grid.obstacles.findIndex((obs, idx) => !obs && !grid.solution.includes(idx));
    expect(otherCell).toBeGreaterThanOrEqual(0);

    const state = {
      placements: {},
      notes: { [solCell]: [0], [otherCell]: [0] },
      marks: [otherCell],
    };
    const hint = zoodokuHint(grid, state);
    expect(hint).toBeTruthy();
    expect(hint.placement).toBe(true);
    expect(hint.animal).toBe(0);
    expect(hint.cell).toBe(solCell);
    expect(hint.steps).toEqual([]);

    // Mistaken notes excluding the true solution must be safely ignored.
    const otherCell2 = grid.obstacles.findIndex(
      (obs, idx) => !obs && idx !== otherCell && !grid.solution.includes(idx),
    );
    const badNoteState = {
      placements: {},
      notes: { [otherCell]: [0], [otherCell2]: [0] },
      marks: [],
    };
    const safeHint = zoodokuHint(grid, badNoteState);
    expect(safeHint).toBeTruthy();
    expect(safeHint.steps).toEqual([]);
    if (safeHint.placement) {
      expect(safeHint.cell).toBe(grid.solution[safeHint.animal]);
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

  it('tiers clue types by difficulty level and mixes varied clue families without row/col dominance', () => {
    for (const level of [0, 1, 2]) {
      let totalOptional = 0;
      let totalLine = 0;
      let sawTierSignature = level === 0;
      const seenTypes = new Set();

      for (let s = 1; s <= 6; s++) {
        const seed = Math.imul(s * 23 + level, 2654435761) >>> 0;
        const grid = zoodokuCandidate(seed, level);
        expect(grid).toBeTruthy();

        const families = new Set();
        for (const clue of grid.clues) {
          const meta = ZOODOKU_CLUE_META[clue.type];
          expect(meta).toBeTruthy();
          expect(meta.minLevel).toBeLessThanOrEqual(level);
          expect(clue.text.length).toBeGreaterThan(8);
          if (meta.family === 'global') continue;

          totalOptional++;
          seenTypes.add(clue.type);
          families.add(meta.family);
          if (meta.minLevel === level) sawTierSignature = true;
          if (meta.family === 'lineAbs' || meta.family === 'lineRel') totalLine++;
        }

        // Every puzzle should mix multiple clue families
        expect(families.size).toBeGreaterThanOrEqual(level === 0 ? 3 : 4);
      }

      // Higher levels should actually showcase their newly unlocked rules
      expect(sawTierSignature).toBe(true);
      // Across 6 puzzles, we should see broad clue variety and row/col clues must stay a clear minority (< 30%)
      expect(seenTypes.size).toBeGreaterThanOrEqual(level === 0 ? 10 : 15);
      expect(totalLine / totalOptional).toBeLessThan(0.3);
    }
  });
});
