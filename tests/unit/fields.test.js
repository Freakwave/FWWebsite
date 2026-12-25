import { describe, expect, it } from 'vitest';
import dailyPuzzles from '../../src/shared/daily-puzzles.json' with { type: 'json' };
import { fieldHint, fieldsCandidate, fieldsError, fieldsPuzzle, fieldsSolved } from '../../src/games/fields/puzzle.js';
import { deduceFields, fieldsModel } from '../../src/games/fields/deductions.js';
import { levels } from '../../src/shared/levels.js';

const sampleDate = Object.keys(dailyPuzzles).sort()[0];

describe('fields puzzle generation and hints', () => {
  it('generates balanced, deductively solvable boards with valid non-touching same-color fields', () => {
    for (let level = 0; level < levels.length; level++) {
      const grid = fieldsPuzzle(sampleDate, level);
      expect(grid).toBeTruthy();
      expect(grid.w).toBe(levels[level].w);
      expect(grid.h).toBe(levels[level].h);
      expect(grid.solution).toHaveLength(grid.w * grid.h);

      const board = fieldsModel(grid);
      const result = deduceFields(board);
      expect(result.contradiction).toBeUndefined();
      expect(result.stuck).toBe(false);
      for (let i = 0; i < board.n; i++) {
        expect(board.colors[i]).toBe(grid.solution[i] === 'G' ? 1 : 2);
      }
    }
  });

  it('solves each level step-by-step using only fieldHint without consulting the solution', () => {
    for (let level = 0; level < levels.length; level++) {
      const grid = fieldsPuzzle(sampleDate, level);
      const blindGrid = { w: grid.w, h: grid.h, clues: grid.clues };
      const entries = {};
      const maxMoves = grid.w * grid.h - grid.clues.length;

      for (let step = 0; step < maxMoves; step++) {
        const hint = fieldHint(blindGrid, entries);
        expect(hint).toBeTruthy();
        expect(['G', 'B']).toContain(hint.color);
        expect(hint.reason.length).toBeGreaterThan(0);
        expect(hint.steps.length).toBeGreaterThan(0);
        expect(grid.solution[hint.cell]).toBe(hint.color);
        entries[hint.cell] = hint.color;
      }

      expect(fieldsSolved(grid, entries)).toBe(true);
      expect(fieldsError(grid, entries)).toBeNull();
    }
  });

  it('reports user mistakes with fieldsError', () => {
    const grid = fieldsPuzzle(sampleDate, 0);
    const clueCells = new Set(grid.clues.map(c => c.cell));
    const target = grid.solution.findIndex((_, i) => !clueCells.has(i));
    const wrongColor = grid.solution[target] === 'G' ? 'B' : 'G';

    const conflict = fieldsError(grid, { [target]: wrongColor });
    expect(conflict).toBeTruthy();
    expect(conflict.cell).toBe(target);
    expect(conflict.message).toContain('Prüfe deine Eingabe');
  });

  it('produces mystery ? fields on higher difficulties while staying purely deductive', () => {
    let foundMystery = false;
    for (let i = 1; i <= 10; i++) {
      const seed = Math.imul(i, 2654435761) >>> 0;
      const grid = fieldsCandidate(seed, 1);
      if (grid && grid.rating.mysteryCount > 0) {
        foundMystery = true;
        expect(grid.clues.some(c => c.size === null)).toBe(true);
        const board = fieldsModel(grid);
        const result = deduceFields(board);
        expect(result.contradiction).toBeUndefined();
        expect(result.stuck).toBe(false);
        break;
      }
    }
    expect(foundMystery).toBe(true);
  });
});
