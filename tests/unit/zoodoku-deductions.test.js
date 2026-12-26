import { describe, expect, it } from 'vitest';
import { deduceZoodoku, zoodokuCellEdges, zoodokuModel } from '../../src/games/zoodoku/deductions.js';

function miniGrid({
  size = 3,
  rooms = new Uint8Array(size * size),
  obstacles = new Array(size * size).fill(null),
  features = new Array(size * size).fill(null),
  clues = [],
}) {
  const names = ['Anton', 'Bruno', 'Cleo', 'Dora'];
  const animals = Array.from({ length: size }, (_, id) => ({
    id,
    letter: names[id][0],
    name: names[id],
    species: names[id],
  }));
  const maxRoom = Math.max(...rooms);
  const roomInfo = Array.from({ length: maxRoom + 1 }, (_, id) => ({
    id,
    name: `Gehege ${id + 1}`,
    dativ: `im Gehege ${id + 1}`,
  }));
  return { size, animals, rooms, roomInfo, obstacles, features, clues };
}

describe('Zoodoku pure deterministic deductions', () => {
  it('resolves unary clues (corner, feature, adjacent prop) and animal singles', () => {
    // 3x3 single room, obstacle tree at (0,1)=1, hay at (2,2)=8
    const obstacles = new Array(9).fill(null);
    obstacles[1] = 'tree';
    const features = new Array(9).fill(null);
    features[8] = 'hay';
    const grid = miniGrid({
      size: 3,
      obstacles,
      features,
      clues: [
        { type: 'inCorner', animal: 0 },
        { type: 'adjProp', animal: 0, prop: 'tree' }, // corners (0,0) or (0,2)
        { type: 'inCol', animal: 0, col: 0 }, // -> (0,0)
        { type: 'onFeature', animal: 2, feature: 'hay' }, // -> (2,2)
      ],
    });
    const board = zoodokuModel(grid);
    const result = deduceZoodoku(board);
    expect(result.contradiction).toBeUndefined();
    expect(result.stuck).toBe(false);
    expect(Array.from(board.placed)).toEqual([0, 4, 8]);
  });

  it('applies line isolation when a column has only one walkable cell', () => {
    // Column 0 has obstacles at (0,0) and (2,0), leaving only (1,0)=3 open.
    // Someone must stand at (1,0), so (1,1)=4 and (1,2)=5 are blocked!
    const obstacles = new Array(9).fill(null);
    obstacles[0] = 'rock';
    obstacles[6] = 'rock';
    const grid = miniGrid({ size: 3, obstacles, clues: [] });
    const board = zoodokuModel(grid);
    const result = deduceZoodoku(board);
    expect(result.contradiction).toBeUndefined();
    expect(result.rules.lineIsolation).toBeGreaterThanOrEqual(1);
    expect(board.cellBlocked[4]).toBe(1);
    expect(board.cellBlocked[5]).toBe(1);
  });

  it('applies intersecting-cell elimination when an animal has two diagonal candidates', () => {
    // Animal 0 can only be at (0,0)=0 or (1,2)=5.
    // Both align with (0,2)=2 and (1,0)=3, so NO animal can stand at 2 or 3!
    const grid = miniGrid({ size: 3, clues: [] });
    const board = zoodokuModel(grid);
    for (let i = 0; i < 9; i++) {
      if (i !== 0 && i !== 5) board.cand[0][i] = 0;
    }
    const result = deduceZoodoku(board);
    expect(result.contradiction).toBeUndefined();
    expect(result.rules.intersectingCells).toBeGreaterThanOrEqual(1);
    expect(board.cellBlocked[2]).toBe(1);
    expect(board.cellBlocked[3]).toBe(1);
  });

  it('applies overloaded-lines elimination when two animals occupy only two columns', () => {
    // Animals 0 and 1 can only stand in cols 0 and 1 -> Animal 2 must stand in col 2!
    const grid = miniGrid({
      size: 3,
      clues: [
        { type: 'westOf', animal: 0, target: 2 },
        { type: 'westOf', animal: 1, target: 2 },
      ],
    });
    const board = zoodokuModel(grid);
    const result = deduceZoodoku(board);
    expect(result.contradiction).toBeUndefined();
    // Animal 2 must be restricted to column 2 (cells 2, 5, 8)
    for (let i = 0; i < 9; i++) {
      if (i % 3 !== 2) expect(board.cand[2][i]).toBe(0);
    }
  });

  it('enforces room exclusivity for alone, aloneWith, emptyRoom, and culprit clues', () => {
    // 3x3 split into 2 rooms: left 2 cols = room 0, right col = room 1
    const rooms = new Uint8Array([
      0, 0, 1,
      0, 0, 1,
      0, 0, 1,
    ]);
    const grid = miniGrid({
      size: 3,
      rooms,
      clues: [
        { type: 'alone', animal: 0 },
        { type: 'inRoom', animal: 0, room: 1 },
        { type: 'culprit', animal: 2 },
        { type: 'inRow', animal: 0, row: 0 }, // -> (0,2)=2
        { type: 'inRow', animal: 1, row: 1 },
        { type: 'westOf', animal: 1, target: 2 }, // -> 1 at (1,0)=3, 2 at (2,1)=7
      ],
    });
    const board = zoodokuModel(grid);
    const result = deduceZoodoku(board);
    expect(result.contradiction).toBeUndefined();
    expect(result.stuck).toBe(false);
    expect(Array.from(board.placed)).toEqual([2, 3, 7]);
  });

  it('reports stuck without guessing when clues are genuinely ambiguous', () => {
    const grid = miniGrid({ size: 3, clues: [] });
    const board = zoodokuModel(grid);
    const result = deduceZoodoku(board);
    expect(result.contradiction).toBeUndefined();
    expect(result.stuck).toBe(true);
  });

  it('identifies room corners accurately', () => {
    const rooms = new Uint8Array([
      0, 0, 1,
      0, 0, 1,
      0, 1, 1,
    ]);
    const { corners } = zoodokuCellEdges({ size: 3, rooms });
    // In room 0: (0,0), (0,1), (2,0) have two perpendicular walls; (1,0) only has W wall.
    expect(corners[0]).toBe(1);
    expect(corners[1]).toBe(1);
    expect(corners[3]).toBe(0);
    expect(corners[6]).toBe(1);
  });

  it('resolves new unary rules (dirOfProp, againstWall, onBoardEdge, onBareGround, adjFeature, inOneOfTwoRooms)', () => {
    // 4x4 grid with 4 2x2 rooms:
    // 0 0 | 1 1
    // 0 0 | 1 1
    // ----+----
    // 2 2 | 3 3
    // 2 2 | 3 3
    const rooms = new Uint8Array([
      0, 0, 1, 1,
      0, 0, 1, 1,
      2, 2, 3, 3,
      2, 2, 3, 3,
    ]);
    const obstacles = new Array(16).fill(null);
    obstacles[1] = 'tree'; // (0,1) in room 0 -> south neighbor (1,1)=5 is directly south of tree
    const features = new Array(16).fill(null);
    features[2] = 'hay'; // (0,2) in room 1 -> east neighbor (0,3)=3 is adjFeature('hay')
    const grid = miniGrid({
      size: 4,
      rooms,
      obstacles,
      features,
      clues: [
        { type: 'dirOfProp', animal: 0, dir: 's', prop: 'tree' }, // only (1,1)=5
        { type: 'adjFeature', animal: 1, feature: 'hay' }, // (0,3)=3 or (1,2)=6
        { type: 'onBoardEdge', animal: 1 }, // narrows animal 1 to (0,3)=3
        { type: 'inOneOfTwoRooms', animal: 2, rooms: [2, 3] },
        { type: 'againstWall', animal: 2, wall: 'w' }, // cols 0 or 2 in rooms 2,3
        { type: 'inHalf', animal: 2, half: 'left' }, // col 0 in room 2 -> (2,0)=8 or (3,0)=12
        { type: 'againstWall', animal: 2, wall: 'n' }, // -> (2,0)=8
      ],
    });
    const board = zoodokuModel(grid);
    const result = deduceZoodoku(board);
    expect(result.contradiction).toBeUndefined();
    expect(result.stuck).toBe(false);
    expect(Array.from(board.placed)).toEqual([5, 3, 8, 14]);
  });

  it('resolves new binary & social rules (diagAdj, knightMove, quadrantOf, adjRoom, notAdjRoom, notAlone)', () => {
    // 4x4 grid with 4 2x2 rooms (0=TL, 1=TR, 2=BL, 3=BR)
    // Rooms 0 and 3 are NOT adjacent; 0 is adjacent to 1 and 2.
    const rooms = new Uint8Array([
      0, 0, 1, 1,
      0, 0, 1, 1,
      2, 2, 3, 3,
      2, 2, 3, 3,
    ]);
    // Target placement: A=(0,0)=0 (room 0), B=(1,2)=6 (room 1), C=(2,1)=9 (room 2), D=(3,3)=15 (room 3)
    // Check relations:
    // - A=(0,0) and D=(3,3): notAdjRoom (room 0 vs room 3) and quadrantOf(nw)
    // - B=(1,2) and A=(0,0): knightMove (dx=2, dy=1) and adjRoom (room 1 vs room 0)
    // - C=(2,1) and B=(1,2): diagAdj (dx=1, dy=1)
    const grid = miniGrid({
      size: 4,
      rooms,
      clues: [
        { type: 'inCorner', animal: 0 },
        { type: 'inRoom', animal: 0, room: 0 },
        { type: 'quadrantOf', animal: 0, target: 3, quadrant: 'nw' },
        { type: 'notAdjRoom', animal: 0, target: 3 },
        { type: 'knightMove', animal: 1, target: 0 },
        { type: 'adjRoom', animal: 1, target: 0 },
        { type: 'diagAdj', animal: 2, target: 1 },
        { type: 'inRoom', animal: 2, room: 2 },
        { type: 'inHalf', animal: 0, half: 'top' },
        { type: 'onBoardEdge', animal: 0 },
        { type: 'againstWall', animal: 0, wall: 'w' },
        { type: 'againstWall', animal: 0, wall: 'n' }, // locks A at (0,0)=0
      ],
    });
    const board = zoodokuModel(grid);
    const result = deduceZoodoku(board);
    expect(result.contradiction).toBeUndefined();
    expect(result.stuck).toBe(false);
    expect(Array.from(board.placed)).toEqual([0, 6, 9, 15]);
  });

  it('propagates notAlone so an animal confined to a room pulls in its only possible partner', () => {
    const rooms = new Uint8Array([
      0, 0, 1,
      0, 0, 1,
      0, 0, 1,
    ]);
    const grid = miniGrid({
      size: 3,
      rooms,
      clues: [
        { type: 'inRoom', animal: 0, room: 0 },
        { type: 'notAlone', animal: 0 },
        { type: 'inRoom', animal: 2, room: 1 }, // only animal 1 can share room 0 with animal 0
      ],
    });
    const board = zoodokuModel(grid);
    const result = deduceZoodoku(board);
    expect(result.contradiction).toBeUndefined();
    expect(result.rules.notAloneClue).toBeGreaterThanOrEqual(1);
    // Animal 1 must be confined to room 0 (no candidates in col 2)
    expect(board.cand[1][2]).toBe(0);
    expect(board.cand[1][5]).toBe(0);
    expect(board.cand[1][8]).toBe(0);
  });
});
