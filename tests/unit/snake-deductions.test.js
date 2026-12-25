import { describe, expect, it } from 'vitest';
import { deduceSnake, snakeEdgeGeometry, snakeModel } from '../../src/games/snake/deductions.js';

function makeBoard(w, h, clueEntries = {}, state = {}) {
  const geom = snakeEdgeGeometry(w, h);
  const clues = new Array(w * h).fill(null);
  for (const [cell, val] of Object.entries(clueEntries)) {
    clues[Number(cell)] = val;
  }
  return snakeModel({ w, h, geom, clues }, state);
}

describe('snake-deductions minimal positive and negative examples', () => {
  it('excludes all 4 edges around a 0 cell (zero_cell)', () => {
    const board = makeBoard(3, 3, { 4: 0 });
    const res = deduceSnake(board, { maxSteps: 4 });
    expect(res.contradiction).toBeUndefined();
    expect(res.rules.zero_cell).toBe(4);
    for (const e of board.geom.cellEdges[4]) {
      expect(board.edges[e]).toBe(-1);
    }

    // Negative: a 1-cell should not trigger zero_cell.
    const neg = makeBoard(3, 3, { 4: 1 });
    const negRes = deduceSnake(neg, { maxSteps: 1 });
    expect(negRes.rules.zero_cell).toBeUndefined();
  });

  it('completes remaining edges or excludes surplus edges on clue cells (cell_complete)', () => {
    const geom = snakeEdgeGeometry(2, 2);
    // Cell 0 has clue 2 with 2 edges already ON -> remaining 2 edges OFF.
    const boardA = makeBoard(2, 2, { 0: 2 }, { paths: [geom.cellEdges[0][0], geom.cellEdges[0][1]] });
    const resA = deduceSnake(boardA, { maxSteps: 2 });
    expect(resA.rules.cell_complete).toBe(2);
    expect(boardA.edges[geom.cellEdges[0][2]]).toBe(-1);
    expect(boardA.edges[geom.cellEdges[0][3]]).toBe(-1);

    // Cell 0 has clue 3 with 1 edge OFF -> remaining 3 edges ON.
    const boardB = makeBoard(2, 2, { 0: 3 }, { marks: [geom.cellEdges[0][0]] });
    const resB = deduceSnake(boardB, { maxSteps: 3 });
    expect(resB.rules.cell_complete).toBe(3);
    expect(boardB.edges[geom.cellEdges[0][1]]).toBe(1);
    expect(boardB.edges[geom.cellEdges[0][2]]).toBe(1);
    expect(boardB.edges[geom.cellEdges[0][3]]).toBe(1);
  });

  it('enforces vertex degree 0 or 2 (vertex_degree)', () => {
    const geom = snakeEdgeGeometry(2, 2);
    // Top-left corner vertex (0,0) has 2 incident edges: hEdge(0,0) and vEdge(0,0).
    // Setting one ON forces the other ON.
    const board = makeBoard(2, 2, {}, { paths: [geom.hEdge(0, 0)] });
    const res = deduceSnake(board, { maxSteps: 1 });
    expect(res.rules.vertex_degree).toBe(1);
    expect(board.edges[geom.vEdge(0, 0)]).toBe(1);

    // Setting one OFF at a degree-2 corner forces the other OFF (dead end avoidance).
    const board2 = makeBoard(2, 2, {}, { marks: [geom.hEdge(0, 0)] });
    const res2 = deduceSnake(board2, { maxSteps: 1 });
    expect(res2.rules.vertex_degree).toBe(1);
    expect(board2.edges[geom.vEdge(0, 0)]).toBe(-1);
  });

  it('avoids closing a premature loop when clues remain unsatisfied (no_premature_loop)', () => {
    const geom = snakeEdgeGeometry(4, 4);
    // Open U-shape around interior cell 5=(1,1): top, right, left ON; exclude external edges at top corners
    // so vertex_degree has no forced moves, and place clue 3 at cell 15 so closing cell 5 is premature.
    const [top, right, bottom, left] = geom.cellEdges[5];
    const [tl, tr] = geom.cellVertices[5];
    const extMarks = [
      ...geom.vertexEdges[tl].filter(e => e !== top && e !== left),
      ...geom.vertexEdges[tr].filter(e => e !== top && e !== right),
    ];
    const board = makeBoard(4, 4, { 15: 3 }, {
      paths: [top, right, left],
      marks: extMarks,
    });
    const res = deduceSnake(board, { maxSteps: 1 });
    expect(res.rules.no_premature_loop).toBe(1);
    expect(board.edges[bottom]).toBe(-1);
  });

  it('deduces corner patterns on 3-cells and 1-cells (cell_corner_pattern)', () => {
    const geom = snakeEdgeGeometry(3, 3);
    // Corner 3 at top-left cell 0: cell_corner_pattern triggers first, then vertex_degree completes the corner.
    const board3 = makeBoard(3, 3, { 0: 3 });
    const res3 = deduceSnake(board3, { maxSteps: 2 });
    expect(res3.rules.cell_corner_pattern).toBeGreaterThanOrEqual(1);
    expect(board3.edges[geom.cellEdges[0][0]]).toBe(1);
    expect(board3.edges[geom.cellEdges[0][3]]).toBe(1);

    // Corner 1 at top-left cell 0: both corner edges (top and left) must be OFF.
    const board1 = makeBoard(3, 3, { 0: 1 });
    const res1 = deduceSnake(board1, { maxSteps: 2 });
    expect(res1.rules.cell_corner_pattern).toBeGreaterThanOrEqual(1);
    expect(board1.edges[geom.cellEdges[0][0]]).toBe(-1);
    expect(board1.edges[geom.cellEdges[0][3]]).toBe(-1);
  });

  it('deduces adjacent 3-3 and diagonal 3-3 patterns', () => {
    const geom = snakeEdgeGeometry(4, 4);
    // Adjacent 3-3 in interior cells (1,1)=5 and (2,1)=6, plus a non-corner clue at (1,3)=13.
    const adjBoard = makeBoard(4, 4, { 5: 3, 6: 3, 13: 2 });
    const adjRes = deduceSnake(adjBoard, { maxSteps: 3 });
    expect(adjRes.rules.adjacent_threes).toBeGreaterThanOrEqual(1);
    expect(adjBoard.edges[geom.cellEdges[5][1]]).toBe(1); // shared edge
    expect(adjBoard.edges[geom.cellEdges[5][3]]).toBe(1); // outer left
    expect(adjBoard.edges[geom.cellEdges[6][1]]).toBe(1); // outer right

    // Diagonal 3-3 at (1,1)=5 and (2,2)=10.
    const diagBoard = makeBoard(4, 4, { 5: 3, 10: 3 });
    const diagRes = deduceSnake(diagBoard, { maxSteps: 6 });
    expect(diagRes.rules.diagonal_threes).toBeGreaterThanOrEqual(1);
    expect(diagBoard.edges[geom.cellEdges[5][0]]).toBe(1);
    expect(diagBoard.edges[geom.cellEdges[5][3]]).toBe(1);
    expect(diagBoard.edges[geom.cellEdges[10][1]]).toBe(1);
    expect(diagBoard.edges[geom.cellEdges[10][2]]).toBe(1);
  });

  it('uses Jordan curve inside/outside parity to force edges (inside_outside_parity)', () => {
    const geom = snakeEdgeGeometry(4, 4);
    // Cell (1,0)=1 top border ON -> cell 1 is INSIDE.
    // Cell (0,1)=4 left border OFF -> cell 4 is OUTSIDE.
    // Shared edge between cell 4 and cell (1,1)=5 OFF -> cell 5 is OUTSIDE.
    // Therefore the shared edge between cell 1 (INSIDE) and cell 5 (OUTSIDE) must be ON
    // via inside_outside_parity, with no vertex_degree move available.
    const board = makeBoard(4, 4, {}, {
      paths: [geom.cellEdges[1][0]],
      marks: [geom.cellEdges[4][3], geom.cellEdges[4][1]],
    });
    const res = deduceSnake(board, { maxSteps: 1 });
    expect(res.rules.inside_outside_parity).toBe(1);
    expect(board.edges[geom.cellEdges[1][2]]).toBe(1);
  });
});
