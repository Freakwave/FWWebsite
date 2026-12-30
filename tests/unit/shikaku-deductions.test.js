import { describe, expect, it } from 'vitest';
import { deduceShikaku, rectKey, shikakuModel } from '../../src/games/shikaku/deductions.js';

describe('Gartenbeete (Shikaku) pure deterministic deductions', () => {
  it('resolves clues with a single valid rectangle and propagates to remaining clues', () => {
    // 3x2 board:
    // [3] . .
    // [3] . .
    // Each 3 can only be a 3x1 horizontal strip.
    const grid = {
      w: 3,
      h: 2,
      n: 6,
      clues: [
        { id: 0, cell: 0, x: 0, y: 0, area: 3 },
        { id: 1, cell: 3, x: 0, y: 1, area: 3 },
      ],
    };
    const board = shikakuModel(grid);
    const res = deduceShikaku(board);
    expect(res.contradiction).toBe(false);
    expect(res.stuck).toBe(false);
    expect(rectKey(board.placed[0])).toBe('0,0,2,0');
    expect(rectKey(board.placed[1])).toBe('0,1,2,1');
  });

  it('resolves a cell that can only be covered by one candidate rectangle', () => {
    // 3x2 board:
    // [2] .  .
    //  . [4] .
    // Corner (2,0) can only be reached by clue 4 via 2x2 rect (1,0)-(2,1), leaving 1x2 rect (0,0)-(0,1) for clue 2!
    const grid = {
      w: 3,
      h: 2,
      n: 6,
      clues: [
        { id: 0, cell: 0, x: 0, y: 0, area: 2 },
        { id: 1, cell: 4, x: 1, y: 1, area: 4 },
      ],
    };
    const board = shikakuModel(grid);
    const res = deduceShikaku(board);
    expect(res.contradiction).toBe(false);
    expect(res.stuck).toBe(false);
    expect(rectKey(board.placed[0])).toBe('0,0,0,1');
    expect(rectKey(board.placed[1])).toBe('1,0,2,1');
  });

  it('reports stuck without guessing on a genuinely ambiguous 2x2 board', () => {
    // 2x2 board:
    // [2] .
    //  . [2]
    // Can be split either horizontally or vertically!
    const grid = {
      w: 2,
      h: 2,
      n: 4,
      clues: [
        { id: 0, cell: 0, x: 0, y: 0, area: 2 },
        { id: 1, cell: 3, x: 1, y: 1, area: 2 },
      ],
    };
    const board = shikakuModel(grid);
    const res = deduceShikaku(board);
    expect(res.contradiction).toBe(false);
    expect(res.stuck).toBe(true);
    expect(board.placed[0]).toBeNull();
    expect(board.placed[1]).toBeNull();
  });

  it('detects contradiction when a clue has no valid rectangle', () => {
    const grid = {
      w: 2,
      h: 2,
      n: 4,
      clues: [
        { id: 0, cell: 0, x: 0, y: 0, area: 3 },
      ],
    };
    const board = shikakuModel(grid);
    const res = deduceShikaku(board);
    expect(res.contradiction).toBe(true);
  });

  it('prunes candidate rectangles that would leave an uncovered cell orphaned (candidate_orphan_prune)', () => {
    // 2x2 board where every cell is covered by both clues and forced intersections are empty,
    // yet candidate (0,0)-(1,0) of clue 0 overlaps both candidates of clue 1, orphaning (0,1) and (1,1).
    const board = {
      w: 2,
      h: 2,
      n: 4,
      clues: [
        { id: 0, cell: 1, x: 1, y: 0, area: 2 },
        { id: 1, cell: 3, x: 1, y: 1, area: 2 },
      ],
      covered: new Int16Array(4).fill(-1),
      placed: [null, null],
      cands: [
        [{ x1: 0, y1: 0, x2: 1, y2: 0 }, { x1: 0, y1: 1, x2: 1, y2: 1 }],
        [{ x1: 0, y1: 0, x2: 0, y2: 1 }, { x1: 1, y1: 0, x2: 1, y2: 1 }],
      ],
    };
    const res = deduceShikaku(board);
    expect(res.rules.candidate_orphan_prune).toBeGreaterThan(0);
  });
});
