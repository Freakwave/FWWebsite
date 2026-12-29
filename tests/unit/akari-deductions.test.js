import { describe, expect, it } from 'vitest';
import { akariModel, deduceAkari } from '../../src/games/akari/deductions.js';

describe('Laternenhof (Akari) pure deterministic deductions', () => {
  it('fills numbered walls with exact remaining neighbors and eliminates 0-wall neighbors', () => {
    // 3x3 board:
    // .  0  .
    // . [3] .
    // .  .  .
    // Wall 0 at (1,0)=1 blocks (0,0)=0 and (2,0)=2.
    // Wall 3 at (1,1)=4 has 3 white neighbors: (0,1)=3, (2,1)=5, (1,2)=7 -> all 3 must be lanterns!
    const grid = {
      w: 3,
      h: 3,
      walls: [
        -2, 0, -2,
        -2, 3, -2,
        -2, -2, -2,
      ],
    };
    const board = akariModel(grid);
    const res = deduceAkari(board);
    expect(res.contradiction).toBe(false);
    expect(res.stuck).toBe(false);
    expect(board.cells[3]).toBe(1);
    expect(board.cells[5]).toBe(1);
    expect(board.cells[7]).toBe(1);
    expect(board.cells[0]).toBe(-1);
    expect(board.cells[2]).toBe(-1);
  });

  it('places a forced lantern when an unlit cell has only one visible candidate', () => {
    // 2x2 board:
    // .  #
    // #  .
    // Each isolated white cell (0 and 3) can only be lit by itself.
    const grid = {
      w: 2,
      h: 2,
      walls: [
        -2, -1,
        -1, -2,
      ],
    };
    const board = akariModel(grid);
    const res = deduceAkari(board);
    expect(res.contradiction).toBe(false);
    expect(res.stuck).toBe(false);
    expect(board.cells[0]).toBe(1);
    expect(board.cells[3]).toBe(1);
  });

  it('reports stuck without guessing on a genuinely ambiguous open 2x2 courtyard', () => {
    // 2x2 all white: either {(0,0),(1,1)} or {(1,0),(0,1)} lights everything.
    const grid = {
      w: 2,
      h: 2,
      walls: [-2, -2, -2, -2],
    };
    const board = akariModel(grid);
    const res = deduceAkari(board);
    expect(res.contradiction).toBe(false);
    expect(res.stuck).toBe(true);
  });

  it('detects contradiction when two lanterns illuminate each other', () => {
    const grid = {
      w: 3,
      h: 1,
      walls: [-2, -2, -2],
    };
    const board = akariModel(grid, { 0: 'L', 2: 'L' });
    const res = deduceAkari(board);
    expect(res.contradiction).toBe(true);
  });
});
