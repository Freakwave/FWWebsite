import { describe, expect, it } from 'vitest';
import { deduceTents, tentsModel } from '../../src/games/tents/deductions.js';

describe('Zeltplatz pure deterministic deductions', () => {
  it('marks cells without adjacent trees and zero-clue lines as grass, then resolves unique tree-tent pairs', () => {
    // 3x3 board:
    // T . .   row 0: 1
    // . . .   row 1: 0
    // . . T   row 2: 1
    // col: 0, 2, 0
    // Tree at (0,0)=0 can only pair with (1,0)=1 (since row 1 has 0).
    // Tree at (2,2)=8 can only pair with (1,2)=7 (since row 1 has 0).
    const grid = {
      w: 3,
      h: 3,
      trees: [0, 8],
      rowClues: [1, 0, 1],
      colClues: [0, 2, 0],
    };
    const board = tentsModel(grid);
    const res = deduceTents(board);
    expect(res.contradiction).toBe(false);
    expect(res.stuck).toBe(false);
    expect(board.cells[1]).toBe(1);
    expect(board.cells[7]).toBe(1);
    expect(board.cells[4]).toBe(-1);
  });

  it('enforces no-touching rule around placed tents (including diagonals)', () => {
    // 3x3 board with tent already at center (1,1)=4, tree at (1,0)=1
    const grid = {
      w: 3,
      h: 3,
      trees: [1],
      rowClues: [0, 1, 0],
      colClues: [0, 1, 0],
    };
    const board = tentsModel(grid, { 4: 'T' });
    const res = deduceTents(board);
    expect(res.contradiction).toBe(false);
    expect(res.stuck).toBe(false);
    for (const idx of [0, 2, 3, 5, 6, 7, 8]) {
      expect(board.cells[idx]).toBe(-1);
    }
  });

  it('reports stuck without guessing on a genuinely ambiguous board', () => {
    // 2x2 board with 1 tree at (0,0)=0 and clues allowing tent at (1,0)=1 or (0,1)=2:
    // wait: rowClues [1, 0] would force it, so use 3x3 with two symmetric placements:
    // T . .
    // . . .
    // . . T
    // Wait: make a 2x2 with 2 trees? Better: 3x2 with tree at (1,0) and (1,1), rowClues [1, 1], colClues [1, 0, 1]
    // (0,0) & (2,1) OR (2,0) & (0,1) are both valid!
    const grid = {
      w: 3,
      h: 2,
      trees: [1, 4],
      rowClues: [1, 1],
      colClues: [1, 0, 1],
    };
    const board = tentsModel(grid);
    const res = deduceTents(board);
    expect(res.contradiction).toBe(false);
    expect(res.stuck).toBe(true);
    expect(board.cells[0]).toBe(0);
    expect(board.cells[2]).toBe(0);
  });

  it('detects contradiction when two tents touch diagonally', () => {
    const grid = {
      w: 3,
      h: 3,
      trees: [1, 7],
      rowClues: [1, 1, 0],
      colClues: [1, 1, 0],
    };
    const board = tentsModel(grid, { 0: 'T', 4: 'T' });
    const res = deduceTents(board);
    expect(res.contradiction).toBe(true);
  });
});
